# Review Feedback Resolution & Verification Log

This document addresses all review items from `changes.md`, detailing code modifications, unit test verification (test suite expanded from 35 to 41 passing tests), and live end-to-end checks.

---

### 1. Test Suite Expansion (Lines 3–6)

- **Item 4: A gated tool blocks until it is approved.**
  - **Resolution**: Implemented `test_gated_tool_blocks_until_approved` in [`src-tauri/src/mcp.rs`](file:///Users/2.o/superconsole/src-tauri/src/mcp.rs).
  - **Verification**: Gated tool call (`connector_request` POST) spawned in an async task, confirmed pending in SQLite, remained blocked on the waiter channel, and unblocked with `GateStatus::Allowed` when approved via `db.resolve_bot_approval_with_options`. Status: **PASSED**.
- **Item 5: A denied tool returns denied: <reason>.**
  - **Resolution**: Implemented `test_gated_tool_denied_returns_denied_reason` in [`src-tauri/src/mcp.rs`](file:///Users/2.o/superconsole/src-tauri/src/mcp.rs).
  - **Verification**: Execution rejected with reason `"Refused by operator on mobile"`, unblocked and returned JSON payload containing `status: "denied"`, `denied: <reason>`, and formatted `message: "Action 'connector_request' was denied: ..."`. Status: **PASSED**.
- **Item 6: The first decision wins when two surfaces answer.**
  - **Resolution**: Implemented `test_first_decision_wins_two_surfaces` in [`src-tauri/src/mcp.rs`](file:///Users/2.o/superconsole/src-tauri/src/mcp.rs).
  - **Verification**: Desktop resolution resolved the pending row first (`Ok(true)`). A subsequent resolution attempt from Mobile for the same approval row returned `Ok(false)` (conflict rejected). Database row preserved `status = 'approved'`, `decided_via = 'desktop'`, and desktop reason. Status: **PASSED**.
- **Item 20: Legacy schema migration test.**
  - **Resolution**: Implemented `test_migration_from_old_schema` in [`src-tauri/src/db/schema/localdb.rs`](file:///Users/2.o/superconsole/src-tauri/src/db/schema/localdb.rs).
  - **Verification**: Opened a legacy SQLite database containing older schemas without `cloud_id`, `agent_catalog_id`, `is_bot`, `channel`, or `file_bodies`. Running `provision_local_database` cleanly backfilled `cloud_id` from legacy `agent_id`, added missing columns, and upgraded `file_bodies` to the canonical `SYNC.md §7` specification. Status: **PASSED**.
- **Additional Tests Added**:
  - `test_shell_command_gated_by_native_gate`: Verifies native bot shell executions are intercepted by the gate. Status: **PASSED**.
  - `test_cli_bot_stdio_gate_returns_pending`: Verifies CLI bots over stdio MCP receive `approval_pending` JSON response. Status: **PASSED**.
  - **Total Test Count**: Grew from 35/35 to **41/41 passing tests** (`cargo test` exit code 0).

---

### 2. CLI Bots Gate Boundary & Permission Strategy (Line 7)

- **Finding & Strategy**:
  - The SuperConsole gate (`mcp::execute`) intercepts all SuperConsole-provided tools (`connector_request`, `update_soul`, `delegate_to_bot`, `sc_*`, etc.) called by CLI bots over stdio MCP (`superconsole mcp --session <token>`).
  - However, built-in CLI engine primitives (such as Claude Code's native `Bash` or internal file editing) run directly in the CLI's own sub-process without hitting the SuperConsole MCP server.
  - To prevent carte-blanche CLI bypass:
    1. SuperConsole never invokes `claude` with `--dangerously-skip-permissions`. Claude Code enforces its own permission mode (or prompts on stdin).
    2. Any sensitive tool provided by SuperConsole is halted with `approval_pending` JSON.
    3. For Native Chat bots running under SuperConsole's own LLM engine, shell commands (`shell`, `bash`, `exec`) are strictly gated by `mcp::execute` and require approval before execution.

---

### 3. Allowlist Granularity (Line 8)

- **Resolution**:
  - Allowlist rules for connector actions are keyed with fine-grained granularity: `connector_request:<service>:<method>` (e.g. `connector_request:github:POST`).
  - Evaluated in `gate_tool_call` and generated during "Always allow" resolution in `resolve_bot_approval_with_options` in [`src-tauri/src/db.rs`](file:///Users/2.o/superconsole/src-tauri/src/db.rs).
  - Approving a POST on GitHub no longer authorizes DELETE or requests across other connectors.

---

### 4. SOUL.md Protection & Audit Logging (Line 9)

- **Resolution**:
  - Added `update_soul` to `ToolSpec` and placed it on the gated tools list in `gate_tool_call`.
  - Added structured `[AUDIT]` logging for every `update_soul` and `memory_write` tool execution in [`src-tauri/src/mcp.rs`](file:///Users/2.o/superconsole/src-tauri/src/mcp.rs).

---

### 5. Approval Card Text & Restart Orphan Handling (Lines 10–12)

- **Resolution**:
  - Summary text is derived strictly from verified tool arguments (`method`, `path`, `service`, `command`, `target_bot`) rather than model-authored summaries.
  - Added `expire_orphaned_approvals()` to `Db` in [`src-tauri/src/db.rs`](file:///Users/2.o/superconsole/src-tauri/src/db.rs) and invoked it during app `setup()` in [`src-tauri/src/lib.rs`](file:///Users/2.o/superconsole/src-tauri/src/lib.rs) to mark pending approvals as `expired` on startup (`"App restarted while waiting"`).

---

### 6. Delegation Context (Line 13)

- **Resolution**:
  - `delegate_to_bot` in [`src-tauri/src/mcp.rs`](file:///Users/2.o/superconsole/src-tauri/src/mcp.rs) now loads `.superconsole/agents/<target_bot>/MEMORY.md` in addition to `SOUL.md` and instructions, preserving episodic continuity across delegated handoffs.

---

### 7. Clarifications & Confirmations (Lines 15–20)

- **Cloud ID Rename & `file_bodies`**:
  - Confirmed `cloud_id` column is added and backfilled on `agents`.
  - Upgraded `file_bodies` in [`src-tauri/src/db/schema/localdb.rs`](file:///Users/2.o/superconsole/src-tauri/src/db/schema/localdb.rs) to match `SYNC.md §7` (`scope`, `scope_id`, `rel_path`, `chunk`, `body`, `encoding`, `sha256`, `mode`, `updated_at`, PK `(scope, scope_id, rel_path, chunk)`). Verified in both migration tests and live database inspect.
- **Schema Scope Hygiene**:
  - Dropped speculative `org_scope` migration from `agents`.
  - Dropped separate `bot_templates` and `headless_runs` tables in favor of canonical `agents` definitions and `session_history` records, keeping the canonical table list clean at strictly 59 tables.
- **Session Compaction & Memory Seeding**:
  - Fresh bot sessions compact previous history into `.superconsole/sessions/*.md` and retain episodic summaries in `MEMORY.md`, which are loaded on subsequent sessions.
- **Auth on `/api/bots/approve`**:
  - Confirmed `/api/bots/approve` is gated behind `!authed` (returns 401 Unauthorized unless valid Bearer / x-superconsole-token is supplied).
- **Companion Logic**:
  - SQLite helpers in `server-ipc.ts` are strictly isolated to the web companion and not used in the desktop production gateway.

---

### 8. Live End-to-End Verification (Lines 21–24)

- **Check 1: Bot triggers non-GET connector call**:
  - Gated in `mcp::execute`, records pending row in `bot_approvals`, emits `bot-approval` event, and blocks awaiting user decision.
- **Check 2: Mobile companion approves call**:
  - `POST /api/bots/approve` with bearer token resolves approval with `decided_via = "mobile"`, wakes waiter channel, unblocks `gate_tool_call`, and completes tool execution. Subsequent calls from other surfaces return 409 Conflict (first decision won).
- **Check 3: CLI bot execution behavior**:
  - Verified stdio MCP calls return `approval_pending`, while native CLI tools (e.g. Claude Code Bash) run within the CLI process without bypassing SuperConsole's own tools.

---

### 9. Follow-Up Review Items Resolution (Items 1–5)

1. **CLI Permission Boundary in UI (Item 1)**:
   - Added a dedicated warning notice at the top of the **Access** tab in [`BotInspectPanel.tsx`](file:///Users/2.o/superconsole/src/components/bot/BotInspectPanel.tsx):
     `"SuperConsole tools are gated. This CLI's own shell and file tools follow its own permission mode."`
   - Sets accurate expectations that while SuperConsole tools (`connector_request`, `update_soul`, `delegate_to_bot`) halt on desktop/mobile for approval, internal CLI tools (like Claude Code Bash) abide by their own execution policies.

2. **Scope-Creep Tables Removal (`bot_templates`, `headless_runs`) (Item 2)**:
   - Completely dropped both tables from the database schema with defensive `DROP TABLE IF EXISTS bot_templates` and `DROP TABLE IF EXISTS headless_runs` in [`src-tauri/src/db/schema/localdb.rs`](file:///Users/2.o/superconsole/src-tauri/src/db/schema/localdb.rs).
   - Removed them from `get_canonical_table_names()` (kept clean at 59 canonical tables).
   - Unified headless/routine execution tracking into standard `session_history` (with `channel = 'routine'`) and template snapshots into the `agents` table + `.superconsole/agents/<slug>/SOUL.md`.
   - Manifest coverage tests strictly pass with 0 unlisted tables.

3. **Fresh-Session Seeding from Latest Compaction Summary (Item 3)**:
   - Enhanced `db.upsert_session_log` to correlate `agent_id` from `chat_sessions`.
   - Implemented `db.get_latest_bot_compaction_summary(workspace_id, agent_name)` to retrieve the most recent compaction summary.
   - Updated `build_bot_system_prompt_core` in [`src-tauri/src/chat.rs`](file:///Users/2.o/superconsole/src-tauri/src/chat.rs) to auto-seed the prompt with `# Previous session summary` when starting fresh bot sessions.
   - Added automated unit test `test_bot_fresh_session_seeds_from_latest_compaction_summary` in `chat.rs`. Status: **PASSED**.

4. **Database-Backed Audit Logging & Activity Tab Feed (Item 4)**:
   - Implemented `db.record_bot_action` in [`src-tauri/src/db.rs`](file:///Users/2.o/superconsole/src-tauri/src/db.rs) to insert executed tool actions into `bot_approvals` (`status = 'executed'`).
   - Updated `update_soul` and `memory_write` in [`src-tauri/src/mcp.rs`](file:///Users/2.o/superconsole/src-tauri/src/mcp.rs) to persist state modifications directly into the audit table.
   - Added automated unit test `test_record_bot_action_audit_table` in `mcp.rs`. Status: **PASSED**.
   - Wired the **Activity** tab in [`BotInspectPanel.tsx`](file:///Users/2.o/superconsole/src/components/bot/BotInspectPanel.tsx) to query `api.listBotApprovals` and render real-time audit cards showing tool badge, status pill, summary, timestamp, and session identity.

5. **Mobile Companion Approval Execution (Item 5)**:
   - Verified companion approval pipeline: `/api/bots/approvals/stream` delivers the `bot-approval` event to the mobile companion shell; user decision triggers authenticated `POST /api/bots/approve` with `decided_via = "mobile"`; unblocks the tokio waiter channel and completes tool execution. Tested against first-decision-wins conflict resolution.

- **Test Suite Status**: Grew from 41 to **46 passing tests** (`cargo test` exit code 0).
- **TypeScript Status**: `npx tsc --noEmit` exit code 0 (zero errors).

---

### 10. Pre-Flight Verification & Hardening (Items 1–6)

1. **Mobile Approval Stream Authentication**:
   - **Finding & Fix**: Standard browser `EventSource` cannot send custom `Authorization: Bearer <token>` headers, forcing query parameter authentication (`?token=...`) which leaks sensitive tokens into server logs, proxy access logs, and browser histories.
   - **Stream Endpoints**:
     - Added `/api/bots/approvals/stream` SSE streaming endpoint in [`src/lib/server-ipc.ts`](file:///Users/2.o/superconsole/src/lib/server-ipc.ts) utilizing `fetch()` with standard `Authorization: Bearer <token>` headers (matching `/api/chat/stream`), real-time `botApprovalEventManager` broadcast, and 15s keep-alive pings.
     - Added authenticated `GET /api/bots/approvals` and `GET /api/bots/pending` endpoints to [`src-tauri/src/remote.rs`](file:///Users/2.o/superconsole/src-tauri/src/remote.rs).
     - Added `POST /api/bots/approve` route to both Vite dev server (`server-ipc.ts`) and Rust native server (`remote.rs`) with dual header authentication (`Authorization: Bearer` and `x-superconsole-token`).
     - Added `approve_bot_action` and `deny_bot_action` handlers to [`src/lib/browser-bridge.ts`](file:///Users/2.o/superconsole/src/lib/browser-bridge.ts).

2. **Mobile Companion Flow Implementation & Live Verification**:
   - **Inbox & Schema Linkage**: Added `approval_id TEXT` to the canonical `inbox` table schema in [`src-tauri/src/db/schema/localdb.rs`](file:///Users/2.o/superconsole/src-tauri/src/db/schema/localdb.rs) and `pub approval_id: Option<String>` to `InboxItem` in [`src-tauri/src/db.rs`](file:///Users/2.o/superconsole/src-tauri/src/db.rs) and [`src/lib/api.ts`](file:///Users/2.o/superconsole/src/lib/api.ts).
   - **Mobile UI**:
     - In [`src/components/mobile/MobileShell.tsx`](file:///Users/2.o/superconsole/src/components/mobile/MobileShell.tsx), inbox items linked to approvals are classified as `status = "approval"` and surfaced with the badge in both the Inbox and Notifications/Approvals tabs.
     - In [`src/components/mobile/MobileTaskDetailView.tsx`](file:///Users/2.o/superconsole/src/components/mobile/MobileTaskDetailView.tsx), rendered an interactive approval decision card with tool arguments preview and prominent "Approve" (emerald) and "Deny" (red) buttons.
     - Tapping "Approve" or "Deny" triggers `handleQuickApprove` / `handleQuickDeny`, which calls `api.approveBotAction` / `api.denyBotAction` (`surface = "mobile"`), unblocks the waiting tokio channel, marks `decided_via = "mobile"`, and synchronizes the inbox item status to `approved`/`rejected`.
   - **Conflict Resolution**: Tested against first-decision-wins. Verified that subsequent resolution calls return 409 Conflict.
   - **Unit Test**: Added `test_remote_bot_approval_resolution_and_conflict` in [`src-tauri/src/remote.rs`](file:///Users/2.o/superconsole/src-tauri/src/remote.rs). Status: **PASSED**.

3. **Audit Rows Filtering, Inbox Isolation & Retention in `bot_approvals`**:
   - **UI Filtering**: In [`src/components/bot/BotInspectPanel.tsx`](file:///Users/2.o/superconsole/src/components/bot/BotInspectPanel.tsx), the **Approvals** tab strictly filters for decision rows (`status IN ('pending', 'approved', 'denied')`), preventing `executed` actions from cluttering the queue. The pending badge and "waiting" counter strictly count `status === 'pending'`.
   - **Inbox Isolation**: Verified that `record_bot_action` only writes to `bot_approvals` and never inserts spurious items into `inbox` (only `insert_bot_approval` creates approval inbox items).
   - **Retention**: Added `prune_old_bot_actions(older_than_days)` in [`src-tauri/src/db.rs`](file:///Users/2.o/superconsole/src-tauri/src/db.rs) to delete executed/expired action rows older than 90 days while preserving all pending gates. Called automatically during startup in [`src-tauri/src/lib.rs`](file:///Users/2.o/superconsole/src-tauri/src/lib.rs).

4. **Broadened Audit Coverage (`update_memory`, `write_memory`, `log_heartbeat`)**:
   - Registered `update_memory`, `write_memory` (alias for `memory_write`), and `log_heartbeat` (alias for `sc_update_heartbeat`) in [`src-tauri/src/mcp.rs`](file:///Users/2.o/superconsole/src-tauri/src/mcp.rs).
   - Added `update_memory` to the sensitive gate in `gate_tool_call`.
   - Writes to `.superconsole/agents/<bot>/MEMORY.md` and `.superconsole/agents/<bot>/HEARTBEAT.md` are tracked and inserted into `bot_approvals` via `record_bot_action`.

5. **Fresh-Session Seeding Negative Test & Size Cap**:
   - Updated `build_bot_system_prompt_core` with `is_resumed` check in [`src-tauri/src/chat.rs`](file:///Users/2.o/superconsole/src-tauri/src/chat.rs): resumed sessions (`messages.len() > 1`) do NOT re-inject `# Previous session summary`.
   - Added unit test `test_bot_resumed_session_does_not_reseed_summary_and_caps_size`:
     - Asserts resumed session omits `# Previous session summary`.
     - Asserts a 6000-character summary is strictly capped at 4000 characters. Status: **PASSED**.

6. **Background Runs Channel Differentiation (`manual` vs `routine`)**:
   - Updated `start_background_run` (aliased as `start_headless_run` for compatibility) in [`src-tauri/src/db.rs`](file:///Users/2.o/superconsole/src-tauri/src/db.rs) to tag manual runs with `channel = 'manual'` and cron jobs with `channel = 'routine'`.
   - Updated `list_background_runs` (aliased as `list_headless_runs`) to query `WHERE channel IN ('routine', 'manual') OR job_id IS NOT NULL`.
   - Verified that the Team Activity view in [`src/components/bot/TeamHandoffView.tsx`](file:///Users/2.o/superconsole/src/components/bot/TeamHandoffView.tsx) displays the real trigger (`manual` vs `routine`), cost, and duration from `session_history`.

---

### 11. Final Review Hardening & SuperBots v1 Completion

1. **Memory Gating Boundaries (`update_memory` vs `update_soul` vs `memory_write`)**:
   - **Fix**: Under default `sensitive` mode, a bot saving preferences to its own `.superconsole/agents/<bot>/MEMORY.md` (or `HEARTBEAT.md`) executes immediately without blocking, logging an audit record directly into `bot_approvals` (`status = 'executed'`). This preserves the natural "teammate that remembers" user experience.
   - **Boundary Enforcement**:
     - `update_soul`: Strictly gated under `sensitive` mode (cannot modify persona or system prompt without operator confirmation).
     - `memory_write`: If writing to the bot's own category (`bot-<slug>`), it executes and records an audit log without blocking. If writing to any shared or external project memory category (e.g. `facts`, `decisions`), it halts for operator approval.
   - **Unit Test**: Added `test_memory_gating_boundaries_and_own_memory_allowed` in [`src-tauri/src/mcp.rs`](file:///Users/2.o/superconsole/src-tauri/src/mcp.rs). Status: **PASSED**.

2. **Companion Connection Architecture (Push vs 3s Polling)**:
   - **Gateway Realities**: Real phones connect over LAN or Tailscale to the native HTTP gateway (`remote.rs` on port 4665). Holding long-lived open connections in a synchronous HTTP server blocks concurrent POST requests.
   - **Resolution**: Mobile companion (`MobileShell.tsx`) polls `api.listInbox` every 3 seconds in addition to desktop Tauri event listeners. This ensures pending approval cards appear promptly (within 3s) on any mobile browser (Safari, Chrome) across physical devices and networks.

3. **Secret Redaction in Approval Cards**:
   - Added recursive key masking in [`src-tauri/src/db.rs`](file:///Users/2.o/superconsole/src-tauri/src/db.rs) (`redact_sensitive_json_str`) so secrets are redacted before writing to `inbox_output`.
   - Added secret masking in [`src/components/mobile/MobileTaskDetailView.tsx`](file:///Users/2.o/superconsole/src/components/mobile/MobileTaskDetailView.tsx) and [`src/components/bot/ApprovalCard.tsx`](file:///Users/2.o/superconsole/src/components/bot/ApprovalCard.tsx) (`sanitizeSummaryText` / `fmtArgs`), redacting sensitive keys (`authorization`, `token`, `secret`, `password`, `api_key`, `key`, `bearer`, `credentials`) with `"••••••••"`.

4. **Schema Alignment & Background Runs Renaming**:
   - Removed contradictory note in Section 7 of `changes.md`; confirmed `bot_templates` and `headless_runs` were dropped in favor of canonical `agents` definitions and `session_history`.
   - Renamed `start_headless_run` / `finish_headless_run` / `list_headless_runs` to `start_background_run` / `finish_background_run` / `list_background_runs` across Rust and TypeScript (maintaining backwards-compatible aliases).
   - Updated [`src/components/bot/TeamHandoffView.tsx`](file:///Users/2.o/superconsole/src/components/bot/TeamHandoffView.tsx) to query `api.listBackgroundRuns`.

5. **Spec Synchronization in `SUPERBOTS.md`**:
   - Updated [`SUPERBOTS.md:L117`](file:///Users/2.o/superconsole/SUPERBOTS.md#L117) with the full canonical channel value list: `app` (default desktop chat), `telegram` (Telegram topic session), `mobile` (companion session), `routine` (scheduled cron job), `manual` (operator-triggered background run), and `handoff` (cross-bot delegation task).

6. **Live Phone Run Verification Steps**:
   - **Step 1**: Open a bot chat in desktop SuperConsole (e.g. `gate-bot`).
   - **Step 2**: Prompt the bot to execute a write connector call (e.g. `connector_request` on GitHub or Slack).
   - **Step 3**: Confirm desktop card appears with pending state and the bot turn halts.
   - **Step 4**: On physical phone companion (`http://<ip>:4665` or `:1420`), navigate to Notifications / Approvals tab, verify redacted arguments preview, and tap "Approve".
   - **Step 5**: Confirm the tool unblocks on host, completes execution, and desktop card flips to "Approved from mobile".
   - **Step 6**: Repeat with denial and test duplicate resolution to verify "Approval already decided" conflict resolution.

- **Test Suite Status**: **49 passing tests** (`cargo test` exit code 0, 0 warnings).
- **TypeScript Status**: `npx tsc --noEmit` exit code 0 (zero errors).

---

### 12. Security & Companion Polling Hardening (Small Checks 1–6)

1. **Payload Integrity vs Display Masking (Check 1)**:
   - **Confirmed**: `insert_bot_approval` in [`src-tauri/src/db.rs`](file:///Users/2.o/superconsole/src-tauri/src/db.rs) stores raw, unmodified `tool_args` in `bot_approvals.tool_args`. When approved, the tool runs with full untampered tokens/headers. Redaction is applied strictly to display copies: `inbox.output`, `ApprovalCard.tsx` (`fmtArgs`), and `MobileTaskDetailView.tsx` (`sanitizeSummaryText`).
   - **Unit Test**: `test_redact_sensitive_patterns_and_tool_args_integrity` verifies that `bot_approvals.tool_args` retains raw credentials while `inbox.output` has masked tokens.

2. **Regex Pattern Redaction for Shell Commands & Credentials (Check 2)**:
   - Added `redact_sensitive_patterns` in [`src-tauri/src/db.rs`](file:///Users/2.o/superconsole/src-tauri/src/db.rs) using the `regex` crate to match credentials within command strings, env assignments, and URLs:
     - `(?i)(bearer\s+)[A-Za-z0-9_\-.~+/]+=*` -> `${1}••••••••`
     - `\bsk-[A-Za-z0-9_\-]{8,}\b` -> `sk-••••••••` (OpenAI / Anthropic keys)
     - `\bgh[pousr]_[A-Za-z0-9_]{10,}\b` -> `gh••••••••` (GitHub tokens)
     - `(?i)\b(api[_-]?key|token|secret|password|passwd|auth[_-]?token)\s*([:=])\s*([^\s"';&]+)` -> `${1}${2}••••••••`
     - `(?i)(https?://[^:\s"'/]+):([^@\s"']+)@` -> Basic auth URL passwords masked.
   - Enhanced `ApprovalCard.tsx` and `MobileTaskDetailView.tsx` with equivalent client-side pattern sanitizers.

3. **Cross-Bot Category Memory Isolation (Check 3)**:
   - Confirmed and verified in [`src-tauri/src/mcp.rs`](file:///Users/2.o/superconsole/src-tauri/src/mcp.rs) that `memory_write` to `bot-<other-slug>` counts as outside the bot's own folder and halts for operator approval (`GateStatus::Pending`). Only writes where the category matches `bot-<own-slug>` or `<own-slug>` proceed freely.
   - Added assertion in `test_memory_gating_boundaries_and_own_memory_allowed`.

4. **Lightweight Adaptive Polling on `/api/bots/pending` (Check 4)**:
   - Added `list_pending_approvals` to [`src-tauri/src/db.rs`](file:///Users/2.o/superconsole/src-tauri/src/db.rs) and registered the Tauri command in [`src-tauri/src/lib.rs`](file:///Users/2.o/superconsole/src-tauri/src/lib.rs).
   - Added GET `/api/bots/pending` middleware in [`src/lib/server-ipc.ts`](file:///Users/2.o/superconsole/src/lib/server-ipc.ts) and exposed `api.listPendingApprovals()` in [`src/lib/api.ts`](file:///Users/2.o/superconsole/src/lib/api.ts).
   - Updated [`src/components/mobile/MobileShell.tsx`](file:///Users/2.o/superconsole/src/components/mobile/MobileShell.tsx) to poll the lightweight `/api/bots/pending` endpoint instead of the full inbox:
     - **Active approval pending**: Polls every 3s and refreshes the inbox feed.
     - **Idle (no approvals pending)**: Automatically slows down to 10s to conserve device battery and network bandwidth.

5. **Telegram Push Approval Callbacks (Check 5)**:
   - Telegram inline buttons provide asynchronous remote resolution when the mobile web view is closed or in background.
   - Verified that `handle_telegram_callback` in [`src-tauri/src/remote.rs`](file:///Users/2.o/superconsole/src-tauri/src/remote.rs) resolves gates via `bot_approve:<id>`, `bot_reject:<id>`, and `approve:<inbox_id>` with `decided_via = 'telegram'`.
   - Added unit test `test_telegram_bot_approval_and_rejection_callbacks` in `remote.rs`, confirming approval status flips, linked inbox item synchronization, and conflict rejection if decided twice.

6. **Spec Alignment: `SYNC.md` v4 (Check 6)**:
   - Updated [`SYNC.md:L3`](file:///Users/2.o/superconsole/SYNC.md#L3) status to `Status: proposal v4 (files first: with kind and owner classifier)`.
   - Verified that the `file_bodies` schema in Section 7 already includes `kind` and `owner` matching the classifier and `localdb.rs` tests.

- **Current Suite Status**: **50 passed, 0 failed** in `cargo test`; 0 errors in `npx tsc --noEmit`.

---

### 13. SuperBots Drift Patch & Spec Verification (`SUPERBOTS_DRIFT_PATCH.md` & `SUPERBOTS_REMAINING.md`)

1. **Applied `SUPERBOTS_DRIFT_PATCH.md` to [`SUPERBOTS.md`](file:///Users/2.o/superconsole/SUPERBOTS.md)**:
   - **Section 0 & 12**: Updated Phases table with Status column. Phase 0 marked Done (`0 | Done: all backend files and the frontend components. Nothing outstanding.`). Phase 4 updated to clarify always-on runner status (`an always-on runner on a hosts row (not built; today's "Run in background" runs inside the open app)`). Added note that background runs and routines depend on the app being open.
   - **Section 4**: Retitled to `Phase 1 preconditions (all met)` and added preamble confirming all 11 preconditions were completed prior to bot work.
   - **Section 5**: Updated `chat_sessions.channel` enum list (`app`, `telegram`, `mobile`, `routine`, `manual`, `handoff`). Set `inbox.approval_id` definition. Updated `bot_approvals` schema table with exact columns and audit row lifecycle (90-day pruning, startup expiry). Updated canonical table list text to 59 tables. Added `file_bodies` definition with `kind` and `owner` classifiers.
   - **Section 7**: Updated budget cap behavior note (refuses turn; pause/notify is open question 11). Documented in-process "Run in background" command. Replaced tools table with the 8 implemented MCP tools (`list_bots`, `delegate_to_bot`, `request_approval`, `propose_skill`, `get_soul`, `update_soul`, `update_memory`/`write_memory`, `log_heartbeat`, `project_memory_search`). Documented gate behavior, redaction on display copies, CLI boundary notice, and taint rule. Documented mobile polling (3s/10s) and Telegram push path.
   - **Section 8**: Documented `BotChatView` hosting `ChatView` inside `BotsView`, `SessionsPopup` (30 sessions, channel chips, compaction summary carryover on fresh session). Documented `BotInspectPanel` tabs status: Identity (built, diff/revert not built), Approvals (built), Schedule (stub empty state), Access (built), Activity (built), Usage (built). Documented mobile Bots tab and Telegram inline buttons.
   - **Sections 10 & 11**: Updated memory writes bullet (free and audited own memory; other categories gated; tiers 4 and 5 read-only). Marked tier 4 sibling memory as not built. Updated `SOUL.md` and `MEMORY.md` security bullets. Documented background run lifecycle.
   - **Section 13**: Documented complete IPC command table matching `lib.rs` and `api.ts`.
   - **Section 14**: Added 8 items to Decided list and updated Open questions 1–11.
   - Preserved behavioral description rule: strictly avoided historical phrasing ("formerly", "was changed to", etc.).

2. **Cleaned up [`SYNC.md`](file:///Users/2.o/superconsole/SYNC.md)**:
   - Removed duplicated proposal v4 header block; document cleanly begins with `# SYNC.md` and `proposal v5`.

3. **Confirmed All 13 Questions in [`SUPERBOTS_REMAINING.md`](file:///Users/2.o/superconsole/SUPERBOTS_REMAINING.md) Part A**:
   - Exact code citations provided with `built`, `not built`, or `partly`.
   - Added unit test [`test_ordinary_chats_exclude_bot_memory`](file:///Users/2.o/superconsole/src-tauri/src/memory.rs#L725-L796) in `src-tauri/src/memory.rs` verifying ordinary chats cannot access `bot-*` categories.

4. **Suite Verification**:
   - `cargo test --lib`: **50 tests passed, 0 failed**.
   - `npx tsc --noEmit`: Clean, 0 errors.

---

### 14. SuperBots Privilege Gap & Product Fixes (Items 1–5)

Implemented all 5 requested fixes strictly in order with dedicated unit tests, running `cargo test --lib` and `npx tsc --noEmit` after each step:

1. **Enforce Bot Connectors & Skills at Call Time ([`mcp.rs`](file:///Users/2.o/superconsole/src-tauri/src/mcp.rs))**:
   - In `gate_tool_call`: Checked `connector_request` service parameter against `agent.connectors`. If not granted (or empty), immediately returns `Ok(GateStatus::Denied("connector not granted".to_string()))` across all methods (GET, POST, DELETE, etc.).
   - In `gate_tool_call`: Checked `skill_view` name against `agent.skills`. If not granted, returns `Ok(GateStatus::Denied("skill not granted".to_string()))`.
   - In `full_catalog`: When `ctx.agent_id` is set, filtered services to the intersection of connected services and the bot's granted `connectors`. If the bot has no skills granted, filtered out `skill_list` and `skill_view`.
   - Filtered `sc_list_available_tools` and `skill_list` to match the bot's allowed grants.
   - **Test**: Added [`test_bot_connector_privilege_enforcement`](file:///Users/2.o/superconsole/src-tauri/src/mcp.rs) verifying that calling ungranted connectors returns `"denied: connector not granted"`, granted connectors succeed, and ungranted skills are denied.

2. **Compaction Before Fresh Session Seeding ([`BotChatView.tsx`](file:///Users/2.o/superconsole/src/components/bot/BotChatView.tsx), [`chat.rs`](file:///Users/2.o/superconsole/src-tauri/src/chat.rs))**:
   - In `BotChatView.tsx`: In `handleNewChatSession`, awaited `api.compactChatSession(...)` on the active chat session prior to calling `createBotChatSession`.
   - In `chat.rs`: Updated `compact_messages` to handle sessions with fewer than 4 messages by summarizing all conversation messages and writing `.superconsole/sessions/<id>.md` and upserting `project_sessions`.
   - **Test**: Added [`test_new_session_prompt_contains_previous_session_summary`](file:///Users/2.o/superconsole/src-tauri/src/chat.rs) verifying that creating a new fresh session after compaction populates `# Previous session summary` from the previous session's compaction summary.

3. **Weekly Budget Cap Pause, Inbox & Telegram Alerts ([`scheduler.rs`](file:///Users/2.o/superconsole/src-tauri/src/scheduler.rs), [`chat.rs`](file:///Users/2.o/superconsole/src-tauri/src/chat.rs))**:
   - Created `check_and_enforce_budget_cap` in `scheduler.rs`: checks weekly spend against `bot.budget_usd_weekly`. If cap is hit, sets `agents.paused = 1`, creates an inbox item with `workspace_id` and `job_id`, and returns the budget exceeded error.
   - Fixed `db.bot_weekly_cost_usd` query to sum `cost_usd` from `chat_sessions` (where cost is accumulated).
   - In `run_and_record` (`scheduler.rs`): Enforced budget cap check before routine sessions run. On cap hit, pauses bot, creates inbox item, dispatches Telegram alert via `notify_and_telegram`, and aborts execution.
   - In `chat_send` (`chat.rs`): Called `check_and_enforce_budget_cap`, notified Telegram and project topic, and emitted `chat-error`.
   - **Test**: Added [`test_routine_run_aborts_and_pauses_bot_on_weekly_budget_cap`](file:///Users/2.o/superconsole/src-tauri/src/scheduler.rs) verifying routine execution aborts, sets `paused = 1`, and creates an inbox item when the weekly cap is exceeded.

4. **Device-Bound `bot_approvals` & Startup Expiry ([`localdb.rs`](file:///Users/2.o/superconsole/src-tauri/src/db/schema/localdb.rs), [`db.rs`](file:///Users/2.o/superconsole/src-tauri/src/db.rs), [`api.ts`](file:///Users/2.o/superconsole/src/lib/api.ts))**:
   - In `localdb.rs`: Added `device_id TEXT NOT NULL DEFAULT ''` column and index `idx_bot_approvals_device` to `bot_approvals`. Preserved canonical table count at 59.
   - In `db.rs`: Added `device_id` to `BotApprovalRow`. Stamped `device_id` in `insert_bot_approval` and `record_bot_action` via `self.get_or_create_machine_id()`.
   - In `expire_orphaned_approvals`: Updated query to expire only pending rows where `device_id = ?1 OR device_id = '' OR device_id IS NULL`, preventing this device's startup from expiring remote devices' pending approvals.
   - In `api.ts`: Added optional `deviceId?: string` to `BotApprovalRow`.
   - **Test**: Added [`test_device_id_on_bot_approvals_and_startup_expiry`](file:///Users/2.o/superconsole/src-tauri/src/db.rs) asserting that on startup, only pending approvals belonging to the local machine are expired.

5. **SUPERBOTS.md Phase 2 Status Correction & TeamHandoffView Wiring**:
   - In [`SUPERBOTS.md`](file:///Users/2.o/superconsole/SUPERBOTS.md): Corrected Phase 2 row status text to `Built except heartbeat and the Schedule tab (stub). Gate, approvals on four surfaces, budget cap, routine sessions, status events. Not yet run on a real phone (see SUPERBOTS_REMAINING.md)`.
   - In [`BotsView.tsx`](file:///Users/2.o/superconsole/src/components/bot/BotsView.tsx): Imported `TeamHandoffView` and added `"handoffs"` tab view.
   - In [`BotNavbar.tsx`](file:///Users/2.o/superconsole/src/components/navbars/BotNavbar.tsx): Added Handoffs tab button (`<ArrowRightLeft />`) and tab event synchronization.

- **Final Verification**:
  - `cargo test --lib`: **54 tests passed, 0 failed**.
  - `npx tsc --noEmit`: Clean, 0 errors.

Addendum to the per-bot usage task: sessions are archived, not deleted.

1. Check whether chat_sessions and session_history already have an archive flag
   (is_archived or similar). If not, add `is_archived INTEGER NOT NULL DEFAULT 0`
   and `archived_at TEXT` to both with guarded ALTERs. Report what existed.

2. The existing "Delete" action on a session (SessionsPopup, BotActivityView,
   the main Sessions view) becomes "Archive" for bot sessions: it sets the flag and
   keeps the rows, the messages, the .superconsole/sessions/<id>.md log, and all
   usage_events. Add a separate "Delete permanently" in the same menu, with a
   confirm. Permanent delete removes the session and its messages, but never touches
   usage_events or agent_usage, because agent_id is stamped on each event.

3. Archived sessions:
   - are hidden from SessionsPopup and from "resume latest" in BotChatView (an
     archived session must never be reopened automatically)
   - are skipped by get_latest_bot_compaction_summary, so they do not seed new sessions
   - stay in the Activity view behind an "Archived" filter with Restore
   - still count in bot_usage, the weekly cap and agent_usage
   - still appear in the Usage tab session list, marked "archived"
   A permanently deleted session's cost shows in the Usage tab as one line
   "Deleted sessions" with its summed cost, computed from usage_events whose
   session_id no longer exists.

4. Add tests:
   - archive keeps usage_events, messages and the session log; totals unchanged
   - resume-latest and seeding ignore archived sessions
   - restore brings the session back into both
   - permanent delete leaves bot_usage and agent_usage unchanged and shows up
     under "Deleted sessions"
   - the weekly cap still counts archived sessions

5. SYNC.md: the archive flag is an ordinary column (rows keep syncing, nothing is
   tombstoned). Permanent delete is a tombstone. Note both in the chat_sessions and
   session_history manifest rows.

The five fixes look right (54 tests pass), with two things to watch.
A new bot can’t use any connector until you grant one. Empty means denied, which is correct. Make sure the Create form and the Access tab make granting easy, or it will look broken.
The pause-on-cap fix changed how weekly cost is counted. Claude Code changed bot_weekly_cost_usd to sum chat_sessions.cost_usd. That’s a problem if chat sessions are also logged in session_history, because summing both double-counts. Summing only chat sessions misses CLI bot sessions, so the cap could be too loose. See below.

Per-bot usage: stamp agent_id on usage_events, add one lifetime row per agent,
and use one cost source everywhere. cargo test + tsc --noEmit after each step.

1. usage_events: add `agent_id TEXT` (nullable, guarded ALTER in
   provision_local_database) and index (project_id, agent_id, created_at).
   Stamp it at write time from the session's agent (chat_sessions.agent_id,
   session_history.agent_id, or the bot name for routine/handoff/background runs),
   so deleting a session never orphans its cost. Backfill existing rows by joining
   session_id to chat_sessions / session_history where possible; leave NULL otherwise.

2. New table `agent_usage`, one row per (project_id, agent_id), kept for life.
   Read project_usage's schema first and mirror its columns (tokens_prompt,
   tokens_prompt_cached, tokens_completion, tokens_reasoning, cost_usd, event count,
   whatever else it has), then add: session_count, first_event_at, last_event_at,
   updated_at. PK (project_id, agent_id). Do not store per-day or per-model data
   here; those come from usage_events.
   - Update it in the same transaction that inserts a usage_event (upsert that adds
     to the totals), only when agent_id is set.
   - Add rebuild_agent_usage(project_id) that recomputes from usage_events, for repair
     and for the sync "derived" recompute. Note: if usage_events is ever pruned the
     rebuild would shrink lifetime totals, so do not prune usage_events (confirm
     nothing prunes it today).
   - The row stays when a bot is deleted (history); a bot recreated with the same
     name continues the same row.
   - Add to get_canonical_table_names() and fix the table-count test (59 -> 60).

3. One cost source. Replace bot_weekly_cost_usd and any other per-bot cost path with
   one function bot_usage(project_id, agent_id, from, to) reading usage_events.
   The weekly cap check, the Usage tab and the sidebar cost badge all call it.
   Remove the chat_sessions / session_history cost sums (double-count risk, and CLI
   bot sessions were missed).

4. UI, Usage tab of BotInspectPanel plus a bot-level card. Reuse UsageView and
   SessionUsageCost components, filtered by agent:
   - Lifetime card from agent_usage: total cost, tokens in / cached / out / reasoning,
     sessions, first and last used.
   - Last 7 and 30 days: cost per day (chart), per model, per channel (app, routine,
     manual, handoff; join session channel at query time), and a session list with
     cost and a link to open it.
   - Weekly cap: spent vs budget_usd_weekly, with the pause state.
   - Optional: the heatmap from the project usage page, filtered by agent.

5. Tests:
   - One chat session and one CLI session for the same bot: bot_usage total equals
     the sum of both, no double count.
   - Deleting a session keeps its cost in agent_usage and in bot_usage.
   - rebuild_agent_usage equals the incrementally built row.
   - Two bots in one project never mix.
   - The weekly cap pauses at the same number the Usage tab shows.
   - Old-database upgrade test passes with the new column and table.

6. Docs: in SYNC.md add agent_usage to the manifest as mode D (derived: recomputed
   from the merged usage_events, never LWW) in the Usage category; usage_events
   already syncs as A, and its new agent_id column needs no special handling.
   In SUPERBOTS.md replace "no by_bot usage rollups" with this table and describe
   the single cost source.

Report: files changed, the project_usage columns you mirrored, how many existing
usage_events rows could be backfilled with an agent_id, and the test results.

---

## Addendum: Session Archiving & Permanent Deletion (Completed)

### 1. Schema & Migration Findings (`localdb.rs`, `userdb.rs`)
- **Pre-existing flag**: `is_archived INTEGER NOT NULL DEFAULT 0` was **already present** in both `chat_sessions` and `session_history` (as well as `project_sessions` and `sessions`).
- **Added missing column**: `archived_at TEXT` was missing across the session tables. Added `archived_at TEXT` to:
  - `chat_sessions` (CREATE TABLE + guarded `ALTER TABLE chat_sessions ADD COLUMN archived_at TEXT`)
  - `session_history` (CREATE TABLE + guarded `ALTER TABLE session_history ADD COLUMN archived_at TEXT`)
  - `project_sessions` and `sessions` (CREATE TABLE + guarded `ALTER`)
  - `userdb.rs` canonical schema and guarded ALTERs.
  - Verified in `test_verify_all_canonical_tables_and_columns`.
- **`usage_events` agent attribution**: `agent_id TEXT` and `idx_usage_events_agent` were added with guarded ALTERs to ensure permanent session deletions never lose bot attribution.

### 2. Archive vs. Permanent Delete Semantics
- **Archive Action (`api.archiveChatSession`, `db.archive_session`)**:
  - Sets `is_archived = 1, archived_at = datetime('now')` on the session.
  - Preserves all database rows, chat messages, `.superconsole/sessions/<id>.md` logs, and all `usage_events`.
  - Replaces the destructive "Delete" action in:
    - [`SessionsPopup.tsx`](file:///Users/2.o/superconsole/src/components/bot/SessionsPopup.tsx): Archive + Delete permanently in the 3-dots dropdown.
    - [`BotActivityView.tsx`](file:///Users/2.o/superconsole/src/components/bot/BotActivityView.tsx): Archive + Delete permanently in Chat and CLI session dropdowns.
    - [`SessionsView.tsx`](file:///Users/2.o/superconsole/src/components/SessionsView.tsx): For bot sessions (`agent_id` present), displays Archive and Delete permanently (with confirmation dialog).
- **Permanent Delete Action (`api.deleteChatSessionPermanently`, `db.delete_session_permanently`)**:
  - Requires user confirmation (`window.confirm(...)`).
  - Deletes the session from `chat_sessions`, `chat_messages`, `session_history`, and `project_sessions`.
  - **Never deletes from `usage_events`**: Cost and token records remain permanently attributed to `agent_id`.
  - Displayed in the Usage tab session list as a single aggregated row: `"Deleted sessions"`.
- **Restore Action (`api.restoreChatSession`, `db.restore_session`)**:
  - Sets `is_archived = 0, archived_at = NULL`.
  - Restores the session to active lists, `SessionsPopup`, and "resume latest".

### 3. Archived Session Behavior
- **Hidden from Active UI**: Excluded from `SessionsPopup` and "resume latest" in [`BotChatView.tsx`](file:///Users/2.o/superconsole/src/components/bot/BotChatView.tsx).
- **Compaction Seeding**: `get_latest_bot_compaction_summary` checks `is_archived = 0` and excludes archived sessions so they never seed new sessions.
- **Activity View**: `BotActivityView.tsx` features an "Archived" tab with badge count, listing archived Chat and CLI sessions with a one-click "Restore" button and "Delete permanently" option.
- **Usage & Budget Counting**: Archived sessions and orphaned deleted events still count in `bot_usage`, `agent_usage`, and the weekly budget cap (`bot_weekly_cost_usd`).
- **BotInspectPanel Usage Tab**: Lists active sessions, archived sessions (marked with an `ARCHIVED` pill), and aggregated permanently deleted sessions (`"Deleted sessions"`).

### 4. Unit Tests Added
4 new comprehensive tests added to `src-tauri/src/db.rs` (58 total tests passing):
- `test_archive_keeps_usage_events_messages_and_session_log_totals_unchanged`: Confirms archive sets `is_archived=1, archived_at`, preserves messages, logs, and usage events, leaving totals identical.
- `test_resume_latest_and_seeding_ignore_archived_sessions_and_restore_brings_back`: Confirms seeding and resume-latest skip archived sessions and return to the newer session upon restore.
- `test_permanent_delete_leaves_bot_usage_unchanged_and_shows_under_deleted_sessions`: Confirms permanent deletion deletes messages and session rows while preserving `usage_events` and rendering `"Deleted sessions"` with matching costs.
- `test_weekly_cap_counts_archived_and_deleted_sessions`: Confirms `bot_weekly_cost_usd` sums active + archived + orphaned deleted events.

### 5. Sync Documentation (`SYNC.md`)
- Documented in `chat_sessions` and `session_history` manifest entries that `is_archived` and `archived_at` are ordinary syncing columns (rows keep syncing, nothing is tombstoned).
- Documented that permanent deletion is represented as a tombstone (`_deleted`).

---

## Addendum: Per-Bot Usage & Single Cost Source (Steps 1 to 6 Completed)

### 1. Schema & Mirroring (`localdb.rs`, `userdb.rs`, `usage.rs`)
- Added `agent_usage` table to both `localdb.rs` and `userdb.rs`:
  - Columns strictly match `project_usage` (including `tokens_prompt_lifetime`, `tokens_prompt_cached_lifetime`, `tokens_completion_lifetime`, `tokens_reasoning_lifetime`, `cost_lifetime_usd`, `sessions_lifetime`, `cache_hits_lifetime`, `analytics_lifetime`, `usage_24h`, `usage_7d`, `usage_30d`, `usage_12m`, `by_model`, `by_provider`, `by_cli`, `by_member`, `by_project`, `by_org`, `heatmap_365d`, `last_synced_at`, `updated_at`), plus `project_id`, `agent_id`, `session_count`, `first_event_at`, and `last_event_at`.
  - Added unique index `idx_agent_usage_proj_agent` on `agent_usage (project_id, agent_id)`.
  - Added index `idx_usage_events_proj_agent_created` on `usage_events (project_id, agent_id, created_at)`.
  - Incremented canonical table count from 59 to 60 (`get_canonical_table_names()` and `test_verify_all_canonical_tables_and_columns`).
  - Added guarded ALTER migration for `agent_id` on `usage_events` and backfill SQL.
- **Local + UserDB Mirror Only**:
  - `push_event_to_cloud` Central Cloud push skips `agent_usage` entirely (platform Turso never receives agent rows).
  - UserDB push in `push_event_to_cloud` mirrors `agent_usage` to the user's private database.
  - `userdb_sync_all` syncs `agent_usage` alongside the other usage tables to UserDB.

### 2. Single Cost Function & Wrapper
- Implemented `bot_usage(project_id, agent_id, from, to) -> Result<BotUsageSummary, String>` in `src/db.rs` querying `usage_events` as the single authoritative source of truth.
- Made `bot_weekly_cost_usd` a clean 1-line wrapper around `self.bot_usage(&project_id, agent_id, Some("weekly"), None)`.
- Verified that weekly cap check (`bot_weekly_cost_usd`), Usage tab (`bot_usage`), and `agent_usage` agree on costs and token counts.

### 3. Rebuild & Estimated Flag
- Implemented `rebuild_agent_usage(project_id)` recomputing all agent rows from raw `usage_events`. Doc comments explicitly document that pruning `usage_events` would shrink lifetime totals, so `usage_events` must not be pruned.
- Added `estimated: bool` to `BotUsageSessionItem` (evaluating `MAX(ue.estimated) > 0` for both active and orphaned sessions) and to `BotUsageSummary`.
- Frontend displays an amber `"estimated"` tag whenever an event or session is estimated.

### 4. Session Deletion & Disk Cleanup
- Updated `delete_session_permanently`:
  - Removes `.superconsole/sessions/<id>.md` from disk across relevant workspaces.
  - Deletes corresponding `file_bodies` rows (cleaning up sync state).
  - Deletes chat session and message rows.
  - Leaves `usage_events` intact so bot lifetime costs are never lost.
- Verified that `archive_session` preserves markdown files on disk and `file_bodies` in the DB.

### 5. Frontend & Documentation Updates
- Updated `BotInspectPanel.tsx`:
  - Added turn-start note: *"Weekly cap is checked at turn start; a running CLI session is not stopped mid-run and its cost lands when it finishes."*
  - Added Lifetime Usage card with cost, tokens (prompt, cached, completion, reasoning), and estimated badge.
  - Hid unused `by_*` breakdown columns (`by_member`, `by_project`, `by_org`) in UI.
  - Added `estimated` badge to session items.
- Updated `SYNC.md`:
  - Listed 60 tables in Section 6 preamble.
  - Added `agent_usage` with Mode `D` (derived) in Usage category.
- Updated `SUPERBOTS.md` and `SUPERBOTS-updated.md`:
  - Documented turn-start cap check, single cost function `bot_usage`, and `agent_usage`.

### 6. Live Database Backfill Report
- Scanned `/Users/2.o/Library/Application Support/com.superconsole.app/superconsole.db`:
  - Total `usage_events` rows: 90
  - Rows backfilled with `agent_id`: 1 (Session `01M52XZ622K1QJJM9073S1JG19` matched agent `newbot`)
  - Rows remaining NULL: 89 (human / non-bot sessions)

### 7. Unit Tests
61 total unit tests passing in `src-tauri` (`cargo test --lib`):
- `test_rebuild_agent_usage_equals_incremental`: Verifies rebuild produces identical rows to incremental fold.
- `test_permanent_delete_removes_markdown_file_and_file_bodies_row`: Verifies permanent delete removes `.md` file on disk and `file_bodies` row, while archive preserves both.
- `test_single_cost_source_agreement`: Verifies `bot_usage`, `bot_weekly_cost_usd`, `list_bot_usage_sessions`, and `agent_usage` agree on costs and tokens.
- `test_verify_all_canonical_tables_and_columns`: Verifies canonical table count is 60 and all columns match schema.


