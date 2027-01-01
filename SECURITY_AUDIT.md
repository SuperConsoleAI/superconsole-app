# SECURITY_AUDIT.md — SuperConsole pre-launch security audit

Plan for Claude Code. Based on the 5 checks in "5 Security Checks Before You Launch" (Gitleaks, Bearer, ECC Production Audit, Trail of Bits, ECC Security Review), adapted from web-app checks to a Tauri 2 / Rust desktop app with a companion gateway, sync engine and three cloud DBs.

Read first: `PROJECT.md`, `ARCHITECTURE.md`, `RAM_SECRETS_ARCHITECTURE.md`, `SYNC.md`, `src-tauri/src/db/schema/localdb.rs`.

## Rules for Claude Code

1. Run phases in order (0 → 5). One phase per session if context gets large.
2. Log every finding in `SECURITY_FINDINGS.md`:
   `ID | Severity (Critical/High/Med/Low) | Phase | file:line | What | How an attacker exploits it | Fix | Status (fixed / needs-decision / false-positive)`
3. **Fix directly:** mechanical issues (logging leaks, file permissions, missing checks, input validation, CSP, path checks).
   **Do not change without Kumar's decision:** crypto key sources, UsageDB token model, sync trust model, auth flow. Write these up as `needs-decision` with 2 options.
4. "Suspects" below come from the docs. Verify each in code — do not assume it is a bug, do not assume it is fine. Docs contradict each other in places; the code is the truth. List doc errors at the end of the findings file.
5. Add a `cargo test` regression test for every Critical/High fix.
6. End each phase with a table: check → pass/fail → what changed.

---

## Phase 0 — Tooling baseline

- [ ] `gitleaks detect --source . --log-opts="--all"` (full git history, all repos: app, `superconsole-relay/`, `superconsole-web/`)
- [ ] `cargo audit` and `cargo deny check advisories licenses` in `src-tauri/`
- [ ] `npm audit --omit=dev` in root and `superconsole-web/`
- [ ] Build release: `cargo tauri build`, keep the `.app` for Phase 1 and 3 binary checks

---

## Phase 1 — Secret leak prevention (Gitleaks)

Goal: zero secrets in binary, bundle, repo history, logs, or plaintext on disk.

**Build-time embedding**

- [ ] `build.rs`: list every `cargo:rustc-env`. Only public values allowed (e.g. `TURSO_USAGE_DATABASE_URL`). Confirm `TURSO_AUTH_TOKEN`, `TURSO_USAGE_AUTH_TOKEN`, `WORKOS_API_KEY`, `WORKOS_COOKIE_PASSWORD` are NOT embedded (SECRETS_WORKER_PLAN migration complete?).
- [ ] Grep `env!(`, `option_env!(`, `include_str!`, `include_bytes!` across `src-tauri/`.
- [ ] Is `dotenvy` loading the root `.env` in release builds? Must be dev-only.
- [ ] Frontend: grep `import.meta.env` / `VITE_`; scan `dist/` bundle for `eyJ`, `sk-`, `ghp_`, `libsql://`, `WORKOS`.

**Global-key suspect (likely Critical)**

- [ ] Docs say HKDF derives AES keys from `WORKOS_COOKIE_PASSWORD`, same on every device. If any client holds it, every user shares one root key → anyone can decrypt anyone's `env_vars`, `userdb.token_encrypted`, connector creds, sync ciphertext. Confirm every encrypt/decrypt path now uses per-user `scope_keys` from the relay. List any remaining path that touches the cookie password client-side.

**Plaintext at rest in `superconsole.db`**

- [ ] `api_tokens.token` is plaintext → store a hash (SHA-256) and compare hashes in constant time.
- [ ] `cloud_identity.payload`: confirm profile only, no access/refresh tokens.
- [ ] `localdb.rs` step 10 encrypts legacy `env_vars` during provisioning. If the keyring isn't loaded yet at that point, `encrypt_env_var` fails silently and plaintext stays. Check order; add a test.
- [ ] Any decrypt failure must error, never fall back to returning ciphertext or plaintext.
- [ ] `*_llm_keys.credentials_encrypted`, `*_connectors.credentials_encrypted`, `userdb.token_encrypted`: confirm always ciphertext.

**Logs and errors**

- [ ] Grep `eprintln!`, `println!`, `dbg!`, `console.log`, `tracing::` for tokens, headers, env maps, `Bearer`, connection URLs (including `?authToken=`), request bodies.
- [ ] Hrana/reqwest error strings returned to UI: do they include URLs or tokens?

**Release verification** (from RAM_SECRETS_ARCHITECTURE.md §4)

- [ ] `strings -a SuperConsole.app/Contents/MacOS/* | grep -E "eyJhbGci|eyJ[a-zA-Z0-9_-]{30,}|sk-|ghp_"` → must return nothing.
- [ ] Relay + web: secrets only via `wrangler secret`, nothing in `wrangler.toml`.
- [ ] `.env` gitignored, `.env.example` with placeholders. Anything gitleaks finds in history → rotate.

---

## Phase 2 — Personal data flow audit (Bearer)

Goal: a map of what leaves the device, where it goes, and why.

Produce a table: `Data | Stored where | Leaves device to | Encrypted? | Needed?`

Destinations to cover: CentralDB (via relay), UsageDB (direct), UserDB (sync), LLM providers, Telegram, connectors/Composio, Tavily, WorkOS, updater endpoint, any analytics/crash reporting.

- [ ] **UsageDB:** exactly which fields are pushed (`by_member`, `by_project`, project names, paths, emails, user_id?). Is public profile/leaderboard data opt-in? Check `show_usage` defaults to 1 — is that public by default?
- [ ] **Sync (UserDB):** confirm Mode-L tables (`chat_messages`, `chat_threads`, `chat_sessions`, `session_history`, `memory_vectors`, `model_pricing_cache`, `userdb`) have no triggers and never hit `sync_outbox`. Confirm `env_vars` only leaves as ciphertext. Check `file_bodies` redaction coverage.
- [ ] **Telegram + inbox:** job/terminal output forwarded to Telegram must pass `redact_sensitive_patterns` first. Terminal output often contains secrets.
- [ ] **`session_history.last_output`:** stores terminal output — confirm it never syncs or leaves the device.
- [ ] **LLM context:** system prompt includes context files, memory, connected services. Confirm `.env` values and connector secrets never end up in a prompt. Can an agent read `.env` via file tools and send it to a provider?
- [ ] **Frontend storage:** localStorage holds only UI prefs (theme, org) — no tokens or PII.
- [ ] **File permissions:** `superconsole.db` and app data dir `0600`/`0700`.
- [ ] **Deletion:** account deletion removes CentralDB rows, UsageDB rows, local DB, RAM state. Note: `delete_session_permanently` keeps `usage_events` by design — document it.

---

## Phase 3 — Pre-release production audit (ECC Production Audit, Tauri version)

**Tauri config**

- [ ] `tauri.conf.json`: CSP set (not null), no `unsafe-eval`, `connect-src` restricted, `withGlobalTauri: false`, devtools off in release.
- [ ] `capabilities/default.json`: least privilege, scoped per window. The Browser tab webview loads remote URLs — it must get **zero** IPC capabilities. No `remote` URL entries granting IPC.
- [ ] `tauri-plugin-opener` scope: block `file://` and arbitrary schemes.
- [ ] Consider Tauri's isolation pattern for IPC.

**Release hygiene**

- [ ] Updater: `pubkey` set, HTTPS endpoint, signed artifacts, signing key not in repo.
- [ ] macOS: code signed, notarized, hardened runtime; entitlements minimal (no `disable-library-validation`, no `allow-unsigned-executable-memory` unless proven needed).
- [ ] `server-ipc.ts` is dev-only — confirm not in `dist/`.
- [ ] List every `#[tauri::command]`. Flag dev/test commands (seed, reset, raw SQL, debug) reachable in release.

**Companion gateway (`remote.rs`, port 4665)** — docs disagree on default bind

- [ ] Actual default bind is `127.0.0.1`; LAN only via opt-in.
- [ ] Token compare really constant-time; token ≥ 32 random bytes.
- [ ] Rate limits exist in code (120 req/min, 5 failed auths/min).
- [ ] **Browser attack:** any website the user visits can request `localhost:4665`. Check CORS (no `*`), validate `Host` header (DNS rebinding), require token on every route including SSE.
- [ ] SSE uses `EventSource`, which can't send headers → is the token in the query string? If so it lands in logs/history; use a short-lived stream ticket instead.
- [ ] Errors over the gateway: no paths, SQL, or tokens.

**WorkOS loopback (port 4666)**

- [ ] `state` parameter checked, PKCE used, listener closes after login.

**Relay worker**

- [ ] Rate limiting, CORS restricted, auth on every route.

---

## Phase 4 — Deep audit of critical paths (Trail of Bits)

This app has: custom device sessions via a relay worker, WorkOS auth, a LAN gateway exposing a shell, multi-device sync, autonomous bots with tool access, a plugin marketplace, and AES-GCM secret storage. In a Tauri app, **any XSS in the webview = full RCE** via `invoke`.

**A. Webview / IPC trust boundary**

- [ ] Grep `dangerouslySetInnerHTML`, `innerHTML`, `rehype-raw`. Check rendering of LLM output, inbox, markdown preview, plugin/catalog descriptions, agent names, file names.
- [ ] Any untrusted string reaching a command arg that runs a shell.

**B. Path safety**

- [ ] `files.rs::resolve`: rejects `..`, absolute paths, Windows `\`, and symlink escapes (canonicalize then check prefix).
- [ ] Grep `std::fs` / `tokio::fs` outside `files.rs` — every workspace write must go through `resolve`.
- [ ] **Sync suspect:** incoming `file_bodies.rel_path` from a remote device — can `../../.zshrc` or an absolute path escape the workspace or managed root? Same for plugin install (GitHub Trees API paths) and repo import.

**C. Remote data is untrusted** (another device or a compromised UserDB)

- [ ] `apply_remote_row`: `table_name` and column names come from `sync_changes`. Validate against the `SYNC_MANIFEST` allowlist before building SQL. Never `format!()` remote names into SQL.
- [ ] **Jobs suspect:** `jobs` syncs (Mode M) with `command` + `schedule`. A remote device could create a cron job that runs shell on this machine. Confirm the scheduler only runs jobs where `device_id = current device` and decide whether remote-created jobs need local approval.
- [ ] **Hooks suspect:** synced hooks are written non-executable, but if `hooks.rs` runs them as `sh file.sh` the exec bit doesn't matter. Check how hooks are invoked.
- [ ] Remote `env_vars` written into `.env`: values with newlines can inject extra keys. Escape/reject.
- [ ] Remote edits to `SOUL.md` / `agent.md` / `.mcp.json`: treated as untrusted?

**D. Code execution on workspace open**

- [ ] Hooks in an imported/cloned repo run automatically on `session-start`. Add a per-workspace trust prompt (like VS Code Workspace Trust) before running hooks or project MCP servers.
- [ ] Plugin install patches `.mcp.json` and copies hooks → show what will run before install.

**E. Bot approval gate**

- [ ] List gated vs ungated tools per `approval_mode`. Could prompt injection (web search result, file content, connector output) trigger an ungated destructive action?
- [ ] Allowlist matching: does `git status; rm -rf ~` pass a `git status` allowlist? Check shell metacharacters.
- [ ] Resolution is atomic (`UPDATE … WHERE status='pending'`), approval IDs unguessable, expiry enforced, executed `tool_args` identical to what was approved (no TOCTOU).
- [ ] Telegram callbacks: verify sender chat/user ID against an allowlist.
- [ ] Budget check: concurrent runs can't both pass the cap.

**F. Crypto**

- [ ] AES-GCM nonce: random 96-bit per encryption, never reused. AAD = `scope|scope_id|key` actually enforced on decrypt.
- [ ] Keys zeroized on sign-out; `clear_usage_endpoint` called on sign-out.

**G. UsageDB Path C token (likely needs-decision)**

- [ ] RAM-only storage protects against disk forensics, not against the user — it's their machine; a debugger reads the token. With a full-access token, any user can rewrite or delete every user's usage rows and leaderboard data. Check: token scope, expiry, per-user limits. Options: short-lived scoped token per session, or treat UsageDB as untrusted and validate public stats server-side.

**H. Relay / session recovery**

- [ ] `/v1/session/recover`: what proves the device? `device_id` is a hash of the machine ID — not a secret. Recovery must require a secret.
- [ ] Relay endpoints: is `org_id` / `project_id` from the client trusted without a membership check (IDOR)?
- [ ] `accept_pending_invitations`: matches on a verified email only.
- [ ] Subscription quotas enforced server-side, not just in the UI.

**I. SQL injection**

- [ ] Grep `format!(` near SQL in `src-tauri/`. LocalDB Studio raw SQL is fine locally but must not be reachable from the gateway.

For every issue: what it is, file:line, how it's exploited, exact fix.

---

## Phase 5 — Attacker's view (ECC Security Review)

Walk through each attacker. Data theft and code execution first, abuse and logic flaws second.

| Attacker | Try |
| --- | --- |
| Malicious repo opened as workspace | hooks, `.mcp.json`, `agent.md` prompt injection, `.env` tricks |
| Prompt injection (web, files, connector output) | make a bot run shell, exfiltrate `.env`, edit `SOUL.md`, bypass approvals |
| Website in the user's browser | hit `localhost:4665` / `4666`, DNS rebinding, CSRF |
| Same Wi-Fi (LAN mode on) | sniff token (plaintext HTTP), brute-force, `/api/terminal/input` |
| Compromised UserDB / other device | push jobs, hooks, file paths, env vars, malformed sync rows |
| Malicious plugin / catalog entry | who can `submit_plugin_to_cloud`? Is there moderation? |
| Curious user vs your cloud | extract RAM tokens, call relay directly, forge usage/leaderboard, bypass quotas, access other orgs |
| Malware / other local user | read `superconsole.db`, gateway token, app data |
| Update channel | unsigned or hijacked update |

**Business logic:** bot budget evasion, approval replay, leaderboard fraud, invite abuse, org role escalation through the relay.

Re-run Phase 5 after any major feature (new attack surface).

---

## Kick-off prompt for Claude Code

> Read SECURITY_AUDIT.md and the docs it lists. Run Phase 0, then Phase 1. Log every finding in SECURITY_FINDINGS.md using the format in "Rules". Fix mechanical is sues directly; mark architectural ones needs-decision with two options. End with the phase summary table. Stop after Phase 1 and wait.

Then repeat with "Phase 2", "Phase 3", etc.

**Note:** AI audits catch common mistakes, not everything. Before charging money or handling real user data at scale, get a human security review — especially for Phases 4C, 4G and 4H.
