//! Usage Database (`usagedb`) Schema Definitions & Provisioning
//!
//! Dedicated database schema for usage telemetry (`console-superconsole`).
//! Contains only aggregate usage tables (`project_usage`, `org_usage`, `account_usage`, `user_usage`).
//! Never contains auth, user identities, API keys, or connectors.

use rusqlite::Connection;

/// Canonical usage telemetry table DDL definitions for the dedicated UsageDB.
pub const USAGE_TABLES_DDL: &[(&str, &str)] = &[
    (
        "project_usage",
        r#"CREATE TABLE IF NOT EXISTS project_usage (
            id                          TEXT NOT NULL,
            device_id                   TEXT NOT NULL DEFAULT '',
            tokens_prompt_lifetime      INTEGER NOT NULL DEFAULT 0,
            tokens_prompt_cached_lifetime INTEGER NOT NULL DEFAULT 0,
            tokens_completion_lifetime  INTEGER NOT NULL DEFAULT 0,
            tokens_reasoning_lifetime   INTEGER NOT NULL DEFAULT 0,
            cost_lifetime_usd           REAL NOT NULL DEFAULT 0,
            sessions_lifetime           INTEGER NOT NULL DEFAULT 0,
            cache_hits_lifetime         INTEGER NOT NULL DEFAULT 0,
            analytics_lifetime          TEXT NOT NULL DEFAULT '{}',
            usage_24h                   TEXT NOT NULL DEFAULT '[]',
            usage_7d                    TEXT NOT NULL DEFAULT '[]',
            usage_30d                   TEXT NOT NULL DEFAULT '[]',
            usage_12m                   TEXT NOT NULL DEFAULT '[]',
            by_model                    TEXT NOT NULL DEFAULT '{}',
            by_provider                 TEXT NOT NULL DEFAULT '{}',
            by_cli                      TEXT NOT NULL DEFAULT '{}',
            by_member                   TEXT NOT NULL DEFAULT '{}',
            by_project                  TEXT NOT NULL DEFAULT '{}',
            by_org                      TEXT NOT NULL DEFAULT '{}',
            heatmap_365d                TEXT NOT NULL DEFAULT '{}',
            last_synced_at              TEXT,
            updated_at                  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
            PRIMARY KEY (id, device_id)
        );"#,
    ),
    (
        "org_usage",
        r#"CREATE TABLE IF NOT EXISTS org_usage (
            id                          TEXT NOT NULL,
            device_id                   TEXT NOT NULL DEFAULT '',
            tokens_prompt_lifetime      INTEGER NOT NULL DEFAULT 0,
            tokens_prompt_cached_lifetime INTEGER NOT NULL DEFAULT 0,
            tokens_completion_lifetime  INTEGER NOT NULL DEFAULT 0,
            tokens_reasoning_lifetime   INTEGER NOT NULL DEFAULT 0,
            cost_lifetime_usd           REAL NOT NULL DEFAULT 0,
            sessions_lifetime           INTEGER NOT NULL DEFAULT 0,
            cache_hits_lifetime         INTEGER NOT NULL DEFAULT 0,
            analytics_lifetime          TEXT NOT NULL DEFAULT '{}',
            usage_24h                   TEXT NOT NULL DEFAULT '[]',
            usage_7d                    TEXT NOT NULL DEFAULT '[]',
            usage_30d                   TEXT NOT NULL DEFAULT '[]',
            usage_12m                   TEXT NOT NULL DEFAULT '[]',
            by_model                    TEXT NOT NULL DEFAULT '{}',
            by_provider                 TEXT NOT NULL DEFAULT '{}',
            by_cli                      TEXT NOT NULL DEFAULT '{}',
            by_member                   TEXT NOT NULL DEFAULT '{}',
            by_project                  TEXT NOT NULL DEFAULT '{}',
            by_org                      TEXT NOT NULL DEFAULT '{}',
            heatmap_365d                TEXT NOT NULL DEFAULT '{}',
            last_synced_at              TEXT,
            updated_at                  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
            PRIMARY KEY (id, device_id)
        );"#,
    ),
    (
        "account_usage",
        r#"CREATE TABLE IF NOT EXISTS account_usage (
            id                          TEXT NOT NULL,
            device_id                   TEXT NOT NULL DEFAULT '',
            tokens_prompt_lifetime      INTEGER NOT NULL DEFAULT 0,
            tokens_prompt_cached_lifetime INTEGER NOT NULL DEFAULT 0,
            tokens_completion_lifetime  INTEGER NOT NULL DEFAULT 0,
            tokens_reasoning_lifetime   INTEGER NOT NULL DEFAULT 0,
            cost_lifetime_usd           REAL NOT NULL DEFAULT 0,
            sessions_lifetime           INTEGER NOT NULL DEFAULT 0,
            cache_hits_lifetime         INTEGER NOT NULL DEFAULT 0,
            analytics_lifetime          TEXT NOT NULL DEFAULT '{}',
            usage_24h                   TEXT NOT NULL DEFAULT '[]',
            usage_7d                    TEXT NOT NULL DEFAULT '[]',
            usage_30d                   TEXT NOT NULL DEFAULT '[]',
            usage_12m                   TEXT NOT NULL DEFAULT '[]',
            by_model                    TEXT NOT NULL DEFAULT '{}',
            by_provider                 TEXT NOT NULL DEFAULT '{}',
            by_cli                      TEXT NOT NULL DEFAULT '{}',
            by_member                   TEXT NOT NULL DEFAULT '{}',
            by_project                  TEXT NOT NULL DEFAULT '{}',
            by_org                      TEXT NOT NULL DEFAULT '{}',
            heatmap_365d                TEXT NOT NULL DEFAULT '{}',
            last_synced_at              TEXT,
            updated_at                  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
            PRIMARY KEY (id, device_id)
        );"#,
    ),
    (
        "user_usage",
        r#"CREATE TABLE IF NOT EXISTS user_usage (
            id                          TEXT NOT NULL,
            device_id                   TEXT NOT NULL DEFAULT '',
            tokens_prompt_lifetime      INTEGER NOT NULL DEFAULT 0,
            tokens_prompt_cached_lifetime INTEGER NOT NULL DEFAULT 0,
            tokens_completion_lifetime  INTEGER NOT NULL DEFAULT 0,
            tokens_reasoning_lifetime   INTEGER NOT NULL DEFAULT 0,
            cost_lifetime_usd           REAL NOT NULL DEFAULT 0,
            sessions_lifetime           INTEGER NOT NULL DEFAULT 0,
            cache_hits_lifetime         INTEGER NOT NULL DEFAULT 0,
            analytics_lifetime          TEXT NOT NULL DEFAULT '{}',
            usage_24h                   TEXT NOT NULL DEFAULT '[]',
            usage_7d                    TEXT NOT NULL DEFAULT '[]',
            usage_30d                   TEXT NOT NULL DEFAULT '[]',
            usage_12m                   TEXT NOT NULL DEFAULT '[]',
            by_model                    TEXT NOT NULL DEFAULT '{}',
            by_provider                 TEXT NOT NULL DEFAULT '{}',
            by_cli                      TEXT NOT NULL DEFAULT '{}',
            by_member                   TEXT NOT NULL DEFAULT '{}',
            by_project                  TEXT NOT NULL DEFAULT '{}',
            by_org                      TEXT NOT NULL DEFAULT '{}',
            heatmap_365d                TEXT NOT NULL DEFAULT '{}',
            last_synced_at              TEXT,
            updated_at                  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
            PRIMARY KEY (id, device_id)
        );"#,
    ),
    (
        "agent_usage",
        r#"CREATE TABLE IF NOT EXISTS agent_usage (
            id                          TEXT PRIMARY KEY NOT NULL,
            project_id                  TEXT NOT NULL DEFAULT '',
            agent_id                    TEXT NOT NULL DEFAULT '',
            device_id                   TEXT NOT NULL DEFAULT '',
            tokens_prompt_lifetime      INTEGER NOT NULL DEFAULT 0,
            tokens_prompt_cached_lifetime INTEGER NOT NULL DEFAULT 0,
            tokens_completion_lifetime  INTEGER NOT NULL DEFAULT 0,
            tokens_reasoning_lifetime   INTEGER NOT NULL DEFAULT 0,
            cost_lifetime_usd           REAL NOT NULL DEFAULT 0,
            sessions_lifetime           INTEGER NOT NULL DEFAULT 0,
            session_count               INTEGER NOT NULL DEFAULT 0,
            cache_hits_lifetime         INTEGER NOT NULL DEFAULT 0,
            first_event_at              TEXT,
            last_event_at               TEXT,
            analytics_lifetime          TEXT NOT NULL DEFAULT '{}',
            usage_24h                   TEXT NOT NULL DEFAULT '[]',
            usage_7d                    TEXT NOT NULL DEFAULT '[]',
            usage_30d                   TEXT NOT NULL DEFAULT '[]',
            usage_12m                   TEXT NOT NULL DEFAULT '[]',
            by_model                    TEXT NOT NULL DEFAULT '{}',
            by_provider                 TEXT NOT NULL DEFAULT '{}',
            by_cli                      TEXT NOT NULL DEFAULT '{}',
            by_member                   TEXT NOT NULL DEFAULT '{}',
            by_project                  TEXT NOT NULL DEFAULT '{}',
            by_org                      TEXT NOT NULL DEFAULT '{}',
            heatmap_365d                TEXT NOT NULL DEFAULT '{}',
            last_synced_at              TEXT,
            updated_at                  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        );"#,
    ),
];

/// Provisions the dedicated usage database with all canonical telemetry tables.
#[allow(dead_code)]
pub fn provision_usage_database(conn: &Connection) -> Result<(), String> {
    for (_, ddl) in USAGE_TABLES_DDL {
        conn.execute_batch(ddl).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Returns the canonical list of usage table names.
#[allow(dead_code)]
pub fn get_canonical_usage_table_names() -> Vec<&'static str> {
    USAGE_TABLES_DDL.iter().map(|(name, _)| *name).collect()
}

/// Sync all local usage tables (`project_usage`, `org_usage`, `user_usage`, `account_usage`, `agent_usage`)
/// directly from the local SQLite database to the dedicated UsageDB on Turso.
pub async fn sync_local_usage_to_usagedb() -> Result<usize, String> {
    crate::cloud::ensure_env();
    let cfg = crate::cloud::turso_usage_config()?;
    let client = crate::cloud::create_shared_http_client();
    crate::usage::ensure_usage_tables(&client, &cfg).await?;

    let app_data_dir = crate::device_sync::resolve_app_data_dir();
    let db_path = app_data_dir.join("superconsole.db");
    if !db_path.exists() {
        return Ok(0);
    }

    let items_to_sync: Vec<(&'static str, serde_json::Value)> = {
        let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;
        let tables = ["project_usage", "org_usage", "user_usage", "account_usage", "agent_usage"];
        let mut items = Vec::new();

        for table in tables {
            let mut stmt = match conn.prepare(&format!("SELECT * FROM {}", table)) {
                Ok(s) => s,
                Err(_) => continue,
            };

            let col_names: Vec<String> = stmt.column_names().into_iter().map(String::from).collect();
            let mut rows = match stmt.query([]) {
                Ok(r) => r,
                Err(_) => continue,
            };

            while let Ok(Some(row)) = rows.next() {
                let mut json_obj = serde_json::Map::new();
                for (idx, name) in col_names.iter().enumerate() {
                    let val = match row.get_ref(idx).unwrap_or(rusqlite::types::ValueRef::Null) {
                        rusqlite::types::ValueRef::Null => serde_json::Value::Null,
                        rusqlite::types::ValueRef::Integer(i) => serde_json::json!(i),
                        rusqlite::types::ValueRef::Real(f) => serde_json::json!(f),
                        rusqlite::types::ValueRef::Text(t) => {
                            let text = std::str::from_utf8(t).unwrap_or("");
                            if name.starts_with("analytics_") || name.starts_with("by_") || name.starts_with("usage_") || name == "heatmap_365d" {
                                serde_json::from_str(text).unwrap_or(serde_json::json!(text))
                            } else {
                                serde_json::json!(text)
                            }
                        }
                        rusqlite::types::ValueRef::Blob(b) => serde_json::json!(b),
                    };
                    json_obj.insert(name.clone(), val);
                }

                let value = serde_json::Value::Object(json_obj);
                let id = value.get("id").and_then(|v| v.as_str()).unwrap_or("");
                if !id.is_empty() {
                    items.push((table, value));
                }
            }
        }
        items
    };

    let mut total_synced = 0;
    for (table, value) in items_to_sync {
        if crate::usage::write_cloud_row(&client, &cfg, table, &value).await.is_ok() {
            total_synced += 1;
        }
    }
    Ok(total_synced)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_provision_usage_database() {
        let conn = Connection::open_in_memory().unwrap();
        assert!(provision_usage_database(&conn).is_ok());

        for table in get_canonical_usage_table_names() {
            let exists: bool = conn
                .query_row(
                    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [table],
                    |_| Ok(true),
                )
                .unwrap_or(false);
            assert!(exists, "Table '{}' must exist in usage database", table);
        }

        // Verify that sensitive tables never exist in the usage database
        for sensitive in &["users", "organizations", "projects", "llm_keys", "connectors", "userdb"] {
            let exists: bool = conn
                .query_row(
                    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [sensitive],
                    |_| Ok(true),
                )
                .unwrap_or(false);
            assert!(!exists, "Sensitive table '{}' must NOT exist in usage database!", sensitive);
        }
    }

    #[tokio::test]
    async fn test_provision_remote_usagedb() {
        crate::cloud::ensure_env();
        if let Ok(cfg) = crate::cloud::turso_usage_config() {
            println!("Provisioning remote UsageDB at: {}", cfg.url);
            let client = crate::cloud::create_shared_http_client();
            let res = crate::usage::ensure_usage_tables(&client, &cfg).await;
            assert!(res.is_ok(), "Failed to provision remote usage tables: {:?}", res.err());
            println!("Successfully provisioned all 5 usage tables on remote UsageDB!");
        } else {
            println!("TURSO_USAGE_DATABASE_URL or TURSO_USAGE_AUTH_TOKEN not set; skipping remote provision.");
        }
    }

    #[tokio::test]
    async fn test_remote_usagedb_live_write_and_readback() {
        crate::cloud::ensure_env();
        if let Ok(cfg) = crate::cloud::turso_usage_config() {
            let client = crate::cloud::create_shared_http_client();
            let test_id = format!("test_proj_{}", ulid::Ulid::new());

            // 1. Write a test usage row to project_usage via libSQL pipeline
            let test_row = serde_json::json!({
                "id": test_id,
                "tokens_prompt_lifetime": 1500,
                "tokens_prompt_cached_lifetime": 200,
                "tokens_completion_lifetime": 800,
                "tokens_reasoning_lifetime": 100,
                "cost_lifetime_usd": 0.042,
                "sessions_lifetime": 3,
                "cache_hits_lifetime": 5,
                "analytics_lifetime": "{}",
                "usage_24h": "[]",
                "usage_7d": "[]",
                "usage_30d": "[]",
                "usage_12m": "[]",
                "by_model": "{}",
                "by_provider": "{}",
                "by_cli": "{}",
                "by_member": "{}",
                "by_project": "{}",
                "by_org": "{}",
                "heatmap_365d": "{}"
            });

            let write_res = crate::usage::write_cloud_row(&client, &cfg, "project_usage", &test_row).await;
            assert!(write_res.is_ok(), "Live write to UsageDB failed: {:?}", write_res.err());

            // 2. Query back and verify the write succeeded
            let readback = crate::cloud::turso_execute(
                &client,
                &cfg,
                "SELECT tokens_prompt_lifetime, cost_lifetime_usd FROM project_usage WHERE id = ?",
                vec![Some(test_id.clone())],
            ).await;
            assert!(readback.is_ok(), "Live read from UsageDB failed: {:?}", readback.err());
            let val = readback.unwrap();
            let rows = crate::cloud::rows(&val);
            assert_eq!(rows.len(), 1, "Expected 1 row written to UsageDB");
            assert_eq!(crate::cloud::cell_text(&rows[0], 0), "1500");

            // 3. Clean up test row
            let _ = crate::cloud::turso_execute(
                &client,
                &cfg,
                "DELETE FROM project_usage WHERE id = ?",
                vec![Some(test_id)],
            ).await;
            println!("Verified live write, readback, and deletion on remote UsageDB!");
        }
    }

    #[tokio::test]
    async fn test_remote_agent_usage_live_write_and_readback() {
        crate::cloud::ensure_env();
        if let Ok(cfg) = crate::cloud::turso_usage_config() {
            let client = crate::cloud::create_shared_http_client();
            let _ = crate::usage::ensure_usage_tables(&client, &cfg).await;
            let test_id = format!("proj_test:bot_{}", ulid::Ulid::new());

            let test_row = serde_json::json!({
                "id": test_id,
                "project_id": "proj_test",
                "agent_id": "test_bot",
                "device_id": "device_test",
                "tokens_prompt_lifetime": 2000,
                "tokens_prompt_cached_lifetime": 500,
                "tokens_completion_lifetime": 1000,
                "tokens_reasoning_lifetime": 250,
                "cost_lifetime_usd": 0.05,
                "sessions_lifetime": 2,
                "session_count": 2,
                "cache_hits_lifetime": 4,
                "first_event_at": "2026-10-25T12:00:00Z",
                "last_event_at": "2026-10-25T12:30:00Z",
                "analytics_lifetime": "{}",
                "usage_24h": "[]",
                "usage_7d": "[]",
                "usage_30d": "[]",
                "usage_12m": "[]",
                "by_model": "{}",
                "by_provider": "{}",
                "by_cli": "{}",
                "by_member": "{}",
                "by_project": "{}",
                "by_org": "{}",
                "heatmap_365d": "{}"
            });

            let write_res = crate::usage::write_cloud_row(&client, &cfg, "agent_usage", &test_row).await;
            assert!(write_res.is_ok(), "Live write to UsageDB agent_usage failed: {:?}", write_res.err());

            let readback = crate::cloud::turso_execute(
                &client,
                &cfg,
                "SELECT id, project_id, agent_id, cost_lifetime_usd, tokens_prompt_lifetime FROM agent_usage WHERE id = ?",
                vec![Some(test_id.clone())],
            ).await;
            assert!(readback.is_ok(), "Live read from UsageDB agent_usage failed: {:?}", readback.err());
            let val = readback.unwrap();
            let rows = crate::cloud::rows(&val);
            assert_eq!(rows.len(), 1);
            assert_eq!(crate::cloud::cell_text(&rows[0], 0), test_id);
            assert_eq!(crate::cloud::cell_text(&rows[0], 1), "proj_test");
            assert_eq!(crate::cloud::cell_text(&rows[0], 2), "test_bot");

            // Clean up
            let _ = crate::cloud::turso_execute(
                &client,
                &cfg,
                "DELETE FROM agent_usage WHERE id = ?",
                vec![Some(test_id)],
            ).await;
        }
    }

    #[tokio::test]
    async fn test_seed_historical_usage_events_to_remote_usagedb() {
        crate::cloud::ensure_env();
        let cfg = match crate::cloud::turso_usage_config() {
            Ok(c) => c,
            Err(e) => {
                println!("Skipping historical seed: {}", e);
                return;
            }
        };

        let app_data_dir = crate::device_sync::resolve_app_data_dir();
        let db_path = app_data_dir.join("superconsole.db");
        if !db_path.exists() {
            println!("No local superconsole.db found at {:?}", db_path);
            return;
        }

        let conn = match rusqlite::Connection::open(&db_path) {
            Ok(c) => c,
            Err(e) => {
                println!("Failed to open superconsole.db: {}", e);
                return;
            }
        };

        // Read all local usage tables: project_usage, org_usage, user_usage, account_usage, agent_usage
        let client = crate::cloud::create_shared_http_client();
        let tables = ["project_usage", "org_usage", "user_usage", "account_usage", "agent_usage"];

        println!("--- Starting One-Time Historical Usage Seed to UsageDB ---");
        for table in tables {
            let mut stmt = match conn.prepare(&format!("SELECT * FROM {}", table)) {
                Ok(s) => s,
                Err(e) => {
                    println!("Table {} not found locally or error: {}", table, e);
                    continue;
                }
            };

            let col_names: Vec<String> = stmt.column_names().into_iter().map(String::from).collect();
            let mut rows = stmt.query([]).unwrap();
            let mut count = 0;

            while let Ok(Some(row)) = rows.next() {
                let mut json_obj = serde_json::Map::new();
                for (idx, name) in col_names.iter().enumerate() {
                    let val = match row.get_ref(idx).unwrap() {
                        rusqlite::types::ValueRef::Null => serde_json::Value::Null,
                        rusqlite::types::ValueRef::Integer(i) => serde_json::json!(i),
                        rusqlite::types::ValueRef::Real(f) => serde_json::json!(f),
                        rusqlite::types::ValueRef::Text(t) => {
                            let text = std::str::from_utf8(t).unwrap_or("");
                            if name.starts_with("analytics_") || name.starts_with("by_") || name.starts_with("usage_") || name == "heatmap_365d" {
                                serde_json::from_str(text).unwrap_or(serde_json::json!(text))
                            } else {
                                serde_json::json!(text)
                            }
                        }
                        rusqlite::types::ValueRef::Blob(b) => serde_json::json!(b),
                    };
                    json_obj.insert(name.clone(), val);
                }

                let value = serde_json::Value::Object(json_obj);
                let id = value.get("id").and_then(|v| v.as_str()).unwrap_or("");
                if !id.is_empty() {
                    if let Err(e) = crate::usage::write_cloud_row(&client, &cfg, table, &value).await {
                        eprintln!("Failed to seed row {} in {}: {}", id, table, e);
                    } else {
                        count += 1;
                    }
                }
            }
            println!("Successfully seeded {} rows into remote {}", count, table);
        }
        println!("--- Historical Usage Seed Completed Successfully! ---");
    }
}
