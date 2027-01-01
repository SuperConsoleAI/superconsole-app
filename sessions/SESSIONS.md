# SESSIONS.md — Session Architecture & Worktree Isolation

This document outlines the session architecture of **SuperConsole**, specifically how execution sessions (PTY Terminals, SuperBots, Scheduled Automations, Tasks, and AI Chat) integrate with **Git Worktree Sandboxing (`worktree_id` / `worktree_path`)**.

---

## 1. Architectural Overview

In SuperConsole, a **Session** represents an active or historical state of execution. Previously, sessions ran exclusively against the workspace's root directory (`ws.path`). With the addition of `worktree_id`, every session type can now run in an **isolated git worktree**, preventing dirty working trees, branch contention, or accidental file overwrites on the main branch.

```mermaid
flowchart TD
    subgraph UI & Ingress
        A[TasksView / TaskDialog] -->|1-Click Delegate| T[Task Session]
        B[AutomationsView / AutomationDialog] -->|Cron / Trigger / Run Now| J[Automation Job Session]
        C[SuperBots / BotInspectPanel] -->|Autonomous Run| BSession[SuperBot Session]
        D[Terminal / Mobile PTY] -->|Interactive Shell / CLI| PSession[PTY Terminal Session]
        E[Chat / Agent Prompt] -->|Streaming Inference| CSession[Chat Session]
    end

    subgraph Resolution Engine
        T -->|Resolve Path| WTEngine[Worktree Resolver & Symlink Engine]
        J -->|Resolve Path| WTEngine
        BSession -->|Resolve Path| WTEngine
        PSession -->|Resolve Path| WTEngine
        CSession -->|Resolve Path| WTEngine
    end

    subgraph Execution Target
        WTEngine -->|Target: Direct| MainPath[Main Workspace: ws.path]
        WTEngine -->|Target: Worktree| WTPath[Sandbox Worktree: .superconsole/worktrees/branch]
    end

    subgraph Persistence Layer
        WTPath --> DB[(superconsole.db)]
        MainPath --> DB
        DB -.->|worktree_id| T1[tasks]
        DB -.->|worktree_id| T2[jobs]
        DB -.->|worktree_id| T3[agents]
        DB -.->|worktree_id| T4[session_history]
        DB -.->|worktree_id| T5[chat_sessions]
    end
```

---

## 2. Canonical Schema: `worktree_id` Across Core Tables

All five session-related tables in `superconsole.db` persist `worktree_id` (the absolute or relative path to the worktree directory, or `NULL` for the main workspace):

| Table | Column | Type | Description |
| :--- | :--- | :--- | :--- |
| **`tasks`** | `worktree_id` | `TEXT` | Git worktree path for builder task delegation. |
| **`jobs`** | `worktree_id` | `TEXT` | Target worktree path for scheduled automation execution. |
| **`agents`** | `worktree_id` | `TEXT` | Default sandboxed worktree for an autonomous bot. |
| **`session_history`** | `worktree_id` | `TEXT` | Execution directory for interactive/headless PTY sessions. |
| **`chat_sessions`** | `worktree_id` | `TEXT` | Context directory used for file reading & MCP tool executions. |

### Schema DDL & Migrations

In `src-tauri/src/db/schema/localdb.rs`:

```sql
-- tasks: Builder Task Backlog & Delegation
CREATE TABLE IF NOT EXISTS tasks (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id        INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    title               TEXT NOT NULL,
    description         TEXT NOT NULL DEFAULT '',
    status              TEXT NOT NULL DEFAULT 'backlog',
    priority            TEXT NOT NULL DEFAULT 'medium',
    assignee            TEXT NOT NULL DEFAULT '',
    labels              TEXT NOT NULL DEFAULT '[]',
    source              TEXT NOT NULL DEFAULT 'local',
    external_id         TEXT,
    target_mode         TEXT NOT NULL DEFAULT 'direct', -- 'direct' | 'worktree'
    target_branch       TEXT,
    session_id          TEXT,
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
    worktree_id         TEXT,                           -- Active worktree sandbox
    run_mode            TEXT NOT NULL DEFAULT 'cli',    -- 'cli' | 'chat'
    default_cli         TEXT NOT NULL DEFAULT '',       -- claude, antigravity, droid, etc.
    default_provider    TEXT NOT NULL DEFAULT '',       -- anthropic, openai, gemini, etc.
    default_model       TEXT NOT NULL DEFAULT '',       -- model identifier
    effort              TEXT NOT NULL DEFAULT ''        -- thinking / reasoning effort
);

-- jobs: Automations & Scheduled Routines
CREATE TABLE IF NOT EXISTS jobs (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id        INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,
    command             TEXT NOT NULL,
    schedule            TEXT NOT NULL,
    enabled             INTEGER NOT NULL DEFAULT 1,
    last_run            TEXT,
    next_run            TEXT,
    run_mode            TEXT NOT NULL DEFAULT 'cli',
    run_config          TEXT NOT NULL DEFAULT '{}',
    trigger_type        TEXT NOT NULL DEFAULT 'cron',
    trigger_config      TEXT NOT NULL DEFAULT '{}',
    allowed_connectors  TEXT NOT NULL DEFAULT '[]',
    last_run_cost_usd   REAL NOT NULL DEFAULT 0,
    last_run_tokens     INTEGER NOT NULL DEFAULT 0,
    last_run_session_id TEXT,
    agent_id            TEXT,
    user_id             TEXT,
    exit_condition      TEXT,
    max_attempts        INTEGER NOT NULL DEFAULT 1,
    current_attempt     INTEGER NOT NULL DEFAULT 0,
    device_id           TEXT,
    worktree_id         TEXT,                           -- Worktree sandbox path
    effort              TEXT NOT NULL DEFAULT ''
);

-- agents: SuperBots Definitions
CREATE TABLE IF NOT EXISTS agents (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id        INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,
    description         TEXT NOT NULL DEFAULT '',
    system_prompt       TEXT NOT NULL DEFAULT '',
    model               TEXT NOT NULL DEFAULT '',
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
    worktree_id         TEXT,                           -- Default bot worktree
    effort              TEXT NOT NULL DEFAULT ''
);

-- session_history: Terminal & Delegation Session History
CREATE TABLE IF NOT EXISTS session_history (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id        INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    session_id          TEXT NOT NULL,
    cli                 TEXT NOT NULL,
    started_at          TEXT NOT NULL DEFAULT (datetime('now')),
    ended_at            TEXT,
    exit_code           INTEGER,
    worktree_id         TEXT                            -- Directory where PTY ran
);

-- chat_sessions: Native Agent Chat History
CREATE TABLE IF NOT EXISTS chat_sessions (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id        INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    session_id          TEXT NOT NULL UNIQUE,
    title               TEXT NOT NULL DEFAULT 'New Chat',
    model               TEXT NOT NULL DEFAULT '',
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
    worktree_id         TEXT                            -- Directory for chat tools
);
```

---

## 3. Worktree Lifecycle & Shared Asset Engine

When a session runs in a worktree, files are isolated under `.superconsole/worktrees/<branch_name>`. To ensure seamless agent execution (installing packages, accessing environment variables, and reading bot profiles), the backend automatically provisions **symlinks** for shared assets (`src-tauri/src/worktree.rs`):

```mermaid
graph LR
    subgraph Main Repository
        ENV[".env / .env.local"]
        NM["node_modules/"]
        BOTS[".superconsole/agents/"]
    end

    subgraph Sandboxed Worktree
        WT_ENV[".env symlink"] -.-> ENV
        WT_NM["node_modules symlink"] -.-> NM
        WT_BOTS[".superconsole/agents symlink"] -.-> BOTS
        WT_CODE["Isolated Working Tree (Git Branch)"]
    end
```

### Shared Symlink Rules:
1. **`node_modules/`**: Avoids multi-gigabyte re-installations across branches.
2. **`.env` & `.env.local`**: Keeps environment variables and local credentials accessible without re-configuration.
3. **`.superconsole/agents/`**: Allows bots (`agent.md`, `SOUL.md`, `MEMORY.md`) to run seamlessly within the branch sandbox.
4. **Safe Removal**: When a worktree is deleted, `cleanup_worktree_symlinks` safely unlinks these pointers before pruning the git worktree, preventing deletion of the main repository's assets.

---

## 4. Subsystem Implementations

### A. Builder Tasks (`TasksView` & `TaskDialog`)
- **UI Flow**: The user clicks **Add task**. `TaskDialog.tsx` automatically selects the current active workspace, inspects `api.gitWorktreeList(workspaceId)`, and populates:
  - `⚡ Direct (Main Workspace)`
  - `🌳 Existing Worktrees`
  - `+ Create new worktree branch...` (with immediate inline branch input)
  - Runner selection: **CLI** (with `CliModelPicker` & effort) or **Chat** (with `ScopeModelPicker` & effort).
- **Execution (`delegate_task`)**:
  When delegating a task to an agent:
  ```rust
  let target_path = if task.target_mode == "worktree" {
      if let Some(ref wt_id) = task.worktree_id {
          if std::path::Path::new(wt_id).exists() {
              wt_id.clone()
          } else {
              // Fallback to target branch worktree creation
              ...
          }
      }
      ...
  };
  ```
  The task automatically launches the agent PTY session directly inside `target_path`.

### B. Automations (`AutomationsView` & `AutomationDialog`)
- **UI Flow**: `AutomationDialog.tsx` (using `AutomationFormContent`) manages cron, manual, and webhook-triggered automations.
- **Execution (`scheduler.rs`)**:
  During scheduled execution ticks:
  ```rust
  let (ws_path, active_worktree_path) = if let Some(ref wt_path) = job.worktree_id {
      if std::path::Path::new(wt_path).exists() {
          (wt_path.clone(), Some(wt_path.clone()))
      } else {
          (ws.path.clone(), None)
      }
  } else {
      (ws.path.clone(), None)
  };
  ```
  - For **CLI jobs**, the PTY process spawns with `active_worktree_path` as its current working directory.
  - For **Chat jobs**, the system prompt is assembled with `active_worktree_path`, and MCP file tools target that folder.

### C. SuperBots & Native Chat Sessions
- **Bot Sandboxing**: When an agent is associated with a worktree, all file reads, terminal executions, and git operations triggered by the bot's tools operate strictly within the worktree boundary.
- **Compaction Logs**: Markdown session transcripts are stored at `.superconsole/sessions/<session_id>.md`. When resuming or starting a new chat session from an existing one, the compaction engine reads historical summaries and seeds the initial prompt context.

### D. Interactive PTY Terminals (`TerminalView` & `MobileTerminalView`)
- **Spawning**: `start_session(workspace_id, session_id, cli, rows, cols, resume_id, is_dark, worktree_path)`
  - If `worktree_path` is passed, the spawned shell or CLI (Claude Code, Antigravity, Droid, Codex) runs with `current_dir = worktree_path`.
  - The `session_history` table stores the `worktree_id` so that when a session is inspected or resumed from the mobile companion app or desktop tab history, the exact worktree path is restored.
- **Cross-Device Tab Switching**:
  - `remoteSwitchWorktree(workspaceId, worktreePath)` synchronizes the active worktree across desktop and mobile companion viewports in real time.

---

## 5. Summary of Frontend Component Responsibilities

| Component | Responsibility |
| :--- | :--- |
| [TaskDialog.tsx](file:///Users/2.o/superconsole/src/components/TaskDialog.tsx) | Modal for creating builder tasks. Pre-selects active project, loads existing git worktrees, creates new worktrees, and configures CLI/Chat runners, models, and reasoning effort. |
| [TasksView.tsx](file:///Users/2.o/superconsole/src/components/TasksView.tsx) | Kanban & List deck for builder tasks. Dispatches 1-click agent delegations (`api.delegateTask`) targeting isolated worktrees. |
| [AutomationDialog.tsx](file:///Users/2.o/superconsole/src/components/AutomationDialog.tsx) | Modal shell for scheduled automations and recurring jobs. |
| [TaskFormContent.tsx](file:///Users/2.o/superconsole/src/components/TaskFormContent.tsx) | The underlying automation form editor (`AutomationFormContent`), supporting triggers, execution targets (Direct vs Worktrees), connectors, and model/effort selection. |
| [TopBar.tsx](file:///Users/2.o/superconsole/src/components/TopBar.tsx) | Top-level workspace and worktree navigation. Synchronizes the active project filter with dialogs and child views. |
