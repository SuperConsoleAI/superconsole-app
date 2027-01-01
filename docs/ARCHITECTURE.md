# ARCHITECTURE.md

SuperConsole is a Tauri 2 desktop app: Rust backend (system-level) + React 19 frontend (UI) + local companion gateway. It is **local-first with an optional cloud layer**: terminals, jobs, files, inbox, and chat live in local SQLite + runtime memory, while identity, org/project config, team membership, LLM keys, and connector credentials sync to a shared Turso (libSQL) cloud DB via WorkOS auth. An in-process companion gateway (`src/lib/server-ipc.ts`) powers mobile companion devices with true bidirectional PTY streaming over SSE. A companion web portal (`superconsole-web/`, Cloudflare Workers) is a second surface onto the same Turso DB.

## High-level data flow

```
[Mobile Companion / Touch Shell]     [Desktop React UI]
           │                                 │
   HTTP / SSE (server-ipc.ts)         Tauri invoke()
           │                                 │
           ▼                                 ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                       Host Gateway & Tauri Core                             │
│  - src/lib/server-ipc.ts: PtyManager, SSE /api/terminal/stream, /api/chat/stream │
│  - src-tauri/src/lib.rs: IPC Dispatcher & Window Manager                   │
└───────────────────────┬─────────────────────────────┬───────────────────────┘
                        │                             │
    ┌───────────────────┴─────────────────┐           │
    ▼                                     ▼           ▼
┌─────────────────────────────────┐   ┌────────────────────────────────────────┐
│      System & Process Layer     │   │         Local Persistence              │
│ - pty.rs: portable-pty sessions │   │ - db/ (modular domain engines):        │
│ - cli_sessions.rs: Native JSON/ │   │   superconsole.db (60+ canonical tables│
│   TOML config sync & transcripts│   │   LocalDB Studio, pricing cache, logs) │
│ - files.rs: Sandboxed workspace │   │ - vector_memory.rs: AI Vector Memory   │
│ - scheduler.rs: 30s cron tick   │   │   (RAG, cosine search, F32_BLOBs)      │
│ - remote.rs: Telegram & Webhook │   │ - usage.rs: 5-tier atomic token rollups│
└─────────────────────────────────┘   └───────────────────┬────────────────────┘
                                                          │
                                      ┌───────────────────┴────────────────────┐
                                      ▼                                        ▼
                          ┌──────────────────────────┐    ┌────────────────────┐
                          │    Cloud Sync & Auth     │    │   Agent Tooling    │
                          │ - auth.rs: WorkOS OAuth  │    │ - mcp.rs / server  │
                          │ - cloud.rs: Turso libSQL │    │ - skills / memory  │
                          │ - crypto.rs: HKDF AES-GCM│    │ - hooks.rs / rules │
                          │ - device_sync.rs: Sync   │    │ - plugins.rs       │
                          │ - sync_manifest.rs: Hash │    │                    │
                          │ - devices.rs: Fingerprint│    │                    │
                          └──────────────────────────┘    └────────────────────┘
```

- Desktop UI interacts via Tauri `invoke()` commands; mobile companion interacts via `server-ipc.ts` HTTP and Server-Sent Events.
- **Web portal** (`superconsole-web/`): A Cloudflare Workers (TanStack Start, React 19, Tailwind v4, shadcn/ui) surface acting directly against the exact same Turso DB. Code is entirely separate from the Tauri app but shares the same Drizzle schema.
- PTY output streams over two synchronized paths:
  1. Desktop: Tauri events (`pty-output` with `session_id`) into `TerminalView`.
  2. Mobile Companion: HTTP Server-Sent Events (`/api/terminal/stream?sessionId=...&ticket=...` via single-use authenticated `POST /api/terminal/ticket`) into `MobileTerminalView`.
- Chat streams via `chat-token`/`chat-done`/`chat-error` (desktop) and `/api/chat/stream` (companion), where completion blocks report `tokens_prompt`, `tokens_completion`, `tokens_reasoning`, and `cost_usd`.

---

## 📱 1. Mobile Companion & True PTY Streaming Gateway

```mermaid
sequenceDiagram
    autonumber
    actor User as Mobile / Remote User
    participant MTV as MobileTerminalView (xterm.js)
    participant IPC as server-ipc.ts (Host Gateway)
    participant PTY as Host PTY (/bin/zsh)
    participant Desktop as Desktop Mac (router.tsx)

    User->>MTV: Types character or taps Virtual Key (^C, Tab, Esc)
    MTV->>IPC: POST /api/terminal/input (Bearer token, data)
    IPC->>PTY: write to stdin
    PTY-->>IPC: stdout / stderr chunk
    MTV->>IPC: POST /api/terminal/ticket (Bearer token) -> ticket
    IPC-->>MTV: SSE /api/terminal/stream?ticket=... (raw ANSI)
    MTV->>MTV: term.write(chunk)

    Note over User,MTV: User taps "Delete (Trash)" icon
    MTV->>IPC: POST /api/remote/close-tab (wsId, sessId)
    IPC->>PTY: kill / stop session
    IPC-->>MTV: session removed from state
    IPC-->>Desktop: SSE close-tab / Tauri remote-close-tab
    Desktop->>Desktop: closeTab(wsId, tabId) in real time
```

### Technical Highlights
1. **Bidirectional Terminal Streaming**:
   - `PtyManager` in `src/lib/server-ipc.ts` (dev) and `pty.rs` / `remote.rs` (prod) maintain persistent child processes and ring buffers.
   - Raw ANSI sequences stream over authenticated single-use ticketed HTTP SSE (`/api/terminal/stream?sessionId=...&ticket=...`) directly into `xterm.js` viewports on mobile devices (no `localStorage` terminal log persistence).
   - Mobile accessory keys (`Ctrl+C`, `Tab`, `Esc`, `↑`, `↓`, `|`, `/`, `-`, `~`) write directly to the PTY's `stdin` via `/api/terminal/input`.
2. **Inline Process Termination (SIGINT)**:
   - When an agent or command is actively executing, the mobile input button transforms into a stop button (`Square`). Clicking it immediately dispatches `\x03` (`^C`) directly to the active PTY stdin without destroying terminal scrollback or tab state.
3. **Cross-Device Tab Synchronization**:
   - Tapping the delete (`Trash2`) icon in `MobileTerminalView.tsx` stops the running process, removes the session locally, and dispatches `api.closeRemoteTab`.
   - Desktop instances listening on `remote-close-tab` immediately close matching tabs in `router.tsx`.

---

## 🪟 2. Multi-Window Organization Isolation

```mermaid
flowchart TD
    A[Mobile Shell Org Switcher] -->|Select Org B| B[MobileShell.tsx]
    B -->|api.openWorkspaceWindow| C[server-ipc.ts / Tauri IPC]
    C -->|open-workspace-window| D[router.tsx Window Listener]
    D -->|Target Org != Active Org| E[Tauri WebviewWindow::builder]
    E -->|Check existing windows| F{Window exists?}
    F -- Yes --> G[Focus existing window & switch org]
    F -- No --> H[Create new window with ?org=B]
    H --> I[Isolate workspace tabs per window]
```

- **Freeze Prevention**: Spawning windows across organizations uses deterministic labels (`org-<id>`) with creation debouncing. Circular focus triggers are blocked, preventing machine freezing.
- **State Isolation**: Workspaces and tabs for Org A are strictly segregated from Org B, preventing tab contamination across multi-window sessions.

---

## ⚙️ 3. Multi-Tier CLI Runners & Dynamic Pre-Run Configuration

SuperConsole provides a 4-tier cascading configuration hierarchy for agent CLI runners:

```
Project Config (project_cli) ──► Org Config (org_cli) ──► Account Config (account_cli) ──► Bundled Defaults
```

### Pre-Run Model & Reasoning Configuration
1. **Native File Synchronization**:
   - `cli_sessions.rs` inspects and updates native configuration files on disk before running:
     - **Claude Code**: reads/writes `~/.claude/settings.json` (`model`, `effortLevel`).
     - **Codex**: reads `~/.codex/models_cache.json` for dynamic reasoning levels; reads/writes `~/.codex/config.toml` (`model_reasoning_effort`).
     - **Factory Droid**: reads/writes `~/.factory/settings.json` (`model`, `defaultModel`, `effort`).
     - **Antigravity**: reads/writes `~/.gemini/antigravity-cli/settings.json`.
2. **Pre-Run Status Chips**:
   - `StatusFooter.tsx` renders transparent model and effort chips (`Low`, `Medium`, `High`, `Extra High`, `Max`, `Ultra`).
   - Changing the chip updates native CLI configurations in real time, guaranteeing the agent boots with the chosen model and reasoning tier.
3. **Reasoning Priority & Heuristics**:
   - Live efforts from `model_pricing_cache` (`effort` JSON array) take authoritative precedence over static string matching. Models like Claude Haiku 5.5 expose their full reasoning tiers (`low` to `max`).

---

---

## 🤖 4. SuperBots Autonomous Agent Platform & Safety Execution Model

SuperBots provides first-class autonomous agent execution directly inside workspace repositories with strict human-in-the-loop safety gating and cost controls:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       SuperBots Workspace Architecture                      │
│                                                                             │
│  .superconsole/agents/<bot>/                                                │
│    ├── agent.md    (Frontmatter: trigger, model, run_mode, weekly budget)   │
│    ├── SOUL.md     (Persona instructions & core behavioral constraints)     │
│    └── MEMORY.md   (Long-term episodic learnings & project context)         │
│                                                                             │
│  .superconsole/sessions/<session_id>.md                                     │
│    └── Structured markdown compaction logs for historical context seeding   │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                        ┌──────────────┴──────────────┐
                        ▼                             ▼
         ┌─────────────────────────────┐┌─────────────────────────────┐
         │     Bot Session Runtime     ││   Native MCP Approval Gate  │
         │ - chat_sessions: agent_id   ││ - Intercepts shell, connect,│
         │ - Seeding from compaction md││   SOUL.md updates           │
         │ - bot_weekly_cost_usd cap   ││ - Raw JSON in bot_approvals │
         │   enforcement via scheduler ││ - Redacted display strings  │
         └──────────────┬──────────────┘└──────────────┬──────────────┘
                        │                              │
                        ▼                              ▼
         ┌─────────────────────────────┐┌─────────────────────────────┐
         │ Session Archiving & Deletion││ Dual-Surface Resolution     │
         │ - Soft Archive: hides chats,││ - Desktop UI (ApprovalCard) │
         │   keeps logs & usage_events ││ - Companion Mobile Inbox    │
         │ - Permanent Delete: purges  ││ - Telegram Bot Inline CTA   │
         │   messages & disk .md files ││ - First decision wins       │
         │   leaves usage_events intact││                             │
         └─────────────────────────────┘└─────────────────────────────┘
```

### Key Subsystems:
1. **Context-Seeded Bot Chat Sessions**:
   - Bot sessions (`create_bot_chat_session`) are strictly scoped by `agent_id`.
   - Starting a fresh bot session inspects previous compaction summaries (`get_latest_bot_compaction_summary`), injecting the prior session summary directly into prompt context.
   - Long-running chats automatically compact earlier turns into `.superconsole/sessions/<id>.md` and upsert metadata into `project_sessions`.
2. **Approval Gating & Dual-Surface Resolution**:
   - The native tool gate in `mcp.rs` intercepts sensitive calls (`connector_request`, `update_soul`, destructive shell tools) and registers an approval request in `bot_approvals`.
   - **Payload Integrity & Redaction**: The original raw tool arguments are preserved unmasked in `bot_approvals.tool_args` alongside `tool_args_sha256` for single-use execution and stdio retry verification, while masked display versions are generated via `redact_sensitive_patterns` and `redact_sensitive_json_str` across all `inbox` inserts/updates, audit logs, and outbound Telegram messages.
   - **First-Decision-Wins & BotRunGuard**: Approvals can be resolved from the Desktop `ApprovalCard`, the Mobile Companion Inbox, or fail-closed Telegram inline callbacks (`chat_id` + `from.id` allowlist). One active run per bot (`BotRunGuard`) is held across both scheduled jobs and full `chat_send` turns.
3. **Weekly Budget Caps & Autostop**:
   - Bots define a `budget_usd_weekly` ceiling in frontmatter and the `agents` table.
   - `bot_weekly_cost_usd` calculates the single source of truth for bot expenditure by summing active, archived, and deleted session usage events across the rolling 7-day window.
   - The scheduler tick loop checks this total before executing routine bot runs; if the budget is reached, execution halts and the bot is automatically paused.
4. **Session Lifecycle (Archiving vs. Permanent Deletion)**:
   - **Soft Archive (`archive_session`)**: Flags `is_archived = 1` in `chat_sessions` and `session_history`. Active lists exclude it, while `usage_events`, chat messages, and `.superconsole/sessions/<id>.md` log files remain intact for historical auditing and budget rollups.
   - **Permanent Deletion (`delete_session_permanently`)**: Removes chat messages and database session rows and unlinks `.superconsole/sessions/<id>.md` from disk. A path-safety check (`is_safe_filename`) strictly rejects path separators (`/`, `\`) and directory traversal (`..`) while accommodating colon-based session IDs. `usage_events` and lifetime token totals remain completely untouched.

---

## ☁️ 5. Cloud Layer & Multi-Device Sync Engine

SuperConsole implements an offline-first synchronization architecture between local SQLite (`superconsole.db`) and Turso cloud databases (libSQL over Hrana):

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       Multi-Device Synchronization                          │
│                                                                             │
│  [Device A (MacBook)]                       [Device B (Mac Mini / PC)]      │
│  Local SQLite (superconsole.db)             Local SQLite (superconsole.db)  │
│         │                                                  ▲                │
│   Triggers fire                                            │                │
│         ▼                                                  │                │
│    sync_outbox (coalesced)                                 │ apply_remote_row│
│         │                                                  │ (LWW check)    │
│   Push Batch (Hrana <=200 stmts)                           │                │
│         ▼                                                  │                │
│  ┌─────────────────────────────────────────────────────────┴─────────────┐  │
│  │                    Turso Cloud Database (libSQL)                      │  │
│  │  - Central tables with _hlc, _device_id, _deleted metadata            │  │
│  │  - Dynamic replication modes: M, A, D, K, P, C, L                     │  │
│  │  - Managed Roots Manifests (.superconsole/agents, skills, rules, mcp) │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Key Sync Capabilities & Subsystems:
1. **Device Fingerprinting & Identity (`devices.rs`)**:
   - Hardware-derived UUID fingerprints uniquely identify each desktop or mobile device.
   - Tracked in the `devices` table: `id`, `fingerprint`, `display_name`, `machine_name`, `platform`, `app_version`, `last_seen_at`, `is_current_machine`.
   - Obsoletes legacy hostname lookups.
2. **Hybrid Logical Clocks (HLC) & Last-Write-Wins (LWW)**:
   - Distributed conflict resolution uses HLC timestamps (`<physical_ms>:<counter>:<device_id>`) generating monotonic, skew-tolerant total ordering.
   - Local mutations advance the clock; incoming remote rows are compared via `remote._hlc > local._hlc` before overwriting.
3. **Outbox Pattern & Mutation Coalescing**:
   - SQLite `AFTER INSERT / UPDATE / DELETE` triggers on syncable tables automatically insert records into `sync_outbox`.
   - Rapid localized edits are dynamically coalesced (e.g. 10 edits to one row result in a single push; insert followed by delete completely collapses to a no-op), conserving Turso quota.
4. **Replication Modes (M, A, D, K, P, C, L)**:
   - **Mode M (Merge / LWW by HLC)**: Workspaces, Jobs, Agents, Inbox, Devices, Env Vars.
   - **Mode A (Append)**: Audit logs, session logs, event histories (insert-only union).
   - **Mode D (Derived)**: Aggregates and usage rollups recomputed locally; never pushed raw.
   - **Mode K (Device-keyed)**: Cloud identity, local daemon tokens (per-device state).
   - **Mode P (Platform-owned)**: Organizations and teams (read-only from cloud platform).
   - **Mode C (Catalog)**: Remote catalogs, templates, and public indexes.
   - **Mode L (Local-only)**: `chat_messages`, `chat_threads`, `chat_sessions`, `session_history`, `memory_vectors`, `model_pricing_cache`, `userdb` credentials, `workspaces.trusted`/`trusted_hashes`, and `deletion_safety:%` inbox items. Unkeyed `env_vars` (`enc:local:v1:...` / `scope_id = 'local'`) and local `*_cli.extra_env` stay out of `sync_outbox` until promoted to `enc:v1:...`.
5. **Project Scoped Environment Dual-Sync**:
   - Environment variables resolve hierarchically: `Account` → `Org` (`scope_id = org_id`) → `Project` (`scope_id = ws.project_id`).
   - Every `env_vars` row is stored encrypted (`enc:v1:...` under Relay-issued scope keys or `enc:local:v1:...` under per-install `local_env.key`). Remote project additions/edits/deletions validate keys (`^[A-Za-z_][A-Za-z0-9_]*$`) and reject `\n`/`\r`/`\0` values (logging `sync_conflicts`) before mutating the workspace `.env` file on disk via `apply_remote_row`.
6. **Managed Roots File Sync & Symlink Containment (`sync_manifest.rs`, `files.rs`)**:
   - Watches `.superconsole/agents/`, `.superconsole/skills/`, `.superconsole/rules/`, and `.superconsole/mcp/`, skipping symlinks (`symlink_metadata`), `.env*`/`*.pem`/`*.key` files, and secret patterns. Remote/altered `jobs` arrive with `enabled = 0` + an inbox approval item; Workspace Trust hashes `.superconsole/hooks/*`, project MCP configs, and workspace scripts (`script_setup`, `script_run`, `script_teardown`).
7. **Cadence & Safety Throttling**:
   - **Debounced Push**: 120-second debounce idle window, with a hard 5-minute maximum latency cap.
   - **Daily Write Safety Ceiling**: 200,000 Turso writes/day safety throttle preventing runaway write amplification.
   - **Hrana Batch Chunking**: Pushes and pulls batch operations into maximum chunks of 200 SQL statements per request.
8. **Zero OS Keychain Authentication & Scoped Keyring**:
   - WorkOS S256 PKCE sessions persist non-secret profile metadata in SQLite `cloud_identity` and device tokens in `0600` `session.key`.
   - Cloudflare Relay issues per-scope AES-256-GCM keys (`account:*`, `org:*`, `project:*` via HKDF `info="{scope}:{scope_id}"`) strictly into RAM (`KEYRING`) alongside per-install `0600` `local_env.key`/`mcp.key`/`gateway.key` — eliminating macOS Keychain prompts and client root secrets.
9. **Offline Fallback Resilience**:
   - When Turso cloud queries fail or network drops, queries automatically fall back to local SQLite caches (`get_cached_llm_keys`, cached org/project metadata), allowing uninterrupted offline development.
10. **Device Sync Engine v2 (`device_sync.rs` & `sync_manifest.rs`)**:
    - Schema version bumped to `2` with automated trigger checks and outbox backfills on startup/sync.
    - Added `agent_usage` (composite PK `id, device_id`) to the synchronization manifest for multi-device bot usage rollups.

---

## 🗄️ 6. Three-Tier Cloud Database Topology & Zero-Secrets Path C

SuperConsole isolates state across three dedicated databases to maximize privacy, prevent backend proxy costs at scale (1M+ DAU), and ensure zero compile-time secrets:

```
                       ┌──────────────────────────────────────────────┐
                       │        Desktop Client (Rust / Tauri)         │
                       │                                              │
                       │  • Binary on Disk: ZERO SECRETS (Clean)      │
                       │  • Central Read Endpoint: IN RAM ONLY (Relay)│
                       │  • UserDB Token:   AES-256 Encrypted on Disk │
                       └──────┬───────────────┬───────────────┬───────┘
                              │               │               │
                              │ 1. AUTH &     │ 2. RELAY      │ 3. DIRECT
                              │    SCOPE KEYS │    USAGE      │    SYNC
                              ▼               ▼               ▼
                     ┌──────────────────────────────┐ ┌─────────────┐
                     │ Cloudflare Relay Worker      │ │ UserDB      │
                     │ (`superconsole-relay`)       │ │ (Personal   │
                     │  • Auth / PKCE / Scope ACLs  │ │  Turso      │
                     │  • POST /v1/usage -> UsageDB │ │  Replica)   │
                     └──────────────┬───────────────┘ └─────────────┘
                                    │
                                    ▼
                     ┌────────────────┐
                     │ CentralDB      │
                     │ & UsageDB      │
                     │ *Tokens Behind*│
                     │ *Worker*       │
                     └────────────────┘
```

1. **`CentralDB` (`libsql://superconsole-superconsole.aws-us-east-1.turso.io`)**:
   - Stores platform auth, global organizations, project metadata, and encrypted cloud keys.
   - Mutating routes & scoped secret operations run through authenticated Cloudflare Relay Worker endpoints (`/v1/session`, `/v1/session/refresh`, `/v1/llm-keys`, `/v1/connectors`, `/v1/org`, `/v1/project`, `DELETE /v1/account`) with `authorizeScopeAccess` ACLs and rate limits; read-only bootstrap endpoints live in client RAM only (`ZeroizeOnDrop`).
2. **`UsageDB` (`libsql://console-superconsole.aws-us-east-1.turso.io`)**:
   - Dedicated telemetry database (`project_usage`, `org_usage`, `account_usage`, `user_usage`, `agent_usage`) with `show_usage` defaulting to `0` (`false`).
   - **Relay-Mediated Usage Ingestion (`P4-07`, `P5-06`)**: Clients never receive `TURSO_USAGE_AUTH_TOKEN` (`DIRECT_USAGE_PIPELINE_ENABLED = false`). Usage rollups batch every 120 seconds to authenticated `POST /v1/usage`, which recomputes USD cost server-side, enforces caps & monotonicity, and writes only the caller's rows.
3. **`UserDB` (Private BYODB Turso Database)**:
   - User's self-hosted Turso database (`libsql://...`) configured in Settings.
   - Credentials stored encrypted on disk (`userdb` table) using AES-256-GCM under the Relay-issued `account:<user_id>` key in `KEYRING` (fails closed if missing).
   - Powered by `device_sync` engine (`HranaTransport`) for bidirectional multi-device sync of workspaces, agents, sessions, and files.

---

## ⚡ 7. Strict Local-First Architecture Across Core Tables

Every settings tab and core domain table is architected with a **Local-First** query guarantee:
1. **Zero-Latency Reads**: Reads for `llm_keys`, `connectors`, `org_members`, `project_members`, `workspaces`, and `agents` query local SQLite first. If cached rows exist, results return immediately with **0 network calls, 0 latency, and 0 worker hits**.
2. **Read-Through Population**: When local SQLite is cold (e.g. first launch on a fresh machine), the app fetches from CentralDB via the relay worker and immediately writes into local SQLite cache tables (`replace_cached_*`).
3. **Dual-Write on Mutation**: Adding, editing, or deleting an API key, connector, or team member updates both local SQLite and the cloud simultaneously.
4. **IPC Throttling (600s Cache TTL)**: High-frequency settings panels like `models.tsx` employ a 10-minute in-memory cache to prevent redundant IPC queries during active window navigation.

---

## 📂 8. Folder Map

```
/                       Tauri + Vite project root
src/                    React 19 frontend
  router.tsx            Route tree + Shell layout + Multi-window listener + Settings sidebar auto-collapse
  lib/                  
    api.ts              Typed backend IPC mappings + shared interfaces
    server-ipc.ts       Persistent PTY streaming manager & Companion gateway
    cli-models.ts       CLI models catalog & reasoning effort mappings
    workspace-context.tsx  Global domain state & tab management
  components/           
    bot/                SuperBots workspace suite (BotsView, BotChatView, ApprovalCard, HandoffCard)
    mobile/             Mobile companion suite (Shell, Terminal, Chat, Sheets)
    settings/           Settings sections suite:
      CLIcommands.tsx   Multi-tier CLI agents configuration (21 runners with model selection)
      models.tsx        Scoped LLM provider keys with 600s TTL cache & test verification
      UserDBSection.tsx Private BYODB Turso cloud database configuration & sync
      DeviceManager.tsx Device identity, hardware fingerprint, & active sessions
      SubscriptionQuotasCard.tsx Subscription quotas, tier limits, & token caps
      SystemResourceMonitor.tsx Hardware host CPU, RAM, & disk resource monitor
      DeviceSyncStatusCard.tsx Device replication state & outbox sync metrics
      profile.tsx       User profile & off-platform isolation toggle
      environment.tsx   Multi-tier scoped environment variables
    localdb/            LocalDB Studio (table viewer, vector inspection, SQL editor)
    StatusFooter.tsx    Footer with pre-run CLI model and effort chips
    CliModelPicker.tsx  Interactive model and reasoning selector
    TerminalView.tsx    xterm.js desktop terminal host
    ChatView.tsx        Native streaming chat view
src-tauri/              Rust backend
  src/lib.rs            All #[tauri::command] handlers & window manager
  src/worker_client.rs  Cloudflare Relay Worker client & RAM-only usage endpoint cache
  src/pty.rs            portable-pty session management
  src/cli_sessions.rs   Native CLI config readers/writers & transcripts
  src/devices.rs        Hardware fingerprinting & device identity
  src/device_sync.rs    Multi-device sync engine v2 (HLC, LWW, outbox coalescing)
  src/sync_manifest.rs  Canonical 60 table sync manifest + agent_usage (M, A, D, K, P, C, L)
  src/db/               Modular SQLite operations & schema migrations
    mod.rs              Db struct, init, re-exports, unit tests
    types.rs            Shared domain structs, enums, models
    approvals.rs        Approval gates, sensitive redaction, allowlists
    usage.rs            Usage events & metrics aggregation
    bots.rs             Bot CRUD, templates, weekly spend, headless runs
    sessions.rs         Session history, chat sessions, logs, archiving & deletion (agent_id retention)
    workspaces.rs       Workspaces, orgs, worktrees, jobs, tasks, inbox, env_vars, member caches
    schema/             
      localdb.rs        Desktop superconsole.db schema & migrations
      usagedb.rs        Dedicated Turso cloud UsageDB schema (telemetry & leaderboards)
      userdb.rs         Per-user private cloud database schema
      centraldb.rs      Central Turso cloud organization database schema
  src/usage.rs          5-tier token & cost aggregation engine + direct UsageDB pipeline
  src/llm.rs            Local-first LLM provider adapters & key cache
  src/connectors.rs     Local-first connector registry & encrypted credential storage
  src/team.rs           Local-first org & project membership management
  src/cloud.rs          Turso libSQL Hrana remote client & usage config resolver
```

---

## 9. Security Architecture & Threat Model

### A. Companion Gateway, Webview CSP & Workspace Trust (`remote.rs`, `hooks.rs`, `files.rs`)
- **Runtime Model**: In production desktop builds (`<30MB`), SuperConsole runs purely as a compiled Rust binary with an embedded WebKit/WebView frontend. The remote streaming companion gateway is hosted inside `src-tauri/src/remote.rs` using `tiny_http` on TCP port 4665. Development-only scripts like `server-ipc.ts` run strictly during local Vite development (`npm run tauri dev`) under Node.js and are not packaged into production distributions.
- **Network Interface & Auth**: `remote.rs` binds by default to `127.0.0.1:4665` (loopback only). Every route except `GET /health` requires authentication (including loopback), enforces a strict `Host` header allowlist (`403`), restricts CORS to trusted origins (no `*`), uses single-use 60s `SSE_TICKETS` (`POST /api/terminal/ticket`), stores SHA-256 hashed tokens in `api_tokens` (with expiring/revocable per-device companion tokens), and sanitizes HTTP error responses. Opt-in LAN access (`0.0.0.0:4665`) displays a plaintext HTTP warning and Tailscale/SSH tunnel recommendation.
- **Tauri Webview Isolation (`tauri.conf.json`, `capabilities/default.json`)**: Strict minimal CSP (`default-src 'self'`, `img-src 'self' data: blob:` with no generic `https:`), capability scoping to `"webviews": ["main", "ws_*"]` (**zero** IPC for `browser-*` child webviews), constrained `opener:allow-open-url` (`https://*`) + `reveal_item_in_workspace`, and release read-only LocalDB Studio (`SQLITE_OPEN_READ_ONLY`).
- **Workspace Trust & Path Containment**: Local-only `workspaces.trusted` + `trusted_hashes` (Mode L) gate hooks (no `chmod 0755`), project/CLI MCP servers (`.mcp.json`, `.factory/mcp.json`, `.gemini/settings.json`, `.cursor/mcp.json`, `.claude/settings.local.json`), scheduled CLI/command exit conditions, and setup/run/teardown scripts; all filesystem paths use `files::safe_join`, `files::validate_slug`, and `worktree::resolve_contained_worktree` (banning non-literal `.join(` outside `files.rs`).

### B. Secrets & Identity Storage
- **Environment Variables (`env_vars` & `*_cli.extra_env`)**: All values written to `env_vars` (secret or non-secret) and `*_cli.extra_env` are encrypted with AES-256-GCM prior to SQLite storage — under Relay-issued per-scope keys (`account:*`, `org:*`, `project:*`, `info="{scope}:{scope_id}"`, AAD `scope|scope_id|key`) when signed in, or per-install `local_env.key` (`0600`, `enc:local:v1:...`, excluded from `sync_outbox`) pre-login and promoted on login.
- **File Permissions & Cloud Identity**: WorkOS S256 PKCE OAuth (`127.0.0.1:4666` with `Host` + cancel nonce checks) stores non-secret user/org metadata in `cloud_identity` inside `superconsole.db` (`0600` inside `0700` `app_data_dir`), while session/install keys live in `0600` `session.key`, `local_env.key`, `mcp.key`, and `gateway.key` and cloud endpoints remain RAM-only (`ZeroizeOnDrop`).
