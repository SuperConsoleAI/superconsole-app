# SuperConsole Architecture & Data Flow

This document explains the data lifecycle and sync flow between the local filesystem, companion streaming gateway, local SQLite database, and the Turso cloud database.

## 1. Core Philosophy: Local-First
SuperConsole is designed to be **local-first** and **offline-capable**.
- **Source of Truth**: The actual content (e.g., the prompt instructions in `SKILL.md` or `agent.md`) lives in plain text markdown files inside your project's `.superconsole/` directory.
- **Local DB**: A local SQLite database (`superconsole.db`, consolidated across over 60 canonical tables) indexes this metadata (names, tags, authors, active status, vector memory embeddings, multi-tier CLI configs, pricing cache, and local member/connector caches) so the UI can query it instantly with 0ms latency without network calls.
- **Three-Tier Cloud DB Architecture**:
  1. **CentralDB** (Behind Cloudflare Relay Worker): Global catalog, platform auth, organizations, and encrypted credentials. Mutating/scoped routes run behind Relay ACLs (`authorizeScopeAccess`); read-only bootstrap endpoints live in client RAM only (`ZeroizeOnDrop`).
  2. **UsageDB** (Relay-Mediated Telemetry `POST /v1/usage`): Dedicated telemetry database (`project_usage`, `org_usage`, `account_usage`, `user_usage`, `agent_usage`; `show_usage` defaults to `0`). Client rollups batch on a 120s debounce to `POST /v1/usage`, which recomputes cost server-side and enforces caps (`DIRECT_USAGE_PIPELINE_ENABLED = false`).
  3. **UserDB** (Private BYODB Replica): User's self-hosted Turso database for multi-device sync of workspaces, agents, sessions, and project file bodies. Credentials are AES-256-GCM encrypted on disk under `account:<uid>` (`KEYRING`).

---

## 2. The Layers of State

When you look at the UI (e.g., the Skills Dialog), the backend (`list_skills`) resolves state from the local filesystem and the indexed database:

1. **The Filesystem (`.superconsole/skills/`)**
   - We scan the local directory for installed files (`SKILL.md`).
2. **The Local Index (`project_skills` table)**
   - We look up the local SQLite database to find user-specific toggles (like whether a skill is `active` or not) and ownership metadata (`author`, `catalog_id`).
3. **Synced File Bodies (`file_bodies` table)**
   - When skills are synced from another device or collaborator via `userdb`, `file_bodies` rows are synchronized and materialized directly onto the filesystem, keeping `.superconsole/skills/` consistent across machines.

---

## 3. The Lifecycle of an Entity (e.g., A Skill)

### A. Installation (e.g., `install_plugin` or `materialize_skill_to_workspace`)
When you install a skill:
1. **Download**: The raw markdown is fetched from GitHub (or the local library) and written to `.superconsole/skills/<name>/SKILL.md`.
2. **Local Index**: `upsert_skill_index` is called to insert a row into the local `project_skills` table. It captures the description, tags, author, and sets `active = true`.
3. **Cloud Push**: `push_skill_to_cloud` is spawned as a background task. It makes a network request to Turso to insert/update the row in `project_skill_index`. (This is done in the background so the UI doesn't freeze waiting for the network).

### B. Updating (e.g., `update_skill`)
When you edit a skill in the UI:
1. **File Write**: The new markdown content is saved to the local file.
2. **Local DB Update**: `upsert_skill_index` updates the local database. We use SQL `COALESCE` and `CASE` statements to ensure we don't accidentally erase metadata (like the author) if it wasn't provided in the update payload.
3. **Cloud Push**: `push_skill_to_cloud` updates the Turso row so coworkers see the updated tags or description.

### C. Deletion (e.g., `delete_skill`)
When you click delete:
1. **File Deletion**: The local markdown file and folder are deleted from the disk.
2. **Local DB Deletion**: The row is deleted from the `project_skills` table to ensure it instantly disappears from the UI, and corresponding `file_bodies` entries are removed.
3. **Cloud Deletion**: `delete_skill_from_cloud` sends a `DELETE` query to Turso.

---

## 4. Multi-Device Synchronization Engine (`device_sync.rs` & `sync_manifest.rs`)

SuperConsole features a robust, local-first bidirectional synchronization engine (**SYNC S1**) that mirrors workspace state, project files, agent configurations, and environment variables across multiple desktop and mobile devices via the user's private Turso database (`userdb`).

### A. Core Architecture & Local Bookkeeping
The sync engine operates completely in the background without blocking the UI or main thread:
1. **Local Tables (`superconsole.db`)**:
   - `sync_outbox`: Queue of local mutations awaiting transmission to Turso. Rapid consecutive edits to the same row coalesce into a single entry.
   - `sync_row_ids`: Maps local autoincrement primary keys (`id`) to stable, distributed UUIDs (`_sid`). This registry is **permanently preserved** across resets to avoid duplicate cloud rows.
   - `sync_state`: Tracks sync enable flags, target device IDs, clock counters, daily write budget meters, and cursor sequences (`last_pulled_seq`).
   - `sync_conflicts`: Records losing row data when a Last-Write-Wins (LWW) conflict occurs, enabling 1-click historical restoration in the UI.
   - `_sync_loop_guard`: In-memory temporary loop suppression flag preventing incoming remote mutations from re-triggering local outbox entries.

2. **Remote Replica Tables (Cloud Turso)**:
   - `sync_changes`: Shared append-only change log recording `seq`, `table_name`, `row_key`, `device_id`, `op`, and `hlc`.
   - `sync_devices`: Registry of active member devices, last seen timestamps, and sequence cursors.
   - `sync_meta`: Stores cloud epoch IDs and metadata for validating schema versions.

### B. Synchronization Modes & Manifest (`sync_manifest.rs`)
All 60 live canonical database tables are governed by `sync_manifest.rs` under 7 sync modes:
- **`M` (Merge / LWW by HLC)**: Workspaces, Jobs, Agents, Inbox, Devices, Env Vars.
- **`A` (Append)**: Audit logs, session logs, and event histories.
- **`D` (Derived)**: Aggregates and usage rollups recomputed locally.
- **`K` (Device-keyed)**: Cloud identity, local daemon tokens.
- **`P` (Platform-owned)**: Organizations and teams.
- **`C` (Catalog)**: Remote catalogs, templates, and public indexes.
- **`L` (Local-only — NEVER synced)**: `chat_messages`, `chat_threads`, `chat_sessions`, `session_history`, `memory_vectors`, `model_pricing_cache`, `userdb` credentials, `workspaces.trusted`/`trusted_hashes`, and `deletion_safety:%` inbox rows. Unkeyed `env_vars` (`enc:local:v1:...` / `scope_id = 'local'`) and local `*_cli.extra_env` are also excluded from `sync_outbox` until promoted on login.

### C. Timing, Throttling & Safety Budgets
- **Push Debounce (120s idle / 5m max)**: Local changes coalesce quietly on disk. The engine waits for 2 minutes of typing inactivity (`push_debounce_ms = 120000`). If editing continues without a 2-minute break, a 5-minute fallback (`push_max_interval_ms = 300000`) forces a batch push.
- **Hrana Batch Chunking**: Statement payloads sent to Turso via libSQL Hrana protocol are chunked into 200 statements per HTTP request, preventing gateway batch rejection.
- **Pull Scheduling**: Polls Turso every **3 minutes** while the app window is active and focused, and every **15 minutes** in the background. Pulls execute immediately upon application boot and window focus.
- **Write Budget & Limits**: Default limit of 200,000 writes/day protects Turso free-plan quotas. If reached, outbound pushes pause safely and an alert is delivered to the Inbox. Mirror storage is tracked against a 5 GB ceiling, triggering warnings at ≥70% and halting large file bodies (>1 MB) at ≥90%.

### D. File Bodies, Workspace Trust & Managed Roots
- **File Bodies (`.superconsole/`)**: Agents, skills, memory, rules, and hook files are tracked via SHA-256 change detection (`scan_workspace_file_bodies`), skipping symlinks (`symlink_metadata`) and `.env*`/`*.pem`/`*.key` files. Files >256 KB are chunked; files >1 MB are skipped with warning. Hook scripts are written non-executable (`0644`, no `chmod 0755`) and gated by local Workspace Trust SHA-256 approval (`workspaces.trusted` + `trusted_hashes`).
- **Managed Roots (`<app_data>/projects/<sid>/`)**: Projects arriving on a secondary device without an existing local folder scaffold a managed root directory. Local folder linking merges remote files via LWW while archiving superseded versions in `sync_conflicts`.

### E. Unified Multi-Tier Environment Variables (`env_vars`)
- The legacy `settings` key-value table was completely deprecated and replaced by the unified `env_vars` table and `api_tokens`.
- Environment variables operate across three scopes: **`account`** (per-user / `'local'` pre-login), **`org`** (shared across team projects), and **`project`** (workspace specific). Every row is stored encrypted (`enc:v1:...` or pre-login `enc:local:v1:...`).
- Project environment variables are dual-synchronized: modifying variables in Project Settings writes encrypted rows to `env_vars` and updates workspace disk `.env` files after validating keys (`^[A-Za-z_][A-Za-z0-9_]*$`) and rejecting `\n`/`\r`/`\0` (logging `sync_conflicts` on invalid remote values).

---

## 5. Native Vector Memory & Semantic Retrieval (`vector_memory.rs`)

1. **Storage**: Vectors generated by embedding models are serialized as float byte buffers (`F32_BLOB(3)`) and persisted in the `memory_vectors` table of `superconsole.db`.
2. **Search**: Pure-Rust in-memory cosine similarity computes distance across all vectors in the active category or workspace. Search operates in sub-millisecond latency without requiring external vector DB services.
3. **Inspection**: LocalDB Studio (`LocalDBStudio.tsx`) allows inspecting and querying `memory_vectors` alongside canonical tables (**read-only** `SQLITE_OPEN_READ_ONLY` + `PRAGMA query_only = ON` enforced in release builds).

---

## 6. 5-Tier Usage Rollup & Relay-Mediated UsageDB Pipeline (`usage.rs`)

1. **Ingestion**: When native chat or CLI sessions exit, token counts and costs are scraped or retrieved from provider events.
2. **5-Tier Local Rollup**: Atomic database transactions aggregate metrics across 5 tiers (`project_usage`, `org_usage`, `user_usage`, `account_usage`, `agent_usage`; `show_usage` defaults to `0`).
3. **Reasoning & Prompt Caching**: Tracks `tokens_reasoning` and `tokens_prompt_cached` separately for precise pricing.
4. **Resume Delta Calculations**: When a session is resumed via `claude --resume`, `codex resume`, or `agy -c`, `get_previous_session_usage` subtracts previously logged counts to record only the net delta.
5. **Relay-Mediated Telemetry (`POST /v1/usage`)**:
   - After updating local SQLite, `flush_pending_usage_to_relay` batches rollups every 120 seconds to authenticated Relay `POST /v1/usage`, which recomputes USD cost server-side and enforces monotonicity & caps (`P4-07`, `P5-06`).
   - Direct `UsageDB` write tokens are withheld by default (`ENABLE_DIRECT_USAGE_DB_ENDPOINT !== "true"`, client `DIRECT_USAGE_PIPELINE_ENABLED = false`).

---

## 7. Zero OS Keychain Authentication & Scoped Keyring (`auth.rs` & `crypto.rs`)

1. **S256 PKCE Loopback OAuth**: WorkOS returns authorization codes to `127.0.0.1:4666` (enforcing `Host` check, state, S256 PKCE `code_verifier`, and per-attempt cancel nonce) and exchanges them at Relay `POST /v1/session`.
2. **Session Persistence**: Non-secret profile/org metadata persists in `cloud_identity`; device session tokens persist in `0600` `session.key`.
3. **Relay-Issued Scoped Keyring & Pre-Login Promotion**: Relay derives per-scope keys (`account:*`, `org:*`, `project:*` via HKDF-SHA256 `info="{scope}:{scope_id}"`) and delivers them strictly into RAM (`KEYRING`). Pre-login local secrets encrypt under `0600` `local_env.key` (`enc:local:v1:...`) and promote cleanly under `account:<uid>` at login.
4. **Zero Popups**: Eliminates system keychain dialogs and client-embedded root secrets entirely.

---

## 8. Bidirectional PTY Streaming & Remote Tab Synchronization

```mermaid
sequenceDiagram
    autonumber
    actor Mobile as Companion Device (Phone/Tablet)
    participant Host as Host Gateway (remote.rs / server-ipc.ts)
    participant PTY as Host PTY Process
    participant Desktop as Desktop Mac App (router.tsx)

    Mobile->>Host: POST /api/terminal/ticket (Bearer token, sessionId)
    Host-->>Mobile: Single-use 60s ticket bound to sessionId
    Mobile->>Host: GET /api/terminal/stream?sessionId=...&ticket=...
    Host-->>Mobile: SSE Connection Established
    Host->>PTY: Reads stdout/stderr ring buffer
    PTY-->>Host: UTF-8 / ANSI escape sequences
    Host-->>Mobile: Event: "chunk", Data: ANSI stream
    Mobile->>Mobile: term.write() into active viewport

    Note over Mobile,Host: User types input or taps accessory key
    Mobile->>Host: POST /api/terminal/input (Bearer token, { data: "npm test\n" })
    Host->>PTY: write to stdin

    Note over Mobile,Desktop: User closes terminal session on mobile
    Mobile->>Host: POST /api/remote/close-tab (Bearer token, { workspaceId, sessionId })
    Host->>PTY: Terminate child process
    Host-->>Desktop: SSE close-tab / Tauri remote-close-tab event
    Desktop->>Desktop: closeTab(workspaceId, tabId) in real time
```

1. **Continuous Streaming**: Terminal output flows asynchronously over HTTP Server-Sent Events, decoupling client viewports from OS-specific IPC sockets.
2. **Interactive Controls**: Touch accessories (`Ctrl+C`, `Tab`, `Esc`, arrow keys) and bottom action buttons transmit keystrokes and control signals (`\x03`) without UI delays.
3. **State Convergence**: Tab closures and session terminations instantly synchronize between mobile companion and desktop screens.

---

## 9. Pre-Run CLI Model & Dynamic Reasoning Configuration Flow

```mermaid
flowchart LR
    A[StatusFooter / CliModelPicker] -->|Select Model & Effort| B[api.updateCliConfig]
    B -->|Tauri / HTTP IPC| C[src-tauri/src/cli_sessions.rs]
    C -->|Write ~/.claude/settings.json| D[Claude Code Config]
    C -->|Write ~/.codex/config.toml| E[Codex Config]
    C -->|Write ~/.factory/settings.json| F[Factory Droid Config]
    C -->|Write ~/.gemini/settings.json| G[Antigravity Config]
    C -->|Persist to SQLite| H[project_cli / org_cli / account_cli]
    H -->|Next CLI Run| I[Agent Spawns with Selected Model & Effort]
```

1. **Live System Inspection**: At boot, `cli_sessions.rs` inspects active configuration files and caches (`models_cache.json`, `settings.json`) to extract supported models and dynamic reasoning tiers (`Low`, `Medium`, `High`, `Extra High`, `Max`, `Ultra`).
2. **Inline User Selection**: Before running an agent, developers click the transparent model or reasoning effort chip in `StatusFooter.tsx`.
3. **Direct Config Injection**: Changing the model or effort immediately updates the native tool configuration file on disk, guaranteeing that when the terminal boots, the CLI agent runs with the exact intended configuration.
4. **Authoritative Priority**: Live capabilities in `model_pricing_cache` (`effort` JSON array) take precedence over static model name heuristics, ensuring models like Claude Haiku 5.5 expose their full reasoning tiers.

---

## 10. Multi-Window Organization Spawning & Window Isolation

1. **Window Request**: Selecting an organization from the companion switcher or desktop menu invokes `api.openWorkspaceWindow`.
2. **Uniqueness & Debouncing**: Tauri checks existing windows against the target label `org-<id>`. If the window is already active, it is focused rather than duplicated.
3. **Event Isolation**: SSE tab events and window listeners in `router.tsx` filter by `activeOrgId`, ensuring tabs and workspaces from Org A never leak into Org B.

---

## 11. SuperBots Execution Flow & Approval Gate Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor User as Human Supervisor (Desktop / Mobile / Telegram)
    participant UI as BotChatView / Scheduler
    participant Engine as Bot Chat Engine (chat.rs)
    participant Gate as Native Tool Gate (mcp.rs)
    participant DB as SQLite (src-tauri/src/db/)
    participant Disk as Workspace Disk (.superconsole/)

    Note over UI,Disk: 1. Bot Session Boot & Compaction Seeding
    UI->>DB: create_bot_chat_session(ws_id, project_id, bot_name)
    DB-->>UI: ChatSession (agent_id = bot_name)
    UI->>DB: get_latest_bot_compaction_summary(ws_id, bot_name)
    DB-->>UI: Summary from latest active session log
    UI->>Engine: Boot prompt with previous session summary context

    Note over Engine,DB: 2. BotRunGuard & Weekly Budget Verification
    Engine->>DB: acquire_bot_run_with_budget(ws_id, bot_name)
    DB-->>Engine: BotRunGuard (1 active run + 7-day rolling cost check)
    alt Active run exists or Cost >= budget_usd_weekly
        Engine-->>UI: Stop execution & pause bot (active run / budget ceiling)
    else Cost < budget_usd_weekly
        Note over Engine,Gate: 3. Execution & Sensitive Tool Call
        Engine->>Gate: execute_tool("connector_request", tool_args)
        Gate->>DB: redact_sensitive_json_str(tool_args) -> masked_args
        Gate->>DB: insert_bot_approval(raw tool_args + tool_args_sha256, redacted inbox summary)
        DB-->>Gate: approval_id (status: pending)
        Gate-->>UI: In-progress hold / ApprovalCard event
        Gate-->>User: Desktop Alert / Mobile Inbox / Fail-Closed Telegram (chat_id + from.id)

        Note over User,Gate: 4. Two-Surface First-Decision-Wins Resolution
        User->>DB: resolve_bot_approval(approval_id, "approved")
        DB-->>Gate: Approval transitioned to approved; verify tool_args_sha256 & single-use executed
        Gate->>Engine: Tool unblocked -> execute original unmasked tool_args
        Engine->>DB: record_bot_action(approval_id, action_result)
        Engine-->>UI: Stream assistant response
    end

    Note over Engine,Disk: 5. Compaction & Archiving
    Engine->>Disk: Write compaction markdown to .superconsole/sessions/<id>.md
    Engine->>DB: upsert_session_log(session_id, file_path, summary)
```

1. **Compaction Seeding**: Starting a new bot session automatically retrieves the preceding session's compaction summary, guaranteeing conversational and episodic continuity without infinite token growth.
2. **Untampered Execution with Redacted Presentation**: The gate preserves raw tool arguments for execution integrity while masking credentials and secrets (`Bearer`, `sk-*`, `ghp_*`) in audit logs and user notifications.
3. **Multi-Surface Resolution**: Approvals broadcast to desktop, mobile companion, and Telegram simultaneously; whichever surface resolves first immediately unblocks or aborts the gate.
4. **Single Source Cost Accounting**: `bot_weekly_cost_usd` counts spend from active, archived, and permanently deleted sessions alike, preventing evasion of weekly financial caps.
