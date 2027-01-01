//! SYNC S1 Step 3: Table Manifest for Database Synchronization
//!
//! Maps all 60 canonical local SQLite tables to their replication modes (M, A, D, K, P, C, L),
//! primary key columns, foreign key translation columns, secret columns (AES-256-GCM v1),
//! and content columns (per SYNC.md §6 and §8).
//!
//! Triggers and replica DDL generation in later steps consume this manifest directly.
//! Mode L tables get NO triggers and NEVER reach the outbox or replica.
//!
//! # Turso Database Target Mapping:
//! 1. Centraldb (Global platform / multi-tenant catalog & billing):
//!    - Platform & catalog: `users`, `user_accounts`, `catalogs`, `plugin_directory` (Modes P & C).
//!    - Aggregate rollups: `project_usage`, `org_usage`, `account_usage`, `user_usage` (Mode D).
//! 2. Userdb (Private per-user replica for multi-device sync):
//!    - User personal data: `workspaces`, `jobs`, `agents`, `inbox`, `devices`, `api_tokens` (Modes M & K).
//!    - Encrypted environment variables: `env_vars` (Mode M - scoped ciphertext).
//!    - Managed-root file replicas: `file_bodies` (Mode M - project file bodies).
//!    - Personal session logs: `session_logs`, `sessions` (Mode A).
//! 3. Scope / Project / Org DBs (Team-shared workspaces):
//!    - Scoped project assets: `project_sessions`, `project_inbox`, `project_skills`, `project_rules`, `project_mcp`.
//!    - Scoped org assets: `org_sessions`, `org_skills`, `org_rules`, `org_connectors`.
//! 4. Local-only (Never replicated to any cloud DB):
//!    - Mode L: `chat_messages`, `chat_threads`, `chat_sessions`, `session_history`,
//!      `memory_vectors`, `userdb`, `usage_events`, `model_pricing_cache`.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SyncMode {
    /// M: merge (last-writer-wins per row)
    M,
    /// A: append-union
    A,
    /// D: derived (recomputed)
    D,
    /// K: device-keyed
    K,
    /// P: platform-owned
    P,
    /// C: catalog
    C,
    /// L: local only
    L,
}

impl SyncMode {
    pub fn is_local_only(&self) -> bool {
        matches!(self, SyncMode::L)
    }

    pub fn replicates(&self) -> bool {
        !self.is_local_only()
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SyncManifestEntry {
    /// Local SQLite table name
    pub table_name: &'static str,
    /// Synchronization mode
    pub mode: SyncMode,
    /// Local primary key column(s)
    pub key_columns: &'static [&'static str],
    /// Foreign key columns requiring integer -> sync_id translation
    pub translated_fk_columns: &'static [&'static str],
    /// Secret columns: always encrypted (AES-256-GCM v1)
    pub secret_columns: &'static [&'static str],
    /// Content columns: encrypted by default (can be toggled plain in user's own database)
    pub content_columns: &'static [&'static str],
}

pub static SYNC_MANIFEST: &[SyncManifestEntry] = &[
    // ── Workspaces & Worktrees (Configuration & Index) ────────────────────────
    SyncManifestEntry {
        table_name: "workspaces",
        mode: SyncMode::M,
        key_columns: &["id"],
        translated_fk_columns: &["organization_id"],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "worktrees",
        mode: SyncMode::M,
        key_columns: &["id"],
        translated_fk_columns: &["workspace_id"],
        secret_columns: &[],
        content_columns: &[],
    },

    // ── Organizations (Platform-owned) ────────────────────────────────────────
    SyncManifestEntry {
        table_name: "organizations",
        mode: SyncMode::P,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },

    // ── Jobs & Tasks (Configuration & Index) ──────────────────────────────────
    SyncManifestEntry {
        table_name: "jobs",
        mode: SyncMode::M,
        key_columns: &["id"],
        translated_fk_columns: &["workspace_id"],
        secret_columns: &["trigger_config"],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "tasks",
        mode: SyncMode::M,
        key_columns: &["id"],
        translated_fk_columns: &["workspace_id"],
        secret_columns: &[],
        content_columns: &[],
    },

    // ── Session History (Local only - stays on device that ran it) ───────────
    SyncManifestEntry {
        table_name: "session_history",
        mode: SyncMode::L,
        key_columns: &["id"],
        translated_fk_columns: &["workspace_id", "job_id"],
        secret_columns: &[],
        content_columns: &[],
    },

    // ── Cloud Identity & Devices ─────────────────────────────────────────────
    SyncManifestEntry {
        table_name: "cloud_identity",
        mode: SyncMode::K,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &["payload"],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "devices",
        mode: SyncMode::M,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },

    // ── Inbox ─────────────────────────────────────────────────────────────────
    SyncManifestEntry {
        table_name: "inbox",
        mode: SyncMode::M,
        key_columns: &["id"],
        translated_fk_columns: &["workspace_id", "job_id"],
        secret_columns: &[],
        content_columns: &["output"],
    },

    // ── Chat (Local only - never syncs) ───────────────────────────────────────
    SyncManifestEntry {
        table_name: "chat_messages",
        mode: SyncMode::L,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "chat_threads",
        mode: SyncMode::L,
        key_columns: &["project_id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "chat_sessions",
        mode: SyncMode::L,
        key_columns: &["id"],
        translated_fk_columns: &["workspace_id", "job_id"],
        secret_columns: &[],
        content_columns: &[],
    },

    // ── Agents & Project Agents ───────────────────────────────────────────────
    SyncManifestEntry {
        table_name: "agents",
        mode: SyncMode::M,
        key_columns: &["workspace_id", "name"],
        translated_fk_columns: &["workspace_id"],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "project_agents",
        mode: SyncMode::P,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },

    // ── Sessions Metadata (.md file metadata, Mode M) ───────────────────────
    SyncManifestEntry {
        table_name: "project_sessions",
        mode: SyncMode::M,
        key_columns: &["workspace_id", "file_name"],
        translated_fk_columns: &["workspace_id"],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "org_sessions",
        mode: SyncMode::M,
        key_columns: &["org_id", "file_name"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "sessions",
        mode: SyncMode::M,
        key_columns: &["workspace_id", "file_name"],
        translated_fk_columns: &["workspace_id"],
        secret_columns: &[],
        content_columns: &[],
    },

    // ── Skills ────────────────────────────────────────────────────────────────
    SyncManifestEntry {
        table_name: "project_skills",
        mode: SyncMode::M,
        key_columns: &["workspace_id", "name"],
        translated_fk_columns: &["workspace_id"],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "org_skills",
        mode: SyncMode::M,
        key_columns: &["org_id", "skill_name"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "skills",
        mode: SyncMode::M,
        key_columns: &["user_id", "name"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "skill_catalog",
        mode: SyncMode::C,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },

    // ── Memory (Project, Org, Account) & Vectors ─────────────────────────────
    SyncManifestEntry {
        table_name: "project_memory",
        mode: SyncMode::M,
        key_columns: &["workspace_id", "category", "slug"],
        translated_fk_columns: &["workspace_id"],
        secret_columns: &[],
        content_columns: &["summary"],
    },
    SyncManifestEntry {
        table_name: "org_memory",
        mode: SyncMode::M,
        key_columns: &["org_id", "slug"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &["body"],
    },
    SyncManifestEntry {
        table_name: "memory",
        mode: SyncMode::M,
        key_columns: &["user_id", "category", "slug"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &["summary"],
    },
    SyncManifestEntry {
        table_name: "memory_vectors",
        mode: SyncMode::L,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },

    // ── Wiki ──────────────────────────────────────────────────────────────────
    SyncManifestEntry {
        table_name: "project_wiki",
        mode: SyncMode::M,
        key_columns: &["workspace_id", "slug"],
        translated_fk_columns: &["workspace_id"],
        secret_columns: &[],
        content_columns: &["summary"],
    },
    SyncManifestEntry {
        table_name: "org_wiki",
        mode: SyncMode::M,
        key_columns: &["org_id", "slug"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &["body"],
    },
    SyncManifestEntry {
        table_name: "wiki",
        mode: SyncMode::M,
        key_columns: &["user_id", "slug"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &["summary"],
    },

    // ── Context ───────────────────────────────────────────────────────────────
    SyncManifestEntry {
        table_name: "project_context",
        mode: SyncMode::M,
        key_columns: &["workspace_id", "slug"],
        translated_fk_columns: &["workspace_id"],
        secret_columns: &[],
        content_columns: &["summary"],
    },
    SyncManifestEntry {
        table_name: "org_context",
        mode: SyncMode::M,
        key_columns: &["org_id", "slug"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &["content"],
    },
    SyncManifestEntry {
        table_name: "context",
        mode: SyncMode::M,
        key_columns: &["user_id", "slug"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &["summary"],
    },

    // ── Usage Events (Local Only) & Aggregation Rollups (Mode K) ──────────────
    SyncManifestEntry {
        table_name: "usage_events",
        mode: SyncMode::L,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "project_usage",
        mode: SyncMode::K,
        key_columns: &["id", "device_id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "org_usage",
        mode: SyncMode::K,
        key_columns: &["id", "device_id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "account_usage",
        mode: SyncMode::K,
        key_columns: &["id", "device_id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "user_usage",
        mode: SyncMode::K,
        key_columns: &["id", "device_id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "agent_usage",
        mode: SyncMode::K,
        key_columns: &["id", "device_id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "model_pricing_cache",
        mode: SyncMode::L, // cache — local only, no point syncing across devices
        key_columns: &["model_id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },

    // ── Plugins & Catalogs ────────────────────────────────────────────────────
    SyncManifestEntry {
        table_name: "installed_plugins",
        mode: SyncMode::M,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "plugins",
        mode: SyncMode::C,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "rules_catalog",
        mode: SyncMode::C,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "mcp_catalog",
        mode: SyncMode::C,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "commands_catalog",
        mode: SyncMode::C,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "hooks_catalog",
        mode: SyncMode::C,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "connector_catalog",
        mode: SyncMode::C,
        key_columns: &["id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },

    // ── LLM Keys & Credentials (Platform-owned) ──────────────────────────────
    SyncManifestEntry {
        table_name: "project_llm_keys",
        mode: SyncMode::P,
        key_columns: &["project_id", "provider"],
        translated_fk_columns: &[],
        secret_columns: &["credentials_encrypted", "extra_env"],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "org_llm_keys",
        mode: SyncMode::P,
        key_columns: &["org_id", "provider"],
        translated_fk_columns: &[],
        secret_columns: &["credentials_encrypted", "extra_env"],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "account_llm_keys",
        mode: SyncMode::P,
        key_columns: &["user_id", "provider"],
        translated_fk_columns: &[],
        secret_columns: &["credentials_encrypted", "extra_env"],
        content_columns: &[],
    },

    // ── CLI Configurations (Secret extra_env) ─────────────────────────────────
    SyncManifestEntry {
        table_name: "account_cli",
        mode: SyncMode::M,
        key_columns: &["user_id", "cli"],
        translated_fk_columns: &[],
        secret_columns: &["extra_env"],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "org_cli",
        mode: SyncMode::M,
        key_columns: &["org_id", "cli"],
        translated_fk_columns: &[],
        secret_columns: &["extra_env"],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "project_cli",
        mode: SyncMode::M,
        key_columns: &["project_id", "cli"],
        translated_fk_columns: &[],
        secret_columns: &["extra_env"],
        content_columns: &[],
    },

    // ── Connectors & Platform Cache ───────────────────────────────────────────
    SyncManifestEntry {
        table_name: "project_connectors",
        mode: SyncMode::P,
        key_columns: &["project_id", "service"],
        translated_fk_columns: &[],
        secret_columns: &["credentials_encrypted"],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "org_connectors",
        mode: SyncMode::P,
        key_columns: &["org_id", "service"],
        translated_fk_columns: &[],
        secret_columns: &["credentials_encrypted"],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "account_connectors",
        mode: SyncMode::P,
        key_columns: &["user_id", "service"],
        translated_fk_columns: &[],
        secret_columns: &["credentials_encrypted"],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "project_org_cache",
        mode: SyncMode::P,
        key_columns: &["project_id"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &[],
    },

    // ── UserDB (Local only) ───────────────────────────────────────────────────
    SyncManifestEntry {
        table_name: "userdb",
        mode: SyncMode::L,
        key_columns: &["user_id"],
        translated_fk_columns: &[],
        secret_columns: &["token_encrypted"],
        content_columns: &[],
    },

    // ── Environment Variables & API Tokens ────────────────────────────────────
    SyncManifestEntry {
        table_name: "env_vars",
        mode: SyncMode::M,
        key_columns: &["scope", "scope_id", "key"],
        translated_fk_columns: &[],
        secret_columns: &["value"],
        content_columns: &[],
    },
    SyncManifestEntry {
        table_name: "api_tokens",
        mode: SyncMode::K,
        key_columns: &["name"],
        translated_fk_columns: &[],
        secret_columns: &["token"],
        content_columns: &[],
    },

    // ── Approvals & File Bodies ───────────────────────────────────────────────
    SyncManifestEntry {
        table_name: "bot_approvals",
        mode: SyncMode::M, // Treated as K while pending
        key_columns: &["id"],
        translated_fk_columns: &["workspace_id", "job_id"],
        secret_columns: &["payload"],
        content_columns: &["tool_args"],
    },
    SyncManifestEntry {
        table_name: "file_bodies",
        mode: SyncMode::M,
        key_columns: &["scope", "scope_id", "rel_path", "chunk"],
        translated_fk_columns: &[],
        secret_columns: &[],
        content_columns: &["body"],
    },
];

/// Returns the static table manifest covering all 60 local tables.
pub fn get_sync_manifest() -> &'static [SyncManifestEntry] {
    SYNC_MANIFEST
}

/// Retrieve manifest configuration for a specific table.
pub fn get_manifest_entry(table: &str) -> Option<&'static SyncManifestEntry> {
    SYNC_MANIFEST.iter().find(|e| e.table_name == table)
}

/// Check if a table is marked mode L (local only).
pub fn is_local_only(table: &str) -> bool {
    get_manifest_entry(table)
        .map(|e| e.mode.is_local_only())
        .unwrap_or(false)
}

/// Check if a column on a given table is a secret column.
pub fn is_secret_column(table: &str, col: &str) -> bool {
    get_manifest_entry(table)
        .map(|e| e.secret_columns.contains(&col))
        .unwrap_or(false)
}

/// Check if a column on a given table is a content column.
pub fn is_content_column(table: &str, col: &str) -> bool {
    get_manifest_entry(table)
        .map(|e| e.content_columns.contains(&col))
        .unwrap_or(false)
}

/// Check if a column on a given table is a foreign key requiring translation.
pub fn is_translated_fk(table: &str, col: &str) -> bool {
    get_manifest_entry(table)
        .map(|e| e.translated_fk_columns.contains(&col))
        .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;
    use std::collections::BTreeSet;

    #[test]
    fn test_manifest_coverage_matches_live_schema() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();

        // 1. Query all tables in sqlite_master excluding internal and sync_* tables
        let mut stmt = conn
            .prepare(
                "SELECT name FROM sqlite_master \
                 WHERE type = 'table' \
                   AND name NOT LIKE 'sync_%' \
                   AND name NOT LIKE '_sync_%' \
                   AND name NOT LIKE 'sqlite_%' \
                   AND name != 'settings' \
                   AND name != 'users' \
                   AND name != 'org_members' \
                   AND name != 'project_members' \
                   AND name != 'cloud_sync_log' \
                   AND name != 'device_sessions' \
                 ORDER BY name",
            )
            .unwrap();

        let live_tables: BTreeSet<String> = stmt
            .query_map([], |row| row.get::<_, String>(0))
            .unwrap()
            .flatten()
            .collect();

        // 2. Collect all tables from the manifest
        let manifest_tables: BTreeSet<String> =
            SYNC_MANIFEST.iter().map(|e| e.table_name.to_string()).collect();

        // 3. Assert exact 1:1 match
        let missing_from_manifest: Vec<_> =
            live_tables.difference(&manifest_tables).cloned().collect();
        let extra_in_manifest: Vec<_> =
            manifest_tables.difference(&live_tables).cloned().collect();

        assert!(
            missing_from_manifest.is_empty(),
            "Live tables missing from sync manifest: {:?}",
            missing_from_manifest
        );
        assert!(
            extra_in_manifest.is_empty(),
            "Manifest lists tables that do not exist in live database: {:?}",
            extra_in_manifest
        );

        assert_eq!(
            manifest_tables.len(),
            60,
            "Manifest must contain exactly 60 canonical tables"
        );
    }

    #[test]
    fn test_manifest_columns_and_keys_validity() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();

        for entry in SYNC_MANIFEST {
            // Table must exist
            let mut pragma_stmt = conn
                .prepare(&format!("PRAGMA table_info(\"{}\")", entry.table_name))
                .unwrap();
            let column_names: Vec<String> = pragma_stmt
                .query_map([], |r| r.get::<_, String>(1))
                .unwrap()
                .flatten()
                .collect();

            assert!(
                !column_names.is_empty(),
                "Table {} has no columns",
                entry.table_name
            );

            // Key columns must exist in table
            for key_col in entry.key_columns {
                assert!(
                    column_names.contains(&key_col.to_string()),
                    "Table {} key column '{}' not found in table columns: {:?}",
                    entry.table_name,
                    key_col,
                    column_names
                );
            }

            // Translated FK columns must exist in table
            for fk_col in entry.translated_fk_columns {
                assert!(
                    column_names.contains(&fk_col.to_string()),
                    "Table {} translated FK column '{}' not found in table columns: {:?}",
                    entry.table_name,
                    fk_col,
                    column_names
                );
            }

            // Secret columns must exist in table
            for sec_col in entry.secret_columns {
                assert!(
                    column_names.contains(&sec_col.to_string()),
                    "Table {} secret column '{}' not found in table columns: {:?}",
                    entry.table_name,
                    sec_col,
                    column_names
                );
            }

            // Content columns must exist in table
            for cont_col in entry.content_columns {
                assert!(
                    column_names.contains(&cont_col.to_string()),
                    "Table {} content column '{}' not found in table columns: {:?}",
                    entry.table_name,
                    cont_col,
                    column_names
                );
            }
        }
    }

    #[test]
    fn test_golden_sync_manifest_modes() {
        let expected_modes: [(&str, SyncMode); 60] = [
            ("workspaces", SyncMode::M),
            ("worktrees", SyncMode::M),
            ("organizations", SyncMode::P),
            ("jobs", SyncMode::M),
            ("tasks", SyncMode::M),
            ("session_history", SyncMode::L),
            ("cloud_identity", SyncMode::K),
            ("devices", SyncMode::M),
            ("inbox", SyncMode::M),
            ("chat_messages", SyncMode::L),
            ("chat_threads", SyncMode::L),
            ("chat_sessions", SyncMode::L),
            ("agents", SyncMode::M),
            ("project_agents", SyncMode::P),
            ("project_sessions", SyncMode::M),
            ("org_sessions", SyncMode::M),
            ("sessions", SyncMode::M),
            ("project_skills", SyncMode::M),
            ("org_skills", SyncMode::M),
            ("skills", SyncMode::M),
            ("skill_catalog", SyncMode::C),
            ("project_memory", SyncMode::M),
            ("org_memory", SyncMode::M),
            ("memory", SyncMode::M),
            ("memory_vectors", SyncMode::L),
            ("project_wiki", SyncMode::M),
            ("org_wiki", SyncMode::M),
            ("wiki", SyncMode::M),
            ("project_context", SyncMode::M),
            ("org_context", SyncMode::M),
            ("context", SyncMode::M),
            ("usage_events", SyncMode::L),
            ("project_usage", SyncMode::K),
            ("org_usage", SyncMode::K),
            ("account_usage", SyncMode::K),
            ("user_usage", SyncMode::K),
            ("agent_usage", SyncMode::K),
            ("model_pricing_cache", SyncMode::L),
            ("installed_plugins", SyncMode::M),
            ("plugins", SyncMode::C),
            ("rules_catalog", SyncMode::C),
            ("mcp_catalog", SyncMode::C),
            ("commands_catalog", SyncMode::C),
            ("hooks_catalog", SyncMode::C),
            ("connector_catalog", SyncMode::C),
            ("project_llm_keys", SyncMode::P),
            ("org_llm_keys", SyncMode::P),
            ("account_llm_keys", SyncMode::P),
            ("account_cli", SyncMode::M),
            ("org_cli", SyncMode::M),
            ("project_cli", SyncMode::M),
            ("project_connectors", SyncMode::P),
            ("org_connectors", SyncMode::P),
            ("account_connectors", SyncMode::P),
            ("project_org_cache", SyncMode::P),
            ("userdb", SyncMode::L),
            ("env_vars", SyncMode::M),
            ("api_tokens", SyncMode::K),
            ("bot_approvals", SyncMode::M),
            ("file_bodies", SyncMode::M),
        ];

        assert_eq!(SYNC_MANIFEST.len(), 60);
        for (tbl, expected_mode) in expected_modes {
            let entry = get_manifest_entry(tbl)
                .unwrap_or_else(|| panic!("Table '{}' missing from manifest", tbl));
            assert_eq!(
                entry.mode, expected_mode,
                "Table '{}' has mode {:?}, expected {:?}",
                tbl, entry.mode, expected_mode
            );
        }

        // Golden mode counts per Item 3: 26 M, 0 A, 0 D, 7 K, 9 P, 8 C, 10 L = 60
        let mut m_count = 0;
        let mut a_count = 0;
        let mut d_count = 0;
        let mut k_count = 0;
        let mut p_count = 0;
        let mut c_count = 0;
        let mut l_count = 0;
        for entry in SYNC_MANIFEST {
            match entry.mode {
                SyncMode::M => m_count += 1,
                SyncMode::A => a_count += 1,
                SyncMode::D => d_count += 1,
                SyncMode::K => k_count += 1,
                SyncMode::P => p_count += 1,
                SyncMode::C => c_count += 1,
                SyncMode::L => l_count += 1,
            }
        }
        assert_eq!(m_count, 29, "Mode M count must be 29 (including project_sessions, org_sessions, sessions)");
        assert_eq!(a_count, 0, "Mode A count must be 0");
        assert_eq!(d_count, 0, "Mode D count must be 0");
        assert_eq!(k_count, 7, "Mode K count must be 7");
        assert_eq!(p_count, 9, "Mode P count must be 9");
        assert_eq!(c_count, 7, "Mode C count must be 7 (model_pricing_cache moved to L)");
        assert_eq!(l_count, 8, "Mode L count must be 8 (chat_threads, chat_sessions, chat_messages, session_history, memory_vectors, userdb, usage_events, model_pricing_cache)");
        assert_eq!(m_count + a_count + d_count + k_count + p_count + c_count + l_count, 60);
    }

    #[test]
    fn test_settings_outside_manifest_no_triggers_and_never_mirrored() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();

        // Item 5: settings is outside the 60-table manifest
        assert!(get_manifest_entry("settings").is_none(), "settings must not be in SYNC_MANIFEST");
        assert_eq!(SYNC_MANIFEST.len(), 60);

        // Install all sync triggers
        crate::device_sync::install_triggers(&conn, "target-settings-test").unwrap();

        // Verify settings has no sync triggers
        let mut trg_stmt = conn
            .prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'settings'")
            .unwrap();
        let triggers: Vec<String> = trg_stmt
            .query_map([], |r| r.get(0))
            .unwrap()
            .flatten()
            .collect();
        assert!(triggers.is_empty(), "settings table must have zero triggers, found: {:?}", triggers);

        // Verify settings is never mirrored in replica DDL
        let replica_ddl = crate::device_sync::generate_replica_ddl(&conn).unwrap();
        for stmt in &replica_ddl {
            assert!(
                !stmt.contains("\"settings\"") && !stmt.contains("CREATE TABLE settings"),
                "Replica DDL must never mirror settings table: {stmt}"
            );
        }
    }

    #[test]
    fn test_golden_secret_and_content_columns() {
        let expected_secrets: &[(&str, &[&str])] = &[
            ("cloud_identity", &["payload"]),
            ("jobs", &["trigger_config"]),
            ("project_llm_keys", &["credentials_encrypted", "extra_env"]),
            ("org_llm_keys", &["credentials_encrypted", "extra_env"]),
            ("account_llm_keys", &["credentials_encrypted", "extra_env"]),
            ("account_cli", &["extra_env"]),
            ("org_cli", &["extra_env"]),
            ("project_cli", &["extra_env"]),
            ("project_connectors", &["credentials_encrypted"]),
            ("org_connectors", &["credentials_encrypted"]),
            ("account_connectors", &["credentials_encrypted"]),
            ("userdb", &["token_encrypted"]),
            ("env_vars", &["value"]),
            ("api_tokens", &["token"]),
            ("bot_approvals", &["payload"]),
        ];

        let expected_contents: &[(&str, &[&str])] = &[
            ("inbox", &["output"]),
            ("project_memory", &["summary"]),
            ("org_memory", &["body"]),
            ("memory", &["summary"]),
            ("project_wiki", &["summary"]),
            ("org_wiki", &["body"]),
            ("wiki", &["summary"]),
            ("project_context", &["summary"]),
            ("org_context", &["content"]),
            ("context", &["summary"]),
            ("bot_approvals", &["tool_args"]),
            ("file_bodies", &["body"]),
        ];

        for &(tbl, expected_cols) in expected_secrets {
            let entry = get_manifest_entry(tbl).expect("table must exist in manifest");
            assert_eq!(
                entry.secret_columns, expected_cols,
                "Secret columns mismatch for table {}",
                tbl
            );
        }

        for &(tbl, expected_cols) in expected_contents {
            let entry = get_manifest_entry(tbl).expect("table must exist in manifest");
            assert_eq!(
                entry.content_columns, expected_cols,
                "Content columns mismatch for table {}",
                tbl
            );
        }

        // Verify that tables not in expected_secrets have empty secret_columns
        for entry in SYNC_MANIFEST {
            let in_expected_sec = expected_secrets.iter().any(|&(t, _)| t == entry.table_name);
            if !in_expected_sec {
                assert!(
                    entry.secret_columns.is_empty(),
                    "Table {} should have no secret columns, found {:?}",
                    entry.table_name,
                    entry.secret_columns
                );
            }

            let in_expected_cont = expected_contents.iter().any(|&(t, _)| t == entry.table_name);
            if !in_expected_cont {
                assert!(
                    entry.content_columns.is_empty(),
                    "Table {} should have no content columns, found {:?}",
                    entry.table_name,
                    entry.content_columns
                );
            }
        }
    }

    #[test]
    fn test_local_only_tables_flagged_correctly() {
        let expected_local = [
            "chat_messages",
            "chat_threads",
            "chat_sessions",
            "session_history",
            "memory_vectors",
            "userdb",
            "usage_events",
        ];

        for table in &expected_local {
            assert!(
                is_local_only(table),
                "Table '{}' must be flagged as local only (mode L)",
                table
            );
        }

        // Non-local tables must not be flagged as local only
        assert!(!is_local_only("workspaces"));
        assert!(!is_local_only("agents"));
        assert!(!is_local_only("project_sessions"));
        assert!(!is_local_only("org_sessions"));
        assert!(!is_local_only("sessions"));
        assert!(!is_local_only("file_bodies"));
        assert!(!is_local_only("inbox"));
    }

    #[test]
    fn test_manifest_mode_counts_and_print_summary() {
        use std::collections::HashMap;
        let mut counts: HashMap<SyncMode, usize> = HashMap::new();
        for entry in SYNC_MANIFEST {
            *counts.entry(entry.mode).or_insert(0) += 1;
        }
        println!("MANIFEST_MODE_COUNTS: {:?}", counts);
        for entry in SYNC_MANIFEST {
            println!("| {} | {:?} | {:?} |", entry.table_name, entry.mode, entry.key_columns);
        }
        assert_eq!(SYNC_MANIFEST.len(), 60);
    }

    #[test]
    fn test_cross_scope_env_vars_isolation() {
        use crate::crypto::{encrypt_env_var, decrypt_env_var, insert_scope_key};

        insert_scope_key("project", "proj_alpha", [0xA1u8; 32]);
        insert_scope_key("project", "proj_beta", [0xB2u8; 32]);
        insert_scope_key("org", "org_1", [0xC3u8; 32]);
        insert_scope_key("account", "local", [0xD4u8; 32]);

        // 1. Project A writes a secret
        let cipher_a = encrypt_env_var("super_secret_for_project_a", "project", "proj_alpha", "SECRET_KEY").unwrap();

        // 2. Project A can decrypt with correct scope and scope_id
        let plain_a = decrypt_env_var(&cipher_a, "project", "proj_alpha", "SECRET_KEY").unwrap();
        assert_eq!(plain_a, "super_secret_for_project_a");

        // 3. Project B attempts to decrypt with their own scope_id -> FAILS (AEAD tag mismatch)
        let leak_attempt = decrypt_env_var(&cipher_a, "project", "proj_beta", "SECRET_KEY");
        assert!(leak_attempt.is_err(), "Project B must not be able to decrypt Project A ciphertext");

        // 4. An Org member attempts to decrypt it under Org scope -> FAILS
        let org_leak = decrypt_env_var(&cipher_a, "org", "org_1", "SECRET_KEY");
        assert!(org_leak.is_err(), "Org scope must not be able to decrypt Project A ciphertext");

        // 5. Account scope attempts to decrypt it under Account scope -> FAILS
        let account_leak = decrypt_env_var(&cipher_a, "account", "local", "SECRET_KEY");
        assert!(account_leak.is_err(), "Account scope must not be able to decrypt Project A ciphertext");
    }
}
