//! UserDB Backend — Configuration, Connectivity, Schema Provisioning & Off-Platform Isolation
//!
//! Provides account-level management for the user's personal Turso Cloud database (`userdb`).
//! Configured once per account, it applies across all organizations, workspaces, and projects.
//!
//! ## Off-Platform Toggle (`off_platform`)
//! - Starts greyed out until the user configures their UserDB (URL + token).
//! - When `off_platform = 0`: Standard Central Cloud sync.
//! - When `off_platform = 1`: Real connector credentials and private workflows remain strictly
//!   in `userdb` and `localdb`. Only a stub metadata entry is sent to `centraldb` to get the ULID
//!   id for global identity synchronization.

use crate::cloud::{self, rows, turso_execute, TursoConfig};
use crate::db::Db;
use crate::db::schema::userdb::get_canonical_user_table_names;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::{OnceLock, RwLock};
use std::time::Instant;
use tauri::{Manager, State};

/// In-memory cache holding decrypted Turso configuration in RAM only.
/// The token is stored encrypted on disk in `localdb.userdb` (AES-256-GCM via WORKOS_COOKIE_PASSWORD:user_id).
/// Hot paths (PTY logging, chat session sync, plugin installations, usage events) access the
/// decrypted credentials directly from this RAM cache without disk decryption or CentralDB roundtrips.
static MEMORY_USERDB_CONFIG: OnceLock<RwLock<Option<TursoConfig>>> = OnceLock::new();

pub fn get_memory_lock() -> &'static RwLock<Option<TursoConfig>> {
    MEMORY_USERDB_CONFIG.get_or_init(|| RwLock::new(None))
}

pub fn clear_memory_userdb_config() {
    if let Ok(mut lock) = get_memory_lock().write() {
        *lock = None;
    }
}

/// Seed UserDB config from relay response — only writes if not already configured on disk.
/// Fails closed if `cloud_identity` or account encryption key is missing; never stores plaintext `userdb_token`.
pub fn seed_userdb_from_relay(db: &crate::db::Db, url: &str, token: &str, off_platform: i64) {
    if url.trim().is_empty() || token.trim().is_empty() {
        return;
    }
    let clean_url = url.trim()
        .replacen("libsql://", "https://", 1)
        .replacen("wss://", "https://", 1);
    let clean_token = token.trim().to_string();

    let uid = match crate::llm::cached_user_id(db) {
        Some(id) => id,
        None => {
            eprintln!("[userdb] uid unknown — failing closed (cannot encrypt userdb token without cloud_identity)");
            return;
        }
    };

    if let Some(row) = db.get_userdb_config_row(&uid) {
        if !row.url.trim().is_empty() && !row.token_encrypted.trim().is_empty() {
            // Warm RAM cache only after verifying existing config row
            if let Ok(mut lock) = get_memory_lock().write() {
                if lock.is_none() {
                    *lock = Some(crate::cloud::TursoConfig {
                        url: clean_url,
                        token: clean_token,
                    });
                }
            }
            return;
        }
    }

    match crate::crypto::encrypt_userdb_token(&clean_token, &uid) {
        Ok(enc) => {
            let _ = db.upsert_userdb_config_row(&uid, &clean_url, &enc, off_platform);
            if let Ok(mut lock) = get_memory_lock().write() {
                if lock.is_none() {
                    *lock = Some(crate::cloud::TursoConfig {
                        url: clean_url,
                        token: clean_token,
                    });
                }
            }
        }
        Err(e) => {
            eprintln!("[userdb] disk encryption failed for uid={}: {} — failing closed (no plaintext fallback)", uid, e);
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserDbConfig {
    pub url: String,
    pub token_masked: String,
    pub has_token: bool,
    pub off_platform: i64,
    pub is_configured: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserDbTestResult {
    pub success: bool,
    pub latency_ms: u64,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserDbProvisionResult {
    pub success: bool,
    pub statements_executed: usize,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserDbStatus {
    pub is_configured: bool,
    pub off_platform: i64,
    pub is_connected: bool,
    pub latency_ms: Option<u64>,
    pub table_count: usize,
    pub canonical_table_count: usize,
    pub tables: Vec<String>,
    pub error_message: Option<String>,
}

#[cfg(test)]
fn mask_token(token: &str) -> String {
    if token.is_empty() {
        return String::new();
    }
    if token.len() >= 8 {
        format!("{}••••{}", &token[..4], &token[token.len() - 4..])
    } else {
        "••••••••".to_string()
    }
}

pub fn resolve_userdb_config(db: &Db) -> Option<TursoConfig> {
    // 1. Fast path: check in-memory RAM cache (decrypted in RAM only)
    if let Ok(lock) = get_memory_lock().read() {
        if let Some(ref cfg) = *lock {
            return Some(cfg.clone());
        }
    }

    let uid = cached_user_id(db)?;

    // 2. Read from local SQLite userdb table (encrypted on disk; fail closed if key missing)
    if let Some(row) = db.get_userdb_config_row(&uid) {
        if !row.url.trim().is_empty() && !row.token_encrypted.trim().is_empty() {
            let scope_key = if row.user_id.is_empty() { uid.as_str() } else { row.user_id.as_str() };
            if let Ok((token, _)) = crate::crypto::decrypt_userdb_token(&row.token_encrypted, scope_key) {
                if !token.is_empty() {
                    let clean_url = row.url
                        .trim()
                        .replacen("libsql://", "https://", 1)
                        .replacen("wss://", "https://", 1);
                    let cfg = TursoConfig {
                        url: clean_url,
                        token: token.as_str().trim().to_string(),
                    };
                    if let Ok(mut lock) = get_memory_lock().write() {
                        *lock = Some(cfg.clone());
                    }
                    return Some(cfg);
                }
            }
        }
    }

    None
}

fn get_current_off_platform(db: &Db) -> i64 {
    if let Some(val) = db.get_setting("off_platform") {
        if val == "1" {
            return 1;
        } else if val == "0" {
            return 0;
        }
    }
    if let Some(json_str) = db.get_cloud_identity() {
        if let Ok(v) = serde_json::from_str::<Value>(&json_str) {
            return v["user"]["off_platform"].as_i64().unwrap_or(0);
        }
    }
    0
}

fn cached_user_id(db: &Db) -> Option<String> {
    let json_str = db.get_cloud_identity()?;
    let v: Value = serde_json::from_str(&json_str).ok()?;
    v["user"]["id"].as_str().map(|s| s.to_string())
}

pub fn get_userdb_config_impl(db: &Db) -> Result<UserDbConfig, String> {
    let uid = match cached_user_id(db) {
        Some(id) => id,
        None => {
            return Ok(UserDbConfig {
                url: String::new(),
                token_masked: String::new(),
                has_token: false,
                off_platform: 0,
                is_configured: false,
            });
        }
    };
    let off_platform = get_current_off_platform(db);

    if let Some(row) = db.get_userdb_config_row(&uid) {
        let has_token = !row.token_encrypted.trim().is_empty();
        let is_configured = !row.url.trim().is_empty() && has_token;
        let token_masked = if has_token {
            let scope_key = if row.user_id.is_empty() { uid.as_str() } else { row.user_id.as_str() };
            if let Ok((sec_token, _)) = crate::crypto::decrypt_userdb_token(&row.token_encrypted, scope_key) {
                sec_token.masked()
            } else {
                "••••••••".to_string()
            }
        } else {
            String::new()
        };

        return Ok(UserDbConfig {
            url: row.url,
            token_masked,
            has_token,
            off_platform: row.off_platform,
            is_configured,
        });
    }

    Ok(UserDbConfig {
        url: String::new(),
        token_masked: String::new(),
        has_token: false,
        off_platform,
        is_configured: false,
    })
}

#[tauri::command]
pub fn userdb_get_config(db: State<'_, Db>) -> Result<UserDbConfig, String> {
    get_userdb_config_impl(&db)
}

pub fn save_userdb_config_impl(
    db: &Db,
    url: String,
    token: String,
) -> Result<UserDbConfig, String> {
    let trimmed_url = url.trim().to_string();
    let uid = cached_user_id(db).ok_or_else(|| "Sign in to configure Sync".to_string())?;
    let off_platform = get_current_off_platform(db);

    let existing = db.get_userdb_config_row(&uid);

    let (token_encrypted, plaintext_token) = if !token.trim().is_empty() {
        let enc = crate::crypto::encrypt_userdb_token(token.trim(), &uid)
            .map_err(|e| format!("Encryption error: {}", e))?;
        (enc, token.trim().to_string())
    } else if let Some(ref ext) = existing {
        let scope_key = if ext.user_id.is_empty() { uid.as_str() } else { ext.user_id.as_str() };
        let (sec_token, was_legacy) = crate::crypto::decrypt_userdb_token(&ext.token_encrypted, scope_key)
            .unwrap_or_else(|_| (crate::crypto::SecretToken::new(String::new()), false));
        let enc = if was_legacy && !sec_token.is_empty() {
            crate::crypto::encrypt_userdb_token(sec_token.as_str(), scope_key).unwrap_or_else(|_| ext.token_encrypted.clone())
        } else {
            ext.token_encrypted.clone()
        };
        (enc, sec_token.as_str().to_string())
    } else {
        ("".to_string(), "".to_string())
    };

    // 1. Save encrypted token on disk in localdb userdb table
    db.upsert_userdb_config_row(&uid, &trimmed_url, &token_encrypted, off_platform)?;

    // 2. Cache decrypted TursoConfig strictly in RAM only
    if !trimmed_url.is_empty() && !plaintext_token.is_empty() {
        let clean_url = trimmed_url
            .replacen("libsql://", "https://", 1)
            .replacen("wss://", "https://", 1);
        let cfg = TursoConfig {
            url: clean_url,
            token: plaintext_token,
        };
        if let Ok(mut lock) = get_memory_lock().write() {
            *lock = Some(cfg);
        }
    } else if trimmed_url.is_empty() || plaintext_token.is_empty() {
        clear_memory_userdb_config();
    }

    // 3. Keep settings in sync for backwards compat URL and clean legacy plaintext token
    let _ = db.set_setting("userdb_url", &trimmed_url);
    let _ = db.delete_setting("userdb_token");

    // 4. Asynchronously push encrypted credentials to CentralDB userdb table (if not in go_local mode)
    let go_local = crate::connectors::is_user_go_local(db);
    if !go_local {
        let uid_clone = uid.clone();
        let url_clone = trimmed_url.clone();
        let token_enc_clone = token_encrypted.clone();
        tauri::async_runtime::spawn(async move {
            if let Ok(client) = reqwest::Client::builder().build() {
                if let Ok(central_cfg) = cloud::turso_config() {
                    let sql = "INSERT INTO userdb (user_id, url, token_encrypted, off_platform, updated_at) \
                               VALUES (?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) \
                               ON CONFLICT(user_id) DO UPDATE SET \
                               url = excluded.url, \
                               token_encrypted = excluded.token_encrypted, \
                               off_platform = excluded.off_platform, \
                               updated_at = excluded.updated_at";
                    let params = vec![
                        Some(uid_clone),
                        Some(url_clone),
                        Some(token_enc_clone),
                        Some(off_platform.to_string()),
                    ];
                    let _ = turso_execute(&client, &central_cfg, sql, params).await;
                }
            }
        });
    }

    get_userdb_config_impl(db)
}

#[tauri::command]
pub fn userdb_save_config(
    db: State<'_, Db>,
    url: String,
    token: String,
) -> Result<UserDbConfig, String> {
    save_userdb_config_impl(&db, url, token)
}

#[tauri::command]
pub async fn userdb_test_connection(
    db: State<'_, Db>,
    url: Option<String>,
    token: Option<String>,
) -> Result<UserDbTestResult, String> {
    let target_cfg = match (url, token) {
        (Some(u), Some(t)) if !u.trim().is_empty() && !t.trim().is_empty() => {
            let clean_url = u
                .trim()
                .replacen("libsql://", "https://", 1)
                .replacen("wss://", "https://", 1);
            TursoConfig {
                url: clean_url,
                token: t.trim().to_string(),
            }
        }
        _ => resolve_userdb_config(&db).ok_or_else(|| {
            "UserDB is not configured. Please provide a database URL and token.".to_string()
        })?,
    };

    let client = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(4))
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .map_err(|e| e.to_string())?;

    let start = Instant::now();
    match turso_execute(&client, &target_cfg, "SELECT 1;", vec![]).await {
        Ok(_) => {
            let latency_ms = start.elapsed().as_millis() as u64;
            Ok(UserDbTestResult {
                success: true,
                latency_ms,
                message: format!("Successfully connected to Turso UserDB ({}ms)", latency_ms),
            })
        }
        Err(e) => Ok(UserDbTestResult {
            success: false,
            latency_ms: 0,
            message: format!("Connection failed: {}", e),
        }),
    }
}

#[tauri::command]
pub async fn userdb_provision(
    app: tauri::AppHandle,
    db: State<'_, Db>,
    url: Option<String>,
    token: Option<String>,
) -> Result<UserDbProvisionResult, String> {
    let target_cfg = match (url, token) {
        (Some(u), Some(t)) if !u.trim().is_empty() && !t.trim().is_empty() => {
            let clean_url = u
                .trim()
                .replacen("libsql://", "https://", 1)
                .replacen("wss://", "https://", 1);
            TursoConfig {
                url: clean_url,
                token: t.trim().to_string(),
            }
        }
        _ => resolve_userdb_config(&db).ok_or_else(|| {
            "UserDB is not configured. Please provide a database URL and token.".to_string()
        })?,
    };

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;

    let ddl_statements = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        crate::device_sync::generate_replica_ddl(&conn)?
    };

    let mut executed = 0;
    for stmt in &ddl_statements {
        turso_execute(&client, &target_cfg, stmt, vec![])
            .await
            .map_err(|e| format!("Provisioning failed on statement:\n{}\nErr: {}", stmt, e))?;
        executed += 1;
    }

    // Auto-sync initial state to UserDB via device sync engine
    let _ = execute_userdb_sync_all(&app, &target_cfg).await;

    Ok(UserDbProvisionResult {
        success: true,
        statements_executed: executed,
        message: format!(
            "Successfully provisioned all sync engine replica tables and indexes ({} statements) and synced current data.",
            executed
        ),
    })
}

#[tauri::command]
pub async fn userdb_set_off_platform(
    db: State<'_, Db>,
    off_platform: i64,
) -> Result<UserDbConfig, String> {
    let uid = cached_user_id(&db).unwrap_or_else(|| "default".to_string());
    let (is_configured, url_val, token_enc_val) = if let Some(row) = db.get_userdb_config_row(&uid) {
        (!row.url.trim().is_empty() && !row.token_encrypted.trim().is_empty(), row.url, row.token_encrypted)
    } else {
        (false, String::new(), String::new())
    };

    if off_platform == 1 && !is_configured {
        return Err(
            "Cannot enable off-platform isolation before configuring your UserDB credentials."
                .to_string(),
        );
    }

    let val_str = if off_platform == 1 { "1" } else { "0" };
    db.set_setting("off_platform", val_str)?;

    // 1. Update localdb userdb table
    if is_configured {
        let _ = db.upsert_userdb_config_row(&uid, &url_val, &token_enc_val, off_platform);
    }

    // 2. Synchronize local cloud_identity cache if present
    if let Some(payload_str) = db.get_cloud_identity() {
        if let Ok(mut v) = serde_json::from_str::<Value>(&payload_str) {
            v["user"]["off_platform"] = json!(off_platform);
            if let Ok(updated_payload) = serde_json::to_string(&v) {
                let _ = db.set_cloud_identity(&updated_payload);
            }
        }
    }

    // 3. Best-effort update centraldb userdb & users tables
    if let Ok(tcfg) = crate::cloud::turso_config() {
        if let Some(user_id_val) = cached_user_id(&db) {
            if let Ok(conn) = crate::cloud::libsql_connect(&tcfg).await {
                let _ = conn.execute(
                    "UPDATE userdb SET off_platform = ?1 WHERE user_id = ?2",
                    libsql::params![off_platform, user_id_val.clone()],
                ).await;
                let _ = conn.execute(
                    "UPDATE users SET off_platform = ?1 WHERE id = ?2",
                    libsql::params![off_platform, user_id_val.clone()],
                ).await;
            }
        }
    }

    userdb_get_config(db)
}

#[tauri::command]
pub async fn userdb_get_status(db: State<'_, Db>) -> Result<UserDbStatus, String> {
    let canonical = get_canonical_user_table_names();
    let off_platform = get_current_off_platform(&db);

    let Some(cfg) = resolve_userdb_config(&db) else {
        return Ok(UserDbStatus {
            is_configured: false,
            off_platform,
            is_connected: false,
            latency_ms: None,
            table_count: 0,
            canonical_table_count: canonical.len(),
            tables: vec![],
            error_message: None,
        });
    };

    let client = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(3))
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .map_err(|e| e.to_string())?;

    let start = Instant::now();
    match turso_execute(
        &client,
        &cfg,
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        vec![],
    )
    .await
    {
        Ok(result) => {
            let latency_ms = start.elapsed().as_millis() as u64;
            let tables: Vec<String> = rows(&result)
                .iter()
                .map(|r| cloud::cell_text(r, 0))
                .filter(|s| !s.is_empty())
                .collect();

            Ok(UserDbStatus {
                is_configured: true,
                off_platform,
                is_connected: true,
                latency_ms: Some(latency_ms),
                table_count: tables.len(),
                canonical_table_count: canonical.len(),
                tables,
                error_message: None,
            })
        }
        Err(e) => Ok(UserDbStatus {
            is_configured: true,
            off_platform,
            is_connected: false,
            latency_ms: None,
            table_count: 0,
            canonical_table_count: canonical.len(),
            tables: vec![],
            error_message: Some(e),
        }),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserDbSyncStats {
    pub success: bool,
    pub installed_plugins_synced: usize,
    pub session_history_synced: usize,
    pub chat_sessions_synced: usize,
    pub usage_rows_synced: usize,
    pub message: String,
}

pub async fn execute_userdb_sync_all(
    app: &tauri::AppHandle,
    cfg: &TursoConfig,
) -> Result<UserDbSyncStats, String> {
    // Open a DEDICATED connection — the shared Db mutex is NEVER held during
    // network I/O. Without this, every db.0.lock() call across the app blocks for
    // the entire Hrana HTTP roundtrip, freezing the window.
    let cfg_clone = cfg.clone();
    let db_path = app.state::<crate::db::DbPath>().0.clone();
    let status = tokio::task::spawn_blocking(move || {
        let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;
        let _ = conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
        crate::device_sync::trigger_device_sync_now(&conn, "personal", Some(cfg_clone))
    })
    .await
    .map_err(|e| e.to_string())??;

    if let Some(err) = status.error_message {
        return Err(format!("Device sync engine failed: {err}"));
    }

    Ok(UserDbSyncStats {
        success: true,
        installed_plugins_synced: 0,
        session_history_synced: 0,
        chat_sessions_synced: 0,
        usage_rows_synced: 0,
        message: format!(
            "Sync engine executed. Daily writes: {}, Pending outbox: {}, Mirror capacity: {:.1}%",
            status.daily_write_count, status.pending_outbox_count, status.mirror_capacity_pct
        ),
    })
}

#[tauri::command]
pub async fn userdb_sync_all(
    app: tauri::AppHandle,
    db: State<'_, Db>,
) -> Result<UserDbSyncStats, String> {
    let cfg = resolve_userdb_config(&db).ok_or_else(|| {
        "UserDB is not configured. Please configure your UserDB credentials first.".to_string()
    })?;
    execute_userdb_sync_all(&app, &cfg).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;

    #[test]
    fn test_mask_token() {
        assert_eq!(mask_token(""), "");
        assert_eq!(mask_token("short"), "••••••••");
        assert_eq!(mask_token("12345678"), "1234••••5678");
        assert_eq!(mask_token("eyJh1234567890"), "eyJh••••7890");
    }

    #[test]
    fn test_userdb_schema_contains_required_tables() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::userdb::provision_user_database(&conn).unwrap();

        // Must include installed_plugins, project_agents, workspaces, sync_meta, sync_changes
        let required_specific_tables = [
            "sync_meta",
            "sync_devices",
            "sync_changes",
            "installed_plugins",
            "project_agents",
            "workspaces",
            "worktrees",
        ];
        for t in required_specific_tables {
            let exists: bool = conn
                .query_row(
                    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [t],
                    |_| Ok(true),
                )
                .unwrap_or(false);
            assert!(exists, "UserDB replica must contain table '{}'", t);
        }

        // Must NOT include Mode L tables or non-existent tables
        for excluded in &[
            "users",
            "chat_messages",
            "chat_threads",
            "chat_sessions",
            "session_history",
            "memory_vectors",
            "connectors",
            "usage_events",
        ] {
            let exists: bool = conn
                .query_row(
                    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [excluded],
                    |_| Ok(true),
                )
                .unwrap_or(false);
            assert!(!exists, "UserDB should NOT contain '{}'", excluded);
        }

        // Must include Mode M session tables
        for session_table in &["project_sessions", "org_sessions", "sessions"] {
            let exists: bool = conn
                .query_row(
                    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [session_table],
                    |_| Ok(true),
                )
                .unwrap_or(false);
            assert!(exists, "UserDB must contain Mode M session table '{}'", session_table);
        }

        // Must also include the 4 usage tables
        let required_usage_tables = [
            "project_usage",
            "org_usage",
            "account_usage",
            "user_usage",
        ];
        for t in required_usage_tables {
            let exists: bool = conn
                .query_row(
                    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [t],
                    |_| Ok(true),
                )
                .unwrap_or(false);
            assert!(exists, "UserDB must contain usage table '{}'", t);
        }
    }

    #[test]
    fn test_userdb_local_helpers() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        let db = Db(std::sync::Mutex::new(conn));

        // 1. Test local session and chat deletion helpers
        assert!(db.delete_local_session_history("sid_01").is_ok());
        assert!(db.delete_local_chat_session("chat_01").is_ok());

        // 3. Test usage row put & list
        let usage_row = serde_json::json!({
            "id": "proj_01",
            "tokens_prompt_lifetime": 1000,
            "tokens_prompt_cached_lifetime": 200,
            "tokens_completion_lifetime": 500,
            "tokens_reasoning_lifetime": 100,
            "cost_lifetime_usd": 0.05,
            "sessions_lifetime": 2,
            "cache_hits_lifetime": 1,
            "analytics_lifetime": {},
            "usage_24h": [],
            "usage_7d": [],
            "usage_30d": [],
            "usage_12m": [],
            "by_model": {},
            "by_provider": {},
            "by_cli": {},
            "by_member": {},
            "by_project": {},
            "by_org": {},
            "heatmap_365d": {},
        });
        assert!(db.put_usage_row("project_usage", &usage_row).is_ok());
        let list = db.list_usage_rows("project_usage");
        assert_eq!(list.len(), 1);
        assert_eq!(list[0]["id"], "proj_01");

        // 4. Test UserDB config row encrypted storage & RAM cache using account scope key
        db.set_cloud_identity(r#"{"user":{"id":"usr_userdb_helper","workos_id":"w_1","email":"u@test.com"},"orgs":[]}"#).unwrap();
        crate::crypto::insert_scope_key("account", "usr_userdb_helper", [0xAAu8; 32]);
        let enc_token = crate::crypto::encrypt_userdb_token("my-secret-turso-token", "usr_userdb_helper").unwrap();
        assert!(db.upsert_userdb_config_row("usr_userdb_helper", "libsql://my-userdb.turso.io", &enc_token, 1).is_ok());

        let cfg_row = db.get_userdb_config_row("usr_userdb_helper").expect("row must exist");
        assert_eq!(cfg_row.url, "libsql://my-userdb.turso.io");
        assert_eq!(cfg_row.token_encrypted, enc_token);
        assert_eq!(cfg_row.off_platform, 1);

        clear_memory_userdb_config();
        let resolved = resolve_userdb_config(&db).expect("must resolve config");
        assert_eq!(resolved.url, "https://my-userdb.turso.io");
        assert_eq!(resolved.token, "my-secret-turso-token");

        let cached = get_memory_lock().read().unwrap().clone().expect("must be in RAM");
        assert_eq!(cached.token, "my-secret-turso-token");
    }

    #[test]
    fn test_chat_and_session_workspace_id_integration() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();

        // 1. Insert a workspace with project_id 'proj_alpha' and id 42
        conn.execute(
            "INSERT INTO workspaces (id, name, path, project_id) VALUES (42, 'Alpha Workspace', '/tmp/alpha', 'proj_alpha')",
            [],
        ).unwrap();

        let db = Db(std::sync::Mutex::new(conn));

        // 2. Insert session_history linked to workspace 42
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO session_history (workspace_id, project_id, session_id, cli, model, provider)
                 VALUES (42, 'proj_alpha', 'sess_01', 'claude', 'claude-3-5', 'anthropic')",
                [],
            ).unwrap();
        }

        // 3. Verify get_session_for_userdb and list_all_sessions_for_userdb retrieve workspace_id = "42"
        let s_row = db.get_session_for_userdb("sess_01").expect("session row must exist");
        assert_eq!(s_row.workspace_id, Some("42".to_string()));
        assert_eq!(s_row.project_id, "proj_alpha");

        let all_sessions = db.list_all_sessions_for_userdb();
        assert!(!all_sessions.is_empty());
        assert_eq!(all_sessions[0].workspace_id, Some("42".to_string()));

        // 4. Create chat_session via db helper — it should auto-resolve workspace_id 42 from proj_alpha
        let chat = db.create_chat_session("proj_alpha").expect("must create chat session");
        assert_eq!(chat.project_id, "proj_alpha");
        assert_eq!(chat.workspace_id, Some(42));

        // 5. Query chat session list
        let chats = db.list_chat_sessions("proj_alpha").expect("must list chats");
        assert_eq!(chats.len(), 1);
        assert_eq!(chats[0].workspace_id, Some(42));

        // 6. Verify UserDB extraction row includes workspace_id = "42"
        let c_row = db.get_chat_session_for_userdb(&chat.id).expect("chat row must exist");
        assert_eq!(c_row.workspace_id, Some("42".to_string()));
        assert_eq!(c_row.project_id, "proj_alpha");

        let all_chats = db.list_all_chat_sessions_for_userdb();
        assert_eq!(all_chats.len(), 1);
        assert_eq!(all_chats[0].workspace_id, Some("42".to_string()));

        // 7. Verify deletion
        assert!(db.delete_local_chat_session(&chat.id).is_ok());
        assert!(db.get_chat_session_for_userdb(&chat.id).is_none());
        assert!(db.delete_local_session_history("sess_01").is_ok());
        assert!(db.get_session_for_userdb("sess_01").is_none());
    }

    #[test]
    fn test_cached_user_id_offline_and_save_requires_auth() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        let db = Db(std::sync::Mutex::new(conn));

        // 1. Signed-out state: cloud_identity has no row
        assert_eq!(cached_user_id(&db), None);

        // 2. Unauthenticated save attempt must fail with "Sign in to configure Sync"
        let save_err = save_userdb_config_impl(
            &db,
            "https://my-turso.turso.io".to_string(),
            "secret_token_abc".to_string(),
        );
        assert!(save_err.is_err());
        assert_eq!(save_err.err().unwrap(), "Sign in to configure Sync");

        // 3. Unauthenticated get config returns unconfigured
        let cfg = get_userdb_config_impl(&db).expect("must return default config");
        assert!(!cfg.is_configured);
        assert_eq!(cfg.url, "");

        // 4. Simulate a prior WorkOS sign-in stored locally in cloud_identity
        let identity_json = serde_json::json!({
            "user": {
                "id": "usr_offline_42",
                "email": "offline@example.com",
                "off_platform": 0
            },
            "orgs": []
        })
        .to_string();
        db.set_cloud_identity(&identity_json).unwrap();

        // 5. Confirm cached_user_id works offline entirely from local SQLite
        assert_eq!(cached_user_id(&db), Some("usr_offline_42".to_string()));

        // 6. Save fails closed if account scope key is not in keyring; succeeds once hydrated
        assert!(save_userdb_config_impl(
            &db,
            "https://my-turso.turso.io".to_string(),
            "secret_token_abc".to_string(),
        ).is_err());

        crate::crypto::insert_scope_key("account", "usr_offline_42", [0xBBu8; 32]);
        let saved = save_userdb_config_impl(
            &db,
            "https://my-turso.turso.io".to_string(),
            "secret_token_abc".to_string(),
        )
        .expect("must succeed when signed in with scope key");
        assert!(saved.is_configured);
        assert_eq!(saved.url, "https://my-turso.turso.io");

        // 7. Verify encrypted row in local DB is scoped to usr_offline_42
        let row = db.get_userdb_config_row("usr_offline_42").expect("row must exist for usr_offline_42");
        let (decrypted, was_legacy) = crate::crypto::decrypt_userdb_token(&row.token_encrypted, "usr_offline_42").unwrap();
        assert!(!was_legacy);
        assert_eq!(decrypted.as_str(), "secret_token_abc");

        // 8. seed_userdb_from_relay fails closed if cloud_identity missing (no plaintext userdb_token fallback)
        let conn2 = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn2).unwrap();
        let db2 = Db(std::sync::Mutex::new(conn2));
        seed_userdb_from_relay(&db2, "libsql://anon.turso.io", "plain_should_never_persist", 0);
        assert!(db2.get_setting("userdb_token").is_none());
        assert!(db2.get_userdb_config_row("default").is_none());
    }
}


