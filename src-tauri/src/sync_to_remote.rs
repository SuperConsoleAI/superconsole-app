//! sync_to_remote.rs — Direct Device-to-Device P2P Sync
//!
//! Synchronizes hardware devices, active host identity, sessions, and workspaces
//! directly between companion devices (e.g. iPad / mobile) and the host workstation (Mac).
//! Keeps device presence and real workstation workspace folder paths in sync
//! without polluting or requiring CentralDB.

use crate::db::Db;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClientDevicePayload {
    pub id: String,
    pub name: String,
    pub os: String,
    pub arch: String,
    pub ip_address: Option<String>,
    pub port: u16,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceSyncPayload {
    pub client_device: ClientDevicePayload,
    pub token: Option<String>,
}

pub async fn sync_with_remote_host(
    app: &AppHandle,
    host_url: &str,
    token: Option<&str>,
) -> Result<Value, String> {
    let db = app.state::<Db>();

    let local_id = db.get_or_create_machine_id();
    let local_name = db.get_machine_hostname();
    let local_os = std::env::consts::OS.to_string();
    let local_arch = std::env::consts::ARCH.to_string();
    let local_ip = crate::remote::get_local_ip();
    let local_port = crate::remote::DEFAULT_HTTP_PORT;

    let (local_workspaces, local_inbox, local_tasks, local_chat_sessions, local_session_history) = if let Ok(conn) = db.0.lock() {
        let _ = conn.execute_batch(
            "INSERT OR IGNORE INTO sync_row_ids (table_name, local_pk, sync_id, created_at)
             SELECT 'inbox', id, lower(hex(randomblob(16))), CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)
             FROM inbox;
             INSERT OR IGNORE INTO sync_row_ids (table_name, local_pk, sync_id, created_at)
             SELECT 'tasks', id, lower(hex(randomblob(16))), CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)
             FROM tasks;"
        );

        let ws_list = conn.prepare("SELECT id, name, path, cli, organization_id, org_id, project_id, local_path_hint FROM workspaces WHERE is_archived = 0")
            .and_then(|mut s| {
                let rows = s.query_map([], |r| {
                    Ok(json!({
                        "id": r.get::<_, i64>(0)?,
                        "name": r.get::<_, String>(1)?,
                        "path": r.get::<_, String>(2)?,
                        "cli": r.get::<_, String>(3)?,
                        "organization_id": r.get::<_, i64>(4)?,
                        "org_id": r.get::<_, Option<String>>(5)?,
                        "project_id": r.get::<_, Option<String>>(6)?,
                        "local_path_hint": r.get::<_, Option<String>>(7)?,
                    }))
                })?;
                Ok(rows.filter_map(Result::ok).collect::<Vec<_>>())
            }).unwrap_or_default();

        let inbox_list = conn.prepare("SELECT i.id, i.workspace_id, i.job_id, i.title, i.output, i.status, i.created_at, i.approval_id, i.project_id, i.worktree_id, i.device_id, i.user_id, COALESCE(s.sync_id, '') FROM inbox i LEFT JOIN sync_row_ids s ON s.table_name = 'inbox' AND s.local_pk = i.id ORDER BY i.created_at DESC LIMIT 200")
            .and_then(|mut s| {
                let rows = s.query_map([], |r| {
                    Ok(json!({
                        "id": r.get::<_, i64>(0)?,
                        "workspace_id": r.get::<_, i64>(1)?,
                        "job_id": r.get::<_, Option<i64>>(2)?,
                        "title": r.get::<_, String>(3)?,
                        "output": r.get::<_, String>(4)?,
                        "status": r.get::<_, String>(5)?,
                        "created_at": r.get::<_, String>(6)?,
                        "approval_id": r.get::<_, Option<String>>(7)?,
                        "project_id": r.get::<_, Option<String>>(8)?,
                        "worktree_id": r.get::<_, Option<String>>(9)?,
                        "device_id": r.get::<_, Option<String>>(10)?,
                        "user_id": r.get::<_, Option<String>>(11)?,
                        "sync_id": r.get::<_, Option<String>>(12)?,
                    }))
                })?;
                Ok(rows.filter_map(Result::ok).collect::<Vec<_>>())
            }).unwrap_or_default();

        let tasks_list = conn.prepare("SELECT t.id, t.workspace_id, t.title, t.description, t.status, t.priority, t.assignee, t.labels, t.source, t.target_mode, t.target_branch, t.session_id, t.created_at, t.updated_at, t.worktree_id, t.run_mode, t.default_cli, t.default_provider, t.default_model, t.effort, t.project_id, t.device_id, t.user_id, COALESCE(s.sync_id, '') FROM tasks t LEFT JOIN sync_row_ids s ON s.table_name = 'tasks' AND s.local_pk = t.id ORDER BY t.id DESC LIMIT 200")
            .and_then(|mut s| {
                let rows = s.query_map([], |r| {
                    Ok(json!({
                        "id": r.get::<_, i64>(0)?,
                        "workspace_id": r.get::<_, i64>(1)?,
                        "title": r.get::<_, String>(2)?,
                        "description": r.get::<_, String>(3)?,
                        "status": r.get::<_, String>(4)?,
                        "priority": r.get::<_, String>(5)?,
                        "assignee": r.get::<_, String>(6)?,
                        "labels": r.get::<_, String>(7)?,
                        "source": r.get::<_, String>(8)?,
                        "target_mode": r.get::<_, String>(9)?,
                        "target_branch": r.get::<_, Option<String>>(10)?,
                        "session_id": r.get::<_, Option<String>>(11)?,
                        "created_at": r.get::<_, String>(12)?,
                        "updated_at": r.get::<_, String>(13)?,
                        "worktree_id": r.get::<_, Option<String>>(14)?,
                        "run_mode": r.get::<_, String>(15)?,
                        "default_cli": r.get::<_, String>(16)?,
                        "default_provider": r.get::<_, String>(17)?,
                        "default_model": r.get::<_, String>(18)?,
                        "effort": r.get::<_, String>(19)?,
                        "project_id": r.get::<_, Option<String>>(20)?,
                        "device_id": r.get::<_, Option<String>>(21)?,
                        "user_id": r.get::<_, Option<String>>(22)?,
                        "sync_id": r.get::<_, Option<String>>(23)?,
                    }))
                })?;
                Ok(rows.filter_map(Result::ok).collect::<Vec<_>>())
            }).unwrap_or_default();

        let cs_list = conn.prepare("SELECT id, workspace_id, project_id, name, is_star, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, model, provider, user_id, device_id, created_at, updated_at FROM chat_sessions WHERE is_archived = 0 ORDER BY updated_at DESC LIMIT 300")
            .and_then(|mut s| {
                let rows = s.query_map([], |r| {
                    Ok(json!({
                        "id": r.get::<_, String>(0)?,
                        "workspace_id": r.get::<_, i64>(1)?,
                        "project_id": r.get::<_, String>(2)?,
                        "name": r.get::<_, Option<String>>(3)?,
                        "is_star": r.get::<_, i64>(4)?,
                        "tokens_prompt": r.get::<_, i64>(5)?,
                        "tokens_completion": r.get::<_, i64>(6)?,
                        "tokens_reasoning": r.get::<_, i64>(7)?,
                        "cost_usd": r.get::<_, f64>(8)?,
                        "model": r.get::<_, String>(9)?,
                        "provider": r.get::<_, String>(10)?,
                        "user_id": r.get::<_, Option<String>>(11)?,
                        "device_id": r.get::<_, Option<String>>(12)?,
                        "created_at": r.get::<_, String>(13)?,
                        "updated_at": r.get::<_, String>(14)?,
                    }))
                })?;
                Ok(rows.filter_map(Result::ok).collect::<Vec<_>>())
            }).unwrap_or_default();

        let sh_list = conn.prepare("SELECT workspace_id, project_id, session_id, cli, label, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, model, provider, user_id, device_id, started_at, ended_at FROM session_history WHERE is_archived = 0 ORDER BY started_at DESC LIMIT 300")
            .and_then(|mut s| {
                let rows = s.query_map([], |r| {
                    Ok(json!({
                        "workspace_id": r.get::<_, i64>(0)?,
                        "project_id": r.get::<_, Option<String>>(1)?,
                        "session_id": r.get::<_, String>(2)?,
                        "cli": r.get::<_, String>(3)?,
                        "label": r.get::<_, Option<String>>(4)?,
                        "tokens_prompt": r.get::<_, Option<i64>>(5)?,
                        "tokens_completion": r.get::<_, Option<i64>>(6)?,
                        "tokens_reasoning": r.get::<_, Option<i64>>(7)?,
                        "cost_usd": r.get::<_, Option<f64>>(8)?,
                        "model": r.get::<_, Option<String>>(9)?,
                        "provider": r.get::<_, Option<String>>(10)?,
                        "user_id": r.get::<_, Option<String>>(11)?,
                        "device_id": r.get::<_, Option<String>>(12)?,
                        "started_at": r.get::<_, String>(13)?,
                        "ended_at": r.get::<_, Option<String>>(14)?,
                    }))
                })?;
                Ok(rows.filter_map(Result::ok).collect::<Vec<_>>())
            }).unwrap_or_default();

        (ws_list, inbox_list, tasks_list, cs_list, sh_list)
    } else {
        (vec![], vec![], vec![], vec![], vec![])
    };

    let payload = json!({
        "client_device": {
            "id": local_id,
            "name": local_name,
            "os": local_os,
            "arch": local_arch,
            "ip_address": local_ip,
            "port": local_port,
        },
        "workspaces": local_workspaces,
        "inbox": local_inbox,
        "tasks": local_tasks,
        "chat_sessions": local_chat_sessions,
        "session_history": local_session_history,
        "token": token
    });

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(5))
        .build()
        .map_err(|e| e.to_string())?;

    let trimmed = host_url.trim_end_matches('/');
    let target = format!("{}/api/remote/sync", trimmed);

    let mut req = client.post(&target).json(&payload);
    if let Some(tok) = token {
        if !tok.trim().is_empty() {
            req = req
                .header("Authorization", format!("Bearer {}", tok))
                .header("x-superconsole-token", tok);
        }
    }

    let res = req
        .send()
        .await
        .map_err(|e| format!("Failed to connect to {}: {}", target, e))?;

    if !res.status().is_success() {
        return Err(format!("Host returned error status {}", res.status()));
    }

    let data = res.json::<Value>().await.map_err(|e| e.to_string())?;

    let host_id = data.get("host_device")
        .and_then(|h| h["id"].as_str())
        .unwrap_or("")
        .to_string();

    // 1. Process host device info and upsert into local SQLite devices table
    if let Some(host_dev) = data.get("host_device") {
        let dev_id = host_dev["id"].as_str().unwrap_or_default();
        let dev_name = host_dev["name"].as_str().unwrap_or("Host Machine");
        let dev_os = host_dev["os"].as_str().unwrap_or("macos");
        let dev_arch = host_dev["arch"].as_str().unwrap_or("aarch64");
        let dev_ip = host_dev["ip_address"].as_str().or(Some(trimmed));
        let dev_port = host_dev["port"].as_u64().unwrap_or(1420) as i64;
        let dev_org = host_dev["org_id"].as_str().unwrap_or("personal");
        let dev_user = host_dev["user_id"].as_str().unwrap_or("");

        if !dev_id.is_empty() {
            if let Ok(conn) = db.0.lock() {
                let _ = conn.execute(
                    "INSERT INTO devices (id, org_id, user_id, name, os, arch, ip_address, port, is_online, is_current_machine, last_seen_at)
                     VALUES (?1, ?7, ?8, ?2, ?3, ?4, ?5, ?6, 1, 0, datetime('now'))
                     ON CONFLICT(id) DO UPDATE SET
                       name = excluded.name,
                       os = excluded.os,
                       arch = excluded.arch,
                       ip_address = COALESCE(excluded.ip_address, devices.ip_address),
                       port = excluded.port,
                       org_id = excluded.org_id,
                       user_id = excluded.user_id,
                       is_online = 1,
                       last_seen_at = datetime('now')",
                    rusqlite::params![
                        dev_id,
                        dev_name,
                        dev_os,
                        dev_arch,
                        dev_ip,
                        dev_port,
                        dev_org,
                        dev_user,
                    ],
                );
            }
        }
    }

    // 2. Process remote workspaces and upsert into local SQLite workspaces table
    if let Some(workspaces) = data.get("workspaces").and_then(|w| w.as_array()) {
        if let Ok(conn) = db.0.lock() {
            for ws in workspaces {
                let ws_id = ws["id"].as_i64();
                let ws_name = ws["name"].as_str().unwrap_or("");
                let ws_path = ws["path"].as_str().unwrap_or("");
                let ws_cli = ws["cli"].as_str().unwrap_or("shell");
                let org_id = ws["org_id"].as_str().or_else(|| ws["orgId"].as_str()).unwrap_or("personal");
                let project_id = ws["project_id"].as_str().or_else(|| ws["projectId"].as_str());

                if let Some(pid) = project_id {
                    let local_existing: Option<i64> = conn
                        .query_row(
                            "SELECT id FROM workspaces WHERE project_id = ?1",
                            [pid],
                            |r| r.get(0),
                        )
                        .ok();
                    if let Some(existing_id) = local_existing {
                        let _ = conn.execute(
                            "UPDATE workspaces SET name = ?1, cli = ?2, org_id = ?3, local_path_hint = ?4 WHERE id = ?5",
                            rusqlite::params![ws_name, ws_cli, org_id, ws_path, existing_id],
                        );
                        continue;
                    }
                }

                if let Some(id) = ws_id {
                    let _ = conn.execute(
                        "INSERT INTO workspaces (id, name, path, cli, organization_id, org_id, project_id, local_path_hint)
                         VALUES (?1, ?2, ?3, ?4, 1, ?5, ?6, ?7)
                         ON CONFLICT(id) DO UPDATE SET
                           name = excluded.name,
                           cli = excluded.cli,
                           org_id = excluded.org_id,
                           project_id = excluded.project_id,
                           local_path_hint = excluded.path",
                        rusqlite::params![
                            id,
                            ws_name,
                            ws_path,
                            ws_cli,
                            org_id,
                            project_id,
                            ws_path,
                        ],
                    );
                }
            }

            // Reconcile archived/deleted workspaces: if a workspace has local_path_hint (remote origin) and was removed from remote active list, mark archived
            let remote_pids: Vec<&str> = workspaces.iter().filter_map(|w| w["project_id"].as_str().or_else(|| w["projectId"].as_str())).collect();
            if !remote_pids.is_empty() {
                let placeholders = remote_pids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
                let archive_sql = format!(
                    "UPDATE workspaces SET is_archived = 1 WHERE local_path_hint IS NOT NULL AND local_path_hint != '' AND project_id IS NOT NULL AND project_id NOT IN ({})",
                    placeholders
                );
                let params_ref: Vec<&dyn rusqlite::ToSql> = remote_pids.iter().map(|s| s as &dyn rusqlite::ToSql).collect();
                let _ = conn.execute(&archive_sql, params_ref.as_slice());
            }
        }
        let _ = app.emit("workspaces-changed", ());
    }

    // 3. Process remote inbox items and upsert into local SQLite inbox table
    if let Some(inbox) = data.get("inbox").and_then(|i| i.as_array()) {
        if let Ok(conn) = db.0.lock() {
            let _guard = crate::device_sync::LoopGuard::enter(&conn);
            // Reconcile deletions: remove any local inbox items attributed to this host that are no longer on the host
            let remote_sync_ids: Vec<&str> = inbox.iter().filter_map(|item| item["sync_id"].as_str().filter(|s| !s.is_empty())).collect();
            let remote_ids: Vec<i64> = inbox.iter().filter_map(|item| item["id"].as_i64()).collect();
            if !host_id.is_empty() {
                if !remote_sync_ids.is_empty() {
                    let placeholders = remote_sync_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
                    let delete_sql = format!(
                        "DELETE FROM inbox WHERE device_id = ?1 AND id NOT IN (SELECT local_pk FROM sync_row_ids WHERE table_name = 'inbox' AND sync_id IN ({}))",
                        placeholders
                    );
                    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(host_id.clone())];
                    for sid in &remote_sync_ids {
                        params.push(Box::new(*sid));
                    }
                    let params_ref: Vec<&dyn rusqlite::ToSql> = params.iter().map(|b| b.as_ref()).collect();
                    let _ = conn.execute(&delete_sql, params_ref.as_slice());
                } else if !remote_ids.is_empty() {
                    let placeholders = remote_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
                    let delete_sql = format!(
                        "DELETE FROM inbox WHERE device_id = ?1 AND id NOT IN ({})",
                        placeholders
                    );
                    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(host_id.clone())];
                    for rid in &remote_ids {
                        params.push(Box::new(*rid));
                    }
                    let params_ref: Vec<&dyn rusqlite::ToSql> = params.iter().map(|b| b.as_ref()).collect();
                    let _ = conn.execute(&delete_sql, params_ref.as_slice());
                } else {
                    let _ = conn.execute(
                        "DELETE FROM inbox WHERE device_id = ?1",
                        rusqlite::params![host_id],
                    );
                }
            }

            for item in inbox {
                let ws_id = item["workspace_id"].as_i64();
                let job_id = item["job_id"].as_i64();
                let title = item["title"].as_str().unwrap_or("");
                let output = item["output"].as_str().unwrap_or("");
                let status = item["status"].as_str().unwrap_or("unread");
                let created_at = item["created_at"].as_str().unwrap_or("");
                let approval_id = item["approval_id"].as_str();
                let project_id = item["project_id"].as_str();
                let worktree_id = item["worktree_id"].as_str();
                let device_id = item["device_id"].as_str().filter(|d| !d.is_empty()).unwrap_or(&host_id);
                let user_id = item["user_id"].as_str();
                let sync_id = item["sync_id"].as_str().filter(|s| !s.is_empty());

                let local_ws_id: i64 = if let Some(pid) = project_id {
                    conn.query_row(
                        "SELECT id FROM workspaces WHERE project_id = ?1",
                        [pid],
                        |r| r.get(0),
                    ).unwrap_or_else(|_| ws_id.unwrap_or(1))
                } else {
                    ws_id.unwrap_or(1)
                };

                let existing_pk: Option<i64> = if let Some(sid) = sync_id {
                    conn.query_row(
                        "SELECT local_pk FROM sync_row_ids WHERE table_name = 'inbox' AND sync_id = ?1",
                        [sid],
                        |r| r.get(0),
                    ).ok()
                } else {
                    None
                }.or_else(|| {
                    if let Some(appr) = approval_id.filter(|a| !a.is_empty()) {
                        conn.query_row(
                            "SELECT id FROM inbox WHERE approval_id = ?1 LIMIT 1",
                            [appr],
                            |r| r.get(0),
                        ).ok()
                    } else {
                        None
                    }
                });

                let safe_title = crate::db::Db::redact_sensitive_patterns(title);
                let safe_output = crate::db::Db::redact_sensitive_patterns(output);
                if let Some(pk) = existing_pk {
                    let _ = conn.execute(
                        "UPDATE inbox SET workspace_id = ?1, job_id = ?2, title = ?3, output = ?4, status = ?5, approval_id = ?6, project_id = ?7, worktree_id = ?8, device_id = ?9, user_id = ?10 WHERE id = ?11",
                        rusqlite::params![
                            local_ws_id, job_id, safe_title, safe_output, status, approval_id, project_id, worktree_id, device_id, user_id, pk
                        ],
                    );
                } else {
                    let _ = conn.execute(
                        "INSERT INTO inbox (workspace_id, job_id, title, output, status, created_at, approval_id, project_id, worktree_id, device_id, user_id)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                        rusqlite::params![
                            local_ws_id, job_id, safe_title, safe_output, status,
                            if created_at.is_empty() { "datetime('now')" } else { created_at },
                            approval_id, project_id, worktree_id, device_id, user_id,
                        ],
                    );
                    let new_pk = conn.last_insert_rowid();
                    if let Some(sid) = sync_id {
                        let _ = conn.execute(
                            "INSERT OR REPLACE INTO sync_row_ids (table_name, local_pk, sync_id, created_at)
                             VALUES ('inbox', ?1, ?2, CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))",
                            rusqlite::params![new_pk, sid],
                        );
                    }
                }
            }
        }
        let _ = app.emit("inbox-new", ());
    }

    // 4. Process remote tasks and upsert into local SQLite tasks table
    if let Some(tasks) = data.get("tasks").and_then(|t| t.as_array()) {
        if let Ok(conn) = db.0.lock() {
            let _guard = crate::device_sync::LoopGuard::enter(&conn);
            // Reconcile deletions: remove any local tasks attributed to this host that are no longer on the host
            let remote_sync_ids: Vec<&str> = tasks.iter().filter_map(|item| item["sync_id"].as_str().filter(|s| !s.is_empty())).collect();
            let remote_ids: Vec<i64> = tasks.iter().filter_map(|item| item["id"].as_i64()).collect();
            if !host_id.is_empty() {
                if !remote_sync_ids.is_empty() {
                    let placeholders = remote_sync_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
                    let delete_sql = format!(
                        "DELETE FROM tasks WHERE device_id = ?1 AND id NOT IN (SELECT local_pk FROM sync_row_ids WHERE table_name = 'tasks' AND sync_id IN ({}))",
                        placeholders
                    );
                    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(host_id.clone())];
                    for sid in &remote_sync_ids {
                        params.push(Box::new(*sid));
                    }
                    let params_ref: Vec<&dyn rusqlite::ToSql> = params.iter().map(|b| b.as_ref()).collect();
                    let _ = conn.execute(&delete_sql, params_ref.as_slice());
                } else if !remote_ids.is_empty() {
                    let placeholders = remote_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
                    let delete_sql = format!(
                        "DELETE FROM tasks WHERE device_id = ?1 AND id NOT IN ({})",
                        placeholders
                    );
                    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(host_id.clone())];
                    for rid in &remote_ids {
                        params.push(Box::new(*rid));
                    }
                    let params_ref: Vec<&dyn rusqlite::ToSql> = params.iter().map(|b| b.as_ref()).collect();
                    let _ = conn.execute(&delete_sql, params_ref.as_slice());
                } else {
                    let _ = conn.execute(
                        "DELETE FROM tasks WHERE device_id = ?1",
                        rusqlite::params![host_id],
                    );
                }
            }

            for task in tasks {
                let ws_id = task["workspace_id"].as_i64();
                let title = task["title"].as_str().unwrap_or("");
                let description = task["description"].as_str().unwrap_or("");
                let status = task["status"].as_str().unwrap_or("backlog");
                let priority = task["priority"].as_str().unwrap_or("medium");
                let assignee = task["assignee"].as_str().unwrap_or("");
                let labels = task["labels"].as_str().unwrap_or("[]");
                let source = task["source"].as_str().unwrap_or("local");
                let target_mode = task["target_mode"].as_str().unwrap_or("direct");
                let target_branch = task["target_branch"].as_str();
                let session_id = task["session_id"].as_str();
                let created_at = task["created_at"].as_str().unwrap_or("");
                let updated_at = task["updated_at"].as_str().unwrap_or("");
                let worktree_id = task["worktree_id"].as_str();
                let run_mode = task["run_mode"].as_str().unwrap_or("cli");
                let default_cli = task["default_cli"].as_str().unwrap_or("");
                let default_provider = task["default_provider"].as_str().unwrap_or("");
                let default_model = task["default_model"].as_str().unwrap_or("");
                let effort = task["effort"].as_str().unwrap_or("");
                let project_id = task["project_id"].as_str();
                let device_id = task["device_id"].as_str().filter(|d| !d.is_empty()).unwrap_or(&host_id);
                let user_id = task["user_id"].as_str();
                let sync_id = task["sync_id"].as_str().filter(|s| !s.is_empty());

                let local_ws_id: i64 = if let Some(pid) = project_id {
                    conn.query_row(
                        "SELECT id FROM workspaces WHERE project_id = ?1",
                        [pid],
                        |r| r.get(0),
                    ).unwrap_or_else(|_| ws_id.unwrap_or(1))
                } else {
                    ws_id.unwrap_or(1)
                };

                let existing_pk: Option<i64> = if let Some(sid) = sync_id {
                    conn.query_row(
                        "SELECT local_pk FROM sync_row_ids WHERE table_name = 'tasks' AND sync_id = ?1",
                        [sid],
                        |r| r.get(0),
                    ).ok()
                } else {
                    None
                }.or_else(|| {
                    if let Some(sess) = session_id.filter(|s| !s.is_empty()) {
                        conn.query_row(
                            "SELECT id FROM tasks WHERE session_id = ?1 LIMIT 1",
                            [sess],
                            |r| r.get(0),
                        ).ok()
                    } else {
                        None
                    }
                });

                if let Some(pk) = existing_pk {
                    let _ = conn.execute(
                        "UPDATE tasks SET workspace_id = ?1, title = ?2, description = ?3, status = ?4, priority = ?5, assignee = ?6, labels = ?7, source = ?8, target_mode = ?9, target_branch = ?10, session_id = ?11, updated_at = ?12, worktree_id = ?13, run_mode = ?14, default_cli = ?15, default_provider = ?16, default_model = ?17, effort = ?18, project_id = ?19, device_id = ?20, user_id = ?21 WHERE id = ?22",
                        rusqlite::params![
                            local_ws_id, title, description, status, priority, assignee, labels, source, target_mode, target_branch, session_id,
                            if updated_at.is_empty() { "datetime('now')" } else { updated_at },
                            worktree_id, run_mode, default_cli, default_provider, default_model, effort, project_id, device_id, user_id, pk
                        ],
                    );
                } else {
                    let _ = conn.execute(
                        "INSERT INTO tasks (workspace_id, title, description, status, priority, assignee, labels, source, target_mode, target_branch, session_id, created_at, updated_at, worktree_id, run_mode, default_cli, default_provider, default_model, effort, project_id, device_id, user_id)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22)",
                        rusqlite::params![
                            local_ws_id, title, description, status, priority, assignee, labels, source, target_mode, target_branch, session_id,
                            if created_at.is_empty() { "datetime('now')" } else { created_at },
                            if updated_at.is_empty() { "datetime('now')" } else { updated_at },
                            worktree_id, run_mode, default_cli, default_provider, default_model, effort, project_id, device_id, user_id
                        ],
                    );
                    let new_pk = conn.last_insert_rowid();
                    if let Some(sid) = sync_id {
                        let _ = conn.execute(
                            "INSERT OR REPLACE INTO sync_row_ids (table_name, local_pk, sync_id, created_at)
                             VALUES ('tasks', ?1, ?2, CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))",
                            rusqlite::params![new_pk, sid],
                        );
                    }
                }
            }
        }
        let _ = app.emit("tasks-changed", ());
    }

    // 5. Process remote chat sessions and upsert into local SQLite chat_sessions table
    if let Some(chat_sessions) = data.get("chat_sessions").and_then(|c| c.as_array()) {
        if let Ok(conn) = db.0.lock() {
            // Reconcile deletions: remove any local chat sessions attributed to this host that are no longer on the host
            let remote_ids: Vec<&str> = chat_sessions.iter().filter_map(|item| item["id"].as_str()).collect();
            if !host_id.is_empty() {
                if !remote_ids.is_empty() {
                    let placeholders = remote_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
                    let delete_sql = format!(
                        "DELETE FROM chat_sessions WHERE device_id = ?1 AND id NOT IN ({})",
                        placeholders
                    );
                    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(host_id.clone())];
                    for rid in &remote_ids {
                        params.push(Box::new(*rid));
                    }
                    let params_ref: Vec<&dyn rusqlite::ToSql> = params.iter().map(|b| b.as_ref()).collect();
                    let _ = conn.execute(&delete_sql, params_ref.as_slice());
                } else {
                    let _ = conn.execute(
                        "DELETE FROM chat_sessions WHERE device_id = ?1",
                        rusqlite::params![host_id],
                    );
                }
            }

            for cs in chat_sessions {
                let id = cs["id"].as_str().unwrap_or("");
                let ws_id = cs["workspace_id"].as_i64();
                let proj_id = cs["project_id"].as_str().unwrap_or("");
                let name = cs["name"].as_str();
                let is_star = cs["is_star"].as_i64().unwrap_or(0);
                let tokens_prompt = cs["tokens_prompt"].as_i64().unwrap_or(0);
                let tokens_completion = cs["tokens_completion"].as_i64().unwrap_or(0);
                let tokens_reasoning = cs["tokens_reasoning"].as_i64().unwrap_or(0);
                let cost_usd = cs["cost_usd"].as_f64().unwrap_or(0.0);
                let model = cs["model"].as_str().unwrap_or("");
                let provider = cs["provider"].as_str().unwrap_or("");
                let user_id = cs["user_id"].as_str();
                let cs_device = cs["device_id"].as_str();
                let device_id = if cs_device.is_some() && !cs_device.unwrap().is_empty() {
                    cs_device.unwrap()
                } else if !host_id.is_empty() {
                    &host_id
                } else {
                    ""
                };
                let created_at = cs["created_at"].as_str().unwrap_or("");
                let updated_at = cs["updated_at"].as_str().unwrap_or("");

                let local_ws_id: i64 = if !proj_id.is_empty() {
                    conn.query_row(
                        "SELECT id FROM workspaces WHERE project_id = ?1",
                        [proj_id],
                        |r| r.get(0),
                    ).unwrap_or_else(|_| ws_id.unwrap_or(1))
                } else {
                    ws_id.unwrap_or(1)
                };

                if !id.is_empty() && !proj_id.is_empty() {
                    let _ = conn.execute(
                        "INSERT INTO chat_sessions (id, workspace_id, project_id, name, is_star, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, model, provider, user_id, device_id, created_at, updated_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
                         ON CONFLICT(id) DO UPDATE SET
                           name = COALESCE(excluded.name, chat_sessions.name),
                           is_star = excluded.is_star,
                           tokens_prompt = excluded.tokens_prompt,
                           tokens_completion = excluded.tokens_completion,
                           tokens_reasoning = excluded.tokens_reasoning,
                           cost_usd = excluded.cost_usd,
                           model = excluded.model,
                           provider = excluded.provider,
                           user_id = excluded.user_id,
                           device_id = excluded.device_id,
                           updated_at = excluded.updated_at",
                        rusqlite::params![
                            id,
                            local_ws_id,
                            proj_id,
                            name,
                            is_star,
                            tokens_prompt,
                            tokens_completion,
                            tokens_reasoning,
                            cost_usd,
                            model,
                            provider,
                            user_id,
                            device_id,
                            if created_at.is_empty() { "datetime('now')" } else { created_at },
                            if updated_at.is_empty() { "datetime('now')" } else { updated_at },
                        ],
                    );
                }
            }
        }
        let _ = app.emit("chat-sessions-changed", ());
    }

    // 6. Process remote session history (CLI / bot sessions) and upsert into local SQLite session_history table
    if let Some(session_history) = data.get("session_history").and_then(|s| s.as_array()) {
        if let Ok(conn) = db.0.lock() {
            // Reconcile deletions: remove local session history attributed to this host that is no longer on the host
            let remote_sh_ids: Vec<&str> = session_history.iter().filter_map(|item| item["session_id"].as_str()).collect();
            if !host_id.is_empty() {
                if !remote_sh_ids.is_empty() {
                    let placeholders = remote_sh_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
                    let delete_sql = format!(
                        "DELETE FROM session_history WHERE device_id = ?1 AND session_id NOT IN ({})",
                        placeholders
                    );
                    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(host_id.clone())];
                    for rid in &remote_sh_ids {
                        params.push(Box::new(*rid));
                    }
                    let params_ref: Vec<&dyn rusqlite::ToSql> = params.iter().map(|b| b.as_ref()).collect();
                    let _ = conn.execute(&delete_sql, params_ref.as_slice());
                } else {
                    let _ = conn.execute(
                        "DELETE FROM session_history WHERE device_id = ?1",
                        rusqlite::params![host_id],
                    );
                }
            }

            for sh in session_history {
                let ws_id = sh["workspace_id"].as_i64();
                let proj_id = sh["project_id"].as_str();
                let sess_id = sh["session_id"].as_str().unwrap_or("");
                let cli = sh["cli"].as_str().unwrap_or("chat");
                let label = sh["label"].as_str();
                let tokens_prompt = sh["tokens_prompt"].as_i64().unwrap_or(0);
                let tokens_completion = sh["tokens_completion"].as_i64().unwrap_or(0);
                let tokens_reasoning = sh["tokens_reasoning"].as_i64().unwrap_or(0);
                let cost_usd = sh["cost_usd"].as_f64().unwrap_or(0.0);
                let model = sh["model"].as_str().unwrap_or("");
                let provider = sh["provider"].as_str().unwrap_or("");
                let user_id = sh["user_id"].as_str();
                let sh_device = sh["device_id"].as_str();
                let device_id = if sh_device.is_some() && !sh_device.unwrap().is_empty() {
                    sh_device.unwrap()
                } else if !host_id.is_empty() {
                    &host_id
                } else {
                    ""
                };
                let started_at = sh["started_at"].as_str().unwrap_or("");
                let ended_at = sh["ended_at"].as_str();

                let local_ws_id: i64 = if let Some(p) = proj_id {
                    conn.query_row(
                        "SELECT id FROM workspaces WHERE project_id = ?1",
                        [p],
                        |r| r.get(0),
                    ).unwrap_or_else(|_| ws_id.unwrap_or(1))
                } else {
                    ws_id.unwrap_or(1)
                };

                if !sess_id.is_empty() {
                    let existing: Option<i64> = conn.query_row(
                        "SELECT id FROM session_history WHERE session_id = ?1 LIMIT 1",
                        [sess_id],
                        |r| r.get(0),
                    ).ok();

                    if let Some(existing_id) = existing {
                        let _ = conn.execute(
                            "UPDATE session_history SET
                                tokens_prompt = MAX(tokens_prompt, ?1),
                                tokens_completion = MAX(tokens_completion, ?2),
                                tokens_reasoning = MAX(tokens_reasoning, ?3),
                                cost_usd = MAX(cost_usd, ?4),
                                ended_at = COALESCE(?5, ended_at),
                                label = COALESCE(NULLIF(?6, ''), label),
                                model = COALESCE(NULLIF(?7, ''), model),
                                provider = COALESCE(NULLIF(?8, ''), provider),
                                device_id = COALESCE(NULLIF(?9, ''), device_id)
                             WHERE id = ?10",
                            rusqlite::params![
                                tokens_prompt,
                                tokens_completion,
                                tokens_reasoning,
                                cost_usd,
                                ended_at,
                                label,
                                model,
                                provider,
                                device_id,
                                existing_id,
                            ],
                        );
                    } else {
                        let _ = conn.execute(
                            "INSERT INTO session_history (workspace_id, project_id, session_id, cli, label, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, model, provider, user_id, device_id, started_at, ended_at)
                             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
                            rusqlite::params![
                                local_ws_id,
                                proj_id,
                                sess_id,
                                cli,
                                label,
                                tokens_prompt,
                                tokens_completion,
                                tokens_reasoning,
                                cost_usd,
                                model,
                                provider,
                                user_id,
                                device_id,
                                if started_at.is_empty() { "datetime('now')" } else { started_at },
                                ended_at,
                            ],
                        );
                    }
                }
            }
        }
        let _ = app.emit("session-history-changed", ());
    }

    let _ = app.emit("devices-changed", ());

    Ok(data)
}

#[tauri::command]
pub async fn sync_to_remote_cmd(
    app: AppHandle,
    host_url: String,
    token: Option<String>,
) -> Result<Value, String> {
    sync_with_remote_host(&app, &host_url, token.as_deref()).await
}

#[cfg(test)]
#[path = "sync_to_remote_tests.rs"]
mod tests;

