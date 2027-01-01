# CONTEXT.md

Patterns, constraints, and gotchas specific to this codebase.

## Run / build / ship

- Dev: `npm run tauri dev` (vite on :1420 + Rust debug build, hot reload)
- Typecheck + frontend build: `npm run build` (tsc && vite build)
- Backend check: `cd src-tauri && cargo check`
- Backend tests: `cd src-tauri && cargo test`
- Debug binary: `cargo tauri build --debug --no-bundle`
- Ship: `cargo tauri build` → `.app` + `.dmg` in `src-tauri/target/release/bundle/`
- Regenerate icons: `cargo tauri icon app-icon.png`

## Tauri patterns used

- All IPC via `#[tauri::command]` fns registered in `lib.rs::run()`; frontend calls them through the typed wrappers in `src/lib/api.ts` (never call `invoke` directly elsewhere).
- Command args: Rust snake_case params are called with camelCase keys from JS (`session_id` → `sessionId`).
- Shared state: `app.manage(Db)`, `app.manage(SessionManager)`; access with `State<T>` in commands or `app.state::<T>()` in spawned tasks.
- Events: backend → frontend only (`pty-output`, `pty-exit`, `session-usage`, `inbox-new`, `chat-token`/`chat-done`/`chat-error`, `remote-close-tab`). Frontend listens with `listen()` and filters by `session_id`/`request_id`/`workspace_id` in the payload.
- Long-running work: `tauri::async_runtime::spawn` (tokio) for loops, `spawn_blocking` for process exec (e.g., synchronous shell commands like `git status` or `git commit` to prevent UI freezing); the HTTP server runs on a plain `std::thread` (tiny_http is blocking).
- New plugin = three places: Cargo.toml + `.plugin(...)` in lib.rs + permission in `capabilities/default.json` (+ npm guest package).

## Mobile companion & true PTY streaming patterns

*(Canonical reference: [ARCHITECTURE.md](ARCHITECTURE.md#9-security-architecture--threat-model))*

- **Persistent PTY Manager**: In development (`npm run tauri dev`), `src/lib/server-ipc.ts` runs as a Vite plugin for fast TypeScript HMR. In shipped production desktop builds (`<30MB`), `src-tauri/src/pty.rs` (`SessionManager`) and `src-tauri/src/remote.rs` (port 4665, binding `127.0.0.1` by default with opt-in LAN access, strict `Host` allowlist, restricted CORS, rate limiting, expiring per-device tokens, and constant-time SHA-256 token verification) natively manage PTY processes, output ring-buffers, and SSE streaming directly without Node.js. All routes except `GET /health` require authentication.
- **SSE Terminal Output**: Clients exchange a bearer token at `POST /api/terminal/ticket` for a single-use ~60s ticket bound to `sessionId`, then connect to `/api/terminal/stream?sessionId=...&ticket=...`. Terminal scrollback is re-fetched from SSE rather than cached in `localStorage`.
- **Accessory Keyboard & Stdin Injection**: Mobile accessory keys (`Ctrl+C`, `Tab`, `Esc`, `↑`, `↓`, `|`, `/`, `-`, `~`) and touch keyboard input dispatch POST requests to `/api/terminal/input`, writing directly to the child PTY's `stdin`.
- **Inline SIGINT Stop**: In `MobileMessageInput.tsx`, active agent executions transform the action button into an instant stop button (`Square`). Clicking it sends `\x03` (`^C`) directly to the active PTY stdin, interrupting runaway commands while preserving the terminal tab and scrollback.
- **Cross-Device Tab Synchronization**: Closing a session on mobile dispatches `api.closeRemoteTab` (`/api/remote/close-tab` or `invoke("close_remote_tab")`). The desktop router receives `remote-close-tab` and terminates the matching desktop tab in real time.

## Multi-tier CLI runners & pre-run configuration

- **Pre-Run Model & Reasoning Configuration**:
  - `cli_sessions.rs` provides bidirectional native config synchronization for major agent CLIs:
    - **Claude**: reads/writes `~/.claude/settings.json` (`model`, `effortLevel`).
    - **Codex**: reads `~/.codex/models_cache.json` for dynamic reasoning levels; reads/writes `~/.codex/config.toml` (`model_reasoning_effort`).
    - **Factory Droid**: reads/writes `~/.factory/settings.json` (`model`, `defaultModel`, `effort`).
    - **Antigravity**: reads/writes `~/.gemini/antigravity-cli/settings.json`.
  - Transparent chips in `StatusFooter.tsx` and dropdowns in `CliModelPicker.tsx` allow developers to adjust model and reasoning effort (`Low`, `Medium`, `High`, `Extra High`, `Max`, `Ultra`, `off`) prior to launching an agent. Changes write immediately to native configs on disk.
- **Cascading Hierarchy**:
  - CLI runner parameters resolve: `Project Config (project_cli)` → `Org Config (org_cli)` → `Account Config (account_cli)` → `Bundled Defaults`.
  - Configurable in **Settings → CLI Agents** (`CliAgentsSection.tsx`).

## Frontend patterns

- TanStack Router with `createMemoryHistory` (desktop app, no URL bar). Routes are markers; heavy components live in the root `Shell` so terminals survive navigation.
- UI state that must survive route changes goes in `WorkspaceProvider`; ephemeral per-view state stays local.
- Search params are the API for panels: `?file=rel/path.md` opens the editor, `?files=true` opens the file tree, `?tab=account|org|project&section=Skills|Connectors|Commands|Context` deep-links into settings.
- Theme: `ThemeProvider` toggles `.dark` on `<html>`, persisted to localStorage (`superconsole-theme`); active org persisted as `superconsole-org`.
- Context Injection: Tab changes and Customize routes dispatch dynamic `titleSuffix` values up to the Router, which updates the TopBar to display the current file or plugin context seamlessly.
- Tailwind v4 CSS-first: all design tokens in `src/index.css` under `:root` / `.dark` / `@theme inline`. No tailwind.config file.

## Gotchas / workarounds

- **Provider Icon Matching**: NEVER test `.includes("pi")` on raw provider or model strings. `"anthropic".includes("pi")` evaluates to `true` because the letters `p-i` appear in `anthropic`. Always use strict comparison or delimiter matching (`m === "pi" || m === "oh-my-pi" || m.startsWith("pi-") || m.startsWith("pi/") || m.endsWith("/pi")`).
- **Live Reasoning Capability Priority**: Always give live OpenRouter and `model_pricing_cache` reasoning capabilities (`effort` JSON array) authoritative priority over static model name heuristics. Never unconditionally suppress models like Claude Haiku 5.5 when `supported_efforts` is populated.
- **Multi-Window Debouncing**: Spawning windows per organization on macOS requires deterministic window labels (`org-<id>`) and creation debouncing in `router.tsx` to prevent cascading window creation loops, focus collisions, and machine lockups.
- **Offline Key Cache Fallback**: When Turso cloud queries fail or offline mode is active, `llm.rs::list_llm_keys` falls back to `db.get_cached_llm_keys` to ensure local API keys remain functional.
- `@theme inline { --font-sans: var(--font-sans) }` is circular and silently breaks fonts. Fonts are declared in a separate plain `@theme` block. Don't merge them.
- cron crate needs a seconds field; `scheduler::next_run` prepends `"0 "` to standard 5-field cron. Job times are computed in Local tz, stored as UTC strings, compared against `datetime('now')`.
- xterm terminals must `fit()` after becoming visible (`display:none` → visible gives 0 dims); handled in TerminalView's `visible` effect via `requestAnimationFrame`.
- TerminalView uses the WebGL renderer + a bundled JetBrains Mono Nerd Font (`src/assets/fonts/`, `@font-face` in `index.css`). Wait for `document.fonts.ready` before the first `fit()`/`start_session`, and call `term.clearTextureAtlas()` after each resize-`fit()` to avoid stale glyph artifacts.
- macOS traffic lights: `titleBarStyle: "Overlay"` + `hiddenTitle: true` in tauri.conf.json; TopBar has `pl-[78px]` and `data-tauri-drag-region`. Don't put interactive elements in the first 78px.
  - **Multi-Device Synchronization & Scoped Env Vars**:
  - `env_vars` table completely replaces the legacy `settings` table across `account`, `org`, and `project` scopes. All rows are AES-256-GCM encrypted at rest (pre-login/unkeyed rows encrypt under `0600` `local_env.key` as `enc:local:v1:...` and stay out of `sync_outbox` until promoted to `enc:v1:...` on login).
  - Project `.env` dual-sync: reading or writing `.env` files synchronizes with `env_vars` (`scope = 'project'`); remote row replication in `device_sync.rs::apply_remote_row` validates keys (`^[A-Za-z_][A-Za-z0-9_]*$`) and rejects `\n`/`\r`/`\0` values (logging `sync_conflicts`) before mutating local `.env`.
  - Autoincrement table sync: tables without natural ULIDs (like `env_vars`) match on unique composite keys (`scope, scope_id, key`) during remote sync, preserving local row IDs.
  - Hybrid Logical Clocks (`hlc_now()`) resolve distributed update conflicts via Last-Write-Wins (LWW).
  - Outbox coalescing merges rapid bursts of row updates within the 120s debounce window, collapsing transient insert+delete cycles to no-ops.
  - Batch size limit: Turso Hrana transactions are strictly chunked to <=200 statements per round-trip.
  - Sync write cap: 200,000 Turso writes/day safety throttle prevents infinite replication loops.
- SQLite `SELECT` statements must match their struct mapping lengths exactly; missing columns cause silent `iter.filter_map(|r| r.ok())` failure drops.
- Settings changes for HTTP server / Telegram token require app restart.

## Environment / credentials

- Per-workspace `.env` is parsed by `pty::parse_env_file` and injected into external coding CLI PTY sessions and headless CLI runs (built-in Chat never sees `.env` values or connector secrets). Never logged.
- App data: SQLite at `~/Library/Application Support/com.superconsole.app/superconsole.db` (`0600` file inside `0700` dir, 60+ canonical tables), alongside `0600` key files (`session.key`, `local_env.key`, `mcp.key`, `gateway.key`).
- Release binaries embed zero cloud secrets (`dotenvy` and env/build secret fallbacks in `cloud.rs` are gated to `#[cfg(any(debug_assertions, test))]`). Dev-only local overrides can live in a gitignored root `.env` (`WORKOS_CLIENT_ID`, `WORKOS_REDIRECT_URI`, `SUPERCONSOLE_RELAY_URL`, and server-side Relay/Web vars). `WORKOS_COOKIE_PASSWORD` is server-side only (Cloudflare Relay / Web Portal) and never exists on the desktop client.
- **Zero OS Keychain Dependency**: The macOS keychain has been 100% eliminated (`keyring` crate removed). WorkOS S256 PKCE auth persists non-secret user/org metadata in SQLite `cloud_identity` and device session credentials in `0600` `session.key`. Cloudflare Relay issues per-scope AES-256-GCM keys (`account:*`, `org:*`, `project:*` via HKDF `info="{scope}:{scope_id}"`) strictly into RAM (`KEYRING`), plus read-only Central endpoint credentials into RAM (`ZeroizeOnDrop`). Usage telemetry flushes via `POST /v1/usage` to Relay (`DIRECT_USAGE_PIPELINE_ENABLED = false`).
- **Turso libSQL Pure Remote Client**: `libsql = { version = "0.9", default-features = false, features = ["remote", "tls"] }`. Disabling local C FFI SQLite features prevents fatal `SQLITE_MISUSE = 21` threading conflicts when running alongside `rusqlite bundled`. Queries run asynchronously over Hrana protocol.
- **Native Vector Memory (RAG)**: `vector_memory.rs` manages the `memory_vectors` table in `superconsole.db`. Vectors are serialized as float byte BLOBs (`F32_BLOB(3)`). Pure-Rust cosine similarity search achieves sub-millisecond query execution.
- **5-Tier Usage Rollups & Delta Calculations**: `usage.rs` performs atomic rollups across 5 tiers (`project_usage`, `org_usage`, `user_usage`, `account_usage`, `agent_usage`). Resumed sessions calculate incremental deltas using `get_previous_session_usage` so token counts and cost estimates are never double-counted.

## UI Layout & Shell Constraints

- **macOS Traffic Lights Area**: `titleBarStyle: "Overlay"` + `hiddenTitle: true`. macOS traffic light buttons (`[🔴 🟡 🟢]`) live at `(x: 18, y: 22)`. The left header container (`w-60 h-10`) is permanently mounted above the sidebar to preserve traffic light clearance and window drag regions (`data-tauri-drag-region`). Never place search inputs or interactive elements under the first 78px of the top edge.
- **Sidebar Dimensions & Padding**: Sidebar width is `w-60` (15rem / 240px). The search bar right-end padding is reduced by 50% (`pl-2 pr-1`) to maximize query input width.
- **Sidebar Borders**: The sidebar only has a right border (`border-r border-sidebar-border`). Do not add top, bottom, or left border strokes.
- **Dashboard TopBar & Centered Button**: In dashboard view (`isDashboard` is true), the TopBar right content area becomes completely transparent and borderless (`border-b-0 bg-transparent`), while retaining the left traffic lights placeholder. The centered dashboard hero button uses `dark:bg-[#ffffff] dark:text-[#000000]`.
