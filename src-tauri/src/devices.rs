use crate::db::{Db, DbPath, Device};
use rusqlite::Connection;
use std::time::Duration;
use tauri::{AppHandle, Manager, State};

/// Spawns the background heartbeat for the current machine.
/// Sends an initial registration immediately, then pings every 10 minutes (600s).
/// This prevents Turso / SQLite write saturation while keeping presence accurate.
pub fn spawn_heartbeat(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        // Wait 2 seconds for app init to complete
        tokio::time::sleep(Duration::from_secs(2)).await;

        loop {
            let (db_opt, org_id_opt) = {
                let db = app.try_state::<Db>();
                if let Some(db) = db {
                    // Try to get active cloud org_id from cloud_identity or default
                    let org = db
                        .get_cloud_identity()
                        .and_then(|j| serde_json::from_str::<serde_json::Value>(&j).ok())
                        .and_then(|v| {
                            v["orgs"]
                                .as_array()
                                .and_then(|a| a.first())
                                .and_then(|o| o["id"].as_str().map(|s| s.to_string()))
                        })
                        .unwrap_or_else(|| "org_default".to_string());
                    (Some(db), Some(org))
                } else {
                    (None, None)
                }
            };

            if let (Some(db), Some(org_id)) = (db_opt, org_id_opt) {
                let _ = db.register_or_heartbeat_device(&org_id);
            }

            // Sleep 10 minutes (600s) between heartbeats
            tokio::time::sleep(Duration::from_secs(600)).await;
        }
    });
}

#[tauri::command]
pub fn list_devices(db: State<Db>, org_id: Option<String>) -> Result<Vec<Device>, String> {
    let org = org_id.unwrap_or_default();
    Ok(db.list_devices(&org))
}

#[tauri::command]
pub fn heartbeat_device(db: State<Db>, org_id: String) -> Result<Device, String> {
    db.register_or_heartbeat_device(&org_id)
}

#[tauri::command]
pub fn get_current_device_id(db: State<Db>) -> String {
    db.get_or_create_device_id()
}

#[tauri::command]
pub fn set_device_offline(db: State<Db>) -> Result<(), String> {
    db.set_device_offline()
}

#[tauri::command]
pub fn device_sync_get_status(
    db: State<Db>,
    target_id: Option<String>,
) -> Result<crate::device_sync::DeviceSyncFullStatus, String> {
    let is_configured = crate::userdb::resolve_userdb_config(&db).is_some();
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    crate::device_sync::get_device_sync_full_status(&conn, Some(target_id.as_deref().unwrap_or("personal")), is_configured)
}

#[tauri::command]
pub fn device_sync_list_conflicts(
    db: State<Db>,
) -> Result<Vec<crate::device_sync::SyncConflict>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    crate::device_sync::list_sync_conflicts(&conn)
}

#[tauri::command]
pub fn device_sync_restore_conflict(
    db: State<Db>,
    conflict_id: String,
) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    crate::device_sync::restore_sync_conflict(&conn, &conflict_id)
}

#[tauri::command]
pub fn device_sync_toggle_pause(
    db: State<Db>,
    target_id: Option<String>,
    paused: bool,
) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let tid = target_id.as_deref().unwrap_or("personal");
    crate::device_sync::toggle_sync_pause(&conn, tid, paused)
}

#[tauri::command]
pub async fn device_sync_trigger_sync(
    db: State<'_, Db>,
    db_path: State<'_, DbPath>,
    target_id: Option<String>,
) -> Result<crate::device_sync::DeviceSyncFullStatus, String> {
    let tid = target_id.unwrap_or_else(|| "personal".to_string());
    let userdb_cfg = crate::userdb::resolve_userdb_config(&db);
    let path = db_path.0.clone();

    // Open a DEDICATED connection — the shared Db mutex is NEVER held during
    // network I/O. Without this, every other Tauri command that calls db.0.lock()
    // blocks for the entire Hrana HTTP roundtrip, freezing the app window.
    tokio::task::spawn_blocking(move || {
        let conn = Connection::open(&path).map_err(|e| e.to_string())?;
        let _ = conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
        crate::device_sync::trigger_device_sync_now(&conn, &tid, userdb_cfg)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn device_sync_reset_database(
    db: State<'_, Db>,
    db_path: State<'_, DbPath>,
    target_id: Option<String>,
) -> Result<crate::device_sync::DeviceSyncFullStatus, String> {
    let tid = target_id.unwrap_or_else(|| "personal".to_string());
    let userdb_cfg = crate::userdb::resolve_userdb_config(&db).ok_or_else(|| {
        "Turso sync database is not configured. Please enter your database URL and token first.".to_string()
    })?;
    let path = db_path.0.clone();

    // Dedicated connection — no shared mutex held during network I/O.
    tokio::task::spawn_blocking(move || {
        let conn = Connection::open(&path).map_err(|e| e.to_string())?;
        let _ = conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
        let transport = crate::device_sync::HranaTransport::new(
            userdb_cfg.url.clone(),
            userdb_cfg.token.clone(),
        );
        crate::device_sync::reset_replica_database(&conn, &tid, &transport)?;
        crate::device_sync::trigger_device_sync_now(&conn, &tid, Some(userdb_cfg))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn device_sync_apply_deletions(
    db_path: State<'_, DbPath>,
    approval_id: String,
) -> Result<(), String> {
    let path = db_path.0.clone();

    tokio::task::spawn_blocking(move || {
        let conn = Connection::open(&path).map_err(|e| e.to_string())?;
        let _ = conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
        crate::device_sync::apply_blocked_deletions(&conn, &approval_id, None)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn device_sync_keep_files(
    db: State<'_, Db>,
    db_path: State<'_, DbPath>,
    approval_id: String,
) -> Result<(), String> {
    let userdb_cfg = crate::userdb::resolve_userdb_config(&db);
    let path = db_path.0.clone();

    // Dedicated connection — no shared mutex held during fetch_mirror_row network I/O.
    tokio::task::spawn_blocking(move || {
        let conn = Connection::open(&path).map_err(|e| e.to_string())?;
        let _ = conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
        let transport_opt = userdb_cfg
            .map(|cfg| crate::device_sync::HranaTransport::new(cfg.url, cfg.token));
        crate::device_sync::keep_blocked_files(
            &conn,
            &approval_id,
            transport_opt.as_ref().map(|t| t as &dyn crate::device_sync::SyncTransport),
        )
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn device_sync_set_write_multiplier(
    db: State<Db>,
    target_id: Option<String>,
    multiplier: i64,
) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let tid = target_id.as_deref().unwrap_or("default");
    crate::device_sync::set_sync_write_multiplier(&conn, tid, multiplier)
}

#[tauri::command]
pub fn link_workspace_folder_cmd(
    db: State<Db>,
    workspace_id: i64,
    new_path: String,
) -> Result<crate::device_sync::LinkFolderResult, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    crate::device_sync::link_workspace_folder(&conn, workspace_id, std::path::Path::new(&new_path))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::schema::localdb::provision_local_database;
    use rusqlite::Connection;
    use std::sync::Mutex;

    #[test]
    fn test_device_current_machine_registration_and_priority() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();
        let db = Db(Mutex::new(conn));

        // 1. Initial machine_id generation
        let machine_id = db.get_or_create_machine_id();
        assert!(!machine_id.is_empty());

        // 2. Register / heartbeat device
        let device = db.register_or_heartbeat_device("org_default").unwrap();
        assert_eq!(device.id, machine_id);
        assert!(device.is_current_machine);
        assert!(device.is_online);

        // 3. Manually add a remote device with is_current_machine = 0
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO devices (id, org_id, user_id, name, os, arch, is_online, is_current_machine)
                 VALUES ('remote_laptop', 'org_default', 'user_1', 'MacBook-Air', 'macos', 'aarch64', 1, 0)",
                [],
            ).unwrap();
        }

        // 4. list_devices must prioritize current machine first
        let devices = db.list_devices("org_default");
        assert_eq!(devices.len(), 2);
        assert_eq!(devices[0].id, machine_id);
        assert!(devices[0].is_current_machine);
        assert_eq!(devices[1].id, "remote_laptop");
        assert!(!devices[1].is_current_machine);

        // 5. get_or_create_device_id returns the is_current_machine = 1 row
        let retrieved_id = db.get_or_create_device_id();
        assert_eq!(retrieved_id, machine_id);
    }

    #[test]
    fn test_db_session_methods_crud() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();
        let db = Db(Mutex::new(conn));

        // Insert workspace
        {
            let conn = db.0.lock().unwrap();
            conn.execute("INSERT INTO workspaces (id, name, path) VALUES (1, 'Test WS', '/path/test')", []).unwrap();
        }

        // 1. insert_session_log (writes to project_sessions & sessions)
        let session = db.insert_session_log(
            1,
            "sess_01",
            ".superconsole/sessions/2026-10-04-test.md",
            None,
            Some("sess_uuid_1"),
            "2026-10-04",
            "claude",
            "claude-3-7-sonnet",
            0.045,
            1500,
            "Completed test session successfully",
        ).unwrap();
        assert_eq!(session.id, "sess_01");

        // 2. list_session_logs returns session from project_sessions
        let logs = db.list_session_logs(1);
        assert_eq!(logs.len(), 1);
        assert_eq!(logs[0].id, "sess_01");
        assert_eq!(logs[0].agent_name, "claude");

        // 3. get_session_log_by_session_id
        let by_id = db.get_session_log_by_session_id("sess_uuid_1");
        assert!(by_id.is_some());
        assert_eq!(by_id.unwrap().id, "sess_01");

        // 4. Org sessions CRUD
        let org_sess = db.insert_org_session_log(
            "org_sess_1",
            "org_test",
            ".superconsole/sessions/2026-10-04-sess_uuid_1.md",
            Some("prj_1"),
            Some("sess_uuid_1"),
            "2026-10-04",
            "claude",
            "claude-3-7",
            0.12,
            3000,
            "Org session summary",
        ).unwrap();
        assert_eq!(org_sess.id, "org_sess_1");
        assert_eq!(org_sess.file_name, "2026-10-04-sess_uuid_1.md");

        let org_logs = db.list_org_session_logs("org_test");
        assert_eq!(org_logs.len(), 1);
        assert_eq!(org_logs[0].id, "org_sess_1");

        // 5. Account sessions CRUD
        let acc_sess = db.insert_account_session_log(
            "acc_sess_1",
            "user_test",
            ".superconsole/sessions/2026-10-04-acc.md",
            None,
            Some("sess_uuid_1"),
            "2026-10-04",
            "codex",
            "codex-mini",
            0.01,
            500,
            "Account session summary",
        ).unwrap();
        assert_eq!(acc_sess.id, "acc_sess_1");

        let acc_logs = db.list_account_session_logs("user_test");
        assert_eq!(acc_logs.len(), 1);
        assert_eq!(acc_logs[0].id, "acc_sess_1");

        // 6. Delete operations
        assert!(db.delete_session_log_file("sess_01").is_ok());
        assert!(db.list_session_logs(1).is_empty());

        assert!(db.delete_org_session_log("org_sess_1").is_ok());
        assert!(db.list_org_session_logs("org_test").is_empty());

        assert!(db.delete_account_session_log("acc_sess_1").is_ok());
        assert!(db.list_account_session_logs("user_test").is_empty());
    }

    #[test]
    fn test_multi_org_device_visibility() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();
        let db = Db(Mutex::new(conn));

        // Sign in user 'alice' via cloud_identity with multiple orgs
        {
            let conn = db.0.lock().unwrap();
            let payload = serde_json::json!({
                "user": { "id": "alice_123", "email": "alice@example.com" },
                "orgs": [{ "id": "org_A" }, { "id": "org_B" }]
            });
            conn.execute(
                "INSERT OR REPLACE INTO cloud_identity (id, payload) VALUES (1, ?1)",
                [payload.to_string()],
            ).unwrap();
        }

        let my_machine_id = db.get_or_create_device_id();
        let _ = db.register_or_heartbeat_device("org_A").unwrap();

        // Add Alice's second device (e.g. desktop), registered under org_B
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO devices (id, org_id, user_id, name, os, arch, is_online, is_current_machine)
                 VALUES ('alices_desktop', 'org_B', 'alice_123', 'Alice-Studio', 'macos', 'aarch64', 1, 0)",
                [],
            ).unwrap();

            // Add Bob's device in org_A (teammate in org_A)
            conn.execute(
                "INSERT INTO devices (id, org_id, user_id, name, os, arch, is_online, is_current_machine)
                 VALUES ('bobs_laptop', 'org_A', 'bob_456', 'Bob-ThinkPad', 'linux', 'x86_64', 1, 0)",
                [],
            ).unwrap();

            // Add Charlie's device in org_C (unrelated third party)
            conn.execute(
                "INSERT INTO devices (id, org_id, user_id, name, os, arch, is_online, is_current_machine)
                 VALUES ('charlies_pc', 'org_C', 'charlie_789', 'Charlie-PC', 'windows', 'x86_64', 1, 0)",
                [],
            ).unwrap();
        }

        // When Alice is viewing org_A:
        // She should see:
        // 1. Her current device (my_machine_id, org_A, alice_123)
        // 2. Her second device (alices_desktop, org_B, alice_123) -> visible across orgs!
        // 3. Bob's device (bobs_laptop, org_A, bob_456) -> teammate in org_A!
        // She should NOT see charlies_pc (different user, different org).
        let devices = db.list_devices("org_A");
        assert_eq!(devices.len(), 3);
        let ids: Vec<&str> = devices.iter().map(|d| d.id.as_str()).collect();
        assert!(ids.contains(&my_machine_id.as_str()));
        assert!(ids.contains(&"alices_desktop"));
        assert!(ids.contains(&"bobs_laptop"));
        assert!(!ids.contains(&"charlies_pc"));
    }

    #[test]
    fn test_no_hosts_identifier_remains_in_schema_and_manifest() {
        // 1. Verify canonical tables list has 'devices' and not 'hosts'
        let local_tables = crate::db::schema::localdb::get_canonical_table_names();
        assert!(local_tables.contains(&"devices"), "Canonical tables must include 'devices'");
        assert!(!local_tables.contains(&"hosts"), "Canonical tables must NOT include 'hosts'");

        // 2. Verify userdb canonical tables list has 'devices' and not 'hosts'
        let user_tables = crate::db::schema::userdb::get_canonical_user_table_names();
        assert!(user_tables.contains(&"devices"), "Userdb canonical tables must include 'devices'");
        assert!(!user_tables.contains(&"hosts"), "Userdb canonical tables must NOT include 'hosts'");

        // 3. Verify manifest entries
        let manifest = crate::sync_manifest::get_sync_manifest();
        assert!(manifest.iter().any(|e| e.table_name == "devices"));
        assert!(!manifest.iter().any(|e| e.table_name == "hosts"));

        // 4. Verify live SQLite master after provisioning
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        let hosts_exists: bool = conn
            .query_row(
                "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'hosts'",
                [],
                |_| Ok(true),
            )
            .unwrap_or(false);
        assert!(!hosts_exists, "Table 'hosts' must NOT exist in provisioned database");

        let devices_exists: bool = conn
            .query_row(
                "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'devices'",
                [],
                |_| Ok(true),
            )
            .unwrap_or(false);
        assert!(devices_exists, "Table 'devices' must exist in provisioned database");
    }

    #[test]
    fn test_device_id_stable_across_restarts() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        let db = Db(Mutex::new(conn));

        let id1 = db.get_or_create_device_id();
        let id2 = db.get_or_create_device_id();
        assert_eq!(id1, id2, "device_id must remain stable across restarts");
    }

    #[test]
    fn test_copied_db_gets_new_device_id_and_does_not_take_over_original_jobs() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        crate::device_sync::provision_sync_bookkeeping(&conn).unwrap();
        let db = Db(Mutex::new(conn));

        let old_hw = "old_device_alpha_12345678901234".to_string();
        let new_hw = "new_device_bravo_12345678901234".to_string();

        // 1. Initialize DB with old_hw (scheme "hw1")
        let d_old = db.get_or_create_device_id_with_hw(Some(old_hw.clone()));
        assert_eq!(d_old, old_hw);

        // Populate references across all tables
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO env_vars (scope, scope_id, key, value, is_secret, user_id, updated_by) VALUES ('account', 'local', 'device_id', ?1, 0, 'system', 'system') ON CONFLICT(scope, scope_id, key) DO UPDATE SET value = excluded.value",
                [&old_hw],
            ).unwrap();
            conn.execute(
                "INSERT INTO env_vars (scope, scope_id, key, value, is_secret, user_id, updated_by) VALUES ('account', 'local', 'device_id_scheme', 'hw1', 0, 'system', 'system') ON CONFLICT(scope, scope_id, key) DO UPDATE SET value = excluded.value",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO devices (id, org_id, user_id, name, os, arch, is_online, is_current_machine) \
                 VALUES (?1, 'org_1', 'u1', 'MacBook Alpha', 'macos', 'arm64', 1, 1)",
                [&old_hw],
            ).unwrap();
            conn.execute(
                "INSERT INTO workspaces (id, name, path) VALUES (1, 'WS', '/ws')",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO session_history (id, workspace_id, session_id, cli, device_id) \
                 VALUES (1, 1, 's1', 'claude', ?1)",
                [&old_hw],
            ).unwrap();
            conn.execute(
                "INSERT INTO bot_approvals (id, agent_id, device_id) VALUES ('ba1', 'bot1', ?1)",
                [&old_hw],
            ).unwrap();
            conn.execute(
                "INSERT INTO jobs (id, workspace_id, name, command, schedule, device_id) \
                 VALUES (1, 1, 'job1', 'echo 1', '* * * * *', ?1)",
                [&old_hw],
            ).unwrap();
            conn.execute(
                "INSERT INTO sync_state (target_id, device_id, enabled) VALUES ('default', ?1, 1)",
                [&old_hw],
            ).unwrap();
            conn.execute(
                "INSERT INTO sync_row_ids (table_name, local_pk, sync_id, created_at) \
                 VALUES ('workspaces', 1, 'sync-ws-1', 1000)",
                [],
            ).unwrap();
        }

        // 2. Simulate copied database opened on new machine with new_hw (pre-login: uses local_env.key)
        let local_key_dir = tempfile::tempdir().unwrap();
        crate::crypto::load_or_create_local_env_key_in_dir(local_key_dir.path()).unwrap();
        let d_new = db.get_or_create_device_id_with_hw(Some(new_hw.clone()));
        assert_eq!(d_new, new_hw);

        // 3. Item 8: Verify a copied database creates a NEW device and does NOT rewrite jobs.device_id
        let conn = db.0.lock().unwrap();
        let setting_val: String = conn
            .query_row("SELECT value FROM env_vars WHERE scope = 'account' AND key = 'device_id' ORDER BY id DESC LIMIT 1", [], |r| r.get(0))
            .unwrap();
        assert!(
            crate::crypto::is_encrypted_env_value(&setting_val),
            "env_vars value must be stored encrypted, got {}",
            setting_val
        );
        let decrypted = crate::crypto::decrypt_env_var(&setting_val, "account", "local", "device_id").unwrap();
        assert_eq!(decrypted, new_hw);

        let dev_count: i64 = conn
            .query_row("SELECT count(*) FROM devices WHERE id = ?1 AND is_current_machine = 1", [&new_hw], |r| r.get(0))
            .unwrap();
        assert_eq!(dev_count, 1, "New device must be marked as current machine");

        let old_dev_count: i64 = conn
            .query_row("SELECT count(*) FROM devices WHERE id = ?1 AND is_current_machine = 0", [&old_hw], |r| r.get(0))
            .unwrap();
        assert_eq!(old_dev_count, 1, "Original device row must be preserved and not deleted");

        let job_device: String = conn
            .query_row("SELECT device_id FROM jobs WHERE id = 1", [], |r| r.get(0))
            .unwrap();
        assert_eq!(job_device, old_hw, "Copied database must never take over original device's jobs");

        let sync_device: String = conn
            .query_row("SELECT device_id FROM sync_state WHERE target_id = 'default'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(sync_device, new_hw);

        // 4. Assert sync_row_ids was KEPT completely untouched
        let sync_id: String = conn
            .query_row("SELECT sync_id FROM sync_row_ids WHERE table_name = 'workspaces' AND local_pk = 1", [], |r| r.get(0))
            .unwrap();
        assert_eq!(sync_id, "sync-ws-1");
    }

    #[test]
    fn test_legacy_device_id_upgrade_rewrites_all_references() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        crate::device_sync::provision_sync_bookkeeping(&conn).unwrap();
        let db = Db(Mutex::new(conn));

        let legacy_ulid = "01ARZ3NDEKTSV4RRFFQ69G5FAV".to_string();
        let new_hw = "hw_device_12345678901234567890".to_string();

        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT OR REPLACE INTO workspaces (id, name, path) VALUES (1, 'ws1', '/tmp/ws1')",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO env_vars (scope, scope_id, key, value, is_secret, user_id, updated_by) VALUES ('account', 'local', 'device_id', ?1, 0, 'system', 'system') ON CONFLICT(scope, scope_id, key) DO UPDATE SET value = excluded.value",
                [&legacy_ulid],
            ).unwrap();
            conn.execute(
                "INSERT INTO env_vars (scope, scope_id, key, value, is_secret, user_id, updated_by) VALUES ('account', 'local', 'device_id_scheme', 'legacy', 0, 'system', 'system') ON CONFLICT(scope, scope_id, key) DO UPDATE SET value = excluded.value",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO devices (id, org_id, user_id, name, os, arch, is_online, is_current_machine) \
                 VALUES (?1, 'org_1', 'u1', 'MacBook Legacy', 'macos', 'arm64', 1, 1)",
                [&legacy_ulid],
            ).unwrap();
            conn.execute(
                "INSERT INTO jobs (id, workspace_id, name, command, schedule, device_id) \
                 VALUES (1, 1, 'job1', 'echo 1', '* * * * *', ?1)",
                [&legacy_ulid],
            ).unwrap();
        }

        // Upgrade legacy ID to hardware ID on same machine
        let d = db.get_or_create_device_id_with_hw(Some(new_hw.clone()));
        assert_eq!(d, new_hw);

        let conn = db.0.lock().unwrap();
        let job_device: String = conn
            .query_row("SELECT device_id FROM jobs WHERE id = 1", [], |r| r.get(0))
            .unwrap();
        assert_eq!(job_device, new_hw, "Legacy upgrade must rewrite jobs.device_id to hardware id");
    }

    #[test]
    fn test_unreadable_os_id_falls_back_to_stable_ulid() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        let db = Db(Mutex::new(conn));

        // When OS machine ID cannot be read (None), generates a ULID once
        let id1 = db.get_or_create_device_id_with_hw(None);
        assert!(!id1.is_empty());

        // Subsequent runs without readable OS ID must return the same stored ULID
        let id2 = db.get_or_create_device_id_with_hw(None);
        assert_eq!(id1, id2, "Unreadable OS id must stably reuse stored fallback ID");
    }

    #[test]
    fn test_two_devices_with_same_name_stay_distinct() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        let db = Db(Mutex::new(conn));

        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO devices (id, org_id, user_id, name, os, arch, is_online, is_current_machine) \
                 VALUES ('dev_1111', 'org_1', 'u1', 'MacBook Air', 'macos', 'arm64', 1, 1)",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO devices (id, org_id, user_id, name, os, arch, is_online, is_current_machine) \
                 VALUES ('dev_2222', 'org_1', 'u1', 'MacBook Air', 'macos', 'arm64', 1, 0)",
                [],
            ).unwrap();
        }

        let devices = db.list_devices("org_1");
        assert_eq!(devices.len(), 2);
        assert_eq!(devices[0].name, devices[1].name);
        assert_ne!(devices[0].id, devices[1].id);
    }
}
