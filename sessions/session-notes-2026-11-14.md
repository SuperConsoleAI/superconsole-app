# Session Notes — 2026-11-15

> **Goal:** Fix iPad (iOS) direct-Turso sync & RAM token delivery so CentralDB sync works without relay API calls and usage tokens are available on all platforms.

---

## ✅ What Was Fixed

### 1. `rustls` → `native-tls` (Root Cause)

**File:** `src-tauri/Cargo.toml`

```toml
# Before
reqwest = { ..., features = ["json", "rustls-tls-native-roots", "hickory-dns", "blocking"] }

# After
reqwest = { ..., features = ["json", "native-tls", "blocking"] }
```

`rustls-tls-native-roots` couldn't load CA certs from the iOS app sandbox → every HTTPS request (relay + Turso) silently failed with "error sending request" and no TLS error chain. Switching to `native-tls` delegates TLS to Apple's Security.framework — no cert loading, no sandbox issues.

---

### 2. Custom DNS Resolver Removed

**File:** `src/cloud.rs`

The `DynamicDnsResolver` using `hickory_resolver` (UDP port 53) caused connection failures on iOS. Removed entirely — `create_shared_http_client()` is now a simple function. Mac keeps the same behaviour.

---

### 3. RAM Endpoints Now Populated on Every Startup Path

**File:** `src-tauri/src/worker_client.rs`

`refresh_device_session` (called on every app launch) was parsing `central_endpoint` and `usage_endpoint` from the relay response but never caching them. Same for `start_session` / `recover_session` which only cached `central_endpoint`.

```rust
// All three session paths now cache both:
if let Some(ep) = &resp.central_endpoint { set_central_endpoint(ep.clone()); }
if let Some(ep) = &resp.usage_endpoint   { set_usage_endpoint(ep.clone()); }
```

---

### 4. Endpoints Persisted to localdb (Survive Restarts)

**File:** `src-tauri/src/worker_client.rs`

New functions:

- `persist_central_endpoint_to_db(db, ep)` → `cloud_central_url` / `cloud_central_token` in localdb settings
- `persist_usage_endpoint_to_db(db, ep)` → `cloud_usage_url` / `cloud_usage_token` in localdb settings
- `load_endpoints_from_db(db)` → loads both into RAM on startup if not already set

Called from `lib.rs` startup (both `refresh` and `recover` paths) so endpoints survive app restarts even if relay refresh fails.

---

### 5. `debug_probe_usage` Uses Real Tauri App Data Dir

**File:** `src-tauri/src/sync_from_centraldb.rs`

Probe was using `resolve_app_data_dir()` (wrong path on iOS) to find `session.key`. Fixed by injecting `AppHandle` and using `app.path().app_data_dir()`.

---

## 🔍 Diagnostic Journey

| Symptom | Root Cause | Fix |
| --------- | ----------- | ----- |
| `central=✗ not in RAM` on iPad | `refresh_device_session` discarded endpoints after parse | Cache in `set_*` |
| `central=✗ env✗(TURSO_AUTH_TOKEN not set)` | Old probe used `turso_config()` env fallback | Rewrote probe to use `get_central_endpoint()` directly |
| `[no session.key on disk]` | Probe used wrong data_dir (`resolve_app_data_dir` vs Tauri handle path) | Added `AppHandle` param |
| `probe-refresh ERR: Failed to connect to relay` | `hickory_resolver` DNS + `rustls-tls-native-roots` failing silently on iOS | `native-tls` + removed custom DNS resolver |
| Still one relay call after fix | `debug_force_sync` always calls `fetch_bootstrap` as a pre-flight probe | Expected — not actual sync data path |

---

## ✅ Final Verified State (iPad)

```
[Usage DB]
  central=RAM✓ https://superconsole-superconsole token=…7TFM56Dw projects=7
  usage=RAM✓   https://console-superconsole       token=…thsk9IBA account_usage=2

[CDB sync]
  user=01KV3NQF orgs=2 relay_token=ok relay_ok
  projects_total=7 acct_llm=1 acct_conn=2
  ws:7→7 llm:1→1 connectors:2→2 userdb:1→1
```

- `TURSO_AUTH_TOKEN_READ_ONLY` → `central_endpoint` in RAM ✅
- `TURSO_USAGE_AUTH_TOKEN` → `usage_endpoint` in RAM ✅
- CDB sync via direct Turso (RAM token) ✅ — relay is fallback only
- Relay call in `debug_force_sync` = probe only, not sync data ✅

---

## Architecture (Final)

```
App launch (iOS)
  │
  ├─ load_endpoints_from_db()       ← localdb settings (from last refresh)
  │
  ├─ refresh_device_session()       ← relay /v1/session/refresh  (native-tls ✅)
  │   ├─ set_central_endpoint()     ← TURSO_AUTH_TOKEN_READ_ONLY in RAM
  │   ├─ set_usage_endpoint()       ← TURSO_USAGE_AUTH_TOKEN in RAM
  │   ├─ persist_central_to_db()
  │   └─ persist_usage_to_db()
  │
  └─ sync_from_centraldb::run()
      ├─ turso_config() → RAM central_endpoint
      ├─ Direct Turso: projects, llm_keys, connectors   ← PRIMARY  (native-tls ✅)
      └─ fetch_bootstrap() relay                        ← FALLBACK only
```

---

## Files Changed This Session

| File | Change |
| ------ | -------- |
| `src-tauri/Cargo.toml` | `rustls-tls-native-roots` + `hickory-dns` → `native-tls` |
| `src-tauri/src/cloud.rs` | Removed `DynamicDnsResolver`; simplified `create_shared_http_client()` |
| `src-tauri/src/worker_client.rs` | Cache both endpoints in all 3 session paths; `persist_*` + `load_endpoints_from_db` |
| `src-tauri/src/lib.rs` | Pre-load from localdb; persist endpoints after refresh/recover |
| `src-tauri/src/sync_from_centraldb.rs` | `debug_probe_usage` takes `AppHandle`; uses real data_dir; loads from localdb first; full error shown |

---

## Next / Cleanup (When Ready)

- [ ] Remove debug buttons from `LocalDBStudio.tsx` (`Sync CDB`, `⚡ Usage DB`)
- [ ] Remove `debug_force_sync` and `debug_probe_usage` Tauri commands + deregister from `lib.rs`
- [ ] Remove `eprintln!("[cdb]`, `[refresh]`, `[sync_ws]` debug logs
- [ ] Verify zero relay calls on automatic startup sync (Cloudflare observability)
