//! Local SQLite Database Schema Definitions & Provisioning
//!
//! This module defines the canonical local schema used in the SuperConsole
//! desktop application (`superconsole.db`).
//!
//! Tables and indexes are structured for human readability and fast provisioning.

use rusqlite::Connection;

/// All SQL DDL statements for creating the local SQLite schema.
pub const LOCAL_SCHEMA_STATEMENTS: &[&str] = &[
    // ── workspaces ────────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS workspaces (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        name                TEXT NOT NULL,
        path                TEXT NOT NULL UNIQUE,
        cli                 TEXT NOT NULL DEFAULT 'claude',
        organization_id     INTEGER NOT NULL DEFAULT 1,
        org_id              TEXT,
        project_id          TEXT UNIQUE,
        default_run_mode    TEXT NOT NULL DEFAULT 'cli',
        default_cli         TEXT NOT NULL DEFAULT 'claude',
        default_provider    TEXT NOT NULL DEFAULT 'anthropic',
        default_model       TEXT,
        script_setup        TEXT,
        script_run          TEXT,
        script_teardown     TEXT,
        script_auto_run     INTEGER NOT NULL DEFAULT 0,
        repo_url            TEXT,
        website             TEXT NOT NULL DEFAULT '',
        public_repo         TEXT NOT NULL DEFAULT '',
        links               TEXT NOT NULL DEFAULT '[]',
        presets             TEXT NOT NULL DEFAULT '[]',
        description         TEXT,
        tagline             TEXT,
        details             TEXT,
        logo_url            TEXT,
        image_url           TEXT,
        slider              TEXT NOT NULL DEFAULT '[]',
        local_path_hint     TEXT,
        env_files           TEXT NOT NULL DEFAULT '[]',
        is_active           INTEGER NOT NULL DEFAULT 1,
        is_archived         INTEGER NOT NULL DEFAULT 0,
        is_public           INTEGER NOT NULL DEFAULT 0,
        show_usage          INTEGER NOT NULL DEFAULT 0,
        show_team           INTEGER NOT NULL DEFAULT 0,
        root_kind           TEXT NOT NULL DEFAULT 'linked',
        trusted             INTEGER NOT NULL DEFAULT 0,
        trusted_hashes      TEXT NOT NULL DEFAULT '{}',
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
    )"#,
    r#"CREATE UNIQUE INDEX IF NOT EXISTS idx_workspaces_project_id ON workspaces (project_id) WHERE project_id IS NOT NULL"#,

    // ── worktrees ─────────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS worktrees (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        workspace_id        INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        project_id          TEXT,
        org_id              TEXT,
        branch              TEXT NOT NULL,
        base_branch         TEXT NOT NULL DEFAULT 'main',
        path                TEXT NOT NULL UNIQUE,
        is_locked           INTEGER NOT NULL DEFAULT 0,
        lock_reason         TEXT,
        is_active           INTEGER NOT NULL DEFAULT 1,
        is_archived         INTEGER NOT NULL DEFAULT 0,
        created_at          TEXT NOT NULL DEFAULT (datetime('now'))
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_worktrees_workspace_id ON worktrees (workspace_id)"#,

    // ── users (local cached identity mirror) ──────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS users (
        id              TEXT PRIMARY KEY,
        workos_id       TEXT NOT NULL UNIQUE,
        email           TEXT NOT NULL UNIQUE,
        username        TEXT UNIQUE,
        full_name       TEXT,
        name            TEXT,
        avatar_url      TEXT,
        logo_url        TEXT,
        banner          TEXT,
        bio             TEXT,
        social          TEXT NOT NULL DEFAULT '[]',
        theme           TEXT NOT NULL DEFAULT '[]',
        is_active       INTEGER NOT NULL DEFAULT 1,
        is_public       INTEGER NOT NULL DEFAULT 0,
        show_team       INTEGER NOT NULL DEFAULT 0,
        show_projects   INTEGER NOT NULL DEFAULT 1,
        show_usage      INTEGER NOT NULL DEFAULT 0,
        off_platform    INTEGER NOT NULL DEFAULT 0,
        go_local        INTEGER NOT NULL DEFAULT 0,
        presets         TEXT NOT NULL DEFAULT '[]',
        leaderboard     INTEGER NOT NULL DEFAULT 0,
        created_at      TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_users_workos ON users (workos_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_users_email ON users (email)"#,

    // ── organizations ─────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS organizations (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        org_id              TEXT,
        name                TEXT NOT NULL UNIQUE,
        presets             TEXT NOT NULL DEFAULT '[]',
        key_version         INTEGER NOT NULL DEFAULT 1,
        created_at          TEXT NOT NULL DEFAULT (datetime('now'))
    )"#,

    // ── jobs ──────────────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS jobs (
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
        worktree_id         TEXT,
        effort              TEXT NOT NULL DEFAULT ''
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_jobs_device ON jobs (device_id)"#,

    // ── tasks ─────────────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS tasks (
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
        target_mode         TEXT NOT NULL DEFAULT 'direct',
        target_branch       TEXT,
        session_id          TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        worktree_id         TEXT,
        run_mode            TEXT NOT NULL DEFAULT 'cli',
        default_cli         TEXT NOT NULL DEFAULT '',
        default_provider    TEXT NOT NULL DEFAULT '',
        default_model       TEXT NOT NULL DEFAULT '',
        effort              TEXT NOT NULL DEFAULT '',
        project_id          TEXT,
        device_id           TEXT,
        user_id             TEXT
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_tasks_ws ON tasks (workspace_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks (status)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks (project_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_tasks_device ON tasks (device_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks (user_id)"#,

    // ── session_history ───────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS session_history (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        workspace_id        INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        project_id          TEXT,
        worktree_id         TEXT,
        session_id          TEXT NOT NULL,
        cli                 TEXT NOT NULL,
        label               TEXT,
        job_id              INTEGER,
        tokens_prompt       INTEGER NOT NULL DEFAULT 0,
        tokens_completion   INTEGER NOT NULL DEFAULT 0,
        tokens_reasoning    INTEGER NOT NULL DEFAULT 0,
        cost_usd            REAL NOT NULL DEFAULT 0,
        model               TEXT NOT NULL DEFAULT '',
        provider            TEXT NOT NULL DEFAULT '',
        last_output         TEXT NOT NULL DEFAULT '',
        agent_id            TEXT,
        channel             TEXT NOT NULL DEFAULT 'app',
        user_id             TEXT,
        rate_prompt_per_1m  REAL NOT NULL DEFAULT 0,
        rate_cached_per_1m  REAL NOT NULL DEFAULT 0,
        rate_completion_per_1m REAL NOT NULL DEFAULT 0,
        rate_reasoning_per_1m REAL NOT NULL DEFAULT 0,
        device_id           TEXT,
        started_at          TEXT NOT NULL DEFAULT (datetime('now')),
        ended_at            TEXT,
        is_archived         INTEGER NOT NULL DEFAULT 0,
        archived_at         TEXT
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_session_history_ws ON session_history (workspace_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_session_history_session ON session_history (session_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_session_history_user ON session_history (user_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_session_history_project ON session_history (project_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_session_history_device ON session_history (device_id)"#,


    // ── cloud_identity ────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS cloud_identity (
        id                  INTEGER PRIMARY KEY CHECK (id = 1),
        payload             TEXT NOT NULL
    )"#,

    // ── devices (Local cache of registered devices) ───────────────────────────
    r#"CREATE TABLE IF NOT EXISTS devices (
        id                  TEXT PRIMARY KEY,
        org_id              TEXT NOT NULL,
        user_id             TEXT NOT NULL,
        name                TEXT NOT NULL,
        os                  TEXT NOT NULL,
        arch                TEXT NOT NULL,
        ip_address          TEXT,
        port                INTEGER NOT NULL DEFAULT 4665,
        is_online           INTEGER NOT NULL DEFAULT 1,
        is_current_machine  INTEGER NOT NULL DEFAULT 0,
        last_seen_at        TEXT NOT NULL DEFAULT (datetime('now')),
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_devices_org ON devices (org_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_devices_user ON devices (user_id)"#,

    // ── device_sessions (Authenticated device sessions / tokens) ─────────────
    r#"CREATE TABLE IF NOT EXISTS device_sessions (
        id                  TEXT PRIMARY KEY,
        user_id             TEXT NOT NULL,
        device_id           TEXT NOT NULL,
        device_name         TEXT,
        token_hash          TEXT NOT NULL UNIQUE,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        last_seen_at        TEXT NOT NULL DEFAULT (datetime('now')),
        revoked_at          TEXT
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_device_sessions_token ON device_sessions (token_hash)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_device_sessions_user ON device_sessions (user_id)"#,

    // ── inbox ─────────────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS inbox (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        workspace_id        INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        job_id              INTEGER,
        title               TEXT NOT NULL,
        output              TEXT NOT NULL,
        status              TEXT NOT NULL DEFAULT 'unread',
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        approval_id         TEXT,
        payload             TEXT,
        project_id          TEXT,
        worktree_id         TEXT,
        device_id           TEXT,
        user_id             TEXT
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_inbox_workspace ON inbox (workspace_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_inbox_project ON inbox (project_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_inbox_device ON inbox (device_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_inbox_user ON inbox (user_id)"#,

    // ── chat_messages ─────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS chat_messages (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id          TEXT NOT NULL,
        session_id          TEXT,
        role                TEXT NOT NULL,
        content             TEXT NOT NULL,
        provider            TEXT,
        model               TEXT,
        user_id             TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now'))
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_chat_messages_project ON chat_messages (project_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages (session_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_chat_messages_user ON chat_messages (user_id)"#,

    // ── chat_threads (Legacy compatibility) ───────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS chat_threads (
        project_id          TEXT PRIMARY KEY,
        name                TEXT,
        is_star             INTEGER NOT NULL DEFAULT 0,
        created_at          TEXT NOT NULL DEFAULT (datetime('now'))
    )"#,

    // ── chat_sessions ─────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS chat_sessions (
        id                  TEXT PRIMARY KEY,
        workspace_id        INTEGER REFERENCES workspaces(id) ON DELETE CASCADE,
        project_id          TEXT NOT NULL,
        worktree_id         TEXT,
        name                TEXT,
        is_star             INTEGER NOT NULL DEFAULT 0,
        job_id              INTEGER,
        tokens_prompt       INTEGER NOT NULL DEFAULT 0,
        tokens_completion   INTEGER NOT NULL DEFAULT 0,
        tokens_reasoning    INTEGER NOT NULL DEFAULT 0,
        cost_usd            REAL NOT NULL DEFAULT 0,
        model               TEXT NOT NULL DEFAULT '',
        provider            TEXT NOT NULL DEFAULT '',
        agent_id            TEXT,
        channel             TEXT NOT NULL DEFAULT 'app',
        user_id             TEXT,
        rate_prompt_per_1m  REAL NOT NULL DEFAULT 0,
        rate_cached_per_1m  REAL NOT NULL DEFAULT 0,
        rate_completion_per_1m REAL NOT NULL DEFAULT 0,
        rate_reasoning_per_1m REAL NOT NULL DEFAULT 0,
        device_id           TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        is_archived         INTEGER NOT NULL DEFAULT 0,
        archived_at         TEXT,
        compaction_summary  TEXT NOT NULL DEFAULT '',
        estimated           INTEGER NOT NULL DEFAULT 0
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_chat_sessions_project ON chat_sessions (project_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_chat_sessions_user ON chat_sessions (user_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_chat_sessions_ws ON chat_sessions (workspace_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_chat_sessions_device ON chat_sessions (device_id)"#,

    // ── agents ────────────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS agents (
        id                  TEXT PRIMARY KEY,
        workspace_id        INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        name                TEXT NOT NULL,
        description         TEXT NOT NULL DEFAULT '',
        schedule            TEXT NOT NULL DEFAULT '',
        default_run_mode    TEXT NOT NULL DEFAULT 'cli',
        default_cli         TEXT NOT NULL DEFAULT 'claude',
        default_provider    TEXT NOT NULL DEFAULT 'anthropic',
        default_model       TEXT NOT NULL DEFAULT '',
        skills              TEXT NOT NULL DEFAULT '',
        connectors          TEXT NOT NULL DEFAULT '',
        is_active           INTEGER NOT NULL DEFAULT 1,
        is_bot              INTEGER NOT NULL DEFAULT 0,
        display_name        TEXT,
        label               TEXT,
        paused              INTEGER NOT NULL DEFAULT 0,
        approval_mode       TEXT NOT NULL DEFAULT 'sensitive',
        memory_scope        TEXT NOT NULL DEFAULT 'all',
        budget_usd_weekly   REAL,
        avatar_color        TEXT,
        avatar_style        TEXT,
        cloud_id            TEXT,
        allowlist           TEXT NOT NULL DEFAULT '[]',
        agent_id            TEXT,
        agent_catalog_id    TEXT,
        author              TEXT NOT NULL DEFAULT '',
        org_scope           TEXT NOT NULL DEFAULT 'workspace',
        last_run            TEXT,
        next_run            TEXT,
        worktree_id         TEXT,
        effort              TEXT NOT NULL DEFAULT '',
        project_id          TEXT,
        device_id           TEXT,
        user_id             TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(workspace_id, name)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_agents_workspace ON agents (workspace_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_agents_project ON agents (project_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_agents_device ON agents (device_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_agents_user ON agents (user_id)"#,

    // ── project_agents ────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS project_agents (
        id                  TEXT PRIMARY KEY,
        project_id          TEXT NOT NULL,
        name                TEXT NOT NULL,
        description         TEXT NOT NULL DEFAULT '',
        schedule            TEXT NOT NULL DEFAULT '',
        default_run_mode    TEXT NOT NULL DEFAULT 'cli',
        default_cli         TEXT NOT NULL DEFAULT 'claude',
        default_provider    TEXT NOT NULL DEFAULT 'anthropic',
        default_model       TEXT NOT NULL DEFAULT '',
        skills              TEXT NOT NULL DEFAULT '',
        connectors          TEXT NOT NULL DEFAULT '',
        is_active           INTEGER NOT NULL DEFAULT 1,
        agent_catalog_id    TEXT,
        author              TEXT NOT NULL DEFAULT '',
        org_scope           TEXT NOT NULL DEFAULT 'workspace',
        last_run            TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(project_id, name)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_project_agents_project ON project_agents (project_id)"#,

    // ── project_sessions (Project scope .superconsole/sessions/ metadata) ──────
    r#"CREATE TABLE IF NOT EXISTS project_sessions (
        id                  TEXT PRIMARY KEY,
        workspace_id        INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        file_path           TEXT NOT NULL,
        file_name           TEXT NOT NULL DEFAULT '',
        agent_id            TEXT,
        session_id          TEXT,
        date                TEXT NOT NULL,
        agent_name          TEXT NOT NULL DEFAULT '',
        model               TEXT NOT NULL DEFAULT '',
        cost_usd            REAL NOT NULL DEFAULT 0,
        tokens              INTEGER NOT NULL DEFAULT 0,
        summary             TEXT NOT NULL DEFAULT '',
        cloud_id            TEXT,
        project_id          TEXT,
        user_id             TEXT,
        device_id           TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        is_archived         INTEGER NOT NULL DEFAULT 0,
        archived_at         TEXT,
        UNIQUE(workspace_id, file_name)
    )"#,
    r#"CREATE UNIQUE INDEX IF NOT EXISTS idx_project_sessions_ws_file ON project_sessions (workspace_id, file_name)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_project_sessions_ws ON project_sessions (workspace_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_project_sessions_project ON project_sessions (project_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_project_sessions_agent ON project_sessions (agent_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_project_sessions_user ON project_sessions (user_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_project_sessions_device ON project_sessions (device_id)"#,

    // ── org_sessions (Org scope shared sessions) ─────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS org_sessions (
        id                  TEXT PRIMARY KEY,
        org_id              TEXT NOT NULL,
        file_name           TEXT NOT NULL DEFAULT '',
        project_id          TEXT,
        session_id          TEXT,
        date                TEXT NOT NULL,
        agent_name          TEXT NOT NULL DEFAULT '',
        model               TEXT NOT NULL DEFAULT '',
        cost_usd            REAL NOT NULL DEFAULT 0,
        tokens              INTEGER NOT NULL DEFAULT 0,
        summary             TEXT NOT NULL DEFAULT '',
        agent_id            TEXT,
        user_id             TEXT,
        device_id           TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(org_id, file_name)
    )"#,
    r#"CREATE UNIQUE INDEX IF NOT EXISTS idx_org_sessions_org_file ON org_sessions (org_id, file_name)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_org_sessions_org ON org_sessions (org_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_org_sessions_agent ON org_sessions (agent_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_org_sessions_user ON org_sessions (user_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_org_sessions_device ON org_sessions (device_id)"#,

    // ── sessions (Account / User scope saved sessions) ────────────────────────
    r#"CREATE TABLE IF NOT EXISTS sessions (
        id                  TEXT PRIMARY KEY,
        workspace_id        INTEGER REFERENCES workspaces(id) ON DELETE CASCADE,
        user_id             TEXT,
        file_path           TEXT NOT NULL,
        file_name           TEXT NOT NULL DEFAULT '',
        agent_id            TEXT,
        session_id          TEXT,
        date                TEXT NOT NULL,
        agent_name          TEXT NOT NULL DEFAULT '',
        model               TEXT NOT NULL DEFAULT '',
        cost_usd            REAL NOT NULL DEFAULT 0,
        tokens              INTEGER NOT NULL DEFAULT 0,
        summary             TEXT NOT NULL DEFAULT '',
        cloud_id            TEXT,
        project_id          TEXT,
        device_id           TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        is_archived         INTEGER NOT NULL DEFAULT 0,
        archived_at         TEXT,
        UNIQUE(workspace_id, file_name)
    )"#,
    r#"CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_ws_file ON sessions (workspace_id, file_name)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_sessions_ws ON sessions (workspace_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_sessions_project ON sessions (project_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_sessions_agent ON sessions (agent_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_sessions_device ON sessions (device_id)"#,

    // ── project_skills ────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS project_skills (
        workspace_id        INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        name                TEXT NOT NULL,
        description         TEXT NOT NULL DEFAULT '',
        tags                TEXT NOT NULL DEFAULT '',
        file_path           TEXT NOT NULL DEFAULT '',
        scope               TEXT NOT NULL DEFAULT 'project',
        active              INTEGER NOT NULL DEFAULT 1,
        auto                INTEGER NOT NULL DEFAULT 0,
        version             INTEGER NOT NULL DEFAULT 1,
        source              TEXT NOT NULL DEFAULT 'superconsole',
        author              TEXT NOT NULL DEFAULT '',
        skill_catalog_id    TEXT,
        project_id          TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (workspace_id, name)
    )"#,

    // ── org_skills ────────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS org_skills (
        org_id              TEXT NOT NULL,
        skill_name          TEXT NOT NULL,
        tags                TEXT,
        skill_catalog_id    TEXT,
        author              TEXT NOT NULL DEFAULT '',
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (org_id, skill_name)
    )"#,

    // ── skills (Account / Global scope) ───────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS skills (
        user_id             TEXT NOT NULL,
        name                TEXT NOT NULL,
        description         TEXT NOT NULL DEFAULT '',
        tags                TEXT NOT NULL DEFAULT '',
        file_path           TEXT NOT NULL DEFAULT '',
        active              INTEGER NOT NULL DEFAULT 1,
        author              TEXT NOT NULL DEFAULT '',
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (user_id, name)
    )"#,

    // ── skill_catalog ─────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS skill_catalog (
        id                  TEXT PRIMARY KEY,
        name                TEXT NOT NULL UNIQUE,
        description         TEXT NOT NULL DEFAULT '',
        category            TEXT NOT NULL DEFAULT '',
        tags                TEXT NOT NULL DEFAULT '',
        github_url          TEXT NOT NULL,
        readme              TEXT NOT NULL DEFAULT '',
        author              TEXT NOT NULL DEFAULT '',
        stars               INTEGER NOT NULL DEFAULT 0,
        synced_at           TEXT NOT NULL
    )"#,

    // ── project_memory (Local .superconsole/memory/ metadata) ─────────────────
    r#"CREATE TABLE IF NOT EXISTS project_memory (
        workspace_id        INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        category            TEXT NOT NULL,
        slug                TEXT NOT NULL,
        title               TEXT NOT NULL DEFAULT '',
        summary             TEXT NOT NULL DEFAULT '',
        tags                TEXT NOT NULL DEFAULT '',
        file_path           TEXT NOT NULL DEFAULT '',
        project_id          TEXT,
        device_id           TEXT,
        user_id             TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (workspace_id, category, slug)
    )"#,

    // ── org_memory (Org shared facts/memory) ──────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS org_memory (
        org_id              TEXT NOT NULL,
        slug                TEXT NOT NULL,
        title               TEXT NOT NULL DEFAULT '',
        body                TEXT NOT NULL DEFAULT '',
        tags                TEXT,
        device_id           TEXT,
        user_id             TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (org_id, slug)
    )"#,

    // ── memory (Account / User memory) ────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS memory (
        user_id             TEXT NOT NULL,
        category            TEXT NOT NULL,
        slug                TEXT NOT NULL,
        title               TEXT NOT NULL DEFAULT '',
        summary             TEXT NOT NULL DEFAULT '',
        tags                TEXT NOT NULL DEFAULT '',
        file_path           TEXT NOT NULL DEFAULT '',
        device_id           TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (user_id, category, slug)
    )"#,

    // ── memory_vectors (Agent Semantic Vector Memory) ──────────────────────────
    r#"CREATE TABLE IF NOT EXISTS memory_vectors (
        id                  TEXT PRIMARY KEY,
        workspace_id        INTEGER NOT NULL DEFAULT 0,
        project_id          TEXT,
        agent_id            TEXT,
        category            TEXT NOT NULL,
        slug                TEXT NOT NULL,
        title               TEXT NOT NULL,
        summary             TEXT NOT NULL,
        content             TEXT NOT NULL,
        embedding           BLOB NOT NULL,
        created_at          TEXT NOT NULL DEFAULT (datetime('now'))
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_mem_vectors_ws ON memory_vectors (workspace_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_mem_vectors_cat ON memory_vectors (category)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_mem_vectors_agent ON memory_vectors (agent_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_mem_vectors_project ON memory_vectors (project_id)"#,

    // ── project_wiki (Local .superconsole/wiki/ metadata) ─────────────────────
    r#"CREATE TABLE IF NOT EXISTS project_wiki (
        workspace_id        INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        slug                TEXT NOT NULL,
        title               TEXT NOT NULL DEFAULT '',
        summary             TEXT NOT NULL DEFAULT '',
        tags                TEXT NOT NULL DEFAULT '',
        file_path           TEXT NOT NULL DEFAULT '',
        project_id          TEXT,
        device_id           TEXT,
        user_id             TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (workspace_id, slug)
    )"#,

    // ── org_wiki (Org documentation) ──────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS org_wiki (
        org_id              TEXT NOT NULL,
        slug                TEXT NOT NULL,
        title               TEXT NOT NULL DEFAULT '',
        body                TEXT NOT NULL DEFAULT '',
        tags                TEXT,
        device_id           TEXT,
        user_id             TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (org_id, slug)
    )"#,

    // ── wiki (Account / User wiki) ────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS wiki (
        user_id             TEXT NOT NULL,
        slug                TEXT NOT NULL,
        title               TEXT NOT NULL DEFAULT '',
        summary             TEXT NOT NULL DEFAULT '',
        tags                TEXT NOT NULL DEFAULT '',
        file_path           TEXT NOT NULL DEFAULT '',
        device_id           TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (user_id, slug)
    )"#,

    // ── project_context (Local .superconsole/context/ metadata) ───────────────
    r#"CREATE TABLE IF NOT EXISTS project_context (
        workspace_id        INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        name                TEXT NOT NULL,
        slug                TEXT NOT NULL,
        file_path           TEXT NOT NULL DEFAULT '',
        summary             TEXT NOT NULL DEFAULT '',
        size_bytes          INTEGER NOT NULL DEFAULT 0,
        project_id          TEXT,
        device_id           TEXT,
        user_id             TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (workspace_id, slug)
    )"#,

    // ── org_context (Org shared context / guidelines) ─────────────────────────
    r#"CREATE TABLE IF NOT EXISTS org_context (
        org_id              TEXT NOT NULL,
        name                TEXT NOT NULL,
        slug                TEXT NOT NULL,
        content             TEXT NOT NULL DEFAULT '',
        device_id           TEXT,
        user_id             TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (org_id, slug)
    )"#,

    // ── context (Account / User context) ──────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS context (
        user_id             TEXT NOT NULL,
        name                TEXT NOT NULL,
        slug                TEXT NOT NULL,
        file_path           TEXT NOT NULL DEFAULT '',
        summary             TEXT NOT NULL DEFAULT '',
        device_id           TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (user_id, slug)
    )"#,

    // ── usage_events ──────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS usage_events (
        id                  TEXT PRIMARY KEY,
        project_id          TEXT NOT NULL,
        org_id              TEXT,
        user_id             TEXT,
        session_id          TEXT,
        model               TEXT,
        provider            TEXT,
        cli                 TEXT,
        tokens_prompt       INTEGER NOT NULL DEFAULT 0,
        tokens_prompt_cached INTEGER NOT NULL DEFAULT 0,
        tokens_completion   INTEGER NOT NULL DEFAULT 0,
        tokens_reasoning    INTEGER NOT NULL DEFAULT 0,
        cost_usd            REAL NOT NULL DEFAULT 0,
        cache_hit_rate      REAL NOT NULL DEFAULT 0,
        estimated           INTEGER NOT NULL DEFAULT 0,
        synced              INTEGER NOT NULL DEFAULT 0,
        rate_prompt_per_1m  REAL NOT NULL DEFAULT 0,
        rate_cached_per_1m  REAL NOT NULL DEFAULT 0,
        rate_completion_per_1m REAL NOT NULL DEFAULT 0,
        rate_reasoning_per_1m REAL NOT NULL DEFAULT 0,
        started_at          TEXT,
        ended_at            TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        agent_id            TEXT
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_usage_events_project ON usage_events (project_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_usage_events_user ON usage_events (user_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_usage_events_session ON usage_events (session_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_usage_events_synced ON usage_events (synced)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_usage_events_agent ON usage_events (agent_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_usage_events_proj_agent_created ON usage_events (project_id, agent_id, created_at)"#,

    // ── project_usage ─────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS project_usage (
        id                  TEXT NOT NULL,
        device_id           TEXT NOT NULL DEFAULT '',
        tokens_prompt_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_prompt_cached_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_completion_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_reasoning_lifetime INTEGER NOT NULL DEFAULT 0,
        cost_lifetime_usd   REAL NOT NULL DEFAULT 0,
        sessions_lifetime   INTEGER NOT NULL DEFAULT 0,
        cache_hits_lifetime INTEGER NOT NULL DEFAULT 0,
        analytics_lifetime  TEXT NOT NULL DEFAULT '{}',
        usage_24h           TEXT NOT NULL DEFAULT '[]',
        usage_7d            TEXT NOT NULL DEFAULT '[]',
        usage_30d           TEXT NOT NULL DEFAULT '[]',
        usage_12m           TEXT NOT NULL DEFAULT '[]',
        by_model            TEXT NOT NULL DEFAULT '{}',
        by_provider         TEXT NOT NULL DEFAULT '{}',
        by_cli              TEXT NOT NULL DEFAULT '{}',
        by_member           TEXT NOT NULL DEFAULT '{}',
        by_project          TEXT NOT NULL DEFAULT '{}',
        by_org              TEXT NOT NULL DEFAULT '{}',
        heatmap_365d        TEXT NOT NULL DEFAULT '{}',
        last_synced_at      TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (id, device_id)
    )"#,

    // ── org_usage ─────────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS org_usage (
        id                  TEXT NOT NULL,
        device_id           TEXT NOT NULL DEFAULT '',
        tokens_prompt_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_prompt_cached_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_completion_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_reasoning_lifetime INTEGER NOT NULL DEFAULT 0,
        cost_lifetime_usd   REAL NOT NULL DEFAULT 0,
        sessions_lifetime   INTEGER NOT NULL DEFAULT 0,
        cache_hits_lifetime INTEGER NOT NULL DEFAULT 0,
        analytics_lifetime  TEXT NOT NULL DEFAULT '{}',
        usage_24h           TEXT NOT NULL DEFAULT '[]',
        usage_7d            TEXT NOT NULL DEFAULT '[]',
        usage_30d           TEXT NOT NULL DEFAULT '[]',
        usage_12m           TEXT NOT NULL DEFAULT '[]',
        by_model            TEXT NOT NULL DEFAULT '{}',
        by_provider         TEXT NOT NULL DEFAULT '{}',
        by_cli              TEXT NOT NULL DEFAULT '{}',
        by_member           TEXT NOT NULL DEFAULT '{}',
        by_project          TEXT NOT NULL DEFAULT '{}',
        by_org              TEXT NOT NULL DEFAULT '{}',
        heatmap_365d        TEXT NOT NULL DEFAULT '{}',
        last_synced_at      TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (id, device_id)
    )"#,

    // ── account_usage / user_usage ───────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS account_usage (
        id                  TEXT NOT NULL,
        device_id           TEXT NOT NULL DEFAULT '',
        tokens_prompt_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_prompt_cached_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_completion_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_reasoning_lifetime INTEGER NOT NULL DEFAULT 0,
        cost_lifetime_usd   REAL NOT NULL DEFAULT 0,
        sessions_lifetime   INTEGER NOT NULL DEFAULT 0,
        cache_hits_lifetime INTEGER NOT NULL DEFAULT 0,
        analytics_lifetime  TEXT NOT NULL DEFAULT '{}',
        usage_24h           TEXT NOT NULL DEFAULT '[]',
        usage_7d            TEXT NOT NULL DEFAULT '[]',
        usage_30d           TEXT NOT NULL DEFAULT '[]',
        usage_12m           TEXT NOT NULL DEFAULT '[]',
        by_model            TEXT NOT NULL DEFAULT '{}',
        by_provider         TEXT NOT NULL DEFAULT '{}',
        by_cli              TEXT NOT NULL DEFAULT '{}',
        by_member           TEXT NOT NULL DEFAULT '{}',
        by_project          TEXT NOT NULL DEFAULT '{}',
        by_org              TEXT NOT NULL DEFAULT '{}',
        heatmap_365d        TEXT NOT NULL DEFAULT '{}',
        last_synced_at      TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (id, device_id)
    )"#,

    r#"CREATE TABLE IF NOT EXISTS user_usage (
        id                  TEXT NOT NULL,
        device_id           TEXT NOT NULL DEFAULT '',
        tokens_prompt_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_prompt_cached_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_completion_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_reasoning_lifetime INTEGER NOT NULL DEFAULT 0,
        cost_lifetime_usd   REAL NOT NULL DEFAULT 0,
        sessions_lifetime   INTEGER NOT NULL DEFAULT 0,
        cache_hits_lifetime INTEGER NOT NULL DEFAULT 0,
        analytics_lifetime  TEXT NOT NULL DEFAULT '{}',
        usage_24h           TEXT NOT NULL DEFAULT '[]',
        usage_7d            TEXT NOT NULL DEFAULT '[]',
        usage_30d           TEXT NOT NULL DEFAULT '[]',
        usage_12m           TEXT NOT NULL DEFAULT '[]',
        by_model            TEXT NOT NULL DEFAULT '{}',
        by_provider         TEXT NOT NULL DEFAULT '{}',
        by_cli              TEXT NOT NULL DEFAULT '{}',
        by_member           TEXT NOT NULL DEFAULT '{}',
        by_project          TEXT NOT NULL DEFAULT '{}',
        by_org              TEXT NOT NULL DEFAULT '{}',
        heatmap_365d        TEXT NOT NULL DEFAULT '{}',
        last_synced_at      TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (id, device_id)
    )"#,

    // ── agent_usage ───────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS agent_usage (
        id                  TEXT NOT NULL,
        project_id          TEXT NOT NULL DEFAULT '',
        agent_id            TEXT NOT NULL DEFAULT '',
        device_id           TEXT NOT NULL DEFAULT '',
        tokens_prompt_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_prompt_cached_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_completion_lifetime INTEGER NOT NULL DEFAULT 0,
        tokens_reasoning_lifetime INTEGER NOT NULL DEFAULT 0,
        cost_lifetime_usd   REAL NOT NULL DEFAULT 0,
        sessions_lifetime   INTEGER NOT NULL DEFAULT 0,
        session_count       INTEGER NOT NULL DEFAULT 0,
        cache_hits_lifetime INTEGER NOT NULL DEFAULT 0,
        first_event_at      TEXT,
        last_event_at       TEXT,
        analytics_lifetime  TEXT NOT NULL DEFAULT '{}',
        usage_24h           TEXT NOT NULL DEFAULT '[]',
        usage_7d            TEXT NOT NULL DEFAULT '[]',
        usage_30d           TEXT NOT NULL DEFAULT '[]',
        usage_12m           TEXT NOT NULL DEFAULT '[]',
        by_model            TEXT NOT NULL DEFAULT '{}',
        by_provider         TEXT NOT NULL DEFAULT '{}',
        by_cli              TEXT NOT NULL DEFAULT '{}',
        by_member           TEXT NOT NULL DEFAULT '{}',
        by_project          TEXT NOT NULL DEFAULT '{}',
        by_org              TEXT NOT NULL DEFAULT '{}',
        heatmap_365d        TEXT NOT NULL DEFAULT '{}',
        last_synced_at      TEXT,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (id, device_id)
    )"#,
    r#"CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_usage_proj_agent_dev ON agent_usage (project_id, agent_id, device_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_agent_usage_device ON agent_usage (device_id)"#,

    // ── model_pricing_cache ───────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS model_pricing_cache (
        model_id            TEXT PRIMARY KEY,
        provider            TEXT NOT NULL DEFAULT '',
        prompt_per_1m       REAL NOT NULL DEFAULT 0,
        cached_per_1m       REAL NOT NULL DEFAULT 0,
        completion_per_1m   REAL NOT NULL DEFAULT 0,
        reasoning_per_1m    REAL NOT NULL DEFAULT 0,
        supports_reasoning  INTEGER NOT NULL DEFAULT 0,
        date                TEXT NOT NULL DEFAULT '',
        effort              TEXT NOT NULL DEFAULT '[]',
        base_url            TEXT NOT NULL DEFAULT '',
        is_depricated       INTEGER NOT NULL DEFAULT 0,
        is_enabled          INTEGER NOT NULL DEFAULT 1,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
    )"#,

    // ── installed_plugins ─────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS installed_plugins (
        id                  TEXT PRIMARY KEY,
        plugin_id           TEXT NOT NULL,
        scope               TEXT NOT NULL,
        scope_id            TEXT NOT NULL,
        installed_at        TEXT NOT NULL DEFAULT (datetime('now')),
        installed_by        TEXT NOT NULL DEFAULT '',
        version             TEXT NOT NULL DEFAULT '1.0.0',
        skills_url          TEXT NOT NULL DEFAULT '[]',
        commands_url        TEXT NOT NULL DEFAULT '[]',
        agents_url          TEXT NOT NULL DEFAULT '[]',
        hooks_url           TEXT NOT NULL DEFAULT '[]',
        rules_url           TEXT NOT NULL DEFAULT '[]',
        mcp_url             TEXT NOT NULL DEFAULT '[]',
        skill_ids           TEXT NOT NULL DEFAULT '[]',
        agent_ids           TEXT NOT NULL DEFAULT '[]',
        mcp_ids             TEXT NOT NULL DEFAULT '[]',
        command_ids         TEXT NOT NULL DEFAULT '[]',
        hook_ids            TEXT NOT NULL DEFAULT '[]',
        rule_ids            TEXT NOT NULL DEFAULT '[]',
        connector_ids       TEXT NOT NULL DEFAULT '[]'
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_installed_plugins_scope ON installed_plugins (scope, scope_id)"#,

    // ── plugins (Turso Cloud & Local canonical table) ─────────────────────────
    r#"CREATE TABLE IF NOT EXISTS plugins (
        id                  TEXT PRIMARY KEY,
        name                TEXT NOT NULL UNIQUE,
        description         TEXT NOT NULL DEFAULT '',
        author              TEXT NOT NULL DEFAULT '',
        version             TEXT NOT NULL DEFAULT '1.0.0',
        icon_url            TEXT NOT NULL DEFAULT '',
        docs_url            TEXT NOT NULL DEFAULT '',
        github_url          TEXT NOT NULL DEFAULT '',
        category            TEXT NOT NULL DEFAULT '',
        scope               TEXT NOT NULL DEFAULT 'project',
        skill_ids           TEXT NOT NULL DEFAULT '[]',
        agent_ids           TEXT NOT NULL DEFAULT '[]',
        agents_url          TEXT NOT NULL DEFAULT '[]',
        mcp_ids             TEXT NOT NULL DEFAULT '[]',
        command_ids         TEXT NOT NULL DEFAULT '[]',
        hook_ids            TEXT NOT NULL DEFAULT '[]',
        rule_ids            TEXT NOT NULL DEFAULT '[]',
        connector_ids       TEXT NOT NULL DEFAULT '[]',
        skills_url          TEXT NOT NULL DEFAULT '[]',
        commands_url        TEXT NOT NULL DEFAULT '[]',
        hooks_url           TEXT NOT NULL DEFAULT '[]',
        mcp_url             TEXT NOT NULL DEFAULT '[]',
        rules_url           TEXT NOT NULL DEFAULT '[]',
        connector_auth      TEXT NOT NULL DEFAULT '[]',
        featured            INTEGER NOT NULL DEFAULT 0,
        synced_at           TEXT NOT NULL DEFAULT (datetime('now')),
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
    )"#,

    // ── rules_catalog ─────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS rules_catalog (
        id                  TEXT PRIMARY KEY,
        name                TEXT NOT NULL,
        description         TEXT NOT NULL DEFAULT '',
        category            TEXT NOT NULL DEFAULT '',
        author              TEXT NOT NULL DEFAULT '',
        framework           TEXT NOT NULL DEFAULT '',
        tags                TEXT NOT NULL DEFAULT '[]',
        github_url          TEXT NOT NULL DEFAULT '',
        content             TEXT NOT NULL DEFAULT '',
        install_count       INTEGER NOT NULL DEFAULT 0,
        featured            INTEGER NOT NULL DEFAULT 0
    )"#,

    // ── mcp_catalog ───────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS mcp_catalog (
        id                  TEXT PRIMARY KEY,
        name                TEXT NOT NULL,
        description         TEXT NOT NULL DEFAULT '',
        author              TEXT NOT NULL DEFAULT '',
        category            TEXT NOT NULL DEFAULT '',
        type                TEXT NOT NULL DEFAULT '',
        url                 TEXT NOT NULL DEFAULT '',
        command             TEXT NOT NULL DEFAULT '',
        args                TEXT NOT NULL DEFAULT '[]',
        env                 TEXT NOT NULL DEFAULT '{}',
        required_env_vars   TEXT NOT NULL DEFAULT '[]',
        github_url          TEXT NOT NULL DEFAULT '',
        content             TEXT NOT NULL DEFAULT '',
        icon_url            TEXT NOT NULL DEFAULT '',
        docs_url            TEXT NOT NULL DEFAULT '',
        install_count       INTEGER NOT NULL DEFAULT 0
    )"#,

    // ── commands_catalog ──────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS commands_catalog (
        id                  TEXT PRIMARY KEY,
        name                TEXT NOT NULL,
        slash               TEXT NOT NULL,
        description         TEXT NOT NULL DEFAULT '',
        author              TEXT NOT NULL DEFAULT '',
        category            TEXT NOT NULL DEFAULT '',
        github_url          TEXT NOT NULL DEFAULT '',
        content             TEXT,
        icon_url            TEXT,
        install_count       INTEGER NOT NULL DEFAULT 0
    )"#,

    // ── hooks_catalog ─────────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS hooks_catalog (
        id                  TEXT PRIMARY KEY,
        name                TEXT NOT NULL,
        description         TEXT NOT NULL DEFAULT '',
        author              TEXT NOT NULL DEFAULT '',
        hook_type           TEXT NOT NULL DEFAULT '',
        github_url          TEXT NOT NULL DEFAULT '',
        content             TEXT,
        icon_url            TEXT,
        install_count       INTEGER NOT NULL DEFAULT 0
    )"#,

    // ── connector_catalog ─────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS connector_catalog (
        id                  TEXT PRIMARY KEY,
        name                TEXT NOT NULL,
        description         TEXT NOT NULL DEFAULT '',
        category            TEXT NOT NULL DEFAULT '',
        auth_type           TEXT NOT NULL DEFAULT '',
        oauth_url           TEXT NOT NULL DEFAULT '',
        api_key_fields      TEXT NOT NULL DEFAULT '[]',
        docs_url            TEXT NOT NULL DEFAULT '',
        icon_url            TEXT NOT NULL DEFAULT '',
        scope               TEXT NOT NULL DEFAULT '',
        install_count       INTEGER NOT NULL DEFAULT 0
    )"#,

    // ── project_llm_keys (Project-level LLM API keys) ─────────────────────────
    r#"CREATE TABLE IF NOT EXISTS project_llm_keys (
        project_id          TEXT NOT NULL,
        provider            TEXT NOT NULL,
        credentials_encrypted TEXT,
        base_url            TEXT,
        model               TEXT,
        effort              TEXT,
        extra_env           TEXT,
        synced_at           TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (project_id, provider)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_project_llm_keys_project ON project_llm_keys (project_id)"#,

    // ── org_llm_keys (Org-level LLM API keys) ─────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS org_llm_keys (
        org_id              TEXT NOT NULL,
        provider            TEXT NOT NULL,
        credentials_encrypted TEXT,
        base_url            TEXT,
        model               TEXT,
        effort              TEXT,
        extra_env           TEXT,
        synced_at           TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (org_id, provider)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_org_llm_keys_org ON org_llm_keys (org_id)"#,

    // ── account_llm_keys (Account-level LLM API keys) ─────────────────────────
    r#"CREATE TABLE IF NOT EXISTS account_llm_keys (
        user_id             TEXT NOT NULL,
        provider            TEXT NOT NULL,
        credentials_encrypted TEXT,
        base_url            TEXT,
        model               TEXT,
        effort              TEXT,
        extra_env           TEXT,
        synced_at           TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (user_id, provider)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_account_llm_keys_user ON account_llm_keys (user_id)"#,

    // ── account_cli (Account-scoped CLI runner configs) ───────────────────────
    r#"CREATE TABLE IF NOT EXISTS account_cli (
        user_id             TEXT NOT NULL,
        cli                 TEXT NOT NULL,
        label               TEXT,
        model               TEXT,
        effort              TEXT,
        command             TEXT,
        prompt_args         TEXT DEFAULT '--prompt',
        resume_args         TEXT DEFAULT '--resume',
        fork_args           TEXT,
        prompt_transport    TEXT NOT NULL DEFAULT 'argv',
        hooks_enabled       INTEGER NOT NULL DEFAULT 1,
        extra_env           TEXT,
        custom_args         TEXT,
        order_index         INTEGER NOT NULL DEFAULT 0,
        is_enabled          INTEGER NOT NULL DEFAULT 1,
        updated_by          TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        synced_at           TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (user_id, cli)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_account_cli_user ON account_cli (user_id)"#,

    // ── org_cli (Org-scoped CLI runner configs) ───────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS org_cli (
        org_id              TEXT NOT NULL,
        cli                 TEXT NOT NULL,
        user_id             TEXT,
        label               TEXT,
        model               TEXT,
        effort              TEXT,
        command             TEXT,
        prompt_args         TEXT DEFAULT '--prompt',
        resume_args         TEXT DEFAULT '--resume',
        fork_args           TEXT,
        prompt_transport    TEXT NOT NULL DEFAULT 'argv',
        hooks_enabled       INTEGER NOT NULL DEFAULT 1,
        extra_env           TEXT,
        custom_args         TEXT,
        order_index         INTEGER NOT NULL DEFAULT 0,
        is_enabled          INTEGER NOT NULL DEFAULT 1,
        updated_by          TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        synced_at           TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (org_id, cli)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_org_cli_org ON org_cli (org_id)"#,

    // ── project_cli (Project-scoped CLI runner configs) ───────────────────────
    r#"CREATE TABLE IF NOT EXISTS project_cli (
        project_id          TEXT NOT NULL,
        cli                 TEXT NOT NULL,
        user_id             TEXT,
        label               TEXT,
        model               TEXT,
        effort              TEXT,
        command             TEXT,
        prompt_args         TEXT DEFAULT '--prompt',
        resume_args         TEXT DEFAULT '--resume',
        fork_args           TEXT,
        prompt_transport    TEXT NOT NULL DEFAULT 'argv',
        hooks_enabled       INTEGER NOT NULL DEFAULT 1,
        extra_env           TEXT,
        custom_args         TEXT,
        order_index         INTEGER NOT NULL DEFAULT 0,
        is_enabled          INTEGER NOT NULL DEFAULT 1,
        updated_by          TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        synced_at           TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (project_id, cli)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_project_cli_project ON project_cli (project_id)"#,

    // ── project_connectors (Project-level connectors) ──────────────────────────
    r#"CREATE TABLE IF NOT EXISTS project_connectors (
        project_id          TEXT NOT NULL,
        service             TEXT NOT NULL,
        status              TEXT NOT NULL DEFAULT 'configured',
        credentials_encrypted TEXT,
        synced_at           TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (project_id, service)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_project_connectors_project ON project_connectors (project_id)"#,

    // ── org_connectors (Org-level connectors) ──────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS org_connectors (
        org_id              TEXT NOT NULL,
        service             TEXT NOT NULL,
        status              TEXT NOT NULL DEFAULT 'configured',
        credentials_encrypted TEXT,
        synced_at           TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (org_id, service)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_org_connectors_org ON org_connectors (org_id)"#,

    // ── account_connectors (Account-level connectors) ──────────────────────────
    r#"CREATE TABLE IF NOT EXISTS account_connectors (
        user_id             TEXT NOT NULL,
        service             TEXT NOT NULL,
        status              TEXT NOT NULL DEFAULT 'configured',
        credentials_encrypted TEXT,
        synced_at           TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (user_id, service)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_account_connectors_user ON account_connectors (user_id)"#,

    // ── project_org_cache ─────────────────────────────────────────────────────
    r#"CREATE TABLE IF NOT EXISTS project_org_cache (
        project_id          TEXT PRIMARY KEY,
        org_id              TEXT NOT NULL,
        synced_at           TEXT NOT NULL
    )"#,

    // ── userdb (Account-wide UserDB configuration & encrypted credentials) ─────
    r#"CREATE TABLE IF NOT EXISTS userdb (
        user_id             TEXT PRIMARY KEY,
        url                 TEXT NOT NULL DEFAULT '',
        token_encrypted     TEXT NOT NULL DEFAULT '',
        off_platform        INTEGER NOT NULL DEFAULT 0,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_userdb_user ON userdb (user_id)"#,

    // ── env_vars (Unified Environment Variables across account, org, project) ─
    r#"CREATE TABLE IF NOT EXISTS env_vars (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        scope               TEXT NOT NULL CHECK (scope IN ('account', 'org', 'project')),
        scope_id            TEXT NOT NULL,
        key                 TEXT NOT NULL,
        value               TEXT NOT NULL,
        is_secret           INTEGER NOT NULL DEFAULT 0,
        user_id             TEXT,
        updated_by          TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (scope, scope_id, key)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_env_vars_scope ON env_vars (scope, scope_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_env_vars_user ON env_vars (user_id)"#,

    // ── api_tokens (Dedicated table for local daemon & per-device companion tokens) ────
    r#"CREATE TABLE IF NOT EXISTS api_tokens (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        name                TEXT NOT NULL UNIQUE,
        token               TEXT NOT NULL,
        token_masked        TEXT NOT NULL DEFAULT '',
        description         TEXT NOT NULL DEFAULT '',
        device_id           TEXT,
        device_name         TEXT,
        expires_at          TEXT,
        revoked_at          TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now')),
        last_used_at        TEXT
    )"#,

    // ── org_members (Cached Organization Members for Local-First Team views) ──
    r#"CREATE TABLE IF NOT EXISTS org_members (
        org_id              TEXT NOT NULL,
        user_id             TEXT,
        email               TEXT NOT NULL,
        name                TEXT,
        role                TEXT NOT NULL DEFAULT 'member',
        status              TEXT NOT NULL DEFAULT 'active',
        synced_at           TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (org_id, email)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_org_members_org ON org_members (org_id)"#,

    // ── project_members (Cached Project Members for Local-First Team views) ───
    r#"CREATE TABLE IF NOT EXISTS project_members (
        project_id          TEXT NOT NULL,
        user_id             TEXT,
        email               TEXT NOT NULL,
        name                TEXT,
        role                TEXT NOT NULL DEFAULT 'editor',
        status              TEXT NOT NULL DEFAULT 'active',
        synced_at           TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (project_id, email)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_project_members_proj ON project_members (project_id)"#,

    // ── bot_approvals (Sensitive Action Approvals Gate) ────────────────────────
    r#"CREATE TABLE IF NOT EXISTS bot_approvals (
        id                  TEXT PRIMARY KEY,
        workspace_id        INTEGER NOT NULL DEFAULT 1,
        agent_id            TEXT NOT NULL,
        session_id          TEXT,
        job_id              INTEGER,
        kind                TEXT NOT NULL DEFAULT 'mcp',
        summary             TEXT NOT NULL DEFAULT '',
        payload             TEXT NOT NULL DEFAULT '{}',
        tool_name           TEXT NOT NULL DEFAULT '',
        tool_args           TEXT NOT NULL DEFAULT '{}',
        tool_args_sha256    TEXT NOT NULL DEFAULT '',
        status              TEXT NOT NULL DEFAULT 'pending',
        decided_by          TEXT,
        decided_via         TEXT,
        decided_at          TEXT,
        resolved_reason     TEXT,
        resolved_at         TEXT,
        expires_at          TEXT,
        device_id           TEXT NOT NULL DEFAULT '',
        project_id          TEXT,
        user_id             TEXT,
        created_at          TEXT NOT NULL DEFAULT (datetime('now'))
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_bot_approvals_agent ON bot_approvals (agent_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_bot_approvals_status ON bot_approvals (status)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_bot_approvals_device ON bot_approvals (device_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_bot_approvals_project ON bot_approvals (project_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_bot_approvals_user ON bot_approvals (user_id)"#,

    // ── file_bodies (Folderless Device Sync, SYNC.md §7) ──────────────────────
    r#"CREATE TABLE IF NOT EXISTS file_bodies (
        scope               TEXT NOT NULL CHECK(scope IN ('project', 'account', 'organization')),
        scope_id            TEXT NOT NULL,
        rel_path            TEXT NOT NULL,
        chunk               INTEGER NOT NULL DEFAULT 0,
        body                TEXT NOT NULL DEFAULT '',
        encoding            TEXT NOT NULL DEFAULT 'utf8',
        kind                TEXT NOT NULL DEFAULT 'other',
        owner               TEXT NOT NULL DEFAULT '',
        sha256              TEXT,
        mode                INTEGER NOT NULL DEFAULT 420,
        updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (scope, scope_id, rel_path, chunk)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_file_bodies_lookup ON file_bodies (scope, scope_id, rel_path)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_file_bodies_kind_owner ON file_bodies (scope, scope_id, kind, owner)"#,

    // ── cloud_sync_log (Per-device sync tracking across all scopes) ───────────
    r#"CREATE TABLE IF NOT EXISTS cloud_sync_log (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        device_id   TEXT NOT NULL DEFAULT '',
        scope       TEXT NOT NULL,
        scope_id    TEXT NOT NULL,
        sync_type   TEXT NOT NULL DEFAULT 'pull',
        synced_at   TEXT NOT NULL DEFAULT (datetime('now'))
    )"#,
    r#"CREATE INDEX IF NOT EXISTS idx_cloud_sync_log_device_scope ON cloud_sync_log (device_id, scope, scope_id)"#,
    r#"CREATE INDEX IF NOT EXISTS idx_cloud_sync_log_synced ON cloud_sync_log (synced_at)"#,
];

/// Provisions and initializes all canonical local SQLite tables and indexes.
pub fn provision_local_database(conn: &Connection) -> Result<(), String> {
    conn.execute_batch("PRAGMA foreign_keys = ON;").map_err(|e| e.to_string())?;

    // 1. Create all canonical tables and indexes
    for stmt in LOCAL_SCHEMA_STATEMENTS {
        conn.execute_batch(stmt)
            .map_err(|e| format!("Schema init error for statement: {}
Err: {}", stmt, e))?;
    }
    let _ = conn.execute("ALTER TABLE api_tokens ADD COLUMN token_masked TEXT NOT NULL DEFAULT ''", []);
    let _ = conn.execute("ALTER TABLE api_tokens ADD COLUMN device_id TEXT", []);
    let _ = conn.execute("ALTER TABLE api_tokens ADD COLUMN device_name TEXT", []);
    let _ = conn.execute("ALTER TABLE api_tokens ADD COLUMN expires_at TEXT", []);
    let _ = conn.execute("ALTER TABLE api_tokens ADD COLUMN revoked_at TEXT", []);
    let _ = conn.execute("ALTER TABLE bot_approvals ADD COLUMN tool_args_sha256 TEXT NOT NULL DEFAULT ''", []);
    let _ = conn.execute("ALTER TABLE workspaces ADD COLUMN trusted INTEGER NOT NULL DEFAULT 0", []);
    let _ = conn.execute("ALTER TABLE workspaces ADD COLUMN trusted_hashes TEXT NOT NULL DEFAULT '{}'", []);

    // 2. Initialize default organization if not exists
    let _ = conn.execute(
        "INSERT INTO organizations (id, name)
         SELECT 1, 'Personal'
         WHERE NOT EXISTS (SELECT 1 FROM organizations);",
        [],
    );

    // 3. Drop speculative/scope-creep tables to keep schema clean
    let _ = conn.execute("DROP TABLE IF EXISTS bot_templates", []);
    let _ = conn.execute("DROP TABLE IF EXISTS headless_runs", []);

    // 4. Backward-compatibility views for legacy session logs
    let _ = conn.execute("CREATE VIEW IF NOT EXISTS project_session_logs AS SELECT * FROM project_sessions", []);
    let _ = conn.execute("CREATE VIEW IF NOT EXISTS org_session_logs AS SELECT * FROM org_sessions", []);
    let _ = conn.execute("CREATE VIEW IF NOT EXISTS session_logs AS SELECT * FROM sessions", []);
    let _ = conn.execute("CREATE VIEW IF NOT EXISTS project_session AS SELECT * FROM project_sessions", []);
    let _ = conn.execute("CREATE VIEW IF NOT EXISTS org_session AS SELECT * FROM org_sessions", []);
    let _ = conn.execute("CREATE VIEW IF NOT EXISTS session AS SELECT * FROM sessions", []);

    // 5. Cleanup corrupted device rows
    let _ = conn.execute("DELETE FROM devices WHERE id LIKE 'enc:%'", []);
    let _ = conn.execute("DELETE FROM devices WHERE os = 'ios' AND is_current_machine = 0 AND name = 'MacBook Air'", []);
    let _ = conn.execute("DELETE FROM devices WHERE id = 'companion-device'", []);

    // 6. Attribution backfills for existing records with NULL foreign keys
    let _ = conn.execute("UPDATE jobs SET device_id = (SELECT id FROM devices WHERE is_current_machine = 1 LIMIT 1) WHERE (device_id IS NULL OR device_id = '')", []);
    let _ = conn.execute("UPDATE inbox SET project_id = (SELECT project_id FROM workspaces WHERE workspaces.id = inbox.workspace_id) WHERE (project_id IS NULL OR project_id = '')", []);
    let _ = conn.execute("UPDATE inbox SET device_id = (SELECT id FROM devices WHERE is_current_machine = 1 LIMIT 1) WHERE (device_id IS NULL OR device_id = '')", []);
    let _ = conn.execute("UPDATE inbox SET user_id = (SELECT id FROM users LIMIT 1) WHERE (user_id IS NULL OR user_id = '')", []);
    let _ = conn.execute("UPDATE tasks SET project_id = (SELECT project_id FROM workspaces WHERE workspaces.id = tasks.workspace_id) WHERE (project_id IS NULL OR project_id = '')", []);
    let _ = conn.execute("UPDATE tasks SET device_id = (SELECT id FROM devices WHERE is_current_machine = 1 LIMIT 1) WHERE (device_id IS NULL OR device_id = '')", []);
    let _ = conn.execute("UPDATE tasks SET user_id = (SELECT id FROM users LIMIT 1) WHERE (user_id IS NULL OR user_id = '')", []);
    let _ = conn.execute("UPDATE agents SET project_id = (SELECT project_id FROM workspaces WHERE workspaces.id = agents.workspace_id) WHERE (project_id IS NULL OR project_id = '')", []);
    let _ = conn.execute("UPDATE agents SET device_id = (SELECT id FROM devices WHERE is_current_machine = 1 LIMIT 1) WHERE (device_id IS NULL OR device_id = '')", []);
    let _ = conn.execute("UPDATE agents SET user_id = (SELECT id FROM users LIMIT 1) WHERE (user_id IS NULL OR user_id = '')", []);
    let _ = conn.execute("UPDATE bot_approvals SET project_id = (SELECT project_id FROM workspaces WHERE workspaces.id = bot_approvals.workspace_id) WHERE (project_id IS NULL OR project_id = '')", []);
    let _ = conn.execute("UPDATE bot_approvals SET user_id = (SELECT id FROM users LIMIT 1) WHERE (user_id IS NULL OR user_id = '')", []);
    let _ = conn.execute("UPDATE project_skills SET project_id = (SELECT project_id FROM workspaces WHERE workspaces.id = project_skills.workspace_id) WHERE (project_id IS NULL OR project_id = '')", []);
    // 3. Migrate legacy settings into env_vars and api_tokens tables if settings table still exists
    let settings_table_exists: bool = conn
        .query_row(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'settings'",
            [],
            |_| Ok(true),
        )
        .unwrap_or(false);

    if settings_table_exists {
        // Migrate account_env_vars JSON
        if let Ok(raw_json) = conn.query_row(
            "SELECT value FROM settings WHERE key = 'account_env_vars'",
            [],
            |r| r.get::<_, String>(0),
        ) {
            if let Ok(vars) = serde_json::from_str::<Vec<serde_json::Value>>(&raw_json) {
                for v in vars {
                    if let (Some(k), Some(val)) = (v.get("key").and_then(|x| x.as_str()), v.get("value").and_then(|x| x.as_str())) {
                        if !k.trim().is_empty() {
                            let is_secret = if k.to_uppercase().contains("KEY") || k.to_uppercase().contains("SECRET") || k.to_uppercase().contains("TOKEN") || k.to_uppercase().contains("PASSWORD") { 1 } else { 0 };
                            let _ = conn.execute(
                                "INSERT OR IGNORE INTO env_vars (scope, scope_id, key, value, is_secret, user_id, updated_by) VALUES ('account', 'local', ?1, ?2, ?3, 'system', 'system')",
                                rusqlite::params![k.trim(), val, is_secret],
                            );
                        }
                    }
                }
            }
        }

        // Migrate api_token into api_tokens table (hashed at rest)
        if let Ok(token) = conn.query_row(
            "SELECT value FROM settings WHERE key = 'api_token'",
            [],
            |r| r.get::<_, String>(0),
        ) {
            if !token.trim().is_empty() {
                let hashed = crate::db::hash_api_token(&token);
                let masked = crate::db::mask_api_token(&token);
                let _ = conn.execute(
                    "INSERT OR IGNORE INTO api_tokens (name, token, token_masked, description) VALUES ('http_trigger', ?1, ?2, 'Local HTTP trigger auth token')",
                    rusqlite::params![hashed, masked],
                );
            }
        }

        // Migrate all remaining settings into env_vars
        let _ = conn.execute(
            "INSERT OR IGNORE INTO env_vars (scope, scope_id, key, value, is_secret, user_id, updated_by)
             SELECT 'account', 'local', key, value,
                    CASE WHEN UPPER(key) LIKE '%KEY%' OR UPPER(key) LIKE '%SECRET%' OR UPPER(key) LIKE '%TOKEN%' OR UPPER(key) LIKE '%PASSWORD%' THEN 1 ELSE 0 END,
                    'system', 'system'
             FROM settings
             WHERE key != 'account_env_vars' AND key != 'api_token' AND key != '_migrated_to_env_vars'",
            [],
        );

        // Settings table is fully replaced by env_vars and api_tokens — drop it
        let _ = conn.execute("DROP TABLE IF EXISTS settings", []);
    }

    // 4. Drop all deprecated cache / legacy tables
    let obsolete_tables = [
        "project_session_history",
        "project_chat_sessions",
        "connectors_cache",
        "connectors",
        "llm_keys_cache",
        "llm_keys",
        "skill_catalog_cache",
        "skills_catalog",
        "installed_plugins_cache",
        "plugins_cache",
        "plugins_catalog",
        "mcp_catalog_cache",
        "commands_catalog_cache",
        "hooks_catalog_cache",
        "connector_catalog_cache",
        "connectors_catalog",
        "memory_entries",
        "memory_index_cache",
        "org_memory_cache",
        "wiki_pages",
        "wiki_index_cache",
        "org_skill_cache",
        "skill_index_cache",
        "project_sessions_log",
        "org_sessions_log",
        "settings",
    ];
    for tbl in obsolete_tables {
        let _ = conn.execute(&format!("DROP TABLE IF EXISTS \"{}\"", tbl), []);
    }

    // 5. If user is already authenticated via cloud_identity, attribute any legacy 'local' env_vars to active user
    let active_user_id: Option<String> = conn
        .query_row("SELECT payload FROM cloud_identity WHERE id = 1", [], |r| r.get::<_, String>(0))
        .ok()
        .and_then(|payload| {
            let v: serde_json::Value = serde_json::from_str(&payload).ok()?;
            v["user"]["id"].as_str().map(String::from)
        });

    if let Some(ref uid) = active_user_id {
        let _ = rescope_local_env_vars_to_user(conn, uid);
    }

    // 7. Provision sync bookkeeping tables (sync_state, sync_row_ids, sync_outbox, sync_conflicts)
    let _ = crate::device_sync::provision_sync_bookkeeping(conn);

    // 8. Encrypt legacy plaintext & upgrade local-key env_vars rows (A1 / P1-07)
    let _ = encrypt_legacy_env_vars(conn);

    // 9. Hash any legacy plaintext api_tokens rows at rest
    let _ = hash_legacy_api_tokens(conn);

    // 11. Schema version gate (B3): Run one-time heal and backfill steps only when user_version < 1
    let user_version: u32 = conn
        .query_row("PRAGMA user_version", [], |r| r.get(0))
        .unwrap_or(0);

    if user_version < 1 {
        heal_zero_token_chat_sessions_conn(conn)?;
        conn.execute("PRAGMA user_version = 1", [])
            .map_err(|e| format!("Failed to bump PRAGMA user_version to 1: {e}"))?;
    }

    Ok(())
}

/// P1-01 / P1-07: Re-scope any `scope = 'account', scope_id = 'local'` rows (plus legacy `'local'`
/// `user_id` attributions) to the authenticated user ID, decrypting under `"local"` AAD and
/// re-encrypting under the active user's scoped key (or per-install key with `uid` AAD).
pub fn rescope_local_env_vars_to_user(conn: &Connection, uid: &str) -> usize {
    let mut updated = 0;
    if uid.trim().is_empty() || uid == "local" {
        return 0;
    }
    if let Ok(mut stmt) = conn.prepare(
        "SELECT id, key, value, is_secret FROM env_vars WHERE scope = 'account' AND scope_id = 'local'",
    ) {
        let rows: Vec<(i64, String, String, i64)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
            .map(|it| it.flatten().collect())
            .unwrap_or_default();
        drop(stmt);

        for (id, key, val, is_sec) in rows {
            let exists_for_uid: bool = conn
                .query_row(
                    "SELECT count(*) FROM env_vars WHERE scope = 'account' AND scope_id = ?1 AND key = ?2",
                    rusqlite::params![uid, &key],
                    |r| r.get::<_, i64>(0),
                )
                .unwrap_or(0)
                > 0;
            if exists_for_uid {
                let _ = conn.execute("DELETE FROM env_vars WHERE id = ?1", rusqlite::params![id]);
                continue;
            }
            let plain = match crate::crypto::decrypt_env_var(&val, "account", "local", &key) {
                Ok(p) => p,
                Err(e) => {
                    eprintln!("[rescope_local_env_vars_to_user] decrypt failed for key={key}: {e}");
                    continue;
                }
            };
            match crate::crypto::encrypt_env_var_or_local(&plain, "account", uid, &key) {
                Ok(reencrypted) => {
                    match conn.execute(
                        "UPDATE env_vars
                         SET scope_id = ?1,
                             value = ?2,
                             is_secret = ?3,
                             user_id = CASE WHEN user_id IN ('local', 'Local', 'system') OR user_id IS NULL THEN ?1 ELSE user_id END,
                             updated_by = ?1,
                             updated_at = datetime('now')
                         WHERE id = ?4",
                        rusqlite::params![uid, reencrypted, is_sec, id],
                    ) {
                        Ok(_) => updated += 1,
                        Err(e) => eprintln!("[rescope_local_env_vars_to_user] update failed for key={key}: {e}"),
                    }
                }
                Err(e) => eprintln!("[rescope_local_env_vars_to_user] reencrypt failed for key={key}: {e}"),
            }
        }
    }
    let _ = conn.execute(
        "UPDATE env_vars
         SET user_id = ?1, updated_by = ?1
         WHERE scope = 'account' AND scope_id = ?1 AND (user_id IN ('local', 'Local', 'system') OR user_id IS NULL)",
        [uid],
    );
    if let Ok(mut stmt) = conn.prepare(
        "SELECT cli, extra_env FROM account_cli WHERE user_id = 'local'",
    ) {
        let rows: Vec<(String, Option<String>)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
            .map(|it| it.flatten().collect())
            .unwrap_or_default();
        drop(stmt);
        for (cli, extra_opt) in rows {
            let exists_for_uid: bool = conn
                .query_row(
                    "SELECT count(*) FROM account_cli WHERE user_id = ?1 AND cli = ?2",
                    rusqlite::params![uid, &cli],
                    |r| r.get::<_, i64>(0),
                )
                .unwrap_or(0)
                > 0;
            if exists_for_uid {
                let _ = conn.execute(
                    "DELETE FROM account_cli WHERE user_id = 'local' AND cli = ?1",
                    [&cli],
                );
                continue;
            }
            let new_extra = match extra_opt {
                Some(ref val) if !val.trim().is_empty() => {
                    let key = format!("cli:{}:extra_env", cli.trim().to_ascii_lowercase());
                    let plain = if crate::crypto::is_encrypted_env_value(val) {
                        crate::crypto::decrypt_env_var(val, "account", "local", &key).ok()
                    } else {
                        Some(val.clone())
                    };
                    match plain {
                        Some(p) => crate::crypto::encrypt_env_var_or_local(&p, "account", uid, &key).ok(),
                        None => continue,
                    }
                }
                _ => None,
            };
            if conn.execute(
                "UPDATE account_cli SET user_id = ?1, extra_env = ?2, updated_by = ?1, updated_at = datetime('now') WHERE user_id = 'local' AND cli = ?3",
                rusqlite::params![uid, new_extra, &cli],
            ).is_ok() {
                updated += 1;
            }
        }
    }
    updated
}

/// Encrypts any remaining plaintext `env_vars` rows (under scoped key or per-install key so
/// plaintext never remains at rest) and promotes `enc:local:v1:` rows to `enc:v1:` once the
/// scoped key is hydrated in `KEYRING`. Also encrypts/promotes `*_cli.extra_env`.
pub fn encrypt_legacy_env_vars(conn: &Connection) -> usize {
    let mut encrypted_count = 0;
    if let Ok(mut stmt) = conn.prepare("SELECT id, scope, scope_id, key, value FROM env_vars WHERE value NOT LIKE 'enc:v1:%'") {
        let rows: Vec<(i64, String, String, String, String)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))
            .map(|iter| iter.flatten().collect())
            .unwrap_or_default();
        drop(stmt);
        for (id, scope, scope_id, key, value) in rows {
            if value.starts_with(crate::crypto::LOCAL_ENV_PREFIX) {
                if scope_id != "local" {
                    if let Ok(plain) = crate::crypto::decrypt_env_var(&value, &scope, &scope_id, &key) {
                        if let Ok(enc_scoped) = crate::crypto::encrypt_env_var(&plain, &scope, &scope_id, &key) {
                            if let Err(e) = conn.execute(
                                "UPDATE env_vars SET value = ?1, updated_at = datetime('now') WHERE id = ?2",
                                rusqlite::params![enc_scoped, id],
                            ) {
                                eprintln!("[encrypt_legacy_env_vars] promote update failed for {key}: {e}");
                            } else {
                                encrypted_count += 1;
                            }
                        }
                    }
                }
            } else if let Ok(enc) = crate::crypto::encrypt_env_var_or_local(&value, &scope, &scope_id, &key) {
                if conn.execute(
                    "UPDATE env_vars SET value = ?1, updated_at = datetime('now') WHERE id = ?2",
                    rusqlite::params![enc, id],
                ).is_ok() {
                    encrypted_count += 1;
                }
            }
        }
    }
    for (tbl, id_col, scope) in [
        ("account_cli", "user_id", "account"),
        ("org_cli", "org_id", "org"),
        ("project_cli", "project_id", "project"),
    ] {
        let sql = format!(
            "SELECT \"{id_col}\", cli, extra_env FROM \"{tbl}\"
             WHERE extra_env IS NOT NULL AND extra_env != '' AND extra_env NOT LIKE 'enc:v1:%'"
        );
        if let Ok(mut stmt) = conn.prepare(&sql) {
            let rows: Vec<(String, String, String)> = stmt
                .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
                .map(|it| it.flatten().collect())
                .unwrap_or_default();
            drop(stmt);
            for (scope_id, cli, value) in rows {
                let key = format!("cli:{}:extra_env", cli.trim().to_ascii_lowercase());
                let next_enc = if value.starts_with(crate::crypto::LOCAL_ENV_PREFIX) {
                    if scope_id == "local" {
                        continue;
                    }
                    crate::crypto::decrypt_env_var(&value, scope, &scope_id, &key)
                        .ok()
                        .and_then(|p| crate::crypto::encrypt_env_var(&p, scope, &scope_id, &key).ok())
                } else {
                    crate::crypto::encrypt_env_var_or_local(&value, scope, &scope_id, &key).ok()
                };
                if let Some(enc) = next_enc {
                    let upd = format!(
                        "UPDATE \"{tbl}\" SET extra_env = ?1, updated_at = datetime('now') WHERE \"{id_col}\" = ?2 AND cli = ?3"
                    );
                    if conn.execute(&upd, rusqlite::params![enc, scope_id, cli]).is_ok() {
                        encrypted_count += 1;
                    }
                }
            }
        }
    }
    encrypted_count
}

/// Hashes any legacy plaintext tokens in `api_tokens` to `sha256:<hex>` + `token_masked`.
pub fn hash_legacy_api_tokens(conn: &Connection) -> usize {
    let mut hashed_count = 0;
    if let Ok(mut stmt) = conn.prepare("SELECT id, token, token_masked FROM api_tokens WHERE token != '' AND token NOT LIKE 'sha256:%'") {
        let rows: Vec<(i64, String, String)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .map(|iter| iter.flatten().collect())
            .unwrap_or_default();
        drop(stmt);
        for (id, raw_token, existing_masked) in rows {
            let hashed = crate::db::hash_api_token(&raw_token);
            let masked = if existing_masked.is_empty() {
                crate::db::mask_api_token(&raw_token)
            } else {
                existing_masked
            };
            if conn.execute(
                "UPDATE api_tokens SET token = ?1, token_masked = ?2 WHERE id = ?3",
                rusqlite::params![hashed, masked, id],
            ).is_ok() {
                hashed_count += 1;
            }
        }
    }
    hashed_count
}

/// Heals any past chat sessions that have messages in chat_messages but 0 recorded tokens/cost.
pub fn heal_zero_token_chat_sessions_conn(conn: &Connection) -> Result<(), String> {
    let mut stmt = conn
        .prepare(
            "SELECT s.id, s.model, s.provider, s.project_id
             FROM chat_sessions s
             WHERE (s.tokens_prompt + s.tokens_completion + s.tokens_reasoning) = 0
               AND EXISTS (SELECT 1 FROM chat_messages m WHERE m.session_id = s.id)",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, Option<String>>(1)?,
                row.get::<_, Option<String>>(2)?,
                row.get::<_, String>(3)?,
            ))
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    drop(stmt);

    for (sid, model_opt, provider_opt, _project_id) in rows {
        let mut msg_stmt = conn
            .prepare("SELECT role, content, provider, model FROM chat_messages WHERE session_id = ?1")
            .map_err(|e| e.to_string())?;
        let msgs = msg_stmt
            .query_map([&sid], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, Option<String>>(2)?,
                    r.get::<_, Option<String>>(3)?,
                ))
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        drop(msg_stmt);

        let mut prompt_tokens: i64 = 0;
        let mut completion_tokens: i64 = 0;
        let mut last_model = model_opt.unwrap_or_default();
        let mut last_provider = provider_opt.unwrap_or_default();

        for (role, content, p_opt, m_opt) in msgs {
            if let Some(m) = m_opt {
                if !m.is_empty() {
                    last_model = m;
                }
            }
            if let Some(p) = p_opt {
                if !p.is_empty() {
                    last_provider = p;
                }
            }
            let tok = (content.len() as i64 / 4).max(1);
            if role == "assistant" {
                completion_tokens += tok;
            } else {
                prompt_tokens += tok;
            }
        }

        if last_model.is_empty() {
            last_model = "gemini-2.5-flash".to_string();
        }
        if last_provider.is_empty() {
            last_provider = "gemini".to_string();
        }

        if prompt_tokens > 0 || completion_tokens > 0 {
            let (r_prompt, r_cached, r_comp, r_reason) =
                crate::usage::pricing_for(&last_model, &last_provider);
            let cost = ((prompt_tokens as f64 / 1_000_000.0) * r_prompt)
                + ((completion_tokens as f64 / 1_000_000.0) * r_comp);

            let _ = conn.execute(
                "UPDATE chat_sessions
                 SET tokens_prompt = ?1,
                     tokens_completion = ?2,
                     tokens_reasoning = 0,
                     cost_usd = ?3,
                     rate_prompt_per_1m = ?4,
                     rate_cached_per_1m = ?5,
                     rate_completion_per_1m = ?6,
                     rate_reasoning_per_1m = ?7,
                     model = CASE WHEN model IS NULL OR model = '' THEN ?8 ELSE model END,
                     provider = CASE WHEN provider IS NULL OR provider = '' THEN ?9 ELSE provider END,
                     estimated = 1
                 WHERE id = ?10",
                rusqlite::params![
                    prompt_tokens,
                    completion_tokens,
                    cost,
                    r_prompt,
                    r_cached,
                    r_comp,
                    r_reason,
                    last_model,
                    last_provider,
                    sid
                ],
            );
        }
    }
    Ok(())
}

#[allow(dead_code)]
/// Returns the canonical list of table names expected in the local database.
pub fn get_canonical_table_names() -> &'static [&'static str] {
    &[
        "workspaces",
        "worktrees",
        "organizations",
        "jobs",
        "tasks",
        "session_history",
        "cloud_identity",
        "devices",
        "inbox",
        "chat_messages",
        "chat_threads",
        "chat_sessions",
        "agents",
        "project_agents",
        "project_sessions",
        "org_sessions",
        "sessions",
        "project_skills",
        "org_skills",
        "skills",
        "skill_catalog",
        "project_memory",
        "org_memory",
        "memory",
        "memory_vectors",
        "project_wiki",
        "org_wiki",
        "wiki",
        "project_context",
        "org_context",
        "context",
        "usage_events",
        "project_usage",
        "org_usage",
        "account_usage",
        "user_usage",
        "agent_usage",
        "model_pricing_cache",
        "installed_plugins",
        "plugins",
        "rules_catalog",
        "mcp_catalog",
        "commands_catalog",
        "hooks_catalog",
        "connector_catalog",
        "project_llm_keys",
        "org_llm_keys",
        "account_llm_keys",
        "account_cli",
        "org_cli",
        "project_cli",
        "project_connectors",
        "org_connectors",
        "account_connectors",
        "project_org_cache",
        "userdb",
        "env_vars",
        "api_tokens",
        "bot_approvals",
        "file_bodies",
    ]
}

/// Classify a file body's relative path into (kind, owner) per SYNC.md §7.
#[allow(dead_code)]
pub fn classify_file_body(rel_path: &str) -> (&'static str, String) {
    let p = rel_path.trim_start_matches('/');
    if p.starts_with("agents/") {
        let parts: Vec<&str> = p.split('/').collect();
        if parts.len() >= 3 && parts[2] == "agent.md" {
            return ("agent", parts[1].to_string());
        }
        if parts.len() >= 3 && (parts[2] == "SOUL.md" || parts[2] == "MEMORY.md" || parts[2] == "HEARTBEAT.md") {
            return ("bot-file", parts[1].to_string());
        }
    } else if p.starts_with("skills/") {
        let parts: Vec<&str> = p.split('/').collect();
        if parts.len() >= 2 {
            return ("skill", parts[1].to_string());
        }
    } else if p.starts_with("memory/") {
        let parts: Vec<&str> = p.split('/').collect();
        if parts.len() >= 2 {
            return ("memory", parts[1].to_string());
        }
    } else if p.starts_with("wiki/") {
        let parts: Vec<&str> = p.split('/').collect();
        let name = parts.get(1).unwrap_or(&"").to_string();
        return ("wiki", name);
    } else if p.starts_with("context/") {
        let parts: Vec<&str> = p.split('/').collect();
        let name = parts.get(1).unwrap_or(&"").to_string();
        return ("context", name);
    } else if p.starts_with("commands/") {
        let parts: Vec<&str> = p.split('/').collect();
        let name = parts.get(1).unwrap_or(&"").trim_end_matches(".md").to_string();
        return ("command", name);
    } else if p.starts_with("hooks/") {
        let parts: Vec<&str> = p.split('/').collect();
        let name = parts.get(1).unwrap_or(&"").to_string();
        return ("hook", name);
    } else if p.starts_with("sessions/") {
        let parts: Vec<&str> = p.split('/').collect();
        let id = parts.get(1).unwrap_or(&"").trim_end_matches(".md").to_string();
        return ("session", id);
    }
    ("other", String::new())
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;

    #[test]
    fn test_provision_fresh_database() {
        let conn = Connection::open_in_memory().unwrap();
        assert!(provision_local_database(&conn).is_ok());

        // Verify default organization exists
        let org_name: String = conn
            .query_row("SELECT name FROM organizations WHERE id = 1", [], |r| r.get(0))
            .unwrap();
        assert_eq!(org_name, "Personal");
    }

    #[test]
    fn test_drop_legacy_cache_tables() {
        let conn = Connection::open_in_memory().unwrap();

        // Create legacy connectors_cache and llm_keys_cache tables
        conn.execute_batch(r#"
            CREATE TABLE connectors_cache (id TEXT);
            CREATE TABLE llm_keys_cache (id TEXT);
            CREATE TABLE skill_catalog_cache (id TEXT);
        "#).unwrap();

        // Run provision_local_database
        assert!(provision_local_database(&conn).is_ok());

        // Verify old cache tables are dropped
        assert!(conn.prepare("SELECT 1 FROM connectors_cache").is_err());
        assert!(conn.prepare("SELECT 1 FROM llm_keys_cache").is_err());
        assert!(conn.prepare("SELECT 1 FROM skill_catalog_cache").is_err());
    }

    #[test]
    fn test_verify_all_canonical_tables_and_columns() {
        let conn = Connection::open_in_memory().unwrap();
        assert!(provision_local_database(&conn).is_ok());

        let canonical_tables = get_canonical_table_names();
        assert_eq!(canonical_tables.len(), 60);

        // Verify every canonical table exists in sqlite_master
        for table in canonical_tables {
            let exists: bool = conn.query_row(
                "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
                [table],
                |_| Ok(true),
            ).unwrap_or(false);
            assert!(exists, "Canonical table '{}' is missing from SQLite schema!", table);

            // Verify table has at least 1 column and is readable
            let stmt = conn.prepare(&format!("SELECT * FROM \"{}\" LIMIT 0", table)).unwrap();
            assert!(!stmt.column_names().is_empty(), "Table '{}' has no columns!", table);
        }

        // Verify NO obsolete cache tables exist
        let obsolete = [
            "project_session_history",
            "project_chat_sessions",
            "connectors_cache",
            "llm_keys_cache",
            "skill_catalog_cache",
            "skills_catalog",
            "installed_plugins_cache",
            "plugins_cache",
            "plugins_catalog",
            "mcp_catalog_cache",
            "commands_catalog_cache",
            "hooks_catalog_cache",
            "connector_catalog_cache",
            "connectors_catalog",
            "memory_entries",
            "memory_index_cache",
            "org_memory_cache",
            "wiki_pages",
            "wiki_index_cache",
            "org_skill_cache",
            "skill_index_cache",
            "project_sessions_log",
            "org_sessions_log",
        ];
        for obs in obsolete {
            let exists: bool = conn.query_row(
                "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
                [obs],
                |_| Ok(true),
            ).unwrap_or(false);
            assert!(!exists, "Obsolete table '{}' should have been dropped!", obs);
        }

        // Verify 3-tier credentials columns
        let mut prj_cols = conn.prepare("PRAGMA table_info(project_connectors)").unwrap();
        let col_names: Vec<String> = prj_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"project_id".to_string()));
        assert!(col_names.contains(&"service".to_string()));
        assert!(col_names.contains(&"credentials_encrypted".to_string()));

        let mut acc_cols = conn.prepare("PRAGMA table_info(account_llm_keys)").unwrap();
        let col_names: Vec<String> = acc_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"user_id".to_string()));
        assert!(col_names.contains(&"provider".to_string()));
        assert!(col_names.contains(&"credentials_encrypted".to_string()));
        assert!(col_names.contains(&"model".to_string()));
        assert!(col_names.contains(&"effort".to_string()));

        let mut userdb_cols = conn.prepare("PRAGMA table_info(userdb)").unwrap();
        let col_names: Vec<String> = userdb_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"user_id".to_string()));
        assert!(col_names.contains(&"url".to_string()));
        assert!(col_names.contains(&"token_encrypted".to_string()));
        assert!(col_names.contains(&"off_platform".to_string()));

        let mut ws_cols = conn.prepare("PRAGMA table_info(workspaces)").unwrap();
        let col_names: Vec<String> = ws_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"tagline".to_string()));
        assert!(col_names.contains(&"details".to_string()));
        assert!(col_names.contains(&"logo_url".to_string()));
        assert!(col_names.contains(&"image_url".to_string()));
        assert!(col_names.contains(&"slider".to_string()));
        assert!(col_names.contains(&"local_path_hint".to_string()));

        let mut cs_cols = conn.prepare("PRAGMA table_info(chat_sessions)").unwrap();
        let col_names: Vec<String> = cs_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"tokens_reasoning".to_string()));
        assert!(col_names.contains(&"rate_prompt_per_1m".to_string()));
        assert!(col_names.contains(&"rate_cached_per_1m".to_string()));
        assert!(col_names.contains(&"rate_completion_per_1m".to_string()));
        assert!(col_names.contains(&"rate_reasoning_per_1m".to_string()));
        assert!(col_names.contains(&"device_id".to_string()));
        assert!(col_names.contains(&"archived_at".to_string()));

        let mut sh_cols = conn.prepare("PRAGMA table_info(session_history)").unwrap();
        let col_names: Vec<String> = sh_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"tokens_reasoning".to_string()));
        assert!(col_names.contains(&"rate_reasoning_per_1m".to_string()));
        assert!(col_names.contains(&"device_id".to_string()));
        assert!(col_names.contains(&"archived_at".to_string()));

        let mut ue_cols = conn.prepare("PRAGMA table_info(usage_events)").unwrap();
        let col_names: Vec<String> = ue_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"tokens_reasoning".to_string()));
        assert!(col_names.contains(&"rate_reasoning_per_1m".to_string()));
        assert!(col_names.contains(&"agent_id".to_string()));

        let mut ps_cols = conn.prepare("PRAGMA table_info(project_sessions)").unwrap();
        let col_names: Vec<String> = ps_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"archived_at".to_string()));

        let mut s_cols = conn.prepare("PRAGMA table_info(sessions)").unwrap();
        let col_names: Vec<String> = s_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"archived_at".to_string()));

        let mut dev_cols = conn.prepare("PRAGMA table_info(devices)").unwrap();
        let col_names: Vec<String> = dev_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"is_current_machine".to_string()));

        let mut mpc_cols = conn.prepare("PRAGMA table_info(model_pricing_cache)").unwrap();
        let col_names: Vec<String> = mpc_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"model_id".to_string()));
        assert!(col_names.contains(&"supports_reasoning".to_string()));
        assert!(col_names.contains(&"date".to_string()));
        assert!(col_names.contains(&"effort".to_string()));
        assert!(col_names.contains(&"base_url".to_string()));
        assert!(col_names.contains(&"is_depricated".to_string()));
        assert!(col_names.contains(&"is_enabled".to_string()));

        let mut ws_cols = conn.prepare("PRAGMA table_info(workspaces)").unwrap();
        let col_names: Vec<String> = ws_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"website".to_string()));
        assert!(col_names.contains(&"public_repo".to_string()));
        assert!(col_names.contains(&"links".to_string()));
        assert!(col_names.contains(&"presets".to_string()));

        let mut org_cols = conn.prepare("PRAGMA table_info(organizations)").unwrap();
        let col_names: Vec<String> = org_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"presets".to_string()));

        let mut job_cols = conn.prepare("PRAGMA table_info(jobs)").unwrap();
        let col_names: Vec<String> = job_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"device_id".to_string()));

        let mut au_cols = conn.prepare("PRAGMA table_info(agent_usage)").unwrap();
        let col_names: Vec<String> = au_cols.query_map([], |r| r.get(1)).unwrap().filter_map(|r| r.ok()).collect();
        assert!(col_names.contains(&"device_id".to_string()));
    }

    #[test]
    fn test_session_tables_and_backward_compatibility_views() {
        let conn = Connection::open_in_memory().unwrap();
        assert!(provision_local_database(&conn).is_ok());

        // Create workspace for foreign key
        conn.execute("INSERT INTO workspaces (id, name, path) VALUES (1, 'Test WS', '/path/test')", []).unwrap();

        // 1. Insert into project_sessions
        conn.execute(
            "INSERT INTO project_sessions (id, workspace_id, file_path, date, agent_name, model, cost_usd, tokens, summary)
             VALUES ('ps_1', 1, '.superconsole/sessions/2026-10-04-test.md', '2026-10-04', 'claude', 'claude-3-7', 0.05, 1200, 'Test summary')",
            [],
        ).unwrap();

        let count: i64 = conn.query_row("SELECT COUNT(*) FROM project_sessions", [], |r| r.get(0)).unwrap();
        assert_eq!(count, 1);
        let count_legacy: i64 = conn.query_row("SELECT COUNT(*) FROM project_session_logs", [], |r| r.get(0)).unwrap();
        assert_eq!(count_legacy, 1);
        let count_singular: i64 = conn.query_row("SELECT COUNT(*) FROM project_session", [], |r| r.get(0)).unwrap();
        assert_eq!(count_singular, 1);

        // 2. Insert into org_sessions
        conn.execute(
            "INSERT INTO org_sessions (id, org_id, date, agent_name, model, cost_usd, tokens, summary)
             VALUES ('os_1', 'org_1', '2026-10-04', 'claude', 'claude-3-7', 0.10, 2400, 'Org summary')",
            [],
        ).unwrap();

        let org_count: i64 = conn.query_row("SELECT COUNT(*) FROM org_sessions", [], |r| r.get(0)).unwrap();
        assert_eq!(org_count, 1);
        let org_legacy_count: i64 = conn.query_row("SELECT COUNT(*) FROM org_session_logs", [], |r| r.get(0)).unwrap();
        assert_eq!(org_legacy_count, 1);
        let org_singular_count: i64 = conn.query_row("SELECT COUNT(*) FROM org_session", [], |r| r.get(0)).unwrap();
        assert_eq!(org_singular_count, 1);

        // 3. Insert into sessions
        conn.execute(
            "INSERT INTO sessions (id, workspace_id, file_path, date, agent_name, model, cost_usd, tokens, summary)
             VALUES ('s_1', 1, '.superconsole/sessions/2026-10-04-acc.md', '2026-10-04', 'claude', 'claude-3-7', 0.02, 500, 'Acc summary')",
            [],
        ).unwrap();

        let s_count: i64 = conn.query_row("SELECT COUNT(*) FROM sessions", [], |r| r.get(0)).unwrap();
        assert_eq!(s_count, 1);
        let s_legacy_count: i64 = conn.query_row("SELECT COUNT(*) FROM session_logs", [], |r| r.get(0)).unwrap();
        assert_eq!(s_legacy_count, 1);
        let s_singular_count: i64 = conn.query_row("SELECT COUNT(*) FROM session", [], |r| r.get(0)).unwrap();
        assert_eq!(s_singular_count, 1);
    }

    #[test]
    fn test_provision_populates_defaults_and_views() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();

        // 1. Verify default organization Personal exists
        let org_name: String = conn
            .query_row("SELECT name FROM organizations WHERE id = 1", [], |r| r.get(0))
            .unwrap();
        assert_eq!(org_name, "Personal");

        // 2. Verify backward-compatibility views exist and are queryable
        let ps_view_count: i64 = conn.query_row("SELECT COUNT(*) FROM project_session_logs", [], |r| r.get(0)).unwrap();
        assert_eq!(ps_view_count, 0);

        let os_view_count: i64 = conn.query_row("SELECT COUNT(*) FROM org_session_logs", [], |r| r.get(0)).unwrap();
        assert_eq!(os_view_count, 0);

        let s_view_count: i64 = conn.query_row("SELECT COUNT(*) FROM session_logs", [], |r| r.get(0)).unwrap();
        assert_eq!(s_view_count, 0);

        // 3. Verify cloud_sync_log table is provisioned
        let sync_log_count: i64 = conn.query_row("SELECT COUNT(*) FROM cloud_sync_log", [], |r| r.get(0)).unwrap();
        assert_eq!(sync_log_count, 0);
    }

    #[test]
    fn test_classify_file_body_matches_sync_spec() {
        assert_eq!(classify_file_body("agents/lead-dev/agent.md"), ("agent", "lead-dev".to_string()));
        assert_eq!(classify_file_body("agents/lead-dev/SOUL.md"), ("bot-file", "lead-dev".to_string()));
        assert_eq!(classify_file_body("agents/lead-dev/MEMORY.md"), ("bot-file", "lead-dev".to_string()));
        assert_eq!(classify_file_body("agents/lead-dev/HEARTBEAT.md"), ("bot-file", "lead-dev".to_string()));
        assert_eq!(classify_file_body("skills/git-helper/SKILL.md"), ("skill", "git-helper".to_string()));
        assert_eq!(classify_file_body("memory/project/decisions.md"), ("memory", "project".to_string()));
        assert_eq!(classify_file_body("wiki/overview.md"), ("wiki", "overview.md".to_string()));
        assert_eq!(classify_file_body("context/architecture.md"), ("context", "architecture.md".to_string()));
        assert_eq!(classify_file_body("commands/deploy.md"), ("command", "deploy".to_string()));
        assert_eq!(classify_file_body("hooks/before-mcp.sh"), ("hook", "before-mcp.sh".to_string()));
        assert_eq!(classify_file_body("sessions/2026-10-16.md"), ("session", "2026-10-16".to_string()));
        assert_eq!(classify_file_body("random/file.txt"), ("other", "".to_string()));
    }

    #[test]
    fn test_provision_local_database_ensures_all_three_unique_indexes_present() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();

        let index_exists_and_unique = |conn: &Connection, table: &str, index_name: &str| -> bool {
            let pragma = format!("PRAGMA index_list('{}')", table);
            let Ok(mut stmt) = conn.prepare(&pragma) else {
                return false;
            };
            let rows: Vec<(String, i64)> = stmt
                .query_map([], |r| Ok((r.get(1)?, r.get(2)?)))
                .unwrap()
                .filter_map(|r| r.ok())
                .collect();
            rows.iter().any(|(name, is_unique)| name == index_name && *is_unique == 1)
        };

        assert!(
            index_exists_and_unique(&conn, "project_sessions", "idx_project_sessions_ws_file"),
            "idx_project_sessions_ws_file must exist on project_sessions and be UNIQUE after fresh provisioning"
        );
        assert!(
            index_exists_and_unique(&conn, "sessions", "idx_sessions_ws_file"),
            "idx_sessions_ws_file must exist on sessions and be UNIQUE after fresh provisioning"
        );
        assert!(
            index_exists_and_unique(&conn, "org_sessions", "idx_org_sessions_org_file"),
            "idx_org_sessions_org_file must exist on org_sessions and be UNIQUE after fresh provisioning"
        );
    }

    #[test]
    fn test_agent_usage_composite_pk_and_no_single_device_conflict() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();

        // 1. Verify PRAGMA table_info has pk > 0 for both id and device_id
        let mut id_pk = 0;
        let mut dev_pk = 0;
        let mut stmt = conn.prepare("PRAGMA table_info('agent_usage')").unwrap();
        let rows = stmt
            .query_map([], |r| Ok((r.get::<_, String>(1)?, r.get::<_, i64>(5)?)))
            .unwrap();
        for row in rows.flatten() {
            if row.0 == "id" {
                id_pk = row.1;
            } else if row.0 == "device_id" {
                dev_pk = row.1;
            }
        }
        assert!(id_pk > 0, "id must be part of primary key (pk > 0)");
        assert!(dev_pk > 0, "device_id must be part of composite primary key (pk > 0)");

        // 2. Verify old idx_agent_usage_proj_agent does NOT exist
        let mut idx_stmt = conn.prepare("PRAGMA index_list('agent_usage')").unwrap();
        let idx_names: Vec<String> = idx_stmt
            .query_map([], |r| r.get::<_, String>(1))
            .unwrap()
            .flatten()
            .collect();
        assert!(
            !idx_names.contains(&"idx_agent_usage_proj_agent".to_string()),
            "Old single-device index idx_agent_usage_proj_agent must be dropped"
        );
        assert!(
            idx_names.contains(&"idx_agent_usage_proj_agent_dev".to_string()),
            "Composite index idx_agent_usage_proj_agent_dev must be present"
        );

        // 3. Two devices inserting rows with same (project_id, agent_id) must succeed
        let res1 = conn.execute(
            "INSERT INTO agent_usage (id, project_id, agent_id, device_id) VALUES ('u1', 'proj_1', 'agent_coder', 'device_alpha')",
            [],
        );
        assert!(res1.is_ok(), "First device insert must succeed");

        let res2 = conn.execute(
            "INSERT INTO agent_usage (id, project_id, agent_id, device_id) VALUES ('u2', 'proj_1', 'agent_coder', 'device_beta')",
            [],
        );
        assert!(res2.is_ok(), "Second device insert with same project_id and agent_id must succeed");
    }

    #[test]
    fn test_chat_sessions_has_estimated_column_and_heal_sets_it() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();

        // 1. Verify estimated column exists
        let mut has_estimated = false;
        let mut stmt = conn.prepare("PRAGMA table_info('chat_sessions')").unwrap();
        let rows = stmt.query_map([], |r| r.get::<_, String>(1)).unwrap();
        for col in rows.flatten() {
            if col == "estimated" {
                has_estimated = true;
                break;
            }
        }
        assert!(has_estimated, "chat_sessions must have estimated column");

        // 2. Create a 0-token session with a message
        conn.execute(
            "INSERT INTO chat_sessions (id, project_id, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd) \
             VALUES ('sess_zero', 'proj_1', 0, 0, 0, 0)",
            [],
        ).unwrap();
        conn.execute(
            "INSERT INTO chat_messages (project_id, session_id, role, content) VALUES ('proj_1', 'sess_zero', 'user', 'Hello there')",
            [],
        ).unwrap();

        // Run heal
        heal_zero_token_chat_sessions_conn(&conn).unwrap();

        let (est, cost): (i64, f64) = conn.query_row(
            "SELECT estimated, cost_usd FROM chat_sessions WHERE id = 'sess_zero'",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        ).unwrap();
        assert_eq!(est, 1, "Healed session must have estimated = 1");
        assert!(cost > 0.0, "Healed session has calculated cost marked as estimated");
    }

    #[test]
    fn test_schema_user_version_gated() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();

        let v: u32 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
        assert_eq!(v, 1, "PRAGMA user_version must be 1 after provisioning");
    }

    #[test]
    fn test_env_vars_encrypted_in_sqlite_and_decrypted_on_read() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();
        let db = crate::db::Db(std::sync::Mutex::new(conn));

        crate::crypto::insert_scope_key("project", "proj_xyz", [0x77u8; 32]);

        // Insert env var
        let secret_val = "sk-ant-api-key-very-secret-12345";
        db.set_env_var("project", "proj_xyz", "ANTHROPIC_API_KEY", secret_val, true, Some("user_1")).unwrap();

        // 1. In SQLite, raw SELECT shows enc:v1: ciphertext
        let raw_sql_val: String = {
            let conn = db.0.lock().unwrap();
            conn.query_row(
                "SELECT value FROM env_vars WHERE scope = 'project' AND scope_id = 'proj_xyz' AND key = 'ANTHROPIC_API_KEY'",
                [],
                |r| r.get(0),
            ).unwrap()
        };
        assert!(raw_sql_val.starts_with(crate::crypto::ENV_VAR_PREFIX), "Raw SQLite value must start with enc:v1:");
        assert_ne!(raw_sql_val, secret_val, "Raw SQLite value must NOT be plaintext");

        // 2. Through get_env_vars, the value is decrypted
        let records = db.get_env_vars(Some("project"), Some("proj_xyz")).unwrap();
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].value, secret_val, "get_env_vars must decrypt the value");

        // 3. Through get_scoped_env_pairs, the value is decrypted
        let pairs = db.get_scoped_env_pairs("project", "proj_xyz");
        assert_eq!(pairs.len(), 1);
        assert_eq!(pairs[0].1, secret_val, "get_scoped_env_pairs must decrypt the value");
    }

    #[test]
    fn test_device_id_and_user_id_columns_in_all_synced_tables() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();

        let tables = [
            "tasks",
            "inbox",
            "project_memory",
            "org_memory",
            "memory",
            "project_wiki",
            "org_wiki",
            "wiki",
            "project_context",
            "org_context",
            "context",
            "sessions",
            "project_sessions",
            "org_sessions",
            "agents",
            "bot_approvals",
        ];

        for tbl in tables {
            let mut stmt = conn.prepare(&format!("PRAGMA table_info({})", tbl)).unwrap();
            let cols: Vec<String> = stmt.query_map([], |r| r.get::<_, String>(1)).unwrap().flatten().collect();
            assert!(cols.contains(&"device_id".to_string()), "Table '{}' missing device_id column!", tbl);
            assert!(cols.contains(&"user_id".to_string()), "Table '{}' missing user_id column!", tbl);
        }
    }

    #[test]
    fn test_api_tokens_hashed_at_rest_and_legacy_migrated() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();

        // Simulate legacy plaintext row in api_tokens
        conn.execute(
            "INSERT INTO api_tokens (name, token, description) VALUES ('legacy_key', 'sc_live_plaintext1234567890abcdef', 'legacy')",
            [],
        ).unwrap();

        // Re-running provision_local_database migrates legacy plaintext row to sha256:<hex>
        provision_local_database(&conn).unwrap();
        let (stored_legacy, masked_legacy): (String, String) = conn
            .query_row(
                "SELECT token, token_masked FROM api_tokens WHERE name = 'legacy_key'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        assert!(stored_legacy.starts_with("sha256:"), "Legacy token must be hashed at rest");
        assert!(!stored_legacy.contains("plaintext1234567890"), "Plaintext must not remain in DB");
        assert_eq!(masked_legacy, "sc_l...cdef");

        let db = crate::db::Db(std::sync::Mutex::new(conn));

        // New token created via create_api_token stores only SHA-256 hash in SQLite
        let created = db.create_api_token("ci_token", "CI runner").unwrap();
        assert!(created.token.starts_with("sc_live_"));

        let stored_new: String = {
            let c = db.0.lock().unwrap();
            c.query_row("SELECT token FROM api_tokens WHERE id = ?1", [created.id], |r| r.get(0)).unwrap()
        };
        assert!(stored_new.starts_with("sha256:"));
        assert_ne!(stored_new, created.token);

        // list_api_tokens returns masked, never hash or raw token
        let listed = db.list_api_tokens().unwrap();
        let rec = listed.iter().find(|r| r.id == created.id).unwrap();
        assert!(!rec.token_masked.starts_with("sha256:"));
        assert_ne!(rec.token_masked, created.token);

        // Constant-time verification accepts raw token and rejects wrong token
        assert!(db.verify_api_token(&created.token));
        assert!(db.verify_api_token("sc_live_plaintext1234567890abcdef"));
        assert!(!db.verify_api_token("sc_live_wrong_token"));
    }

    #[test]
    fn test_encrypt_legacy_env_vars_after_keyring_load_and_no_ciphertext_fallback() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();

        // Insert a plaintext row simulating a pre-login / pre-keyring DB state
        let scope = "org";
        let scope_id = "org_sec_test_1";
        conn.execute(
            "INSERT INTO env_vars (scope, scope_id, key, value, is_secret) VALUES (?1, ?2, 'SECRET_KEY', 'super-secret-value', 1)",
            rusqlite::params![scope, scope_id],
        ).unwrap();

        // Load a 32-byte key into RAM keyring (simulating AuthState / relay refresh)
        crate::crypto::insert_scope_key(scope, scope_id, [0x42u8; 32]);
        let encrypted_count = encrypt_legacy_env_vars(&conn);
        assert!(encrypted_count >= 1);

        let raw_val: String = conn
            .query_row(
                "SELECT value FROM env_vars WHERE scope = ?1 AND scope_id = ?2 AND key = 'SECRET_KEY'",
                rusqlite::params![scope, scope_id],
                |r| r.get(0),
            )
            .unwrap();
        assert!(raw_val.starts_with(crate::crypto::ENV_VAR_PREFIX));
        assert_ne!(raw_val, "super-secret-value");

        let db = crate::db::Db(std::sync::Mutex::new(conn));
        // Decrypt succeeds while key is in keyring
        let recs = db.get_env_vars(Some(scope), Some(scope_id)).unwrap();
        assert_eq!(recs[0].value, "super-secret-value");

        // Now tamper key in keyring and confirm get_env_vars errors and get_scoped_env_pairs skips (never returns ciphertext!)
        crate::crypto::insert_scope_key(scope, scope_id, [0x99u8; 32]);
        assert!(db.get_env_vars(Some(scope), Some(scope_id)).is_err(), "Decrypt failure must error");
        let pairs = db.get_scoped_env_pairs(scope, scope_id);
        assert!(pairs.is_empty(), "Decrypt failure must never return raw enc:v1: ciphertext");
    }

    #[test]
    fn test_companion_token_per_device_expiry_and_revocation() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();
        let db = crate::db::Db(std::sync::Mutex::new(conn));

        // 1. Issue per-device companion token with 30-day TTL
        let created = db
            .create_companion_token("iPhone 16 Pro", Some("dev_iphone_1"), 30)
            .unwrap();
        assert_eq!(created.device_name.as_deref(), Some("iPhone 16 Pro"));
        assert_eq!(created.device_id.as_deref(), Some("dev_iphone_1"));
        assert!(created.expires_at.is_some());
        assert!(db.verify_api_token(&created.token));

        // 2. Listing shows masked token + device metadata + expiry
        let listed = db.list_api_tokens().unwrap();
        let row = listed.iter().find(|r| r.id == created.id).unwrap();
        assert_eq!(row.device_name.as_deref(), Some("iPhone 16 Pro"));
        assert!(row.revoked_at.is_none());

        // 3. Expired token must be rejected
        {
            let c = db.0.lock().unwrap();
            c.execute(
                "UPDATE api_tokens SET expires_at = '2020-01-01T00:00:00Z' WHERE id = ?1",
                [created.id],
            )
            .unwrap();
        }
        assert!(!db.verify_api_token(&created.token), "Expired companion token must be rejected");

        // Restore valid future expiry, then revoke
        {
            let c = db.0.lock().unwrap();
            c.execute(
                "UPDATE api_tokens SET expires_at = '2099-01-01T00:00:00Z' WHERE id = ?1",
                [created.id],
            )
            .unwrap();
        }
        assert!(db.verify_api_token(&created.token));

        db.revoke_api_token(created.id).unwrap();
        assert!(!db.verify_api_token(&created.token), "Revoked companion token must be rejected immediately");
    }

    #[test]
    fn test_wipe_all_local_data_preserves_sync_outbox() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();
        let db = crate::db::Db(std::sync::Mutex::new(conn));

        {
            let c = db.0.lock().unwrap();
            // Simulate enabled sync state + a user workspace row
            c.execute(
                "INSERT INTO sync_state (target_id, device_id, enabled, paused) VALUES ('userdb', 'dev_1', 1, 0)",
                [],
            )
            .unwrap();
            crate::device_sync::install_triggers(&c, "userdb").unwrap();
            c.execute(
                "INSERT INTO workspaces (name, path, project_id) VALUES ('ws-wipe', '/tmp/ws-wipe', 'proj_w1')",
                [],
            )
            .unwrap();
            // Even clear existing outbox rows before wipe so we strictly verify wipe creates ZERO outbox tombstones
            c.execute("DELETE FROM sync_outbox", []).unwrap();
        }

        db.wipe_all_local_data().unwrap();

        let c = db.0.lock().unwrap();
        let ws_count: i64 = c.query_row("SELECT count(*) FROM workspaces", [], |r| r.get(0)).unwrap();
        let outbox_count: i64 = c.query_row("SELECT count(*) FROM sync_outbox", [], |r| r.get(0)).unwrap();
        assert_eq!(ws_count, 0, "Local workspaces must be wiped");
        assert_eq!(outbox_count, 0, "Local wipe must NOT queue deletes to sync_outbox (UserDB stays untouched)");
    }
}



