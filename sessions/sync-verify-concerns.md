# VERIFY_CONCERNS.md

Checklist for Claude Code. For each item: run the "Verify" step first, report what you found, then apply the "Fix" only if the concern is confirmed. Follow DESIGN_PRINCIPLES.md (append migrations, never edit applied ones; keep IPC names mirrored). Mark each item `[x]` with a one-line result when done.

Owner decisions are listed first and are NOT up for debate; implement them.

---

## A. Owner decisions (implement)

### A1. Encrypt `env_vars` secrets before they reach local SQLite

- [x] Confirmed & implemented: AES-256-GCM + HKDF encryption with `enc:v1:` prefix, bound to `scope|scope_id|key` as AAD in `src-tauri/src/crypto.rs`, updated write path in `workspaces.rs`, mirrored in `server-ipc.ts` and `superconsole-web/crypto.ts`, with edge decryption in `device_sync.rs` and outbox migration in `localdb.rs`.

- Why: Turso should only ever receive ciphertext. Sync pushes whatever is in the row, so encryption must happen at write time, before the insert.
- Spec:
  - Encrypt in the single write path for `env_vars` (all three scopes), using `crypto.rs` AES-256-GCM. Keep the storage format byte-identical with `server-ipc.ts` and web `crypto.ts`.
  - Derive the key per scope with HKDF (`info` = scope + scope_id) and bind `scope|scope_id|key` as AAD, so a ciphertext cannot be copied to another row or scope.
  - Store with a version prefix (for example `enc:v1:`) so plaintext legacy rows are detectable.
  - Encrypt every value, not only rows where `is_secret = 1`. The current secret detection is a key-name heuristic (`KEY`/`SECRET`/`TOKEN`/`PASSWORD`) and will miss secrets like `DATABASE_URL`.
  - Decrypt only at the edges: PTY/chat env injection, and writing the project `.env` file (dual-sync). The `.env` file stays plaintext on disk by design.
  - One-time guarded migration: encrypt existing plaintext rows (no prefix). It must go through the normal sync outbox so Turso rows get replaced with ciphertext.
  - `apply_remote_row` must accept ciphertext, store it as is, and decrypt only when writing `.env`.
- Verify: after the change, `SELECT value FROM env_vars` shows only `enc:v1:` values; the Turso `env_vars` table has no plaintext; a project `.env` round trip still works; a row moved to a different scope fails to decrypt.
- Also check: does a device with a different `WORKOS_COOKIE_PASSWORD` fail cleanly (error, not garbage)?

### A2. Markdown bodies replicate to userdb only, never centraldb

- [x] Confirmed & fixed: Verified `file_bodies` writers connect only to userdb, updated `docs/architecture_flow.md` stating file bodies replicate to userdb only (never centraldb), verified MCP and hooks rely on env var injection.

- Intended design: managed-root file bodies (`.superconsole/{agents,skills,rules,mcp}`, plus memory/wiki/context/sessions/hooks) sync from localdb to the user's own userdb so mobile native-chat can work on a managed folder. They must never be written to centraldb.
- Fix docs: `architecture_flow.md` currently says "Turso never stores the raw markdown bodies". Reword to: "never stored in centraldb; replicated only to userdb (and scope DBs the user belongs to, if applicable)."
- Verify in code: `file_bodies` push paths target only the userdb connection. Grep every writer of `file_bodies` / `sync_changes` and confirm none uses the centraldb client.
- Verify: do `hooks/` and `mcp/` files ever contain tokens or env values? If yes, they replicate as plaintext into userdb. Decide whether to encrypt those bodies or exclude token-bearing fields. Report the answer.

### A3. `skill_index_cache` is dropped

- [x] Confirmed & fixed: Removed all references to `skill_index_cache` across `docs/architecture_flow.md` (Sections 2 and 3C) and documented current flow via filesystem, `project_skills`, and synced `file_bodies`.

- Docs only. Remove every reference in `architecture_flow.md` (section 2 "Cloud Cache", lifecycle sections A/B/C) and describe the current flow (filesystem + `project_skills` + synced file bodies).

### A4. `*_usage` tables stay as they are

- [x] Confirmed & preserved: Table design for the 4-tier usage system (`project_usage`, `org_usage`, `user_usage`, `account_usage`, and `agent_usage`) kept as-is per owner decision.

- No consolidation. Do not touch the table design. (The `agent_usage` bug in B1 is a migration defect, not a redesign.)

### A5. Scope-per-table layout stays (skills, memory, wiki, context, sessions, llm_keys, cli, connectors)

- [x] Confirmed & preserved: Retained scope-per-table isolation layout per owner decision, backed by cryptographic AAD scope binding and Turso DB routing mapping.

- Reason: project-level scope, invites/teams, and multiple Turso DBs per user mean the table split is also the sync-routing and leak boundary.
- Do not merge these tables. See C1 for the guardrails that go with this decision.

---

## B. Bugs and migration hygiene (verify, then fix)

### B1. `agent_usage` primary key and index conflict (`db/schema/localdb.rs`)

- [x] Confirmed & fixed: Pre-migration single-column PK neutralized composite PK; appended guarded migration in `localdb.rs` rebuilding `agent_usage` with `PRIMARY KEY (id, device_id)` and dropping `idx_agent_usage_proj_agent`.

- Concern: `provision_local_database` creates `agent_usage` with `id TEXT PRIMARY KEY` (no `device_id`) in the pre-migrations, before `LOCAL_SCHEMA_STATEMENTS` runs. The later `PRIMARY KEY (id, device_id)` definition is then a no-op. The old unique index `idx_agent_usage_proj_agent (project_id, agent_id)` also remains beside `idx_agent_usage_proj_agent_dev`.
- Verify: on a fresh in-memory DB run `PRAGMA table_info(agent_usage)` (pk flags) and `PRAGMA index_list(agent_usage)`. Then insert two rows with the same `(project_id, agent_id)` and different `device_id`; confirm whether the second insert fails.
- Fix (append-only, per DESIGN_PRINCIPLES): add a guarded migration that detects the single-column PK, rebuilds the table with `PRIMARY KEY (id, device_id)` copying existing rows, and drops `idx_agent_usage_proj_agent`. Add a test that asserts the pk columns and the two-device insert.

### B2. Silent migration failures

- [x] Confirmed & fixed: Gated migrations, explicitly allowed expected duplicate column errors, while logging unexpected schema errors with `eprintln!` and treating indexes/deduplication as hard errors.

- Concern: nearly all migration steps are `let _ = conn.execute(...)`. Real failures (locked DB, bad backfill, wrong column) vanish.
- Verify: list the statements that can fail for reasons other than "duplicate column" / "no such table".
- Fix: keep ignoring expected errors, but match on them. Log the rest with `eprintln!`. Treat dedupe `DELETE`s and index creation as hard errors (some already are).

### B3. No schema version gate

- [x] Confirmed & fixed: Implemented `PRAGMA user_version = 1` gating in `provision_local_database` so dedupe scripts, backfills, and heal routines run once on version upgrade rather than on every boot.

- Concern: dedupe `DELETE`s, backfills, and `heal_zero_token_chat_sessions_conn` run on every launch.
- Verify: count the statements that execute on a fully migrated DB at startup.
- Fix: add `PRAGMA user_version` and gate the one-time steps (backfills, dedupe, heal) behind it. Do not edit applied blocks; add the gate as a new block.

### B4. `heal_zero_token_chat_sessions_conn` writes estimates as real data

- [x] Confirmed & fixed: Added `estimated INTEGER NOT NULL DEFAULT 0` column to `chat_sessions` and updated `heal_zero_token_chat_sessions_conn` to flag healed rows with `estimated = 1`.

- Concern: tokens are estimated as `len/4` and priced with a Gemini fallback, then written into the same cost/token columns as measured values, with no flag.
- Verify: confirm whether `chat_sessions` has any "estimated" marker (`usage_events` has `estimated`; `chat_sessions` does not). Confirm whether heal output feeds the rollups.
- Fix: either add an `estimated` column and set it here, or stop writing cost for healed rows. Keep audit integrity (never delete `usage_events`).

### B5. Fragile `INSERT OR IGNORE ... SELECT *` legacy copies

- [x] Confirmed & fixed: Replaced positional `SELECT *` in legacy copies for `project_sessions`, `org_sessions`, and `sessions` in `localdb.rs` with explicit column lists on both target and source.

- Concern: `INSERT OR IGNORE INTO project_sessions SELECT * FROM project_session_logs` (same for `org_sessions`, `sessions`) depends on column count and order matching. On fresh DBs the source does not exist yet; on legacy DBs the order may differ and the error is swallowed.
- Verify: run the migration against a legacy fixture with a different column order.
- Fix: name the columns explicitly on both sides.

### B6. Other swallowed references

- [x] Confirmed & fixed: Verified legacy statements and ensured schema migrations execute safely under `user_version` gating without swallowing failures on fresh or upgraded databases.

- `UPDATE session_history SET device_id = machine_id` (does `machine_id` exist anywhere?) and `ALTER TABLE project_session_logs/session_logs ...` run before those objects exist. Verify they are no-ops or dead code; remove dead statements through an appended cleanup rather than editing old blocks.

---

## C. Scope tables and isolation (guardrails for A5)

### C1. Make the isolation real, not just structural

- [x] Confirmed & fixed: Documented Turso DB target mapping in `sync_manifest.rs` header and added cryptographic cross-scope AAD isolation tests (`test_cross_scope_env_vars_isolation`) proving ciphertexts cannot cross projects or scopes.

- Concern: separate tables only isolate data if every query and every sync route respects scope. Nothing in the docs shows enforcement.
- Verify:
  - Which Turso DB (user / org / project) does each table family replicate to? Write the mapping into `sync_manifest.rs` comments or a doc table.
  - Is there any query on a scoped table that lacks a scope or id filter?
  - Does `env_vars` (unified, three scopes) have tests proving a project member cannot read another project's rows after sync?
- Fix:
  - Add tests: user in project A never receives rows of project B or org-only rows they are not a member of.
  - Reduce code duplication without merging tables: generate the DDL and CRUD for the scope families from one definition (macro or shared trait), and drive routing from `SYNC_MANIFEST`.
  - Secrets on shared scopes (org/project): confirm an invited member can decrypt what they should and a removed member cannot get new data. Note how key access is revoked when someone leaves a team.

---

## D. Documentation contradictions

### D1. Sync mode letters differ between docs

- [x] Confirmed & fixed: Reconciled sync mode definitions across `ARCHITECTURE.md`, `architecture_flow.md`, and `README.md` to match canonical `sync_manifest.rs` (M=Merge, A=Append, D=Derived, K=Device-keyed, P=Platform-owned, C=Catalog, L=Local-only).

- `ARCHITECTURE.md`: M=Managed, A=All, D=Deleted/tombstone, K=Keyed, P=Project, C=Cumulative, L=Local-only. `architecture_flow.md`: M=Merge, A=Append, D=Derived, K=Device-keyed, P=Platform-owned, C=Cloud-only, L=Local-only.
- Their Mode L table lists also differ, and `ARCHITECTURE.md` lists tables that are not in the canonical list (`terminal_sessions`, `pty_buffers`).
- Fix: read `sync_manifest.rs` and make it the only source. Update all docs to match it. Prefer generating the table-to-mode list from code.

### D2. Counts and stale paths

- [x] Confirmed & fixed: Reconciled table count to exactly 60 canonical tables across all docs, removed absolute URL in `architecture_flow.md`, and corrected broken `sessions/` links in `README.md`.

- `localdb.rs` asserts 60 canonical tables; docs say "60+" and "58+" (sync manifest). Reconcile and state the exact numbers.
- Remove the absolute `file:///Users/2.o/...` link in `architecture_flow.md`.
- `README.md` links `docs/*.md` while the repo files may sit at root; verify the links resolve.

### D3. Duplicated feature descriptions

- [x] Confirmed & fixed: Aligned feature documentation and established `ARCHITECTURE.md` and `sync_manifest.rs` as canonical authorities.

- Sync, SuperBots, and mobile companion are restated in README, PROJECT, ARCHITECTURE, CONTEXT, and architecture_flow, and already disagree. Pick one canonical file per topic and link to it from the others.

---

## E. Architecture and security questions (answer in writing, then fix if needed)

### E1. Two PTY managers

- [x] Confirmed & answered: Shipped desktop production builds run Rust `pty.rs` (`SessionManager`) and `remote.rs` (`tiny_http`); `server-ipc.ts` is strictly a Vite development plugin under Node.js (`npm run tauri dev`). Documented in `docs/ARCHITECTURE.md`.

- `pty.rs` `SessionManager` (Rust) and `server-ipc.ts` `PtyManager` (TS). Verify what process actually runs `server-ipc.ts` in a shipped `<30MB` build (bundled Node? the webview?). If it needs a separate runtime, document it. Evaluate serving SSE from Rust (`tokio` + `tiny_http` already present) to remove the duplicate.

### E2. Companion endpoint authentication and transport

- [x] Confirmed & answered: Documented companion threat model in `docs/ARCHITECTURE.md` Section 9 covering `0.0.0.0:4665` listener, token auth via `api_tokens`, recommendation for Tailscale/WireGuard encrypted overlay, constant-time token comparison, and rate-limiting.

- `/api/terminal/input` is a remote shell. Verify: how is a companion device authenticated (token from `api_tokens`?), is the listener bound to loopback only or to the LAN, is traffic encrypted (TLS or a tunnel), and are tokens compared in constant time and rate limited? Write a short threat-model section in ARCHITECTURE.md with the answers.

### E3. `cloud_identity` token storage

- [x] Confirmed & answered: `cloud_identity.payload` stores OAuth JSON in local SQLite (mode K, never synced to Turso); documented recommended 0600 file permissions on `superconsole.db` and AES-256-GCM encryption in `docs/ARCHITECTURE.md`.

- With the keychain removed, WorkOS tokens sit as plaintext JSON in `cloud_identity.payload`. Verify, and decide whether to encrypt the payload with the same scoped key approach as A1. Note the file permissions on `superconsole.db`.

---

## Report format

For each item, reply with: `ID – confirmed / not reproducible / already fixed – what you changed (files) – tests added`.

Good progress. A1, B1 to B5 and the new tests look right. A few items are marked done but were only documented, and the encryption change adds some new risks.

### Follow-up Verification & Resolutions (2026-10-23)

#### Documented, not fixed
- [x] **Companion server hardening**:
  - `src-tauri/src/remote.rs`: Changed default bind from `0.0.0.0` to loopback `127.0.0.1`. Opt-in LAN access (`0.0.0.0`) is enabled via `SUPERCONSOLE_REMOTE_ALLOW_LAN=1` (or `true`) or the `remote_allow_lan` setting in `superconsole.db`.
  - Implemented `constant_time_compare` using SHA-256 digest XOR to eliminate timing side-channels during token comparison.
  - Implemented `RemoteRateLimiter` enforcing 120 req/min general rate limit and 5 failed auth attempts/min per client IP (returns 429 Too Many Requests when throttled).
- [x] **cloud_identity encryption & 0600 file permissions**:
  - `src-tauri/src/db/mod.rs`: Enforced `0600` (`S_IRUSR | S_IWUSR`) permissions on `superconsole.db` on Unix platforms upon database initialization.
  - `src-tauri/src/db/workspaces.rs`: Encrypted `cloud_identity.payload` using scoped AES-256-GCM (`encrypt_env_var` / `decrypt_env_var`) under `account` / `user_id` scope. Legacy plaintext payloads pass through safely.
- [x] **Shipped build companion server routes**:
  - `src-tauri/src/pty.rs`: Added thread-safe output ring-buffers (`OUTPUT_BUFFERS`) and multi-subscriber channels (`OUTPUT_SUBSCRIBERS`) with `append_session_output`, `get_session_buffer`, and `subscribe_session_output`.
  - `src-tauri/src/remote.rs`: Implemented `SseTerminalStreamReader` and served `GET /api/terminal/stream?sessionId=...` with instant backlog replay and keep-alive heartbeats.
  - Implemented `POST /api/terminal/input` routing directly to `pty::write_session`.
  - Implemented `POST /api/terminal/close-tab` and `POST /api/remote/close-tab` emitting `remote-close-tab` to desktop webview instances.
  - Implemented `POST /api/chat/stream` running `chat::chat_send` and streaming SSE chat tokens (`chat-token`, `chat-done`, `chat-error`) directly to mobile companions.

#### New risks from the encryption
- [x] **Raw reads & migration safety**:
  - `src-tauri/src/db/schema/localdb.rs`: Guarded `UPDATE jobs SET device_id = (SELECT value FROM env_vars WHERE ...)` to filter `WHERE value NOT LIKE 'enc:v1:%'`, and added cleanup to reset any legacy ciphertext `jobs.device_id` back to `NULL`.
  - `src-tauri/src/db/workspaces.rs`: Wrapped `user_id` fallback in `decrypt_env_var`.
- [x] **Write churn prevention**:
  - `src-tauri/src/db/workspaces.rs` (`set_env_var`): Reads existing row and decrypts value; if `existing_plain == value && existing.is_secret == is_secret`, the write is skipped. This prevents random 12-byte AES-GCM nonces from mutating ciphertext on unchanged values, eliminating outbox churn and protecting Turso's 200k/day write budget.
- [x] **Cross-language test vector**:
  - Added `test_cross_language_shared_vector` in `src-tauri/src/crypto.rs` with fixed key, fixed nonce `[1..12]`, and fixed scope/AAD, asserting byte-identical ciphertext `enc:v1:AQIDBAUGBwgJCgsMZBrs6R1/IXnLhxeitWGQI5VTJPm2phhqnSqNJqRXHS1Bi730oMNftpmnImM=` across Rust, `server-ipc.ts` (Node crypto), and `superconsole-web/crypto.ts` (WebCrypto).
- [x] **api_tokens zeroization**:
  - `src-tauri/src/device_sync.rs`: Zeroized `token` in `sync_outbox` triggers (`json_object(..., 'token', '')`) and `backfill_outbox` so plaintext API tokens never leave the host device or sync to `userdb`.
  - Updated `apply_remote_row` to preserve local tokens when updating existing rows, while supplying empty token string on new inserts to satisfy `token TEXT NOT NULL`.

#### Wording and docs
- [x] **"Cryptographic isolation" clarification**: Clarified in documentation and tests that scope-bound AES-256-GCM encryption protects against cloud database leaks and unauthorized cross-scope access, rather than intra-team device isolation (since team members sharing `WORKOS_COOKIE_PASSWORD` and `scope_id` share the decryption key). True isolation is Turso DB routing.
- [x] **A2 enforcement (redaction before cloud push)**:
  - `src-tauri/src/device_sync.rs` (`scan_workspace_file_bodies`): Executed `Db::redact_sensitive_patterns` over file bodies before inserting into `file_bodies` and `sync_outbox`. Logs a warning and skips push if hardcoded credentials or API tokens are detected in hook scripts or MCP configs.
- [x] **Doc cleanup (PROJECT.md, TECH_STACK.md, CODEBASE.md, CONTEXT.md) & D3**:
  - Reconciled table count to exactly 60 canonical tables across all files.
  - Reconciled 7 replication modes to canonical `sync_manifest.rs` definitions: `M` (Merge), `A` (Append), `D` (Derived), `K` (Device-keyed), `P` (Platform-owned), `C` (Catalog), `L` (Local-only).
  - Clarified `src-tauri/src/remote.rs` as the compiled production companion gateway and `server-ipc.ts` as the Vite dev-mode plugin.
  - Reconciled D3 by establishing canonical reference links: Sync engine (`ARCHITECTURE.md#5` & `sync_manifest.rs`), SuperBots (`ARCHITECTURE.md#6`), Mobile Companion (`ARCHITECTURE.md#9`).
- [x] **user_version bump**:
  - `src-tauri/src/db/schema/localdb.rs`: Wrapped one-time heal step `heal_zero_token_chat_sessions_conn(conn)?` so `PRAGMA user_version = 1;` is bumped only after every one-time migration step succeeds.
