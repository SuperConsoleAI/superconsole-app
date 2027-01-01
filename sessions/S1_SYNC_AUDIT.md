# SYNC S1, Phase 0: READ-ONLY AUDIT

> **Scope:** Read-only audit of SuperConsole codebase for SYNC S1 implementation.  
> **Status:** No code, test, or documentation modifications made.  
> **Rule:** Every answer verified against current codebase with exact `file:line` citations.

---

## A. Disk Access

### 1. Direct Workspace & `.superconsole/` Disk Access (Bypassing `files.rs::resolve`)

The following call sites read or write files under workspace folders or `.superconsole/` directly using `std::fs` / `tokio::fs` / `File::open` without calling `crate::files::resolve`:

| file:line | Path Accessed | Caller Function |
|---|---|---|
| `src-tauri/src/agents.rs:184` | `<dir>` (`.superconsole/agents`) | `list_agents_in` |
| `src-tauri/src/agents.rs:194` | `<folder>/agent.md` | `list_agents_in` |
| `src-tauri/src/agents.rs:201` | `<folder>/README.md` | `list_agents_in` |
| `src-tauri/src/agents.rs:211` | `<folder>/agent.md` | `read_agent_in` |
| `src-tauri/src/agents.rs:215` | `<folder>/README.md` | `read_agent_in` |
| `src-tauri/src/agents.rs:222-223` | `<folder>/agent.md` | `write_agent_in` |
| `src-tauri/src/agents.rs:226` | `<folder>/README.md` | `write_agent_in` |
| `src-tauri/src/agents.rs:235-236` | `<agent_dir>/agent.md` | `write_agent_at` |
| `src-tauri/src/agents.rs:244` | `<folder>` (agent directory) | `delete_agent_in` |
| `src-tauri/src/agents.rs:980-981` | `<folder>/agent.md` | `install_repo_agent` |
| `src-tauri/src/agents.rs:1200-1201`| `<folder>/agent.md` | `install_input` |
| `src-tauri/src/commands.rs:193` | `.superconsole/commands/<name>.md` | `resolve` |
| `src-tauri/src/commands.rs:231-233`| `.superconsole/commands/<slug>.md` | `write_command` |
| `src-tauri/src/commands.rs:243` | `.superconsole/commands/<slug>.md` | `delete_command` |
| `src-tauri/src/context.rs:64` | `.superconsole/context/` | `scan` |
| `src-tauri/src/context.rs:105` | `.superconsole/context/<slug>.md` | `read_body` |
| `src-tauri/src/context.rs:157-158`| `.superconsole/context/<slug>.md` | `write_context_file` |
| `src-tauri/src/context.rs:167` | `.superconsole/context/<slug>.md` | `delete_context_file` |
| `src-tauri/src/context.rs:187, 202`| `.superconsole/context/<slug>.md` | `seed_context_files` |
| `src-tauri/src/hooks.rs:142` | `.superconsole/hooks/<hook>` | `run_before_mcp_hook` |
| `src-tauri/src/hooks.rs:197` | `.superconsole/hooks/<name>` | `list_hooks` |
| `src-tauri/src/hooks.rs:217` | `.superconsole/hooks/<name>` | `read_hook` |
| `src-tauri/src/hooks.rs:227-236` | `.superconsole/hooks/<name>` | `write_hook` |
| `src-tauri/src/hooks.rs:247` | `.superconsole/hooks/<name>` | `delete_hook` |
| `src-tauri/src/mcp.rs:1100` | `.superconsole/agents/<agent>/HEARTBEAT.md` | `mcp::execute` (`log_heartbeat`) |
| `src-tauri/src/mcp.rs:1111` | `<ws>/HEARTBEAT.md` | `mcp::execute` (`log_heartbeat`) |
| `src-tauri/src/mcp.rs:1218` | `.superconsole/agents/<bot>/SOUL.md` | `mcp::execute` (`delegate_to_bot`) |
| `src-tauri/src/mcp.rs:1220` | `.superconsole/agents/<bot>/MEMORY.md` | `mcp::execute` (`delegate_to_bot`) |
| `src-tauri/src/mcp.rs:1438` | `.superconsole/agents/<agent>/SOUL.md` | `mcp::execute` (`update_soul`) |
| `src-tauri/src/mcp.rs:1459` | `.superconsole/agents/<agent>/MEMORY.md` | `mcp::execute` (`update_memory`) |
| `src-tauri/src/memory.rs:457` | `.superconsole/memory/` | `wipe_memory` |
| `src-tauri/src/rules.rs:86, 93` | `.superconsole/rules/` | `list_rules` |
| `src-tauri/src/rules.rs:123` | `.superconsole/rules/<slug>.mdc` | `read_rule` |
| `src-tauri/src/rules.rs:135-137` | `.superconsole/rules/<slug>.mdc` | `write_rule` |
| `src-tauri/src/rules.rs:154` | `.superconsole/rules/<slug>.mdc` | `delete_rule` |
| `src-tauri/src/session_logs.rs:105-108` | `.superconsole/sessions/<date>-<slug>.md` | `save_session_log` |
| `src-tauri/src/session_logs.rs:155` | `.superconsole/sessions/<date>-<slug>.md` | `delete_session_log` |
| `src-tauri/src/skills.rs:135` | `.superconsole/skills/<name>/SKILL.md` | `workspace_skill_body` |
| `src-tauri/src/skills.rs:534` | `.superconsole/skills/<name>/SKILL.md` | `read_workspace_skill` |
| `src-tauri/src/skills.rs:622-624` | `.superconsole/skills/<name>/SKILL.md` | `create_skill` |
| `src-tauri/src/skills.rs:680` | `.superconsole/skills/<name>/SKILL.md` | `update_skill` |
| `src-tauri/src/skills.rs:724, 728`| `.superconsole/skills/<name>` | `delete_skill` |
| `src-tauri/src/skills.rs:756-757` | `.superconsole/skills/<name>/SKILL.md` | `materialize_skill_to_workspace` |
| `src-tauri/src/skills.rs:1062-1064`| `.superconsole/skills/<name>.md` | `write_skill_file` |
| `src-tauri/src/wiki.rs:168` | `.superconsole/wiki/` | `scan_pages` |
| `src-tauri/src/wiki.rs:203-210` | `.superconsole/wiki/index.md` | `rebuild_index_file` |
| `src-tauri/src/wiki.rs:276` | `.superconsole/wiki/<slug>.md` | `read_wiki` |
| `src-tauri/src/wiki.rs:350-351` | `.superconsole/wiki/<slug>.md` | `write_wiki` |
| `src-tauri/src/wiki.rs:378` | `.superconsole/wiki/<slug>.md` | `delete_wiki` |
| `src-tauri/src/chat.rs:169, 184` | `.superconsole/sessions/<session_id>.md` | `compact_messages` |
| `src-tauri/src/chat.rs:237, 406` | `.superconsole/agents/<bot>/MEMORY.md` | `compact_messages` (bot memory extraction) |
| `src-tauri/src/chat.rs:365` | `.superconsole/agents/<bot>/SOUL.md` | `compact_messages` (bot soul re-read) |
| `src-tauri/src/files.rs:246, 274`| `.superconsole/*` scaffold templates | `scaffold_superconsole_dir` |
| `src-tauri/src/files.rs:286` | `.superconsole/hooks/*.sh` (chmod 0o755) | `scaffold_superconsole_dir` |
| `src-tauri/src/lib.rs:71` | `<workspace_path>` | `add_workspace` |
| `src-tauri/src/lib.rs:1178, 1208`| `.superconsole/agents/<name>/*` | `create_bot` |
| `src-tauri/src/lib.rs:1607` | `.superconsole/commands/` | `list_slash_commands` |
| `src-tauri/src/db/approvals.rs:266, 268` | `.superconsole/skills/<name>/SKILL.md` | `resolve_bot_approval_with_options` |
| `src-tauri/src/db/bots.rs:605, 632` | `.superconsole/agents/<name>/SOUL.md` | `export_bot_as_template`, `list_bot_templates` |
| `src-tauri/src/db/sessions.rs:1058` | `.superconsole/sessions/<session_id>.md` | `delete_session_permanently` |

### 2. Stdio MCP Server & CLI-Session Code Paths

- **Stdio MCP Server (`src-tauri/src/mcp_server.rs`):**
  - Invoked headless via `superconsole mcp --session <token>`.
  - Dispatches calls to `mcp::execute(db, ctx, name, args)`.
  - Tools accessing disk directly under workspace:
    - `log_heartbeat` (`mcp.rs:1100, 1111`): writes `.superconsole/agents/<agent>/HEARTBEAT.md` or `<ws>/HEARTBEAT.md`.
    - `update_soul` (`mcp.rs:1438`): writes `.superconsole/agents/<agent>/SOUL.md`.
    - `update_memory` (`mcp.rs:1459`): writes `.superconsole/agents/<agent>/MEMORY.md`.
    - `delegate_to_bot` (`mcp.rs:1218, 1220`): reads `SOUL.md` and `MEMORY.md`.
- **CLI-Session Code Paths (`src-tauri/src/cli_sessions.rs`):**
  - Reads external user directories:
    - `~/.claude/projects/<encoded_workspace>` (`cli_sessions.rs:94-107`)
    - `~/.factory/sessions/<encoded_workspace>` (`cli_sessions.rs:110-118`)
    - `~/.cursor/sessions` (`cli_sessions.rs:121-125`)
    - `~/.warp/sessions` (`cli_sessions.rs:129-133`)
    - `~/.gemini/antigravity-cli/chats` (`cli_sessions.rs:220-350`)
  - Writes external CLI tool configs:
    - `~/.claude/settings.json` (`cli_sessions.rs:1170-1198`)
    - `~/.codex/config.toml` (`cli_sessions.rs:1204-1235`)
    - `~/.factory/settings.json` (`cli_sessions.rs:1241-1273`)
    - `~/.gemini/antigravity-cli/settings.json` (`cli_sessions.rs:1279-1295`)
  - Writes MCP configuration into workspace/CLI paths:
    - `.claude/mcp.json` / `~/.claude/settings.json` (`mcp.rs:1689, 1721`)
    - `~/.codex/config.toml` (`mcp.rs:1869`)

### 3. Breakage on a Device With NO Workspace Folder

On a device lacking a physical workspace directory (e.g., mobile companion or tablet):
- **All 59 direct call sites in Table 1 fail:** Any operation attempting `std::fs::read_to_string` or `std::fs::write` fails with `std::io::ErrorKind::NotFound` or `NotADirectory`.
- **Bot initialization & chat break:** `chat::compact_messages` fails to append to `.superconsole/sessions/<session_id>.md`; fresh session prompts cannot load bot `SOUL.md` or `MEMORY.md`.
- **MCP server fails:** Stdio MCP execution crashes when trying to write `HEARTBEAT.md`, `SOUL.md`, or `MEMORY.md`.
- **Branch/Abstraction needed:** Every file operation under `.superconsole/` must route through a unified file layer (virtual backend) that reads from and writes to the `file_bodies` SQLite table when no workspace path exists on disk.

---

## B. File Layer Inputs

### 4. Path Patterns Written Under `.superconsole/`

| Path Pattern | Writer file:line | Notes / Invalid Characters |
|---|---|---|
| `.superconsole/memory/preferences.md` | `files.rs:252, 274` | Standard ASCII |
| `.superconsole/memory/decisions.md` | `files.rs:253, 274` | Standard ASCII |
| `.superconsole/memory/facts.md` | `files.rs:254, 274` | Standard ASCII |
| `.superconsole/memory/patterns.md` | `files.rs:255, 274` | Standard ASCII |
| `.superconsole/memory/recent.md` | `files.rs:256, 274` | Standard ASCII |
| `.superconsole/context/about.md` | `files.rs:257, 274` | Standard ASCII |
| `.superconsole/rules/minimal-code.mdc` | `files.rs:258, 274` | Standard ASCII |
| `.superconsole/rules/no-destructive-ops.mdc` | `files.rs:260, 274` | Standard ASCII |
| `.superconsole/hooks/session-end.sh` | `files.rs:263, 274` | Standard ASCII |
| `.superconsole/hooks/before-prompt.sh` | `files.rs:264, 274` | Standard ASCII |
| `.superconsole/agents/router/agent.md` | `files.rs:265, 274` | Standard ASCII |
| `.superconsole/agents/<slug>/agent.md` | `agents.rs:223, 236, 981, 1201` | `<slug>` alphanumeric |
| `.superconsole/agents/<slug>/README.md` | `agents.rs:226` | Alphanumeric |
| `.superconsole/agents/<slug>/plugin.json` | `agents.rs:1016` | Alphanumeric |
| `.superconsole/agents/<slug>/SOUL.md` | `lib.rs:1208`, `mcp.rs:1438` | Alphanumeric |
| `.superconsole/agents/<slug>/MEMORY.md` | `lib.rs:1208`, `mcp.rs:1459` | Alphanumeric |
| `.superconsole/agents/<slug>/HEARTBEAT.md` | `lib.rs:1208`, `mcp.rs:1100` | Alphanumeric |
| `.superconsole/skills/<slug>/SKILL.md` | `skills.rs:624, 757, 1512`, `approvals.rs:268` | Alphanumeric |
| `.superconsole/skills/<slug>.md` | `skills.rs:1064` | Legacy flat layout |
| `.superconsole/rules/<slug>.mdc` | `rules.rs:137` | Alphanumeric |
| `.superconsole/commands/<slug>.md` | `commands.rs:233` | Alphanumeric |
| `.superconsole/context/<slug>.md` | `context.rs:158, 202` | Alphanumeric |
| `.superconsole/wiki/index.md` | `wiki.rs:210` | Standard ASCII |
| `.superconsole/wiki/<slug>.md` | `wiki.rs:351, 445` | Alphanumeric |
| `.superconsole/sessions/<date>-<slug>.md` | `session_logs.rs:108` | Alphanumeric slug |
| `.superconsole/sessions/<session_id>.md` | `chat.rs:170, 184` | **FLAGGED: Contains `:` on CLI sessions (`1:claude:sess-...`). Invalid on Windows!** |

> **Windows Filename Risk:** In `chat.rs:170`, session logs are saved using `format!("{}/{}.md", sessions_dir, session_id)`. CLI session IDs formatted as `<ws_id>:<cli>:<uuid>` contain colons (`:`), causing `std::fs::write` to fail on Windows NTFS filesystems. Sanitization (replacing `:` with `-`) is required.

### 5. Path Classification (`classify(rel_path) -> (kind, owner)`)

- **Status:** **Built**.
- **Location:** Defined at `src-tauri/src/db/schema/localdb.rs:1705-1747`:
  ```rust
  pub fn classify_file_body(rel_path: &str) -> (&'static str, String)
  ```
- **Coverage:** Categorizes `rel_path` into:
  - `agents/<slug>/agent.md` -> `("agent", "<slug>")`
  - `agents/<slug>/(SOUL.md|MEMORY.md|HEARTBEAT.md)` -> `("bot-file", "<slug>")`
  - `skills/<name>/*` -> `("skill", "<name>")`
  - `memory/<category>/*` -> `("memory", "<category>")`
  - `wiki/*` -> `("wiki", "<name>")`
  - `context/*` -> `("context", "<name>")`
  - `commands/<name>.md` -> `("command", "<name>")`
  - `hooks/<name>` -> `("hook", "<name>")`
  - `sessions/<id>.md` -> `("session", "<id>")`
  - Fallback -> `("other", "")`

### 6. Hook Scripts & Mode Bits

- **Locations:** Written under `<workspace>/.superconsole/hooks/<name>`.
- **Mode bits:**
  - Written in `files.rs:286` (`scaffold_superconsole_dir`): sets `0o755` via `PermissionsExt::from_mode(0o755)` under `#[cfg(unix)]`.
  - Written in `hooks.rs:236` (`write_hook`): sets `0o755` via `PermissionsExt::from_mode(0o755)` under `#[cfg(unix)]`.
  - Executed in `hooks.rs:142` (`run_before_mcp_hook`): explicitly sets `0o755` prior to execution.
  - Windows: Mode bits are ignored (not supported by NTFS/FAT without ACLs).

---

## C. Change Detection

### 7. File Watchers & External Edit Detection

- **Status:** **Not built**.
- **File Watcher (`notify` crate):** Not present in `src-tauri/Cargo.toml`. No inotify/kqueue/FSEvents watcher is instantiated.
- **External Edit Detection Today:**
  - `agent.md`: Read only on demand during `agents::list_agents` (`src-tauri/src/agents.rs:183`) and `agents::read_agent`.
  - `SOUL.md` & `MEMORY.md`: Read on demand when starting/compacting chat sessions (`chat.rs:237, 365`) or executing bot delegation (`mcp.rs:1218, 1220`).
  - External edits made outside SuperConsole are **never** proactively detected; they are only observed when the user triggers an explicit UI read/list action.

### 8. File Hashing & Stored mtimes

- **Status:** **Partly built**.
- **File Hashing (`sha256`):**
  - Present as a column `file_bodies.sha256` (`src-tauri/src/db/schema/localdb.rs:1360, 1380`).
  - Hashing is not yet computed or verified on disk reads/writes.
- **mtime Usage:**
  - Extracted dynamically via `meta.modified()` in `src-tauri/src/usage.rs:806, 932, 1101` to determine the latest session log on disk.
  - mtimes are **not** persisted or tracked across sessions in SQLite for change detection.

---

## D. Database

### 9. Canonical Table Names vs. SYNC.md Manifest

- **Comparison:**
  - `localdb.rs::get_canonical_table_names()` contains exactly **60 tables** (`src-tauri/src/db/schema/localdb.rs:1638-1701`).
  - `SYNC.md §6` table manifest specifies exactly **60 tables**.
  - **Missing tables:** **0**. The list matches 1:1.
- **`tasks` Table Verification:**
  - Defined at `src-tauri/src/db/schema/localdb.rs:102-118`.
  - **Primary Key:** `id INTEGER PRIMARY KEY AUTOINCREMENT`.
  - **`workspace_id` Presence:** `workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE` (present!).

### 10. Secrets & Token Storage (Tables & Columns)

The following tables and columns store sensitive tokens, API credentials, or private variables:

| Table | Column | Secret / Credential Type |
|---|---|---|
| `cloud_identity` | `payload` | WorkOS session refresh/access tokens |
| `api_tokens` | `token` | HTTP trigger bearer authentication token |
| `userdb` | `token_encrypted` | User's Turso database authentication token |
| `project_llm_keys` | `credentials_encrypted`, `extra_env` | Anthropic/OpenAI/Gemini API keys, custom environment secrets |
| `org_llm_keys` | `credentials_encrypted`, `extra_env` | Org-level LLM credentials and environment |
| `account_llm_keys` | `credentials_encrypted`, `extra_env` | Account-level LLM credentials and environment |
| `project_connectors`| `credentials_encrypted` | Composio/GitHub/Slack/OAuth access tokens |
| `org_connectors` | `credentials_encrypted` | Org-scoped connector credentials |
| `account_connectors`| `credentials_encrypted` | Account-scoped connector credentials |
| `account_cli` | `extra_env` | Environment variables injected into CLI runners |
| `org_cli` | `extra_env` | Org-level CLI runner environment |
| `project_cli` | `extra_env` | Project-level CLI runner environment |
| `env_vars` | `value` | Plaintext environment variable values (`is_secret` flag) |
| `bot_approvals` | `tool_args` | Real unredacted tool arguments (can contain headers/tokens) |
| `jobs` | `trigger_config` | Telegram bot token / webhook secrets |
| `inbox` | `action_payload` | Webhook / connector payload payloads |

### 11. `allowlist` Storage

- **Status:** **Database column only**.
- **Findings:**
  - Stored in column `agents.allowlist` (`src-tauri/src/db/schema/localdb.rs:274`).
  - Read/updated in `src-tauri/src/db/approvals.rs:340, 355, 367` (`get_bot_allowlist`, `add_bot_allowlist_rule`, `set_bot_allowlist`).
  - **Not** parsed in `agents.rs` and **not** written to `agent.md` frontmatter.
  - The allowlist replicates exclusively through the database `agents` row.

### 12. UserDB Transport & Existing Sync Infrastructure

- **Current UserDB Usage (`src-tauri/src/userdb.rs`):**
  - Stores user's personal Turso database URL and encrypted token in `userdb` table.
  - Connects over pure async Hrana (`cloud::turso_execute`) avoiding SQLite C FFI conflicts.
  - Provisions `USER_SCHEMA_STATEMENTS` (`src-tauri/src/db/schema/userdb.rs`) in the user's Turso instance.
  - Off-platform isolation mode (`off_platform = 1`) routes private connector credentials and usage rollups to UserDB.
- **Outbox, Trigger, or HLC Code:**
  - `sync_outbox`: **Not built**.
  - Change capture triggers (`CREATE TRIGGER`): **Not built**.
  - Hybrid Logical Clock (`HLC`): **Not built**.
- **Transport Assessment:** UserDB is the correct transport target; it already manages the user's private Turso database connection and Hrana remote execution pipeline.

---

## E. Platform and Build

### 13. Mobile Build Runtime Capabilities

- **Mobile Shell Architecture:**
  - The mobile companion is **not** a separate compiled native Tauri/Rust binary on iOS/Android.
  - It runs as a responsive web touch shell (`src/components/mobile/`) delivered to mobile browsers and connected viewports.
  - Connects to the host Mac's local gateway server via `src/lib/server-ipc.ts` and `src-tauri/src/remote.rs` (default port 4665).
- **Commands & Endpoints Invoked by Phone Shell:**
  - Database & actions: JSON-RPC over HTTP POST `/api/ipc`.
  - PTY Terminal Streaming: SSE GET `/api/terminal/stream`.
  - Native Chat Streaming: SSE GET `/api/chat/stream`.
  - Approval decisions: HTTP POST `/api/bots/approve`.
  - Handshake & resource discovery: GET `/api/handshake`, `/api/resources`.
- **Local DB on Mobile:** None. The phone interacts with the host's `superconsole.db` through the gateway. For independent folderless operation (SYNC S4), the mobile client will query the UserDB replica directly over Hrana.

### 14. Crates & Binary Budget

- **Crate Inventory (`src-tauri/Cargo.toml`):**
  - `aes-gcm = "0.10"`: **Present** (cell and payload encryption).
  - `hkdf = "0.12"`: **Present** (key derivation).
  - `sha2 = "0.10"`: **Present** (SHA-256 hashing).
  - `base64 = "0.22"`: **Present** (binary encoding).
  - `ulid = "1"`: **Present** (distributed sync ID generation).
  - `libsql = "0.9"`: **Present** (remote async Hrana client).
  - `argon2` / `scrypt`: **Not present** (required if passphrase KDF is selected).
  - `notify`: **Not present** (required for filesystem watching).
  - Chunking crate: **Not present** (can be implemented in pure Rust without external dependencies).
- **Binary Size & Target (<30MB):**
  - `src-tauri/target/release/superconsole`: **35 MB** unstripped.
  - `strip -S -x`: **30 MB** (exactly on the boundary).
  - Release profile optimizations (`lto = true`, `opt-level = "z"`, `codegen-units = 1`) must be configured in `Cargo.toml` when adding `argon2` or `notify` to stay strictly within the `<30MB` budget.

---

## F. Risks for S1

1. **Scattered Direct Disk Reads/Writes (59 Call Sites):** Modifying only `files.rs` is insufficient; modules like `agents.rs`, `mcp.rs`, `skills.rs`, `context.rs`, and `rules.rs` bypass `files.rs` and call `std::fs` directly. A virtual file layer abstraction is required across all of them.
2. **Colon (`:`) in Session Filenames on Windows:** `chat.rs:170` formats session logs as `.superconsole/sessions/<session_id>.md`. When `session_id` contains colons (standard in CLI sessions like `1:claude:...`), NTFS rejects the write.
3. **Absence of Change Notification:** Without `notify` or polling on window focus, external edits made by git or editors will not trigger automatic upserts into `file_bodies`.
4. **Encrypted UserDB Token Transfer:** `userdb.token_encrypted` is encrypted with a key derived from local `WORKOS_COOKIE_PASSWORD`. A second device pairing via QR/code must receive the unwrapped Turso token over the pairing channel and re-encrypt it locally.
5. **Pending Approval Conflicts:** `bot_approvals` does not have a `device_id` column. If a pending approval replicates to a second machine, `expire_orphaned_approvals()` on the second machine's startup will prematurely terminate active approvals on the host device.
6. **Workspace Local Path Mismatch:** `workspaces.path` is machine-specific. Applying mirrored `workspaces` rows directly would overwrite valid local paths with foreign paths from other operating systems.

---

## S1 Effort & Change Matrix

| Item | Requirement / Component | Current Status | Effort Estimate |
|---|---|---|:---:|
| 1 | Abstract `files.rs` into dual-backend file layer (`Disk` + `FileBodies`) | Partly (`classify_file_body` built; storage layer unbuilt) | **M** |
| 2 | Route direct disk readers (`agents.rs`, `skills.rs`, `mcp.rs`, etc.) through file layer | Built directly on `std::fs`; not routed | **M** |
| 3 | Sanitize Windows-invalid characters (`:`) in `.superconsole/sessions/*.md` paths | Partly (fixed in delete; unhandled in `chat.rs:170`) | **S** |
| 4 | File watcher integration (`notify` crate / focus trigger / mtime check) | Not built | **M** |
| 5 | `file_bodies` synchronization engine (triggers, disk write-out, SHA-256) | Schema exists (`localdb.rs:1351`); engine not built | **L** |
| 6 | Sync outbox (`sync_outbox`) and integer PK mapper (`sync_row_ids`) | Not built | **M** |
| 7 | Hybrid Logical Clock (`HLC`) timestamp generator | Not built | **S** |
| 8 | Generated SQLite triggers and replica DDL from table manifest | Not built | **M** |
| 9 | Add `device_id` to `bot_approvals` and scope orphan cleanup | Not built | **S** |
| 10 | Turso Hrana sync transport push/pull pipeline via `userdb` | Client exists in `cloud.rs`; sync pipeline not built | **L** |
| 11 | Sync key generation & passphrase wrapping (`argon2` vs HKDF) | HKDF built; passphrase KDF not built | **S** |
| 12 | Device pairing flow (payload generation & exchange) | Not built | **M** |
| 13 | Binary size budget enforcement (`Cargo.toml` release profile tuning) | Unstripped 35MB / Stripped 30MB | **S** |

---

*Note: S1 build has not been started. Audit is complete and read-only.*
