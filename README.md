# SuperConsole

An agentic workspace desktop application and mobile companion engine. SuperConsole runs isolated terminal sessions, native chat, and headless cron jobs across local workspaces, with an in-process gateway for real-time bidirectional PTY streaming on mobile companion devices. An optional cloud layer (WorkOS identity + Turso) syncs org/project config, team membership, LLM keys, and connectors, while a companion web portal manages that same cloud state from any browser.

Built with Tauri 2 (Rust) + React 19. Mac-first, `<30MB` native build.

## Features

- **Terminals & True PTY Streaming**: Real PTY sessions (xterm.js, WebGL renderer + bundled JetBrains Mono Nerd Font) per workspace, running multiple CLIs concurrently (Claude, Droid, Antigravity, Codex, shell). Direct multi-CLI resume support (`claude --resume <UUID>`, `codex resume <UUID>`, `agy -c`). Per-tab status footer with git diff stat, files toggle, branch, post-exit token·cost, and an optional rich-text input with live `/` slash-command autocomplete.
- **Mobile Companion Shell & Touch Terminal**: A dedicated responsive touch shell (`src/components/mobile/`) powered by the local gateway (`src/lib/server-ipc.ts`). Delivers true bidirectional PTY streaming over HTTP Server-Sent Events (`/api/terminal/stream`), touch accessory keys (`Ctrl+C`, `Tab`, `Esc`, `↑`, `↓`, `|`, `/`, `-`, `~`), and an inline stop button (`\x03` SIGINT) during active execution. Includes full mobile sheets for Git diff review, task details, environment variables, and model switching.
- **Real-Time Cross-Device Tab Synchronization**: Opening or closing tabs on mobile companion viewports dispatches remote actions (`api.closeRemoteTab` / `api.openRemoteTab`), opening, focusing, or terminating matching desktop workspace tabs in real time without orphaned processes.
- **Pre-Run CLI Model & Dynamic Reasoning Configuration**: Transparent model and reasoning effort chips (`Low`, `Medium`, `High`, `Extra High`, `Max`, `Ultra`, `off`) in `StatusFooter.tsx` and `CliModelPicker.tsx` that write directly to native tool configuration files on disk (`~/.claude/settings.json`, `~/.codex/config.toml`, `~/.factory/settings.json`, `~/.gemini/antigravity-cli/settings.json`) before running agent executions.
- **Multi-Tier CLI Runner Configuration**: Cascading configuration hierarchy (`Project Config` → `Org Config` → `Account Config` → `Bundled Defaults`) managed in Settings (`src/components/settings/CLIcommands.tsx`), with pre-run model selection, prompt transports (`argv` vs `stdin`), hooks, and support for 21 CLI runners.
- **SuperBots Autonomous Agent Platform**: First-class autonomous bot agents with defined identities, behavior guidelines, and long-term episodic memory located in `.superconsole/agents/<bot_name>/` (`agent.md`, `SOUL.md`, `MEMORY.md`).
  - **Compaction-Seeded Chat Sessions**: Fresh bot chat sessions (`create_bot_chat_session`) automatically seed context from the previous session's markdown compaction log (`.superconsole/sessions/<session_id>.md`).
  - **Native Approval Gates & Safety Redaction**: Sensitive tools (system commands, external connectors, `SOUL.md` edits) require approval stored in `bot_approvals` with untampered payloads, surfaced via desktop UI (`ApprovalCard`), mobile companion inbox, or Telegram bot with two-surface first-decision-wins conflict resolution. API tokens and credentials (`Bearer`, `sk-*`, `ghp_*`) are automatically masked in notifications and audit logs.
  - **Weekly Budget Caps & Autostop**: Per-bot weekly expenditure limits (`budget_usd_weekly`). Central cost tracking (`bot_weekly_cost_usd`) aggregates spend across active, archived, and deleted sessions, pausing bot execution when caps are exceeded.
  - **Safe Session Lifecycle**: Soft archiving preserves message history and cost data; permanent delete safely purges session records, messages, and disk markdown logs without impacting lifetime usage accounting or touching outside files.
- **Native AI Vector Memory (RAG)**: Pure-Rust in-memory cosine similarity search over serialized `F32_BLOB(3)` vectors (`vector_memory.rs`) backed by the `memory_vectors` table in `superconsole.db`. Sub-millisecond semantic retrieval for long-term memory, skills, and context without external vector databases or native extensions.
- **LocalDB Studio & Modular Database**: Consolidated SQLite storage in `superconsole.db` across **60 canonical tables** structured into modular domain submodules under `src-tauri/src/db/` (`mod.rs`, `types.rs`, `approvals.rs`, `usage.rs`, `bots.rs`, `sessions.rs`, `workspaces.rs`) and modular schemas (`db/schema/localdb.rs`, `centraldb.rs`, `userdb.rs`, `usagedb.rs`). Includes LocalDB Studio (`components/localdb/`) for inspecting schemas, exploring table data, and executing queries directly in-app.
- **5-Tier Usage & Direct UsageDB Telemetry (Path C)**: Complete token consumption and cost aggregation engine across 5 tiers (`project_usage`, `org_usage`, `user_usage`, `account_usage`, `agent_usage`). Tracks input tokens, output tokens, `tokens_reasoning`, and prompt caching (`tokens_prompt_cached`). Telemetry writes bypass the Cloudflare Worker during active sessions, writing directly to Turso `UsageDB` via libSQL HTTP `/v2/pipeline` using ephemeral credentials hydrated strictly into client RAM on startup.
- **Strict Local-First Architecture Across Core Tables**: All settings tabs (`models`, `connectors`, `team`, `workspaces`, `agents`) are strictly local-first. Reads query local SQLite first with 0ms latency and 0 network requests; mutations execute dual-writes to local SQLite and CentralDB / UserDB simultaneously.
- **Three-Tier Cloud Database Topology**:
  - `CentralDB` (`superconsole-superconsole`): 100% behind the Cloudflare Relay Worker (`superconsole-relay`). The desktop client never receives a direct CentralDB token.
  - `UsageDB` (`console-superconsole`): High-throughput telemetry and stats, written directly from client RAM credentials.
  - `UserDB` (Private BYODB Turso): User's self-hosted database for multi-device sync, with credentials encrypted via AES-256-GCM on disk and decrypted in RAM.
- **Zero OS Keychain Authentication**: 100% elimination of the `keyring` crate. WorkOS auth sessions and scoped symmetric keys are persisted securely in SQLite table `cloud_identity` and loaded into RAM on startup, with deterministic HKDF-SHA256 key derivation purely in memory — zero macOS keychain authorization dialogs.
- **Multi-Device Synchronization Engine v2**: Bi-directional replication engine (`device_sync.rs`, `CURRENT_SCHEMA_VERSION = 2`) between local SQLite (`superconsole.db`) and Turso cloud databases over libSQL Hrana:
  - **Hardware Fingerprinting & Device Registration**: Tracked in `devices.rs` and the `devices` table with platform, machine name, app version, and last-seen heartbeat.
  - **Hybrid Logical Clocks (HLC) & LWW**: Monotonic, skew-tolerant total event ordering (`hlc_now()`) with Last-Write-Wins conflict resolution across distributed instances.
  - **Trigger-Driven Outbox & Coalescing**: Row-level mutations on syncable tables automatically capture into `sync_outbox`; rapid repetitive updates coalesce into minimal single-row pushes.
  - **7 Replication Modes**: `Mode M` (Merge / LWW), `Mode A` (Append-union), `Mode D` (Derived rollups), `Mode K` (Device-keyed), `Mode P` (Platform-owned), `Mode C` (Catalog), and `Mode L` (Local-only).
  - **Scoped Environment Variables & Project `.env` Dual-Sync**: 3-tier environment hierarchy (`Account` → `Org` → `Project`) stored in `env_vars`. Workspace `.env` files dual-sync to `env_vars` (`scope = 'project'`); remote additions, edits, and deletions automatically update the local `.env` file on disk.
  - **Managed Roots File Sync**: `sync_manifest.rs` computes SHA-256 manifests across `.superconsole/agents/`, `.superconsole/skills/`, `.superconsole/rules/`, and `.superconsole/mcp/`, replicating file bodies across devices.
  - **Safety & Performance Bounds**: 120-second debounce idle window, 5-minute maximum sync latency, 200,000 Turso writes/day safety ceiling, and 200-statement Hrana batch chunking.
- **Multi-Window Organization Isolation**: Spawning new desktop windows per organization uses deterministic window labels (`org-<id>`) with creation debouncing, preventing circular focus triggers and machine lockups while strictly segregating workspace tabs per organization.
- **Connectors**: Project, org, and account-scoped credentials injected as env vars into every PTY/chat session. Includes **Composio** (`COMPOSIO_API_KEY` — 1000+ tools via one key), Gmail, GitHub, Slack, Stripe, Notion, Shopify, Postgres, web search (Tavily), and more. AES-256-GCM encrypted at rest.
- **Native Chat & Compaction**: Stream responses from Anthropic / OpenAI-compatible / Gemini / OpenRouter (live 2026 flagship lineup + live pricing cache), with reasoning effort, a system prompt built from on-demand context files and connected tools, cross-CLI slash commands, and quick-prompt chips. 3-layer compaction (`/compact` or auto at >70% context) prunes oldest messages and summarizes them into structured session logs. The shared `[+]` menu (`ComposerPlusMenu`) exposes Skills, Agents, Connectors, Context, Commands, and Sessions.
- **Code Editor**: A built-in CodeMirror editor for making fast local file edits without leaving the app. Includes syntax highlighting, unsaved-changes dirty tracking, and a live side-by-side Markdown preview mode.
- **Git Version Control**: A built-in 1-click Git flow integrated directly into the workspace header with split-button instant commits, remote pushes, and LLM-assisted commit message generation. Auto-clears stale `index.lock` files.
- **Browser Tab**: An embedded native webview (powered by Tauri/Wry) seamlessly layered within the workspace for viewing documentation, local dev servers, or web research.
- **Scheduled Jobs**: Cron jobs run headlessly via a 30s tick loop; results land in the Inbox and are delivered to configured Telegram topics. Trigger remotely over HTTP, Telegram, cron schedules, manually, or via Gmail polling.
- **Agents System**: File-defined definitions (`.superconsole/agents/<name>/agent.md`) supporting three run modes: **CLI** (headless terminal), **Chat** (native streaming), and **Auto** (router agent reads memory + available agents and routes autonomously). Edit via the shared `AgentRunEditDialog.tsx` component.
- **Plugins & Hooks Marketplace**: Browse and install plugins bundling skills, MCP servers, lifecycle hooks (`session-start`, `session-end`, `before-prompt`, `before-mcp`, `before-shell`), and connectors from a Turso-backed catalog or direct GitHub URLs.

## Project Layout

```
src/                    React 19 desktop frontend
  components/bot/       SuperBots desktop management and execution suite
  components/mobile/    Mobile companion touch shell & streaming terminals
  components/settings/  Settings suite (CLIcommands, models, UserDB, DeviceManager, Quotas, System)
  lib/server-ipc.ts     In-process PTY streaming manager & Companion gateway
  lib/cli-models.ts     Shared CLI models catalog & reasoning effort matrix
src-tauri/              Rust backend (Tauri 2, portable-pty, rusqlite, libsql)
  src/worker_client.rs  Cloudflare Relay Worker client & in-RAM UsageDB endpoint cache
  src/cli_sessions.rs   Native CLI config synchronization & transcripts
  src/devices.rs        Hardware fingerprinting & device identity
  src/device_sync.rs    Multi-device sync engine v2 (HLC, LWW, outbox coalescing)
  src/sync_manifest.rs  Managed roots file sync + canonical manifest (.superconsole/)
  src/db/               Modular domain SQLite engine (approvals, bots, sessions, usage, workspaces)
  src/db/schema/        Canonical schemas (localdb.rs, centraldb.rs, userdb.rs, usagedb.rs)
superconsole-relay/     Cloudflare Worker relay proxy for CentralDB and session recovery
superconsole-web/       Cloudflare Workers web portal (TanStack Start, Tailwind v4)
```

## Develop

Prerequisites: Node.js, Rust, and the Tauri CLI (`cargo install tauri-cli`).

```bash
npm install
npm run tauri dev        # Vite on :1420 + Rust debug build, hot reload
```

Other commands:

```bash
npm run build                     # typecheck + frontend build (tsc && vite build)
cd src-tauri && cargo check       # backend check
cd src-tauri && cargo test        # run Rust unit & migration test suite
cargo tauri build                 # ship: .app + .dmg in src-tauri/target/release/bundle/
```

## Cloud Configuration

Release desktop binaries contain **zero embedded secrets** and receive read-only Central endpoint credentials + per-scope encryption keys in RAM from `superconsole-relay` on sign-in. For local development (`#[cfg(any(debug_assertions, test))]`) or running Relay / Web scripts, copy `.env.example` to gitignored root `.env`:

```
WORKOS_CLIENT_ID=
WORKOS_REDIRECT_URI=http://localhost:4666/callback
SUPERCONSOLE_RELAY_URL=
```

`WORKOS_COOKIE_PASSWORD` and `TURSO_AUTH_TOKEN` are **server-side only** (used by `superconsole-relay` / `superconsole-web` to derive scoped HKDF keys and access CentralDB); the desktop client never reads or ships a root secret. The app works fully offline without cloud configuration.

## Documentation

| File | Contents |
| --- | --- |
| [`SECURITY_FINDINGS.md`](SECURITY_FINDINGS.md) | Phases 0–5 security audit findings, fixes, and verification tracker |
| [`docs/RAM_SECRETS_ARCHITECTURE.md`](docs/RAM_SECRETS_ARCHITECTURE.md) | Blueprint for zero-secrets binaries, RAM-only credential hydration, and Relay-mediated usage telemetry |
| [`docs/PROJECT.md`](docs/PROJECT.md) | High-level overview, mobile companion, and architecture summary |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Complete data flow, PTY streaming sequences, multi-window isolation, and security model |
| [`docs/CODEBASE.md`](docs/CODEBASE.md) | Backend + frontend file index including mobile companion suite |
| [`docs/CONTEXT.md`](docs/CONTEXT.md) | Tauri/React patterns, mobile companion streaming patterns, and provider brand matching rules |
| [`docs/DESIGN_PRINCIPLES.md`](docs/DESIGN_PRINCIPLES.md) | Naming, state management, single session identity, and security conventions |
| [`docs/TECH_STACK.md`](docs/TECH_STACK.md) | Every dependency with version rationale, companion gateway stack, and constraints |
| [`docs/architecture_flow.md`](docs/architecture_flow.md) | Entity lifecycles, PTY streaming sequences, multi-window isolation, sync flows |
| [`sessions/session-notes-2026-11-27.md`](sessions/session-notes-2026-11-27.md) | Pre-launch security hardening (Phases 0–5) and 4-round adversarial audit notes |

The web portal is documented in `superconsole-web/PROJECT.md` and `superconsole-web/CLAUDE.md`.

---
*Note: Always test and verify all changes before declaring completion.*
