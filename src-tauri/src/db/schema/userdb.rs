//! User Database (`userdb`) Schema Definitions & Provisioning
//!
//! The sync engine owns the user's Turso replica database schema.
//! Replica tables keep the EXACT SAME names as the local tables (no `mirror_` prefix).
//! Chat, session tables, vectors, and local credentials never sync (Mode L), and no `users` table exists.
//! Bookkeeping tables (`sync_meta`, `sync_devices`, `sync_changes`) track replication state.

use rusqlite::Connection;

/// Provisions and initializes all canonical replica tables on the user's Turso database.
#[allow(dead_code)]
pub fn provision_user_database(conn: &Connection) -> Result<(), String> {
    let local = Connection::open_in_memory().map_err(|e| e.to_string())?;
    crate::db::schema::localdb::provision_local_database(&local)?;
    crate::device_sync::provision_replica(conn, &local)
}

/// Returns the canonical list of table names expected in the user's Turso database:
/// 3 sync bookkeeping tables + all non-L replicated tables from the sync manifest.
pub fn get_canonical_user_table_names() -> Vec<&'static str> {
    let mut names = vec!["sync_meta", "sync_devices", "sync_changes"];
    for entry in crate::sync_manifest::get_sync_manifest() {
        if !entry.mode.is_local_only() {
            names.push(entry.table_name);
        }
    }
    names
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;

    #[test]
    fn test_provision_user_database() {
        let conn = Connection::open_in_memory().unwrap();
        assert!(provision_user_database(&conn).is_ok());

        let tables = get_canonical_user_table_names();
        for table in &tables {
            let exists: bool = conn
                .query_row(
                    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [table],
                    |_| Ok(true),
                )
                .unwrap_or(false);
            assert!(exists, "Canonical user table '{}' is missing from user database!", table);
        }

        // Verify that chat, sessions, users, and other Mode L tables do NOT exist in user's Turso
        for excluded in &[
            "users",
            "chat_messages",
            "chat_threads",
            "chat_sessions",
            "session_history",
            "memory_vectors",
            "userdb",
            "usage_events",
        ] {
            let exists: bool = conn
                .query_row(
                    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [excluded],
                    |_| Ok(true),
                )
                .unwrap_or(false);
            assert!(!exists, "Mode L / non-existent table '{}' must NOT exist in UserDB!", excluded);
        }

        // Check sync metadata columns on a sample replicated table (e.g. workspaces)
        let mut prj_cols = conn.prepare("PRAGMA table_info(workspaces)").unwrap();
        let prj_col_names: Vec<String> = prj_cols
            .query_map([], |r| r.get(1))
            .unwrap()
            .filter_map(|r| r.ok())
            .collect();
        assert!(prj_col_names.contains(&"_sid".to_string()));
        assert!(prj_col_names.contains(&"_hlc".to_string()));
        assert!(prj_col_names.contains(&"_device".to_string()));
        assert!(prj_col_names.contains(&"_deleted".to_string()));
        assert!(prj_col_names.contains(&"organization_id_sid".to_string()));
    }
}
