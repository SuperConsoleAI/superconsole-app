# DESIGN_PRINCIPLES.md

Conventions used in this codebase. Match them when adding code.

## Naming

- React components: PascalCase files (`TerminalView.tsx`), one main export per file, named exports.
- Rust: snake_case modules per concern (`pty.rs`, `scheduler.rs`, `cli_sessions.rs`); commands are verbs (`start_session`, `list_jobs`, `close_remote_tab`).
- IPC pairing: Rust command `list_session_history` ↔ `api.listSessionHistory`. Keep names mirrored. Remote companion HTTP endpoints map cleanly (`/api/terminal/stream`, `/api/terminal/input`, `/api/chat/stream`, `/api/remote/close-tab`).
- Session ids: `"{workspaceId}:{cli}"` for CLI tabs, `"{workspaceId}:shell-{timestamp}"` for shells, and `"{workspaceId}:{cli}:resume:{cleanId}"` for resumed sessions.
- Tailwind: utility classes inline, merged with `cn()`. No CSS modules, no styled-components.

## State management

- One context for domain state (`WorkspaceProvider`), navigation state in the router (path params + search params), view-local state in components.
- Rule: if it must survive a route change or is read by 2+ routes → context. If it's a panel toggle/selection → search param. Otherwise → `useState`.
- Backend state: SQLite is the absolute source of truth for persistent data; `SessionManager` in Rust and `PtyManager` in `server-ipc.ts` handle live PTY execution.
- Single Canonical Session Identity: Resuming an existing session must reuse the canonical session ID rather than spawning new IDs or duplicating rows in `session_history`. Usage metrics compute net deltas against previous runs.

## Error handling

- Rust commands return `Result<T, String>` (stringified errors), surfaced to the UI as rejected promises.
- UI: user-actionable failures render inline (error banner in TerminalView, error text in dialogs); background/best-effort calls use `.catch(console.error)` or `.catch(() => {})` deliberately.
- Background loops (scheduler, telegram, http) never panic the app: errors are logged with `eprintln!` and the loop continues.
- Lock poisoning is treated as unreachable (`.lock().unwrap()`); mutexes are held briefly, never across awaits.
- Offline Fallback: When remote cloud queries fail or are unreachable, fall back gracefully to local SQLite caches (e.g. `db.get_cached_llm_keys`).

## UI / design system

- All colors via tokens in `index.css` (`bg-background`, `text-muted-foreground`, `bg-primary`...). Never hardcode hex in components — the only exception is the xterm theme and terminal chrome, which intentionally stays dark in both themes.
- Fonts: System fonts (e.g. SF Pro on macOS) combined with Archivo (UI), Lora via `.font-display` (headings/brand), JetBrains Mono via `font-mono` (paths, commands, code). Use proper typographic separators (en dash `–` over em dash `—`) for uniform UI text strings without unnecessary DOM nesting.
- Status colors: emerald = live/approved, destructive = errors/rejected, amber = deprecated models/warnings.
- Density: compact chrome (h-10 topbar, h-9 tabstrip, text-xs/13px), generous content areas.
- Reuse shadcn primitives from `components/ui/`; add new ones with the shadcn CLI, style on top with Tailwind.
- Icons: lucide everywhere for general UI, `@lobehub/icons` for modern AI provider and model brands, and `PresetIcon` for CLI brands.
- Mobile Companion UX: Touch-friendly accessory keyboard buttons (`^C`, `Tab`, `Esc`), inline stop triggers (`\x03` SIGINT) inside message inputs during execution, and responsive bottom sheets for model/effort selection.

## Backend conventions

- Every filesystem operation on workspace/user/LLM-controlled paths MUST go through `files.rs::safe_join` (and `files::validate_slug` / `worktree::resolve_contained_worktree` — non-literal `.join(` outside `files.rs` is banned and enforced by unit test). For SQLite queries, `SELECT` column lengths MUST precisely match the row mapping length to avoid swallowing `rusqlite::Error::InvalidColumnIndex`.
- Every workspace hook, project MCP config, and workspace script execution gates on local Workspace Trust (`workspaces.trusted` + `trusted_hashes` SHA-256 snapshot; `sync_project_mcp_trust` neutralizes untrusted `.mcp.json`/`.factory/mcp.json`/`.gemini/settings.json`/`.cursor/mcp.json`). Remote `jobs` always arrive with `enabled = 0` + an inbox approval item.
- Every headless agent execution goes through `scheduler::exec_in_workspace` (single funnel → inbox + telegram); the job's `run_mode` selects CLI print-mode vs chat one-shot (`BotRunGuard` + weekly budget held across agent runs and `chat_send` turns).
- Agent tools live in one place: add a `ToolSpec` in `mcp.rs` so both the native chat loop (`mcp::execute`) and the stdio MCP server expose it identically. Don't fork tool logic per transport.
- New CLI preset / runner: add it to `pty.rs::cli_command` (with its resume flag), `scheduler.rs::job_command`, `cli_sessions.rs` (native config sync + transcript locator), `BUNDLED_CLI_AGENTS` in `CliAgentsSection.tsx`, `CLI_MODELS` in `cli-models.ts`, and a preset icon.
- DB migrations: append idempotent `CREATE TABLE IF NOT EXISTS` / guarded `ALTER TABLE` blocks in `provision_local_database` (always ensure new columns are added to legacy databases to avoid silent query failures). Never edit existing migration blocks.
- DB Modular Architecture: Keep domain queries grouped into their respective submodules under `src-tauri/src/db/` (`approvals.rs`, `usage.rs`, `bots.rs`, `sessions.rs`, `workspaces.rs`). `mod.rs` re-exports `types::*` to maintain clean crate-wide backward compatibility.
- SuperBots Gate Payloads vs. Redacted Display: In `bot_approvals`, store the exact, untampered tool arguments in `tool_args` alongside `tool_args_sha256` so execution and stdio retries verify argument integrity upon approval. Always generate user-facing `inbox` items, notifications, and Telegram messages through `Db::insert_inbox_conn` / `redact_sensitive_patterns` / `redact_sensitive_json_str` to protect credentials.
- Single Source for Bot Expenditure: All bot cost queries must resolve through `bot_usage` and `bot_weekly_cost_usd`. Budget rollups must sum across active, archived, and deleted sessions to prevent budget bypass.
- Pre-Run CLI Configuration: Prior to execution, write selected models and reasoning effort tiers directly to native tool configuration files (`~/.claude/settings.json`, `~/.codex/config.toml`, `~/.factory/settings.json`, `~/.gemini/antigravity-cli/settings.json`) to guarantee exact runtime parameters.

## Cloud conventions

- All Turso SQL goes through `cloud.rs::turso_execute` with bound params — never interpolate user input. Read with `rows()`/`cell_text()`/`cell_opt()`.
- PTY/chat env injection reads local `*_cache` tables and `env_vars`; never query Turso on the hot path. After a cloud write, call `sync_manager::sync_on_update` for the affected entity.
- Secrets use AES-256-GCM via `crypto.rs`, Relay, and Web using Relay-issued per-scope keys (`account:*`, `org:*`, `project:*` via unified HKDF `info="{scope}:{scope_id}"`) and per-install `local_env.key` (`0600`) pre-login; never store plaintext `env_vars`, `*_cli.extra_env`, or client-side root secrets (`WORKOS_COOKIE_PASSWORD`/`SYNC_KEY_SEED_V1`). Connector creds are an encrypted JSON blob; a blank secret on update keeps the existing value.
- Resolution precedence is project → org → account/local → `.env` → skip. Project overrides org. Apply this consistently for keys, connectors, and environment variables.
- Scoped Environment Variables: Stored in `env_vars` table across three tiers: `account` (`scope_id = user_id` or `'local'` pre-login), `org` (`scope_id = org_id`), and `project` (`scope_id = ws.project_id`). The legacy `settings` table is deprecated and dropped.
- Project `.env` Dual-Sync: Modifying or reading a workspace `.env` syncs to `env_vars` (`scope = 'project'`); remote sync updates validate keys/values (`validate_env_key`/`validate_env_value` rejecting `\n`/`\r`/`\0` into `sync_conflicts`) before writing or removing keys in the local `.env` file on disk.
- Multi-Device Synchronization Engine:
  - Table mutations trigger automatic insertion into `sync_outbox` with HLC timestamps (`hlc_now()`). Unkeyed/local `env_vars` (`enc:local:v1:...` or `scope_id = 'local'`) and local `*_cli.extra_env` stay out of `sync_outbox` until promoted to `enc:v1:...` on login.
  - Outbox coalescing merges rapid bursts within 120s into minimal single-row pushes.
  - Hrana transactions are strictly chunked to <=200 statements per batch to avoid cloud gateway timeouts.
  - Daily write ceiling is safety-capped at 200,000 Turso writes/day.
  - File root synchronization (`sync_manifest.rs`) skips symlinks (`symlink_metadata`), excludes `.env*`/`*.pem`/`*.key` files and secret patterns, tracks SHA-256 digests of `.superconsole/{agents,skills,rules,mcp}` files, and replicates file bodies cleanly across machines via LWW.
- Cloud schema lives in Drizzle (`superconsole-web/drizzle/`) — append migrations + journal, never edit applied ones; mirror with an idempotent `ensure_*` table guard on the Rust side.
- Registries (LLM providers, connectors) are mirrored across Rust backend, TypeScript frontend, and web portal.

## What to avoid

- **Never use legacy `settings` table**: All configuration and scoped variables belong in `env_vars` or `api_tokens`.
- **Never mask execution payloads in `bot_approvals`**: Only mask strings intended for display, notifications, or logs. Altering `tool_args` corrupts API and command execution upon human approval.
- **Never delete `usage_events` on session deletion**: `delete_session_permanently` must only purge session rows, chat messages, and `.superconsole/sessions/<id>.md` disk files. Usage events and lifetime cost counters must remain intact for auditability.
- **Never bypass `sync_outbox` triggers on syncable tables**: Mutations to syncable tables must populate `sync_outbox` so changes propagate cleanly across devices.
- **Never execute unchunked Hrana batches > 200 statements**: Large unchunked batches cause Turso HTTP timeouts.
- **Never use loose substring checks for provider brand icons**: Avoid `m.includes("pi")` because `"anthropic".includes("pi")` evaluates to `true`. Always use strict delimiter checks.
- **Never hardcode static reasoning bans on live models**: Give live `model_pricing_cache` reasoning capabilities (`effort` JSON array) authoritative priority over static model name heuristics.
- Don't render terminals inside route outlets (kills sessions on navigation).
- Don't call `invoke()` outside `lib/api.ts`.
- Don't add component state for things already representable as search params.
- Don't hand-edit `components/ui/` or `src-tauri/icons/`.
- Don't introduce new global stores (redux/zustand) — context + router is enough at this size.
