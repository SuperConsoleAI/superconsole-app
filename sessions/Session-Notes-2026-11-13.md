# Session Notes — 2026-11-14

**Goal:** Fix `workspaces` and `userdb` tables not syncing on new devices (iOS/any) from CentralDB after login.
`account_llm_keys` already worked. `organizations` already worked. These two were missing.

---

## Files Changed This Session

### 1. `src-tauri/src/sync_manager.rs` — **ROLLED BACK** ✅

All changes reverted via `git checkout HEAD`.

**What was added (now removed):**

- `sync_workspaces()` async fn — direct `INSERT OR IGNORE INTO workspaces` from CentralDB `projects` table, keyed on `project_id`
- Called at end of `sync_on_startup_inner` with a `ws_count == 0` gate (new device only)
- `#[allow(dead_code)]` on `sync_on_startup_forced`
- `_userdb_cfg` rename in `debug_force_sync` to suppress unused warning
- Verbose `eprintln!` logs in `sync_llm`, `bootstrap_new_device`
- `Emitter` trait import added

**Why rolled back:**

- Caused Mac duplicates (ran on existing devices, not just new ones)
- Logic was mixed into existing sync flow — better isolated in its own module
- `sync_manager.rs` owns localdb ↔ UserDB sync; CentralDB pull should be separate

---

### 2. `src-tauri/src/db/schema/localdb.rs` — **KEPT** (intentional changes)

**Changes kept:**

- `project_id TEXT UNIQUE` on `workspaces` table (line 20) — prevents duplicate workspace rows per cloud project
- `cloud_sync_log` table + 2 indexes — tracks per-device sync timestamps

**Why kept:**

- `project_id UNIQUE` is correct schema; deduplication should be at DB level
- `cloud_sync_log` is used by `synced_recently()` / `record_sync()` in `workspaces.rs`

> [!WARNING]
> `project_id UNIQUE` is a schema change. Existing installs with duplicate `project_id` rows will hit constraint errors on INSERT. The `INSERT OR IGNORE` approach handles this safely. But a migration `ALTER TABLE ... ADD UNIQUE` is NOT possible in SQLite — the UNIQUE only applies to new DB installs (CREATE TABLE IF NOT EXISTS). Existing devices are unaffected.

---

### 3. `src-tauri/src/db/workspaces.rs` — **KEPT**

**Added:**

- `record_sync(device_id, scope, scope_id, sync_type)` — inserts into `cloud_sync_log`
- `last_synced_at(device_id, scope, scope_id)` → `Option<String>`
- `synced_recently(device_id, scope, scope_id, seconds)` → `bool`

**Why:** Used by `sync_manager.rs` to skip redundant syncs within 600s window (SKIP_SECS guard).

---

### 4. `src-tauri/src/userdb.rs` — **KEPT**

**Added:**

- `get_memory_lock()` made `pub` (was private)
- `seed_userdb_from_relay(db, url, token, off_platform)` — new public function

**What it does:**

1. Warms in-memory RAM cache (`MEMORY_USERDB_CONFIG`) with decrypted url+token
2. Writes encrypted row to `userdb` table in localdb using `encrypt_userdb_token(token, uid)`
3. Falls back to `settings` table (plain-text) if uid unknown or encryption fails
4. `resolve_userdb_config()` reads: RAM → userdb table → settings fallback (migration path)

**Called from:** `lib.rs` after relay refresh at lines 3039 and 3076.

---

### 5. `src-tauri/src/sync_from_centraldb.rs` — **NEW** ✅

New isolated module for CentralDB → localdb pull on new devices.

**Functions:**

- `sync_workspaces(app, client, cfg, org_ids)` — pulls `projects` per org, inserts missing `workspaces` rows, idempotent by `project_id`
- `seed_userdb(db, url, token, off_platform)` — thin wrapper over `userdb::seed_userdb_from_relay`
- `run(app, org_ids)` — entry point; gets `turso_config()` from RAM, calls `sync_workspaces`

**Why separate module:**

- Keeps `sync_manager.rs` clean (it owns localdb ↔ UserDB sync, not CentralDB pull)
- Easier to test/debug independently
- Clear ownership: this file = CentralDB pull only

---

### 6. `src/components/settings/DeviceSyncStatusCard.tsx` — **KEPT**

**Added:**

- `handleCloudPull()` — calls `invoke<string>("debug_force_sync")`
- "Pull from Cloud" button (sky blue, Database icon)
- Result display below buttons

---

### 7. `src-tauri/src/cloud.rs` — **KEPT**

**Changed:**

- `turso_config()` checks RAM (`get_central_endpoint()`) first before env vars — enables iOS/mobile where env vars aren't set

---

### 8. `src-tauri/src/worker_client.rs` — **KEPT**

**Added:**

- `UserDbSeed` struct `{url, token, off_platform}`
- `CentralEndpoint` struct `{url, token}`
- `CENTRAL_ENDPOINT_CACHE: OnceLock<RwLock<Option<TursoConfig>>>`
- `set_central_endpoint(ep)` / `get_central_endpoint()` / `get_central_endpoint_config()`
- `userdb: Option<UserDbSeed>` field on `SessionResponse` and `RefreshResponse`

---

## Architecture (unchanged)

```
Login → auth-changed → applyAuth() → api.syncCloudCache()
     → sync_cloud_cache (Tauri cmd) → sync_on_startup()
     → bootstrap_new_device()       ← orgs + profile
     → sync_llm / sync_connectors   ← account_llm_keys ✅

Relay refresh (lib.rs) →
     → seed_userdb_from_relay()     ← userdb table (new)
     → sync_on_startup()
     → [NEW] sync_from_centraldb::run() ← workspaces (new)
```

**Sync directions:**

- CentralDB → localdb: `sync_from_centraldb.rs` (new device pull)
- localdb → UserDB: `sync_manager.rs` device_sync (existing, untouched)
- UserDB → localdb: `execute_userdb_sync_all` in `userdb.rs` (existing, untouched)
- RAM cache: always decrypted; localdb stores encrypted

---

## TODO / Next Steps

- [ ] Register `mod sync_from_centraldb` in `lib.rs`
- [ ] Call `sync_from_centraldb::run(app, &org_ids)` from `lib.rs` after relay refresh (after `seed_userdb_from_relay`)
- [ ] Verify `workspaces` rows appear on iPad after new build
- [ ] Verify `userdb` row appears on iPad (check settings fallback if uid unknown at seed time)
- [ ] Remove debug `eprintln!` logs before production release
- [ ] Clean up `untitled00` duplicate on Mac (`/Library/Application Support/.../01KV3SMGR01WE79J5CVRSFPTJQ`) — different project_id from local row, may be valid

---

## Key Bugs Found & Root Causes

| Bug | Root Cause |
| ----- | ----------- |
| Workspaces not syncing on iPad | `sync_workspaces` was new code; iPad had old build (build stuck in device-selection loop) |
| Mac duplicates from sync | `sync_workspaces` ran on existing devices; path differs from existing Documents/ rows |
| `ws_count` gate broke iOS | Bootstrap may add 1 workspace before sync_workspaces runs → count > 0 → skipped |
| `project_id UNIQUE` added to 14 tables | `edit_file` replaced ALL occurrences — fixed by Python script to target only workspaces table |
| Build stuck "Not to be pushy, but you need to pick a device" | `ios:dev` launched without interactive device selection; fixed by user selecting device manually |
| userdb not writing to disk | `cached_user_id` returns None at seed time → falls back to settings table (correct behavior) |
