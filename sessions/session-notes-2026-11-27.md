# Session Notes: Full Pre-Launch Security Audit Remediation & Zero-Context Hardening

**Date:** 2026-11-27  
**Focus:** Phases 0–5 Security Audit Execution & Remediation (`SECURITY_FINDINGS.md`), Per-Scope HKDF Cryptography & Keyring Hardening, Gateway Auth/CSP/Capability Lockdown, Workspace Trust & Crate-Wide Path Containment, Telegram/Bot/Usage/Invite Business Logic Hardening, Dependency Remediation (`cargo-deny`), and 4-Round Independent Zero-Context Adversarial Verification  
**Scope:** `93` modified files (`+12,101 / -7,030` lines) + `5` new files across Desktop (`src-tauri/`), Frontend (`src/`), Cloudflare Relay (`superconsole-relay/`), Web Portal (`superconsole-web/`), and Docs (`docs/`, `SECURITY_FINDINGS.md`)

---

## 🎯 Key Objectives Completed

### Phase 0: Secrets Cleanup, JS/Rust Dependency Remediation & Baseline
- **Removed Hardcoded Database JWT (`P0-01`):** Replaced live Turso CentralDB RW JWTs across 8 `superconsole-web/` scripts (`migrate_mcp_catalog.cjs`, `patch_turso.js`, `patch_turso_agents_url.js`, `test_turso.js`, `scripts/list-catalogs.mjs`, `scripts/list-plugins.mjs`, `scripts/push-catalog-tables.mjs`, `scripts/seed-connectors.mjs`) with `process.env.TURSO_AUTH_TOKEN`. Created [.env.example](file:///Users/2.o/superconsole/.env.example). Historical git commits (`49` `gitleaks` findings across 81 commits) still require token rotation and git history purge (`git filter-repo`) if the repository was shared.
- **NPM Vulnerabilities (`P0-02`):** Upgraded `drizzle-orm@^0.45.4` and ran `npm audit fix` in `superconsole-web/` (**0 production vulnerabilities**) and root ([package-lock.json](file:///Users/2.o/superconsole/package-lock.json) — **0 critical/high/moderate**).
- **Rust Dependencies & `cargo-deny`:** Updated 12 patchable crates (`anyhow`, `async-executor`, `cookie`, `event-listener`, `form_urlencoded`, `rustix`, `rustls 0.23`, `rustls-webpki 0.103`, `tokio`, `url 2.5.9`, `webpki-root-certs`, `webpki-roots`), reducing `cargo audit` from `39` -> `30` upstream-pinned vulnerabilities and `17` -> `12` warnings. Set `publish = false` in [Cargo.toml](file:///Users/2.o/superconsole/src-tauri/Cargo.toml) and added [deny.toml](file:///Users/2.o/superconsole/src-tauri/deny.toml) with an OSS license allowlist and documented ignores for transitive upstream pins (`libsql 0.9.30`, `tauri 2.11.2`, `tauri-plugin-updater 2.10.1`, `rusqlite 0.32.1`, `hickory-resolver 0.24.4`).

---

### Phase 1: Cryptography, RAM-Only Cloud Endpoints & Local Encryption (`P1-01` – `P1-12`)
- **Per-Scope Key Derivation & `WORKOS_COOKIE_PASSWORD` / `account:local` Removal (`P1-01`, `P1-02`):**
  - Removed `WORKOS_COOKIE_PASSWORD` fallback, global `encrypt`/`decrypt`, and `SYNC_KEY_SEED_V1` completely from client Rust ([crypto.rs](file:///Users/2.o/superconsole/src-tauri/src/crypto.rs)) and Relay ([superconsole-relay/src/index.ts](file:///Users/2.o/superconsole/superconsole-relay/src/index.ts), [superconsole-relay/src/crypto.ts](file:///Users/2.o/superconsole/superconsole-relay/src/crypto.ts)).
  - Eliminated `account:local` and `account:local:old` from both Relay and client.
  - Unified HKDF-SHA256 (`salt = "superconsole-scoped-keys-v1"`, `info = "{scope}:{scope_id}"`) across Rust, Relay, Web ([superconsole-web/src/server/crypto.ts](file:///Users/2.o/superconsole/superconsole-web/src/server/crypto.ts)), frontend [crypto.ts](file:///Users/2.o/superconsole/src/lib/crypto.ts), and [scripts/test-crypto-vector.mjs](file:///Users/2.o/superconsole/scripts/test-crypto-vector.mjs). Missing scope keys fail closed.
  - Pre-login local secrets encrypt under a per-install 32-byte `OsRng` key (`local_env.key`, `0o600` in [db/mod.rs](file:///Users/2.o/superconsole/src-tauri/src/db/mod.rs)) using `enc:local:v1:...`, stay excluded from `sync_outbox` triggers and `backfill_outbox` ([device_sync.rs](file:///Users/2.o/superconsole/src-tauri/src/device_sync.rs)), and promote to `enc:v1:...` under `account:<uid>` during `complete_login` ([auth.rs](file:///Users/2.o/superconsole/src-tauri/src/auth.rs)).
  - Switched `mcp.rs` session token signing to per-install `0o600` `mcp.key` ([mcp.rs](file:///Users/2.o/superconsole/src-tauri/src/mcp.rs)).
- **Zero Plaintext `env_vars` / `extra_env` & Strict Login Order (`P1-07`, `P1-08`):**
  - `Db::set_env_var` and `upsert_cli_runner_config` unconditionally encrypt values at rest (even if user input starts with `enc:` or `is_secret = false`), falling back to `local_env.key` when no scope key exists ([workspaces.rs](file:///Users/2.o/superconsole/src-tauri/src/db/workspaces.rs)).
  - Added `{pre_insert_sync_id}` (`INSERT OR IGNORE INTO sync_row_ids`) on `AFTER UPDATE` triggers so promoted `env_vars` rows register a `sync_id` when promoted from `enc:local:v1:` to `enc:v1:`.
  - Fixed `upsert_cli_runner_config("account", ...)` 16-parameter SQL, fixed `resolve_cli_runner_config` (`workspaces` -> `project_org_cache`), encrypted `*_cli.extra_env` with `sync_outbox` guards, marked `telegram_token` and token/secret settings as secret, and ordered `complete_login` strictly: `load_keyring_from_map` -> `set_cloud_identity` -> `rescope_local_env_vars_to_user` -> `encrypt_legacy_env_vars` ([localdb.rs](file:///Users/2.o/superconsole/src-tauri/src/db/schema/localdb.rs)).
  - Signed-out `get_setting`, `all_settings`, and `get_account_env_pairs` strictly filter `scope_id = 'local'` and return `Err`/`None` rather than exposing ciphertext.
- **RAM-Only Cloud Endpoints, Hashed API Tokens & Permissions (`P1-03` – `P1-06`, `P1-09`, `P1-10`):**
  - Removed `OPENROUTER_API_KEY` / `BRANDFETCH_API_KEY` from [build.rs](file:///Users/2.o/superconsole/src-tauri/build.rs); gated `dotenvy` and env/compile-time DB token fallbacks behind `#[cfg(any(debug_assertions, test))]` in [cloud.rs](file:///Users/2.o/superconsole/src-tauri/src/cloud.rs).
  - Kept `CentralEndpoint` / `UsageEndpoint` RAM-only with `Zeroize`/`ZeroizeOnDrop` cleared on sign-out, removed plaintext `userdb_token` fallbacks ([userdb.rs](file:///Users/2.o/superconsole/src-tauri/src/userdb.rs)), sanitized relay/reqwest errors ([worker_client.rs](file:///Users/2.o/superconsole/src-tauri/src/worker_client.rs)), hashed `api_tokens` (`sha256:...` + constant-time verify), and enforced `0o700` `app_data_dir` and `0o600` key/DB files.

---

### Phase 2: Data Flow Privacy, Redaction, Companion Tokens & Account Deletion (`P2-01` – `P2-06`)
- **Outbound Telegram & Unified `inbox` Redaction (`P2-01`, `P2-02`):**
  - Applied `Db::redact_sensitive_patterns` to all 4 outbound Telegram `sendMessage` paths (`sanitize_telegram_text` in [remote.rs](file:///Users/2.o/superconsole/src-tauri/src/remote.rs)).
  - Routed all production `inbox` inserts/updates (`Db::add_inbox_item` -> `Db::insert_inbox_conn`, [approvals.rs](file:///Users/2.o/superconsole/src-tauri/src/db/approvals.rs), [device_sync.rs](file:///Users/2.o/superconsole/src-tauri/src/device_sync.rs) scan/pull/remote-job/`apply_remote_row`, [remote.rs](file:///Users/2.o/superconsole/src-tauri/src/remote.rs), and [sync_to_remote.rs](file:///Users/2.o/superconsole/src-tauri/src/sync_to_remote.rs)) through redaction (`title`, `output`, `payload`), while keeping raw `bot_approvals.tool_args` intact locally for approval hash binding.
  - Updated `collect_files_recursive` and `scan_workspace_file_bodies` to skip symlinks via `std::fs::symlink_metadata` and exclude `.env*`/`*.pem`/`*.key`/`*.p12`/`*.pfx`.
- **Usage Privacy Default (`P2-03`):** Set `show_usage` defaults to `0` / `false` across CentralDB ([centraldb.rs](file:///Users/2.o/superconsole/src-tauri/src/db/schema/centraldb.rs)), LocalDB, [cloud.rs](file:///Users/2.o/superconsole/src-tauri/src/cloud.rs), [Sidebar.tsx](file:///Users/2.o/superconsole/src/components/Sidebar.tsx), and Relay.
- **Companion Storage & Expiring Per-Device Tokens (`P2-04`):** Removed terminal/CLI logs from `localStorage` in [MobileShell.tsx](file:///Users/2.o/superconsole/src/components/mobile/MobileShell.tsx) (re-fetched via SSE scrollback), switched [browser-bridge.ts](file:///Users/2.o/superconsole/src/lib/browser-bridge.ts) to expiry-checked `superconsole_remote_host`, added per-device expiring/revocable tokens (`device_id`, `device_name`, `expires_at`, `revoked_at`) in DB + [DeviceManager.tsx](file:///Users/2.o/superconsole/src/components/settings/DeviceManager.tsx).
- **External CLI `.env` Decision (`P2-05`):** Documented as **accepted** that external coding CLIs run with materialized workspace `.env` and connector env vars (while built-in `chat.rs` never sees `.env`/secrets).
- **Account Deletion & Local Wipe (`P2-06`):** Added `DELETE /v1/account` in Relay + `auth::delete_account` & `wipe_all_local_data` (`_sync_loop_guard` active so UserDB on Turso is untouched) and Settings Danger Zone UI in [SettingsPage.tsx](file:///Users/2.o/superconsole/src/components/SettingsPage.tsx) + [auth-context.tsx](file:///Users/2.o/superconsole/src/lib/auth-context.tsx).

---

### Phase 3: HTTP Companion Gateway, Tauri CSP/Capabilities, Relay ACLs & PKCE (`P3-01` – `P3-09`)
- **Companion Gateway Auth, SSE Tickets, Host/CORS & Loopback (`P3-01`, `P3-02`, `P3-08`):**
  - Removed `is_open_route` and `client_ip.is_loopback()` auto-auth in [remote.rs](file:///Users/2.o/superconsole/src-tauri/src/remote.rs): every route except `GET /health` requires auth (`401`).
  - Added authenticated `POST /api/terminal/ticket` issuing single-use ~60s `SSE_TICKETS` bound to `sessionId` for [MobileTerminalView.tsx](file:///Users/2.o/superconsole/src/components/mobile/MobileTerminalView.tsx) and [server-ipc.ts](file:///Users/2.o/superconsole/src/lib/server-ipc.ts).
  - Defaulted gateway bind to `127.0.0.1` (`gateway_allow_lan = false`), enforced strict `Host` header allowlist (`403`) and restricted CORS (removed `*`), persisted desktop `'http_trigger'` token in `0o600` `gateway.key`, sanitized HTTP JSON error responses, and restricted `eval_webview` in [lib.rs](file:///Users/2.o/superconsole/src-tauri/src/lib.rs) to `"browser-*"` history back/forward only.
- **Tauri CSP, Capabilities, Opener & Release Read-Only Studio (`P3-03`, `P3-04`, `P3-07`):**
  - Extracted inline theme script from [index.html](file:///Users/2.o/superconsole/index.html) into [public/init-theme.js](file:///Users/2.o/superconsole/public/init-theme.js), enforced minimal strict CSP in [tauri.conf.json](file:///Users/2.o/superconsole/src-tauri/tauri.conf.json) (`default-src 'self'`, `img-src 'self' data: blob:` with no generic `https:`), and scoped [default.json](file:///Users/2.o/superconsole/src-tauri/capabilities/default.json) to `"webviews": ["main", "ws_*"]` (**zero IPC for `browser-*`**).
  - Replaced `opener:default` with `opener:allow-open-url` (`https://*`) and workspace/worktree-scoped `reveal_item_in_workspace` ([Sidebar.tsx](file:///Users/2.o/superconsole/src/components/Sidebar.tsx), [StatusFooter.tsx](file:///Users/2.o/superconsole/src/components/StatusFooter.tsx), [api.ts](file:///Users/2.o/superconsole/src/lib/api.ts)).
  - Enforced `SQLITE_OPEN_READ_ONLY` + `PRAGMA query_only = ON` in release LocalDB Studio and gated `debug_*` / DB mutation commands behind `#[cfg(debug_assertions)]` ([localdb.rs](file:///Users/2.o/superconsole/src-tauri/src/localdb.rs), [sync_from_centraldb.rs](file:///Users/2.o/superconsole/src-tauri/src/sync_from_centraldb.rs)).
- **WorkOS OAuth S256 PKCE (`P3-05`) & Relay Hardening (`P3-06`):**
  - Implemented RFC 7636 S256 PKCE end-to-end across [auth.rs](file:///Users/2.o/superconsole/src-tauri/src/auth.rs), [worker_client.rs](file:///Users/2.o/superconsole/src-tauri/src/worker_client.rs), and Relay.
  - Removed unauthenticated `POST /v1/session/recover` completely, enforced `authorizeScopeAccess` ACLs across `/v1/llm-keys`, `/v1/connectors`, `/v1/org/members`, `/v1/org`, and `/v1/project`, restricted Relay CORS, configured Cloudflare `RATE_LIMITER` / `AUTH_RATE_LIMITER` bindings in [wrangler.toml](file:///Users/2.o/superconsole/superconsole-relay/wrangler.toml), and added [superconsole-relay/test/security.test.ts](file:///Users/2.o/superconsole/superconsole-relay/test/security.test.ts).
- **Apple Signing (`P3-09`):** Documented desktop artifacts as internal-only until Developer ID signing and notarization are configured.

---

### Phase 4 & Phase 5: Workspace Trust, Path Safety, Bot/Usage/Invite Logic & Prompt Injection Defense
- **Workspace Trust & Script/MCP Gating (`P4-01`, `P4-03`, `P4-05`, `P5-05`):**
  - Added local-only `workspaces.trusted` + `workspaces.trusted_hashes` (`SyncMode::L`), hashing `.superconsole/hooks/*`, `script_setup`, `script_run`, and `script_teardown` in [hooks.rs](file:///Users/2.o/superconsole/src-tauri/src/hooks.rs) and removing `chmod 0755`.
  - Gated Antigravity MCP config strictly to trusted workspaces and removed `"trust": true`; added `sync_project_mcp_trust` neutralizing `.mcp.json`, `.factory/mcp.json`, `.gemini/settings.json`, `.cursor/mcp.json`, and `.claude/settings.local.json` across `write_mcp_config_with_trust`, `lib::start_session` (including contained worktrees), and [scheduler.rs](file:///Users/2.o/superconsole/src-tauri/src/scheduler.rs) CLI runs.
  - Invalidated `workspaces.trusted` on cloud/sync script changes, made `openScriptTab` fail closed in [workspace-context.tsx](file:///Users/2.o/superconsole/src/lib/workspace-context.tsx), forced remote/altered synced `jobs` to `enabled = 0` with inbox approval & ignored spoofed `device_id` claims, validated `.env` keys/values in [files.rs](file:///Users/2.o/superconsole/src-tauri/src/files.rs) (logging `sync_conflicts` on `\n`/`\r`/`\0`), and added non-mutating plugin install preview modals ([plugins.rs](file:///Users/2.o/superconsole/src-tauri/src/plugins.rs), [CustomizePage.tsx](file:///Users/2.o/superconsole/src/components/CustomizePage.tsx)).
- **Crate-Wide Path Containment & Symlink Defense (`P4-02`, `P5-02`):**
  - Added unified `files::safe_join`, `files::validate_slug`, and `worktree::resolve_contained_worktree` across all filesystem handlers ([agents.rs](file:///Users/2.o/superconsole/src-tauri/src/agents.rs), [wiki.rs](file:///Users/2.o/superconsole/src-tauri/src/wiki.rs), [context.rs](file:///Users/2.o/superconsole/src-tauri/src/context.rs), [memory.rs](file:///Users/2.o/superconsole/src-tauri/src/memory.rs), [rules.rs](file:///Users/2.o/superconsole/src-tauri/src/rules.rs), [commands.rs](file:///Users/2.o/superconsole/src-tauri/src/commands.rs), [skills.rs](file:///Users/2.o/superconsole/src-tauri/src/skills.rs), [session_logs.rs](file:///Users/2.o/superconsole/src-tauri/src/session_logs.rs), [git.rs](file:///Users/2.o/superconsole/src-tauri/src/git.rs), [tasks.rs](file:///Users/2.o/superconsole/src-tauri/src/tasks.rs), [worktree.rs](file:///Users/2.o/superconsole/src-tauri/src/worktree.rs), [chat.rs](file:///Users/2.o/superconsole/src-tauri/src/chat.rs), [pty.rs](file:///Users/2.o/superconsole/src-tauri/src/pty.rs), [usage.rs](file:///Users/2.o/superconsole/src-tauri/src/usage.rs), [cli_sessions.rs](file:///Users/2.o/superconsole/src-tauri/src/cli_sessions.rs), [bots.rs](file:///Users/2.o/superconsole/src-tauri/src/db/bots.rs)).
  - Eliminated all non-literal production `.join(` calls outside `files.rs` (enforced by static test `files::tests::test_no_non_literal_filesystem_join_outside_files_rs`); enforced symlink skipping in `copy_dir_all` and `-c core.symlinks=false` + `strip_symlinks_recursive` on repo clones; blocked `.`/`"./."`/`""` branch names and uncanonicalized `..` fallbacks in `worktree.rs` & `tasks.rs`.
- **Telegram Fail-Closed, Bot Execution Guards & Prompt Injection (`P4-06`, `P5-01`):**
  - Removed Telegram TOFU `chat_id` binding and workspace-1 DM fallback; rejected empty allowlists on messages/callbacks; bound `bot_approvals.tool_args_sha256` with single-use `executed` transitions; passed `agent_name` in scheduled `"agent"` jobs; held `BotRunGuard` (`acquire_bot_run_with_budget`) across the full `chat_send` turn.
  - Wrapped untrusted connector/web/wiki/context outputs with `frame_untrusted_data` in [mcp.rs](file:///Users/2.o/superconsole/src-tauri/src/mcp.rs), stripped caller auth/API-key headers in favor of profile headers in [connectors.rs](file:///Users/2.o/superconsole/src-tauri/src/connectors.rs), and blocked `approval_mode == "never"` for `update_soul`/`shell*`.
- **Cloud Telemetry, OAuth Cancel Nonce, Role Separation & Invites (`P4-07`, `P4-08`, `P5-03` – `P5-07`):**
  - Stopped delivering `TURSO_USAGE_AUTH_TOKEN` from Relay by default; added authenticated `POST /v1/usage` with server-side cost recomputation (`recomputeUsageCostUsd`), monotonicity, and sanity caps; gated client direct usage pipeline off behind `DIRECT_USAGE_PIPELINE_ENABLED = false` and updated [RAM_SECRETS_ARCHITECTURE.md](file:///Users/2.o/superconsole/docs/RAM_SECRETS_ARCHITECTURE.md).
  - Added loopback `Host` check and random cancel nonce on port `4666` OAuth callbacks; added LAN plaintext HTTP warning + Tailscale recommendation in `DeviceManager.tsx`; enforced `owner`/`admin` role checks and `local_path_hint` ACLs in Relay; enforced `emailVerified === true`, 7-day expiring revocable opt-in org invites in [superconsole-web](file:///Users/2.o/superconsole/superconsole-web/src/server/team.ts) ([team.tsx](file:///Users/2.o/superconsole/superconsole-web/src/routes/team.tsx), [index.tsx](file:///Users/2.o/superconsole/superconsole-web/src/routes/index.tsx), [schema.ts](file:///Users/2.o/superconsole/superconsole-web/src/db/schema.ts), [data.ts](file:///Users/2.o/superconsole/superconsole-web/src/server/data.ts), [auth.ts](file:///Users/2.o/superconsole/superconsole-web/src/server/auth.ts)); set plugin catalog submissions to `moderation_status = 'pending'`.

---

## 🔍 Iterative Zero-Context Adversarial Audit Convergence

1. **Round 1 Auditor:** Identified gaps across `account:local`, `env_vars` plaintext fallbacks, symlink file scans & direct `inbox` inserts, Antigravity/project MCP configs, non-literal `.join(` calls, worktree removal bounds, and Telegram TOFU/DM/agent-job/`chat_send` guards — all fixed.
2. **Round 2 Auditor:** Identified `account_cli` 16-param SQL bug, broken `resolve_cli_runner_config` lookup, plaintext `extra_env`, `enc:` prefix spoofing in `set_env_var`, signed-out `get_setting`/`get_account_env_pairs` shadowing, unredacted `apply_remote_row` `inbox` pulls, worktree/scheduler MCP neutralization gaps, `git_worktree_create(".")` / uncanonicalized `git_worktree_remove` / `worktree_path` containment, and stale `url 2.5.8` ignore in `deny.toml` — all fixed (`url` updated to `2.5.9`).
3. **Round 3 Auditor:** Identified missing `*_cli` filters in `backfill_outbox` + login promotion in `localdb.rs`, `tasks::delegate_task` handling `target_branch = "."`, and Linux-only `glib` warning in `deny.toml` — all fixed.
4. **Round 4 Auditor:** Re-audited all 6 security areas plus `deny.toml` from zero context and confirmed **zero exploitable bypasses remain**.

---

## ✅ Final Verification & Open Gates

- **Rust Unit Tests:** `cd src-tauri && cargo test --lib` -> **206 passed, 0 failed, 1 ignored** (`test_hrana_transport_real_turso_integration`)
- **Release Compile:** `cd src-tauri && cargo check --release` -> **passed**
- **Advisory & License Gate:** `cd src-tauri && cargo deny check advisories licenses` -> **advisories ok, licenses ok** (`0` warnings)
- **Relay Tests:** `cd superconsole-relay && node --test test/crypto.test.ts test/security.test.ts` -> **8 passed, 0 failed**
- **Frontend Build & Crypto Vector Check:** `npm run build` (`tsc && vite build`) and `node --experimental-strip-types scripts/test-crypto-vector.mjs` passed cleanly prior to the final Rust-only fixes.
- **Full Findings Tracker:** [SECURITY_FINDINGS.md](file:///Users/2.o/superconsole/SECURITY_FINDINGS.md) & [SECURITY_AUDIT.md](file:///Users/2.o/superconsole/SECURITY_AUDIT.md).
- **Remaining Pre-Launch / Release Gates:**
  1. Rotate leaked Turso RW token and purge git history (`P0-01`).
  2. Configure Apple Developer ID signing and notarization (`P3-09`) before public macOS downloads.
  3. Implement server-side organization plan quotas (`P4-08`) before launching paid tiers.
