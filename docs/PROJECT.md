# SuperConsole - Project Overview

SuperConsole is a Tauri 2 desktop application combining a Rust backend with a React 19 frontend and a mobile companion engine. It runs isolated terminal sessions, native chat, and headless cron jobs across local workspaces, storing agent activity locally in SQLite. An optional cloud layer (WorkOS identity + Turso DB) syncs org/project config, team membership, LLM keys, and connector credentials, while a native companion gateway (`src-tauri/src/remote.rs` on port 4665) enables true bidirectional PTY streaming and remote controls across mobile companion devices. A companion web portal (`superconsole-web/`, Cloudflare Workers) is a second surface onto the same Turso DB.

## 1. Architecture & Data Flow

- **UI & IPC**: The React frontend never touches the disk directly. Desktop operations are routed through Tauri `invoke()` commands to the Rust backend (`src-tauri/src/lib.rs`), while remote/mobile sessions interface via the native companion gateway (`src-tauri/src/remote.rs` in production, or `src/lib/server-ipc.ts` during Vite development).
- **Data Persistence**: A consolidated local SQLite database (`superconsole.db` with exactly 60 canonical tables) managed via modular domain engines under `src-tauri/src/db/` (`mod.rs`, `types.rs`, `approvals.rs`, `usage.rs`, `bots.rs`, `sessions.rs`, `workspaces.rs`) and modular schemas under `db/schema/` (`localdb.rs`, `centraldb.rs`, `userdb.rs`). It handles workspaces, projects, organizations, scheduled jobs, inbox items, scoped environment variables (`env_vars` for account, org, and project tiers), api tokens, multi-tier CLI runner configs, model pricing cache, session history, and vector memory.
- **Multi-Device Synchronization Engine**: *(Canonical reference: [ARCHITECTURE.md](ARCHITECTURE.md#5-multi-device-synchronization-engine) and [`sync_manifest.rs`](../src-tauri/src/sync_manifest.rs))* Bi-directional replication engine (`device_sync.rs`) between local SQLite and Turso cloud databases over libSQL Hrana:
  - **Hardware Fingerprinting & Device Identity**: Tracked via `devices.rs` in `devices` table with platform, app version, and last seen timestamps.
  - **Hybrid Logical Clocks (HLC) & LWW**: Skew-tolerant total event ordering and deterministic Last-Write-Wins conflict resolution.
  - **Trigger-Driven Outbox & Coalescing**: Row-level mutations on syncable tables capture into `sync_outbox`; rapid repetitive updates coalesce before network transmission.
  - **7 Replication Modes**: `M` (Merge: bidirectional LWW row merge), `A` (Append: monotonic immutable event logs), `D` (Derived: client read cache of cloud tables), `K` (Device-keyed: isolated per-device state), `P` (Platform-owned: cloud-authoritative metadata), `C` (Catalog: global public catalog cache), `L` (Local-only: strictly device-local).
  - **Project `.env` & Secret Encryption**: Local `.env` files synchronize into `env_vars` (`scope = 'project'`); every `env_vars` & `*_cli.extra_env` row is AES-256-GCM encrypted at rest (pre-login `enc:local:v1:...` via `0600` `local_env.key` stays out of `sync_outbox` until login). Remote changes validate keys (`^[A-Za-z_][A-Za-z0-9_]*$`) and reject `\n`/`\r`/`\0` (logging `sync_conflicts`) before touching disk `.env`. Unchanged decrypted values skip redundant writes.
  - **Managed Roots File Sync & Remote Job Trust**: `sync_manifest.rs` computes SHA-256 manifests across `.superconsole/agents/`, `.superconsole/skills/`, `.superconsole/rules/`, and `.superconsole/mcp/`, skipping symlinks (`symlink_metadata`), `.env*`/`*.pem`/`*.key` files, and secret patterns; synced `jobs` always arrive with `enabled = 0` + an inbox approval item; Workspace Trust hashes hooks, project MCP configs, and scripts.
  - **Safety Bounds**: 120s debounce, 5-minute max sync latency, 200,000 daily Turso write quota safety cap, and 200-statement Hrana batch chunking.
- **SuperBots Autonomous Agent Platform**: *(Canonical reference: [ARCHITECTURE.md](ARCHITECTURE.md#6-superbots-autonomous-agent-platform))* First-class autonomous bot agents with defined identities, behavior guidelines, and long-term memory located in `.superconsole/agents/<bot_name>/` (`agent.md`, `SOUL.md`, `MEMORY.md`). Features include:
  - **Context-Seeded Bot Chat Sessions**: Fresh bot chat sessions (`create_bot_chat_session`) automatically seed context from the previous session's markdown compaction log (`.superconsole/sessions/<session_id>.md`).
- **Native Approval Gates & Execution Guards**: Sensitive tools (`connector_request`, `update_soul`, shell commands — `approval_mode="never"` blocked for `update_soul`/`shell*`) require approval stored in `bot_approvals` with untampered `tool_args` + `tool_args_sha256` single-use verification, surfaced via desktop UI, mobile companion inbox, or fail-closed Telegram inline callbacks (`chat_id` + `from.id` allowlist). `BotRunGuard` + weekly budget lock hold across both scheduled agent runs and full `chat_send` turns.
  - **Weekly Budget Caps & Autostop**: Per-bot weekly expenditure limits (`budget_usd_weekly`). Central cost tracking (`bot_weekly_cost_usd`) aggregates spend across active, archived, and deleted sessions, pausing bot execution when caps are exceeded.
  - **Sensitive Pattern Redaction**: Automatic credential redaction (`redact_sensitive_patterns`, `redact_sensitive_json_str`) masks API tokens, bearer auth, and secrets across all `inbox` inserts/updates, audit logs, and outbound Telegram messages while preserving unmasked execution parameters.
  - **Session Lifecycle & Deletion Safety**: Soft archiving preserves message history and cost data; permanent delete safely purges session records, messages, and disk markdown logs without impacting lifetime usage accounting or touching outside files.
- **Native AI Vector Memory (RAG)**: Pure-Rust in-memory cosine similarity search over serialized `F32_BLOB(3)` vectors (`vector_memory.rs`) backed by the `memory_vectors` table, providing sub-millisecond document and memory retrieval without external dependencies.
- **Sessions & Execution**: Terminal sessions use `portable-pty` (`pty.rs`), streaming output via Tauri events (`pty-output`). Multi-CLI direct resume locator supports `find_latest_claude_session_id`, `codex resume <UUID>`, and `agy -c`.
- **True PTY Streaming & Mobile Companion**: *(Canonical reference: [ARCHITECTURE.md](ARCHITECTURE.md#9-security-architecture--threat-model))* Compiled Rust gateway (`remote.rs` in production) and `pty.rs` (`SessionManager`) stream raw ANSI/UTF-8 terminal sequences over single-use ticketed Server-Sent Events (`/api/terminal/stream?sessionId=...&ticket=...` via `POST /api/terminal/ticket`) into mobile `xterm.js` viewports (`MobileTerminalView.tsx`). All routes except `GET /health` require auth (`Host` allowlist, restricted CORS, expiring per-device hashed tokens, zero `localStorage` log persistence).
- **Real-Time Cross-Device Tab Synchronization**: Opening and closing tabs from mobile companion shells dispatches remote events (`close_remote_tab` / `api.closeRemoteTab` / `/api/remote/close-tab`), dynamically opening, focusing, or terminating matching desktop workspace tabs in real time.
- **Multi-Tier CLI Runner Configuration & Model Selection**: Cascading agent configuration across Project -> Org -> Account -> Bundled Defaults (`project_cli`, `org_cli`, `account_cli` with encrypted `extra_env`). Real-time bidirectional config synchronization in `cli_sessions.rs` directly reads and writes native configuration files (`~/.claude/settings.json`, `~/.codex/config.toml`, `~/.factory/settings.json`, `~/.gemini/antigravity-cli/settings.json`), exposing pre-execution model selection and granular reasoning effort chips (`Low`, `Medium`, `High`, `Extra High`, `Max`, `Ultra`) in both desktop status footers and mobile sheets.
- **Usage & Cost Tracking**: 5-tier atomic token and cost rollups (`project_usage`, `org_usage`, `user_usage`, `account_usage`, `agent_usage`) in `usage.rs` flushed on a 120s debounce to Relay `POST /v1/usage` (server-recomputed USD cost; `show_usage` defaults to `0`).
- **Triggers**: A central `scheduler.rs` 30-second tick loop executes cron jobs headlessly. Additionally, a local HTTP server and fail-closed Telegram bot (`remote.rs`) handle remote triggers. All executions route through `scheduler::exec_in_workspace` with Workspace Trust + `sync_project_mcp_trust` MCP neutralization.
- **Cloud Layer, Scoped Keys & Keychain Elimination**: WorkOS S256 PKCE loopback auth (`auth.rs`, `127.0.0.1:4666` with `Host` + cancel nonce checks) persists non-secret metadata in `cloud_identity` and session credentials in `0600` `session.key`, with Relay-issued per-scope keys (`account:*`, `org:*`, `project:*` via HKDF `info="{scope}:{scope_id}"`) + `0600` `local_env.key` pre-login, zero OS Keychain dependency, and RAM-only read endpoints (`ZeroizeOnDrop`). Cloud DB access uses async libSQL 0.9 (`cloud.rs`, `dotenvy` gated to dev/test); account deletion (`DELETE /v1/account`) wipes local data safely (`_sync_loop_guard` active).

## 2. Tech Stack Highlights

- **Backend (Rust)**: Tauri 2, `portable-pty` for terminals, `rusqlite` for local DB, `libsql` 0.9 for remote cloud queries, `tokio` for async loops, `tiny_http` for local server, `reqwest` for Telegram API and streaming.
- **Companion Gateway**: Native compiled gateway in `remote.rs` (port 4665, 127.0.0.1 default with opt-in LAN, rate limiting, constant-time token comparison) serving `/api/terminal/stream`, `/api/terminal/input`, `/api/chat/stream`, and `/api/remote/close-tab`; `server-ipc.ts` as Vite development plugin.
- **Frontend (Desktop)**: React 19, Vite 7, `@tanstack/react-router` (memory history), Tailwind CSS v4, shadcn/ui primitives, and `@xterm/xterm` (WebGL renderer) for full terminal rendering.
- **Frontend (Mobile Companion)**: Dedicated touch-optimized mobile shell (`src/components/mobile/`) featuring responsive terminal viewports, virtual accessory keyboards, real-time token streaming chat, model/effort picker bottom sheets, and workspace switchers.
- **Frontend (Web Portal)**: Cloudflare Workers, TanStack Start, React 19, Tailwind CSS v4, and shadcn/ui primitives.
- **Build**: Final artifacts are `<30MB` Mac native binaries (`.app` and `.dmg`).

## 3. Core Codebase Structure

- **Backend (`src-tauri/src/`)**:
  - `lib.rs`: Tauri command wrappers, vector memory initialization, remote window management, and app setup.
  - `db/`: Modular SQLite operations and schema migrations (`superconsole.db` with over 60 canonical tables):
    - `mod.rs`: `Db` struct, `Db::init`, submodule definitions, `pub use types::*;` re-exports, and core unit test suite.
    - `types.rs`: Shared structs, enums, type definitions, and serde models.
    - `approvals.rs`: Bot approval gates, sensitive pattern redaction, allowlist rules, and action audit records.
    - `usage.rs`: Usage events, sync flags, and aggregate metrics queries.
    - `bots.rs`: Bot definitions, CRUD, metadata, bot weekly cost rollups, templates, and background/headless runs.
    - `sessions.rs`: Session history, chat sessions/messages, compaction logs, archiving, and permanent deletion.
    - `workspaces.rs`: Workspaces, orgs, worktrees, jobs, tasks, inbox, environment variables, skills/plugins cache, userdb config.
    - `schema/`: SQLite table definitions and migrations (`localdb.rs`, `centraldb.rs`, `userdb.rs`).
  - `vector_memory.rs`: Pure-Rust AI Semantic Vector Memory (RAG) store (`VectorMemoryStore`) with cosine distance search over float BLOBs.
  - `usage.rs`: 5-tier token and cost aggregation engine (`project_usage`, `org_usage`, `user_usage`, `account_usage`, `agent_usage`) with reasoning/cached token tracking and resume delta calculations.
  - `userdb.rs` & `localdb.rs`: Embedded SQLite studio backend and dynamic user table queries.
  - `pty.rs`: Pseudo-terminal session manager and environment parser with multi-CLI direct resume flags. Fires `session-start`/`session-end` hooks.
  - `cli_sessions.rs`: Native CLI config reader/writers (`~/.claude/settings.json`, `~/.codex/config.toml`, `~/.factory/settings.json`, `~/.gemini/antigravity-cli/settings.json`) and transcript parser.
  - `hooks.rs`: Lifecycle hook executor (`session-start`, `session-end`, `before-prompt`, `before-mcp`, `before-shell`). Non-blocking, 10 s timeout, reads scripts from `.superconsole/hooks/`.
  - `plugins.rs`: Plugin marketplace backend — `list_plugins_catalog`, `search_plugins_catalog`, `install_plugin`, `install_plugin_from_url` (GitHub manifest detection), `uninstall_plugin`, `submit_plugin_to_cloud`.
  - `files.rs`: Sandboxed workspace operations.
  - `devices.rs`: Hardware fingerprinting and device registration management (`devices` table).
  - `device_sync.rs`: Multi-device sync engine (HLC, LWW, outbox coalescing, 7 replication modes, Hrana batching).
  - `sync_manifest.rs`: Managed roots file sync (.superconsole/{agents,skills,rules,mcp}) with SHA-256 manifests.
  - `scheduler.rs`: Cron parser, tick loops, and bot budget cap enforcement. Fires `before-shell` hook.
  - `remote.rs`: Telegram long-polling, callback queries for bot approval gates, and HTTP webhook handlers.
  - `cloud.rs`: Turso cloud client via pure async libSQL 0.9 and HTTP fallback.
  - `auth.rs`: WorkOS loopback OAuth without OS Keychain dependencies.
- **Frontend (`src/`)**:
  - `router.tsx`: App layout hierarchy (Sidebar, TopBar, TabStrip) keeping terminals alive across navigations. Handles dashboard mode, multi-window organization event routing, and cross-device remote tab actions.
  - `lib/server-ipc.ts`: Persistent PTY streaming engine, SSE event broadcaster, and mobile companion API gateway.
  - `lib/api.ts`: Typed mappings to backend Rust commands, remote HTTP bridges, and shared schemas (`Workspace`, `Organization`, `OpenrouterModel`, `CliRunnerConfig`).
  - `lib/cli-models.ts`: Shared CLI models catalog with reasoning effort matrices and display helpers.
  - `lib/workspace-context.tsx`: Global domain state context managing workspaces, tabs, and canonical session resumption.
  - `index.css`: Single source of truth for the Tailwind v4 design system.
  - `components/mobile/`: Full companion suite:
    - `MobileShell.tsx`: Root responsive mobile companion shell and view router.
    - `MobileTerminalView.tsx`: xterm.js terminal with bidirectional SSE streaming, virtual keyboard accessories, and inline stop trigger.
    - `MobileChatView.tsx`: Real-time SSE token streaming markdown chat view.
    - `MobileModelPickerSheet.tsx`: Live model and reasoning effort bottom sheet.
    - `MobileInboxView.tsx`, `MobileTasksView.tsx`, `MobileTaskDetailView.tsx`, `MobileSessionsView.tsx`: Mobile workflow and approval views.
    - `components/bot/`: SuperBots desktop management and execution suite:
      - `BotsView.tsx`: Multi-column SuperBots workspace layout (sidebar + chat + inspect panel).
      - `BotChatView.tsx`: Dedicated bot conversational interface with compaction summary seeding and session management.
      - `ApprovalCard.tsx`: Inline gate card for approving/denying gated tools with credential redaction.
      - `HandoffCard.tsx`: Inline bot-to-bot delegation and agent handoff indicators.
      - `BotActivityView.tsx`: Bot run history, compaction logs, and cost breakdown metrics.
    - `components/Sidebar.tsx`: Sidebar with `w-60` width, workspace context menu flags, and org switcher.
    - `components/StatusFooter.tsx`: Status bar with inline CLI model and reasoning effort chips for pre-run configuration.
    - `components/CliModelPicker.tsx`: Dropdown model and reasoning effort selector.
    - `components/settings/CliAgentsSection.tsx`: Multi-tier CLI agents configuration management (Project, Org, Account).
    - `components/settings/environment.tsx`: Scoped environment variable management across Account, Organization, and Project scopes.
    - `components/settings/models.tsx`: Scoped LLM provider keys and live 2026 flagship model catalog.

## 4. Key Design Principles

- **State Management**: SQLite is the absolute source of truth. React Context (`WorkspaceProvider`) holds domain state, router holds navigation state, and view-local state stays in components.
- **Single Canonical Session Identity**: Resuming a session never creates duplicate IDs or fragmented database rows. Net usage deltas are computed incrementally against parent sessions.
- **Naming Conventions**: Backend modules are `snake_case`, while React components use `PascalCase`. IPC pairings mirror their names (e.g., `list_session_history` ↔ `api.listSessionHistory`).
- **Error Handling**: Rust returns `Result<T, String>`, surfacing to UI as rejected promises. Background loops log via `eprintln!` and never panic.
- **Security & Sandboxing**: Path ops route through `files::safe_join`, `files::validate_slug`, and `worktree::resolve_contained_worktree` (banning non-literal `.join(` outside `files.rs`). Hooks, MCP configs, and scripts gate on local-only Workspace Trust (`workspaces.trusted` + `trusted_hashes`). Scoped secrets use AES-256-GCM under Relay-issued keys (`KEYRING`) and `0600` `local_env.key` pre-login. Tauri capabilities scope strictly to `main`/`ws_*` (`browser-*` gets zero IPC) with strict CSP.
- **Styling**: Strict adherence to inline Tailwind utilities merged via `cn()`. No CSS modules or hardcoded hex colors outside xterm chrome.

## 5. Development Workflow & Gotchas

- **Scripts**: `npm run tauri dev` (dev server on :1420), `npm run build` (frontend), `cargo check` (backend).
- **Gotchas**:
  - Do NOT merge the Tailwind `@theme inline` with the font `@theme` block.
  - `cron` expressions natively require seconds; the app handles prepending "0".
  - xterm terminals require an explicit `.fit()` via `requestAnimationFrame` on visibility change.
  - Route navigation should not unmount the main `Shell` to avoid destroying live PTY sessions.
  - In `ProviderIcon.tsx`, never check `.includes("pi")` loosely, as `"anthropic".includes("pi")` evaluates to true; use strict delimiter matching.
  - Live API/DB reasoning efforts in `model_pricing_cache` must always take precedence over static model name heuristics.

___

## Documentation Files

| File | Contents |
|---|---|
| `CLAUDE.md` | Engineering quick-reference — mental model, cloud/sync rules, gotchas, command cheatsheet |
| `ARCHITECTURE.md` | Data flow (local, companion, cloud layer), frontend structure, key decisions, folder map |
| `CONTEXT.md` | Tauri/React patterns, run/build/ship commands, cloud + sync patterns, env vars, gotchas |
| `CODEBASE.md` | Backend + frontend file index, entry points per feature, web portal pointer, do-not-touch list |
| `DESIGN_PRINCIPLES.md` | Naming, state management, error patterns, CSS + backend + cloud conventions, anti-patterns |
| `TECH_STACK.md` | Every dependency with version + rationale, cloud crates, web portal stack, version constraints |
| `architecture_flow.md` | Entity lifecycles, PTY streaming sequences, multi-window isolation, sync flows |

The web portal is documented separately in `superconsole-web/PROJECT.md` and `superconsole-web/CLAUDE.md`.
