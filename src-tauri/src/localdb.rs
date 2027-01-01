//! LocalDB Studio Backend — Table & Schema Introspection and Data Queries
//!
//! Provides real-time read and introspection capabilities for `superconsole.db`
//! to power the in-app LocalDB Studio (similar to Drizzle Studio).

use crate::db::{Db, DbPath};
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalDbTableSummary {
    pub name: String,
    pub row_count: i64,
    pub user_row_count: Option<i64>,
    pub has_user_id: bool,
    pub category: String, // "account", "org", "project", "catalog", "system"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalDbColumnInfo {
    pub cid: i64,
    pub name: String,
    pub type_name: String,
    pub notnull: bool,
    pub dflt_value: Option<String>,
    pub pk: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalDbIndexInfo {
    pub name: String,
    pub unique: bool,
    pub columns: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalDbTableSchema {
    pub table_name: String,
    pub columns: Vec<LocalDbColumnInfo>,
    pub indexes: Vec<LocalDbIndexInfo>,
    pub create_statement: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalDbTableDataResult {
    pub columns: Vec<String>,
    pub rows: Vec<Vec<serde_json::Value>>,
    pub total_count: i64,
    pub page: i64,
    pub page_size: i64,
}

#[tauri::command]
pub fn local_db_list_tables(db: State<Db>) -> Result<Vec<LocalDbTableSummary>, String> {
    let current_user_id = db.get_cloud_identity().and_then(|j| {
        let v: serde_json::Value = serde_json::from_str(&j).ok()?;
        v["user"]["id"].as_str().map(String::from)
    });

    let conn = db.0.lock().unwrap();
    let mut stmt = conn
        .prepare(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC",
        )
        .map_err(|e| e.to_string())?;

    let table_names: Vec<String> = stmt
        .query_map([], |r| r.get::<_, String>(0))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    let mut summaries = Vec::new();

    for name in table_names {
        let has_user_id = if let Ok(mut col_stmt) = conn.prepare(&format!("PRAGMA table_info(\"{}\")", name)) {
            col_stmt
                .query_map([], |r| r.get::<_, String>(1))
                .map(|rows| rows.filter_map(|r| r.ok()).any(|c| c == "user_id"))
                .unwrap_or(false)
        } else {
            false
        };

        let total_count: i64 = conn
            .query_row(&format!("SELECT COUNT(*) FROM \"{}\"", name), [], |r| r.get(0))
            .unwrap_or(0);

        let user_row_count = if has_user_id {
            if let Some(ref uid) = current_user_id {
                let c: i64 = conn
                    .query_row(
                        &format!("SELECT COUNT(*) FROM \"{}\" WHERE user_id = ?1", name),
                        [uid],
                        |r| r.get(0),
                    )
                    .unwrap_or(0);
                Some(c)
            } else {
                None
            }
        } else {
            None
        };

        let category = if name.starts_with("account_")
            || name == "memory"
            || name == "memory_vectors"
            || name == "wiki"
            || name == "context"
            || name == "skills"
            || name == "user_usage"
            || name == "env_vars"
        {
            "account".to_string()
        } else if name.starts_with("org_") || name == "organizations" {
            "org".to_string()
        } else if name.starts_with("project_")
            || name == "workspaces"
            || name == "jobs"
            || name == "session_history"
            || name == "chat_messages"
            || name == "chat_sessions"
            || name == "chat_threads"
            || name == "agents"
            || name == "usage_events"
            || name == "inbox"
        {
            "project".to_string()
        } else if name.ends_with("_catalog")
            || name == "plugins"
            || name == "installed_plugins"
            || name == "model_pricing_cache"
        {
            "catalog".to_string()
        } else {
            "system".to_string()
        };

        summaries.push(LocalDbTableSummary {
            name,
            row_count: total_count,
            user_row_count,
            has_user_id,
            category,
        });
    }

    Ok(summaries)
}

#[tauri::command]
pub fn local_db_get_table_schema(
    db: State<Db>,
    table_name: String,
) -> Result<LocalDbTableSchema, String> {
    let conn = db.0.lock().unwrap();

    let create_stmt: String = conn
        .query_row(
            "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?1",
            [&table_name],
            |r| r.get(0),
        )
        .map_err(|_| format!("Table '{}' not found in database", table_name))?;

    let mut col_stmt = conn
        .prepare(&format!("PRAGMA table_info(\"{}\")", table_name))
        .map_err(|e| e.to_string())?;
    let columns = col_stmt
        .query_map([], |r| {
            Ok(LocalDbColumnInfo {
                cid: r.get(0)?,
                name: r.get(1)?,
                type_name: r.get(2)?,
                notnull: r.get::<_, i64>(3)? != 0,
                dflt_value: r.get(4)?,
                pk: r.get::<_, i64>(5)? != 0,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect::<Vec<_>>();

    let mut idx_stmt = conn
        .prepare(&format!("PRAGMA index_list(\"{}\")", table_name))
        .map_err(|e| e.to_string())?;
    let index_meta = idx_stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)? != 0,
            ))
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect::<Vec<_>>();

    let mut indexes = Vec::new();
    for (idx_name, is_unique) in index_meta {
        let mut info_stmt = conn
            .prepare(&format!("PRAGMA index_info(\"{}\")", idx_name))
            .map_err(|e| e.to_string())?;
        let col_names = info_stmt
            .query_map([], |r| r.get::<_, String>(2))
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect::<Vec<_>>();
        indexes.push(LocalDbIndexInfo {
            name: idx_name,
            unique: is_unique,
            columns: col_names,
        });
    }

    Ok(LocalDbTableSchema {
        table_name,
        columns,
        indexes,
        create_statement: create_stmt,
    })
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub fn local_db_get_table_data(
    db: State<Db>,
    table_name: String,
    page: Option<i64>,
    page_size: Option<i64>,
    search: Option<String>,
    sort_col: Option<String>,
    sort_desc: Option<bool>,
    only_current_user: Option<bool>,
) -> Result<LocalDbTableDataResult, String> {
    let current_user_id = db.get_cloud_identity().and_then(|j| {
        let v: serde_json::Value = serde_json::from_str(&j).ok()?;
        v["user"]["id"].as_str().map(String::from)
    });

    let conn = db.0.lock().unwrap();

    let exists: bool = conn
        .query_row(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
            [&table_name],
            |_| Ok(true),
        )
        .unwrap_or(false);
    if !exists {
        return Err(format!("Table '{}' does not exist", table_name));
    }

    #[cfg(debug_assertions)]
    if table_name == "env_vars" {
        if let Some(ref uid) = current_user_id {
            let _ = crate::db::schema::localdb::rescope_local_env_vars_to_user(&conn, uid);
        }
    }

    let mut col_stmt = conn
        .prepare(&format!("PRAGMA table_info(\"{}\")", table_name))
        .map_err(|e| e.to_string())?;
    let columns: Vec<String> = col_stmt
        .query_map([], |r| r.get::<_, String>(1))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    let has_user_id = columns.iter().any(|c| c == "user_id");

    let mut where_clauses = Vec::new();
    let mut params: Vec<String> = Vec::new();

    if only_current_user.unwrap_or(false) && has_user_id {
        if let Some(uid) = current_user_id {
            where_clauses.push("user_id = ?".to_string());
            params.push(uid);
        }
    }

    if let Some(q) = search.filter(|s| !s.trim().is_empty()) {
        let search_like = format!("%{}%", q.trim());
        let mut search_col_clauses = Vec::new();
        for col in &columns {
            search_col_clauses.push(format!("CAST(\"{}\" AS TEXT) LIKE ?", col));
            params.push(search_like.clone());
        }
        if !search_col_clauses.is_empty() {
            where_clauses.push(format!("({})", search_col_clauses.join(" OR ")));
        }
    }

    let where_sql = if where_clauses.is_empty() {
        String::new()
    } else {
        format!(" WHERE {}", where_clauses.join(" AND "))
    };

    let count_sql = format!("SELECT COUNT(*) FROM \"{}\"{}", table_name, where_sql);
    let total_count: i64 = conn
        .query_row(&count_sql, rusqlite::params_from_iter(params.iter()), |r| r.get(0))
        .unwrap_or(0);

    let order_sql = if let Some(sc) = sort_col.filter(|s| columns.contains(s)) {
        let dir = if sort_desc.unwrap_or(false) { "DESC" } else { "ASC" };
        format!(" ORDER BY \"{}\" {}", sc, dir)
    } else {
        String::new()
    };

    let limit = match page_size {
        Some(ps) if ps > 0 => ps.min(500),
        _ => 50,
    };
    let current_page = page.unwrap_or(1).max(1);
    let offset = (current_page - 1) * limit;

    let query_sql = format!(
        "SELECT * FROM \"{}\"{}{} LIMIT {} OFFSET {}",
        table_name, where_sql, order_sql, limit, offset
    );

    let mut data_stmt = conn.prepare(&query_sql).map_err(|e| e.to_string())?;
    let col_count = data_stmt.column_count();

    let rows = data_stmt
        .query_map(rusqlite::params_from_iter(params.iter()), |row| {
            let mut row_vals = Vec::with_capacity(col_count);
            for i in 0..col_count {
                let val_ref = row.get_ref(i)?;
                let json_val = match val_ref {
                    rusqlite::types::ValueRef::Null => serde_json::Value::Null,
                    rusqlite::types::ValueRef::Integer(n) => serde_json::Value::Number(n.into()),
                    rusqlite::types::ValueRef::Real(f) => serde_json::Number::from_f64(f)
                        .map(serde_json::Value::Number)
                        .unwrap_or(serde_json::Value::Null),
                    rusqlite::types::ValueRef::Text(bytes) => {
                        let s = String::from_utf8_lossy(bytes).to_string();
                        serde_json::Value::String(s)
                    }
                    rusqlite::types::ValueRef::Blob(bytes) => {
                        serde_json::Value::String(format!("<Blob {} bytes>", bytes.len()))
                    }
                };
                row_vals.push(json_val);
            }
            Ok(row_vals)
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect::<Vec<_>>();

    Ok(LocalDbTableDataResult {
        columns,
        rows,
        total_count,
        page: current_page,
        page_size: limit,
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SqlQueryResult {
    pub success: bool,
    pub columns: Vec<String>,
    pub rows: Vec<Vec<serde_json::Value>>,
    pub affected_rows: Option<usize>,
    pub execution_time_ms: u64,
    pub error: Option<String>,
}

fn is_readonly_sql_query(sql: &str) -> bool {
    let trimmed = sql.trim().trim_end_matches(';').trim();
    if trimmed.is_empty() {
        return true;
    }
    // Reject stacked multi-statements
    if trimmed.contains(';') {
        return false;
    }
    let upper = trimmed.to_ascii_uppercase();
    upper.starts_with("SELECT ")
        || upper.starts_with("SELECT\n")
        || upper.starts_with("SELECT\t")
        || upper.starts_with("WITH ")
        || upper.starts_with("EXPLAIN ")
        || upper.starts_with("PRAGMA TABLE_INFO")
        || upper.starts_with("PRAGMA INDEX_LIST")
}

fn collect_stmt_rows(stmt: &mut rusqlite::Statement<'_>, start: std::time::Instant) -> SqlQueryResult {
    let col_count = stmt.column_count();
    let columns: Vec<String> = stmt
        .column_names()
        .into_iter()
        .map(|s| s.to_string())
        .collect();

    let rows_res = stmt.query_map([], |row| {
        let mut row_vals = Vec::with_capacity(col_count);
        for i in 0..col_count {
            let val_ref = row.get_ref(i)?;
            let json_val = match val_ref {
                rusqlite::types::ValueRef::Null => serde_json::Value::Null,
                rusqlite::types::ValueRef::Integer(n) => serde_json::Value::Number(n.into()),
                rusqlite::types::ValueRef::Real(f) => serde_json::Number::from_f64(f)
                    .map(serde_json::Value::Number)
                    .unwrap_or(serde_json::Value::Null),
                rusqlite::types::ValueRef::Text(bytes) => {
                    serde_json::Value::String(String::from_utf8_lossy(bytes).to_string())
                }
                rusqlite::types::ValueRef::Blob(bytes) => {
                    serde_json::Value::String(format!("<Blob {} bytes>", bytes.len()))
                }
            };
            row_vals.push(json_val);
        }
        Ok(row_vals)
    });

    match rows_res {
        Ok(mapped_rows) => {
            let rows: Vec<Vec<serde_json::Value>> =
                mapped_rows.filter_map(|r| r.ok()).take(1000).collect();
            SqlQueryResult {
                success: true,
                columns,
                rows,
                affected_rows: None,
                execution_time_ms: start.elapsed().as_millis() as u64,
                error: None,
            }
        }
        Err(e) => SqlQueryResult {
            success: false,
            columns: vec![],
            rows: vec![],
            affected_rows: None,
            execution_time_ms: start.elapsed().as_millis() as u64,
            error: Some(e.to_string()),
        },
    }
}

/// Execute SQL strictly read-only against `db_path` (used by release builds of LocalDB Studio).
#[cfg(any(not(debug_assertions), test))]
pub fn execute_local_sql_readonly(db_path: &std::path::Path, sql: &str) -> Result<SqlQueryResult, String> {
    let start = std::time::Instant::now();
    let trimmed = sql.trim().trim_end_matches(';').trim();
    if trimmed.is_empty() {
        return Ok(SqlQueryResult {
            success: true,
            columns: vec![],
            rows: vec![],
            affected_rows: Some(0),
            execution_time_ms: 0,
            error: None,
        });
    }

    if trimmed.contains(';') {
        return Ok(SqlQueryResult {
            success: false,
            columns: vec![],
            rows: vec![],
            affected_rows: None,
            execution_time_ms: start.elapsed().as_millis() as u64,
            error: Some("Read-only mode: multi-statement batches are disabled in release builds.".to_string()),
        });
    }

    let conn = rusqlite::Connection::open_with_flags(
        db_path,
        rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
    )
    .map_err(|e| e.to_string())?;
    conn.execute_batch("PRAGMA query_only = ON;")
        .map_err(|e| e.to_string())?;

    let result = match conn.prepare(trimmed) {
        Ok(mut stmt) => {
            if stmt.column_count() > 0 && stmt.readonly() {
                collect_stmt_rows(&mut stmt, start)
            } else {
                SqlQueryResult {
                    success: false,
                    columns: vec![],
                    rows: vec![],
                    affected_rows: None,
                    execution_time_ms: start.elapsed().as_millis() as u64,
                    error: Some("Read-only mode: write and schema-modifying statements are disabled in release builds.".to_string()),
                }
            }
        }
        Err(e) => SqlQueryResult {
            success: false,
            columns: vec![],
            rows: vec![],
            affected_rows: None,
            execution_time_ms: start.elapsed().as_millis() as u64,
            error: Some(e.to_string()),
        },
    };
    Ok(result)
}

#[tauri::command]
pub async fn local_db_execute_sql(
    db: State<'_, Db>,
    #[allow(unused_variables)] db_path: State<'_, DbPath>,
    sql: String,
    target: Option<String>,
) -> Result<SqlQueryResult, String> {
    let start = std::time::Instant::now();
    let target_mode = target.as_deref().unwrap_or("localdb").to_lowercase();

    // ── 1. Target: Turso UserDB ─────────────────────────────────────────────
    if target_mode == "userdb" || target_mode.contains("turso") {
        #[cfg(not(debug_assertions))]
        if !is_readonly_sql_query(&sql) {
            return Ok(SqlQueryResult {
                success: false,
                columns: vec![],
                rows: vec![],
                affected_rows: None,
                execution_time_ms: start.elapsed().as_millis() as u64,
                error: Some("Read-only mode: write and schema-modifying statements are disabled in release builds.".to_string()),
            });
        }
        let cfg_opt = crate::userdb::resolve_userdb_config(&db);
        let cfg = match cfg_opt {
            Some(c) => c,
            None => {
                return Ok(SqlQueryResult {
                    success: false,
                    columns: vec![],
                    rows: vec![],
                    affected_rows: None,
                    execution_time_ms: start.elapsed().as_millis() as u64,
                    error: Some(
                        "UserDB is not configured yet. Please configure your Turso Database URL and Token in Settings -> UserDB, or switch target to LocalDB.".to_string(),
                    ),
                });
            }
        };

        let client = reqwest::Client::new();
        match crate::cloud::turso_execute(&client, &cfg, &sql, vec![]).await {
            Ok(result) => {
                let execution_time_ms = start.elapsed().as_millis() as u64;
                let columns: Vec<String> = result["cols"]
                    .as_array()
                    .map(|cols| {
                        cols.iter()
                            .filter_map(|c| c["name"].as_str().map(String::from))
                            .collect()
                    })
                    .unwrap_or_default();

                let rows: Vec<Vec<serde_json::Value>> = result["rows"]
                    .as_array()
                    .map(|r_arr| {
                        r_arr
                            .iter()
                            .filter_map(|r| {
                                r.as_array().map(|cells| {
                                    cells
                                        .iter()
                                        .map(|cell| {
                                            if cell["type"].as_str() == Some("null") {
                                                return serde_json::Value::Null;
                                            }
                                            match cell.get("value") {
                                                Some(serde_json::Value::String(s)) => {
                                                    let t = cell["type"].as_str().unwrap_or("");
                                                    if t == "integer" {
                                                        s.parse::<i64>()
                                                            .map(|n| serde_json::Value::Number(n.into()))
                                                            .unwrap_or_else(|_| serde_json::Value::String(s.clone()))
                                                    } else if t == "float" || t == "real" {
                                                        s.parse::<f64>()
                                                            .ok()
                                                            .and_then(serde_json::Number::from_f64)
                                                            .map(serde_json::Value::Number)
                                                            .unwrap_or_else(|| serde_json::Value::String(s.clone()))
                                                    } else {
                                                        serde_json::Value::String(s.clone())
                                                    }
                                                }
                                                Some(v) => v.clone(),
                                                None => serde_json::Value::Null,
                                            }
                                        })
                                        .collect()
                                })
                            })
                            .collect()
                    })
                    .unwrap_or_default();

                let affected_rows = result["affected_row_count"].as_u64().map(|n| n as usize);

                Ok(SqlQueryResult {
                    success: true,
                    columns,
                    rows,
                    affected_rows,
                    execution_time_ms,
                    error: None,
                })
            }
            Err(e) => Ok(SqlQueryResult {
                success: false,
                columns: vec![],
                rows: vec![],
                affected_rows: None,
                execution_time_ms: start.elapsed().as_millis() as u64,
                error: Some(e),
            }),
        }
    } else {
        // ── 2. Target: Local SQLite Database (`superconsole.db`) ─────────────
        #[cfg(not(debug_assertions))]
        {
            let _ = is_readonly_sql_query(&sql);
            return execute_local_sql_readonly(&db_path.0, &sql);
        }

        #[cfg(debug_assertions)]
        {
        let _ = is_readonly_sql_query(&sql);
        let trimmed = sql.trim().trim_end_matches(';');
        if trimmed.is_empty() {
            return Ok(SqlQueryResult {
                success: true,
                columns: vec![],
                rows: vec![],
                affected_rows: Some(0),
                execution_time_ms: 0,
                error: None,
            });
        }

        let conn = db.0.lock().unwrap();

        // Check if statement prepares and returns columns (SELECT, PRAGMA, EXPLAIN, etc.)
        let res = match conn.prepare(trimmed) {
            Ok(mut stmt) => {
                let col_count = stmt.column_count();
                if col_count > 0 {
                    Ok(collect_stmt_rows(&mut stmt, start))
                } else {
                    // DDL / DML statement that modifies rows or schema
                    drop(stmt);
                    match conn.execute(trimmed, []) {
                        Ok(affected) => {
                            let execution_time_ms = start.elapsed().as_millis() as u64;
                            Ok(SqlQueryResult {
                                success: true,
                                columns: vec![],
                                rows: vec![],
                                affected_rows: Some(affected),
                                execution_time_ms,
                                error: None,
                            })
                        }
                        Err(e) => Ok(SqlQueryResult {
                            success: false,
                            columns: vec![],
                            rows: vec![],
                            affected_rows: None,
                            execution_time_ms: start.elapsed().as_millis() as u64,
                            error: Some(e.to_string()),
                        }),
                    }
                }
            }
            Err(e) => {
                // If it's a batch of multiple statements, attempt execute_batch
                match conn.execute_batch(sql.as_str()) {
                    Ok(_) => {
                        let execution_time_ms = start.elapsed().as_millis() as u64;
                        Ok(SqlQueryResult {
                            success: true,
                            columns: vec![],
                            rows: vec![],
                            affected_rows: Some(0),
                            execution_time_ms,
                            error: None,
                        })
                    }
                    Err(batch_err) => Ok(SqlQueryResult {
                        success: false,
                        columns: vec![],
                        rows: vec![],
                        affected_rows: None,
                        execution_time_ms: start.elapsed().as_millis() as u64,
                        error: Some(format!("{}\n(Batch execution error: {})", e, batch_err)),
                    }),
                }
            }
        };
        drop(conn);
        res
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_execute_local_sql_readonly_blocks_mutations_and_batches() {
        let dir = tempfile::tempdir().unwrap();
        let db_path = dir.path().join("test_ro.db");
        {
            let conn = rusqlite::Connection::open(&db_path).unwrap();
            conn.execute_batch("CREATE TABLE items (id INTEGER PRIMARY KEY, val TEXT); INSERT INTO items VALUES (1, 'ok');").unwrap();
        }

        // SELECT succeeds
        let sel = execute_local_sql_readonly(&db_path, "SELECT id, val FROM items").unwrap();
        assert!(sel.success);
        assert_eq!(sel.rows.len(), 1);

        // Write / DDL / RETURNING write / multi-statement must fail and not mutate DB
        for bad in [
            "INSERT INTO items VALUES (2, 'bad')",
            "UPDATE items SET val = 'pwned' WHERE id = 1",
            "DELETE FROM items WHERE id = 1",
            "DROP TABLE items",
            "INSERT INTO items VALUES (3, 'ret') RETURNING id",
            "SELECT 1; DELETE FROM items",
        ] {
            let res = execute_local_sql_readonly(&db_path, bad).unwrap();
            assert!(!res.success, "expected read-only rejection for `{}`", bad);
        }

        // Confirm untouched
        let check = execute_local_sql_readonly(&db_path, "SELECT val FROM items WHERE id = 1").unwrap();
        assert!(check.success);
        assert_eq!(check.rows[0][0], serde_json::json!("ok"));
    }

    #[test]
    fn test_is_readonly_sql_query_filter() {
        assert!(is_readonly_sql_query("SELECT * FROM users;"));
        assert!(is_readonly_sql_query("  with cte as (select 1) select * from cte"));
        assert!(!is_readonly_sql_query("DELETE FROM users"));
        assert!(!is_readonly_sql_query("SELECT 1; DROP TABLE users"));
    }
}

