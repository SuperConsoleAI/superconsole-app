# CODEBASE.md

File index for fast navigation. Read ARCHITECTURE.md first.

## Rust backend (src-tauri/src/)

| File | One-liner |
|------|-----------|
| `main.rs` | Entry point, calls `superconsole_lib::run()`. Don't touch. |
| `lib.rs` | All `#[tauri::command]` handlers, plugin registration, app setup (DB init, vector memory init, scheduler/remote spawn, `close_remote_tab`, `open_workspace_window`, startup `/v1/session/refresh`, Workspace Trust approval, constrained `eval_webview`, `reveal_item_in_workspace`). Also hosts the `superconsole mcp --session <token>` CLI subcommand that boots `mcp_server.rs`. |
| `worker_client.rs` | Cloudflare Relay Worker client (`superconsole-relay`). Exchanges WorkOS OAuth S256 PKCE codes (`/v1/session`), refreshes device sessions (`/v1/session/refresh`), submits debounced usage (`/v1/usage`) and account deletion (`DELETE /v1/account`), sanitizes errors, and holds RAM-only `ZeroizeOnDrop` endpoint caches (`CENTRAL_ENDPOINT_CACHE`, `USAGE_ENDPOINT_CACHE`). |
| `db/` | SQLite via rusqlite. Consolidated database `superconsole.db` (60 canonical tables + caches) structured across modular domain submodules: `mod.rs` (`Db` struct, `init`, re-exports, tests), `types.rs` (shared structs & models), `approvals.rs` (bot approval gates, sensitive redaction, allowlists), `usage.rs` (usage events & metric queries), `bots.rs` (bot CRUD, weekly spend, templates, runs), `sessions.rs` (session history, chat sessions, logs, archiving & deletion with `agent_id` preservation), `workspaces.rs` (workspaces, orgs, worktrees, jobs, tasks, inbox, env vars, cached org/project members), and `schema/` (`localdb.rs`, `centraldb.rs`, `userdb.rs`, `usagedb.rs`). Migrations are idempotent blocks in `Db::init` and `provision_local_database`. |
| `vector_memory.rs` | Pure-Rust Native AI Semantic Vector Memory (RAG) store (`VectorMemoryStore`). Stores float vectors as `F32_BLOB(3)` / BLOBs in the `memory_vectors` table of `superconsole.db`. Sub-millisecond in-memory cosine similarity search, upsert, delete, prune, and clear operations. |
| `usage.rs` | 5-tier token and cost aggregation engine (`project_usage`, `org_usage`, `user_usage`, `account_usage`, `agent_usage`), debounced Relay `POST /v1/usage` flushing (`DIRECT_USAGE_PIPELINE_ENABLED = false` by default), tracking input tokens, output tokens, `tokens_reasoning`, `tokens_prompt_cached`, and incremental delta calculations via `get_previous_session_usage`. Manages OpenRouter pricing synchronization. |
| `userdb.rs` | User-defined database abstraction and management, dynamic schema queries, AES-256-GCM encrypted token storage on disk (`account:<uid>` key only; fails closed if missing), and SQLite table inspection. |
| `localdb.rs` | Embedded SQLite Studio backend for inspecting and querying local databases (`list_localdb_tables`, schema retrieval, vector table support). Release builds enforce `SQLITE_OPEN_READ_ONLY` + `PRAGMA query_only = ON` and read-only UserDB query filtering (`debug_*` gated to `debug_assertions`). |
| `pty.rs` | PTY sessions via portable-pty. `SessionManager` map keyed by session id string. CLI presets in `cli_command(cli, workspace, resume_id)` (claude/droid/codex/antigravity/shell) incl. per-CLI direct resume flags (`claude --resume <UUID>`, `codex resume <UUID>`, `agy -c`). `.env` parsing, context-file detection, output reader thread → `pty-output` events, ring buffer and subscribers for remote companion streaming. On exit screen-scrapes usage and emits a `session-usage` event. |
| `cli_sessions.rs` | Reads native CLI transcripts off disk. Provides bidirectional synchronization for native tool configurations: Claude (`~/.claude/settings.json`), Codex (`~/.codex/config.toml` & `models_cache.json`), Factory Droid (`~/.factory/settings.json`), and Antigravity (`~/.gemini/antigravity-cli/settings.json`). |
| `files.rs` | Workspace-sandboxed path & file ops: `safe_join` (rejects traversal/symlinks/drive prefixes), `validate_slug`, and `.env` key/value injection validators (`validate_env_key`/`validate_env_value`). Also scaffolds `.superconsole/` write-if-missing starters on workspace create/import. |
| `scheduler.rs` | Cron parsing (`next_run`), 30s tick loop (`spawn`), `exec_in_workspace` = the ONE headless executor (scheduler + HTTP + Telegram all use it). Enforces `BotRunGuard` + weekly budget caps (`bot_weekly_cost_usd`), Workspace Trust on command exit conditions, and `sync_project_mcp_trust` before CLI runs. |
| `agents.rs` | Agents = file-defined *definitions* in `.superconsole/agents/<name>/agent.md` + `SOUL.md` + `MEMORY.md`. SuperConsole catalog in Turso `agent_catalog`. Symlink-safe repo import/clone (`-c core.symlinks=false` + `strip_symlinks_recursive`) + `.superconsole-plugin` support. |
| `remote.rs` | Native compiled companion gateway on port 4665 (`tiny_http`, loopback `127.0.0.1` default with opt-in LAN, `Host` allowlist, restricted CORS, SHA-256 `api_tokens` + expiring per-device tokens, rate limiting, constant-time compare, all routes except `/health` authenticated, single-use 60s `SSE_TICKETS` via `/api/terminal/ticket`); fail-closed Telegram long-poll (`chat_id` + `from.id` allowlists, redacted outbound text), bot approval gates, HTTP webhooks, and Gmail polling. |
| `auth.rs` | WorkOS loopback OAuth (`127.0.0.1:4666`) with S256 PKCE, loopback `Host` check + cancel nonce, zero OS Keychain dependency (session in `cloud_identity`, tokens in `0600` `session.key`), Relay-issued `KEYRING` + `local_env.key` pre-login re-scope/promotion, and account deletion (`delete_account` + local wipe). |
| `cloud.rs` | Turso remote client: pure async libSQL 0.9 via Hrana protocol (`default-features = false, features = ["remote", "tls"]`) + RAM-endpoint HTTP client (`turso_config`, `turso_execute`, `rows`, `cell_text`, `cell_opt`). `dotenvy` and env/build secret fallbacks are gated to `#[cfg(any(debug_assertions, test))]`. |
| `crypto.rs` | AES-256-GCM encrypt/decrypt with Relay-issued per-scope keys (`account:*`, `org:*`, `project:*` via HKDF `info="{scope}:{scope_id}"`) in RAM `KEYRING` + per-install `0600` `local_env.key` (`enc:local:v1:...`) pre-login; scope-bound `env_vars`, `*_cli.extra_env`, and UserDB token encryption verified byte-identical across Rust, Relay, and Web. |
| `git.rs` | Handles local Git operations via shell commands (status, commit, push, auto-clearing `index.lock`). Wraps commands in `spawn_blocking` to avoid blocking the Tauri async runtime. |
| `device_sync.rs` | Bidirectional Multi-Device Sync Engine v2 (SYNC S1, Phases 1–9, `CURRENT_SCHEMA_VERSION = 2`). Manages local bookkeeping (`sync_state`, `sync_outbox`, `sync_row_ids`, `sync_conflicts`, `_sync_loop_guard`), dynamic trigger generation, HLC total ordering, push debouncing (120s idle / 5m max), pull intervals (3m active / 15m bg), write budget meters (200k/day), Hrana batch chunking (200 stmts/request), file bodies credential pattern redaction, and managed root scaffolding. |
| `sync_manifest.rs` | Canonical 60-table sync manifest (`SYNC_MANIFEST`) + `agent_usage`. Categorizes all live schema tables across 7 synchronization modes (`M`=Merge, `A`=Append, `D`=Derived, `K`=Device-keyed, `P`=Platform-owned, `C`=Catalog, `L`=Local-only), defines key columns, sibling foreign key translations, and secret column zeroizing rules. |
| `devices.rs` | Multi-device registration, hardware device ID derivation (`compute_hardware_device_id` via SHA-256 hash of OS machine id), online heartbeat tracking, and sync status telemetry. |
| `sync_manager.rs` | Legacy cloud catalog synchronizer: pulls `plugins`, `connector_catalog`, `mcp_catalog`, `commands_catalog`, and `hooks_catalog` from Turso into local `*_cache` tables on startup and periodic 30-minute intervals. |
| `llm.rs` | Strict Local-First LLM key CRUD per scope (account/org/project), `ensure_workspace_project` (locked + idempotent), `session_env` resolution, provider streaming adapters, `one_shot_completion`. Reads local SQLite first (0ms latency); syncs to CentralDB via Cloudflare Relay; hourly cached OpenRouter model fetching. |
| `chat.rs` | Native chat & bot chat: streams tokens via `chat-*` events through Anthropic/OpenAI-compatible/Gemini/OpenRouter adapters; cancellable; `tool_mode` and `reasoning` effort; system prompt from context files + connected services + skills/memory/wiki; native tool-calling loop via `mcp::execute`. Automatic 3-layer compaction writes `.superconsole/sessions/<session_id>.md` logs and seeds subsequent fresh bot sessions. |
| `context.rs` | On-demand project context files (brand/voice/style-guide etc.): `scan`/`read_body`/`search` over the workspace; surfaced to chat via the `context_*` MCP tools and the ContextDialog. |
| `commands.rs` | Cross-CLI + global slash commands: discovery/expansion shared across CLIs and native chat. |
| `mcp.rs` | In-process MCP tool layer: `ToolCtx` (signed via `0600` `mcp.key`), native bot tool gating via `bot_approvals` (`tool_args_sha256`, `BotRunGuard`, exact `shell:<cmd>` allowlists), `frame_untrusted_data` wrapper & caller auth-header stripping, `sync_project_mcp_trust` neutralization across CLI configs, credential pattern redaction, `ToolSpec` registry, BM25-lite tool search, `execute`, `native_ctx`. |
| `mcp_server.rs` | stdio JSON-RPC MCP server (launched by `superconsole mcp --session <token>`); proxies tool calls into `mcp::execute` with `tool_args_sha256` verification on approval retries. |
| `skills.rs` | Skills registry CRUD; local cache + Turso sync; injected into chat/CLI system prompt. |
| `memory.rs` | Long-term memory CRUD; local cache + Turso sync; injected into system prompt. |
| `wiki.rs` | Project wiki CRUD; local cache + Turso sync; injected into system prompt. |
| `rules.rs` | Workspace rules CRUD; reads/writes `.superconsole/rules/` markdown rule definitions. |
| `session_logs.rs` | Session log ingestion and summaries for workspace audit trails. |
| `hooks.rs` | Lifecycle hook & Workspace Trust verifier. Inspects/hashes `.superconsole/hooks/*.sh`, project MCP configs, and workspace scripts (`workspaces.trusted` + `trusted_hashes`); executes hooks non-blocking (10s timeout, never `chmod 0755`) only when SHA-256 matches approved trust state. |
| `plugins.rs` | Plugin marketplace backend. Local catalog CRUD + `preview_plugin_install` / `preview_plugin_from_url` pre-install preview (`build_plugin_preview`) before writing skills/MCPs/hooks. Cloud submissions default to `moderation_status = 'pending'`. |
| `team.rs` | Strict Local-First org + project membership and invitation CRUD (`org_members`, `project_members`). Zero-latency local reads with cloud dual-write via Cloudflare Relay. |
| `connectors.rs` | Strict Local-First connector registry (`REGISTRY`), encrypted credential CRUD with per-scope validation, local SQLite cache, and cloud dual-write. |

Config: `tauri.conf.json` (window/titlebar/updater/bundle), `capabilities/default.json` (permissions), `Cargo.toml` (deps). Cloud config in gitignored root `.env`.

## Frontend (src/)

| File | One-liner |
|------|-----------|
| `main.tsx` | Renders `RouterProvider`. |
| `router.tsx` | Route tree, `Shell` layout (sidebar + topbar + tabstrip + terminal host), `Welcome`, dashboard mode, multi-window listener (`open-workspace-window`), and remote tab synchronization (`handleRemoteCloseTab`, `handleRemoteTab`). |
| `index.css` | THE design system: all color tokens (light + dark), fonts, radii. |
| `lib/server-ipc.ts` | Development companion gateway Vite plugin (used in `npm run tauri dev` for fast TypeScript HMR; in shipped builds, `remote.rs` serves companion endpoints natively from the binary without Node.js). Implements HKDF-derived scoped AES-256-GCM secret encryption mirroring `crypto.rs`. |
| `lib/api.ts` | Every backend command as a typed function + all shared types (`Workspace`, `Organization`, `OpenrouterModel`, `CliRunnerConfig`, `CliConfigInfo`) + remote bridges. |
| `lib/cli-models.ts` | Shared CLI models catalog matching `cli-models.md` with dynamic reasoning effort tiers (`Low`, `Medium`, `High`, `Extra High`, `Max`, `Ultra`, `off`). |
| `lib/workspace-context.tsx` | Global state: workspaces, orgs, tabs per workspace, live sessions, canonical resume tab resolution (`openResumeTab`). |
| `lib/auth-context.tsx` | Cloud identity state: WorkOS user, orgs, active cloud org. |
| `lib/utils.ts` | Utility functions (`cn()`, workspace filters). |
| `components/mobile/MobileShell.tsx` | Touch-optimized companion shell root, view switcher, and organization switching with multi-window isolation. |
| `components/mobile/MobileTerminalView.tsx` | Mobile terminal viewport powered by `xterm.js`, bidirectional SSE streaming, virtual keyboard accessories (`Ctrl+C`, `Tab`, `Esc`), and inline stop execution. |
| `components/mobile/MobileChatView.tsx` | Mobile chat interface with real-time SSE token streaming, markdown formatting, and syntax highlighting. |
| `components/mobile/MobileModelPickerSheet.tsx` | Interactive bottom sheet for selecting CLI models and dynamic reasoning effort tiers. |
| `components/mobile/MobileKeyboardAccessory.tsx` | Virtual keyboard accessory row with quick terminal control keys. |
| `components/mobile/MobileMessageInput.tsx` | Bottom chat and terminal prompt input with dynamic stop execution button. |
| `components/mobile/MobileInboxView.tsx` | Mobile feed for inbox items, reviews, and prompt dispatch. |
| `components/mobile/MobileTasksView.tsx` | Mobile task scheduler and job monitoring view. |
| `components/mobile/MobileTaskDetailView.tsx` | Detailed task inspection and execution sheet on mobile. |
| `components/mobile/MobileSessionsView.tsx` | Mobile session history browser with deduplicated canonical session resumes. |
| `components/mobile/MobileWorkspaceSheet.tsx` | Bottom sheet for switching workspaces and projects. |
| `components/mobile/MobileDiffSheet.tsx` | Git diff inspector and patch review sheet for mobile. |
| `components/mobile/MobileEnvironmentsSheet.tsx` | Mobile environment variables and secret viewer. |
| `components/bot/BotsView.tsx` | SuperBots multi-column desktop layout (SuperBotsSidebar, BotChatView, BotInspectPanel). |
| `components/bot/BotChatView.tsx` | Bot-scoped conversational chat interface with compaction summary seeding and session management. |
| `components/bot/ApprovalCard.tsx` | Inline gate approval/denial card displaying redacted parameters with action buttons. |
| `components/bot/HandoffCard.tsx` | Visual indicator for bot-to-bot delegation and agent handoff events. |
| `components/bot/BotActivityView.tsx` | Historical bot runs, compaction markdown logs, and token/cost breakdown. |
| `components/TerminalView.tsx` | Desktop xterm.js terminal instance per tab with WebGL renderer, Nerd Font, and live `/` autocomplete. |
| `components/StatusFooter.tsx` | Bottom status bar with transparent CLI model chip and dynamic reasoning effort chip (`Low`, `Medium`, `High`, `Max`) linked directly to native tool configs. |
| `components/CliModelPicker.tsx` | Dropdown selector for CLI model and reasoning effort. |
| `components/ComposerPlusMenu.tsx` | Reusable `[+]` menu component used by ChatComposer and TerminalView. |
| `components/ChatView.tsx` | Native streaming chat view, tab-per-session, with session usage stats and inline title renaming. |
| `components/ChatComposer.tsx` | Boxed composer with model selector, live reasoning detection, agent mode, attachments, and slash `/` autocomplete. |
| `components/SessionUsageCost.tsx` | Dialog displaying granular prompt, completion, and reasoning token metrics with inline chat title renaming. |
| `components/TopBar.tsx` | macOS traffic light safe area, sidebar toggle, dynamic title suffix, and dashboard transparency. |
| `components/Sidebar.tsx` | Collapsible sidebar with width `w-60`, workspace context menu flags, and org switcher. |
| `components/localdb/` | LocalDB Studio suite for live exploration and querying of `superconsole.db` tables, including `memory_vectors`. |
| `components/UsageView.tsx` | Analytics dashboard displaying 5-tier token usage and cost metrics across accounts, orgs, projects, and sessions. |
| `components/ProviderIcon.tsx` | Delimiter-aware brand icon selector (Claude, Gemini, Codex, Grok, Kimi, Meta, Pi, GithubCopilot). |
| `components/settings/CLIcommands.tsx` | Multi-tier CLI agents configuration management (21 runners across Project, Org, Account) with priority ordering and model/effort selection. |
| `components/settings/models.tsx` | Scoped LLM provider keys and live 2026 flagship model catalog with 600s cache TTL, provider verification, and zero ciphertext fallback. |
| `components/settings/UserDBSection.tsx` | Private BYODB Turso database credentials, connection testing, schema provisioning, off-platform toggle, and direct sync execution. |
| `components/settings/DeviceManager.tsx` | Multi-device registration, hardware fingerprinting, active session management, and host system monitors. |
| `components/settings/SubscriptionQuotasCard.tsx` | Subscription status, plan tier limits, model usage quotas, and token caps. |
| `components/settings/SystemResourceMonitor.tsx` | Host system resource utilization (CPU, memory, disk, network) for local developer diagnostics. |
| `components/settings/DeviceSyncStatusCard.tsx` | Live replication sync status, sequence cursors, pending outbox counts, and mirror capacity gauges. |
| `components/settings/presets.tsx` | Manage active CLI presets and launchers across workspaces and organizations. |
| `components/settings/profile.tsx` | User profile management, bio editing, avatar customization, and off-platform isolation. |
| `components/settings/environment.tsx` | Multi-tier scoped environment variables (`account`, `org`, `project`) with automatic disk `.env` sync. |
| `components/SettingsPage.tsx` | /settings page with horizontal flex navigation, automatic sidebar auto-collapse, and descriptive subtitles for every settings tab. |

## Dependency edges that matter

- `router.tsx` → context + all desktop feature components + mobile companion routing. Feature components → `lib/api.ts` only.
- `server-ipc.ts` ↔ `MobileTerminalView.tsx`: HTTP SSE streaming and remote input injection.
- Backend: `lib.rs` → all modules; `scheduler.rs` ↔ `remote.rs`; `cli_sessions.rs` ↔ native CLI config paths on disk.

## Entry points per feature

- New companion endpoint → handler in `server-ipc.ts` → method in `api.ts` → mobile component.
- New CLI preset / runner → `pty.rs::cli_command` + `cli_sessions.rs` config sync + `BUNDLED_CLI_AGENTS` in `CliAgentsSection.tsx` + `CLI_MODELS` in `cli-models.ts`.
- Pre-run model/effort change → `StatusFooter.tsx` / `CliModelPicker.tsx` → `api.updateCliConfig` → `cli_sessions.rs` writes disk config.
- Schema change (local) → `db/schema/localdb.rs` migration in `provision_local_database`.
- Schema change (cloud) → `db/schema/centraldb.rs` and `db/schema/userdb.rs` + Turso SQL migration statement.
