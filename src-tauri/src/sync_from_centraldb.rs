//! sync_from_centraldb.rs
//!
//! Pull-only bootstrap sync: CentralDB → localdb for new/fresh devices.
//! Runs after relay refresh when centralDB token is available in RAM.
//!
//! Syncs (all idempotent):
//!   - userdb        → local userdb table (url+token from CentralDB, encrypted on disk)
//!   - users         → settings (cloud_identity profile fields)
//!   - organizations → local organizations table
//!   - workspaces    → direct Turso (RAM token) PRIMARY; relay fallback
//!   - account/org/project llm_keys   → direct Turso PRIMARY; relay fallback
//!   - account/org/project connectors → direct Turso PRIMARY; relay fallback
//!
//! Strategy: RAM token (central_endpoint.token from relay session) → direct HTTPS to Turso.
//! Relay fallback for any entity that fails (e.g. iOS network restriction on direct Turso).
//!
//! Does NOT touch: localdb ↔ UserDB sync (that lives in sync_manager.rs).
//! Does NOT emit auth-changed.

use crate::cloud::{self, cell_opt, cell_text, rows, TursoConfig};
use crate::db::{CachedConnector, CachedLlmKey, Db};
use chrono::Utc;
use tauri::{AppHandle, Emitter, Manager};

// ── Helper: load device_token from session.key ────────────────────────────────

fn device_token(app: &AppHandle) -> Option<String> {
    let data_dir = app.path().app_data_dir().ok()?;
    let sk = crate::worker_client::load_session_key(&data_dir)?;
    Some(sk.device_token)
}

// ── organizations ─────────────────────────────────────────────────────────────

async fn sync_organizations(app: &AppHandle, client: &reqwest::Client, cfg: &TursoConfig, org_ids: &[String]) {
    let db = app.state::<Db>();
    let local_orgs = db.list_organizations().unwrap_or_default();

    for org_id in org_ids {
        if local_orgs.iter().any(|o| o.org_id.as_deref() == Some(org_id.as_str())) {
            continue; // already present
        }
        let org_name = match cloud::turso_execute(
            client, cfg,
            "SELECT name FROM organizations WHERE id = ?",
            vec![Some(org_id.clone())],
        ).await {
            Ok(res) => rows(&res).into_iter().next()
                .map(|r| cell_text(&r, 0))
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| format!("Org {}", short(org_id))),
            Err(_) => format!("Org {}", short(org_id)),
        };
        let _ = db.add_organization(&org_name, Some(org_id.as_str()));
        eprintln!("[cdb] org upserted: {} ({})", org_name, short(org_id));
    }
}

// ── user profile ──────────────────────────────────────────────────────────────

async fn sync_user_profile(app: &AppHandle, client: &reqwest::Client, cfg: &TursoConfig, user_id: &str) {
    let db = app.state::<Db>();
    let Ok(res) = cloud::turso_execute(
        client, cfg,
        "SELECT username, name, logo_url, bio, is_public, off_platform, go_local FROM users WHERE id = ?",
        vec![Some(user_id.to_string())],
    ).await else { return; };

    let Some(row) = rows(&res).into_iter().next() else { return; };
    let Some(json) = db.get_cloud_identity() else { return; };
    let Ok(mut v) = serde_json::from_str::<serde_json::Value>(&json) else { return; };
    let u = &mut v["user"];

    let set_if_empty = |field: &mut serde_json::Value, val: String| {
        if !val.trim().is_empty() && (field.is_null() || field.as_str().map(|s| s.trim().is_empty()).unwrap_or(true)) {
            *field = serde_json::Value::String(val);
        }
    };

    set_if_empty(&mut u["username"], cell_text(&row, 0));
    let name_val = cell_text(&row, 1);
    if !name_val.trim().is_empty() {
        set_if_empty(&mut u["name"], name_val.clone());
        set_if_empty(&mut u["full_name"], name_val);
    }
    set_if_empty(&mut u["logo_url"], cell_text(&row, 2).clone());
    set_if_empty(&mut u["avatar_url"], cell_text(&row, 2));
    set_if_empty(&mut u["bio"], cell_text(&row, 3));
    if cell_text(&row, 4) == "1" { u["is_public"] = serde_json::json!(1); }
    if cell_text(&row, 5) == "1" { u["off_platform"] = serde_json::json!(1); }
    if cell_text(&row, 6) == "1" { u["go_local"] = serde_json::json!(1); }

    if let Ok(updated) = serde_json::to_string(&v) {
        let _ = db.set_cloud_identity(&updated);
    }
}

/// Insert/update workspaces from a projects list. Returns count upserted.
async fn upsert_workspaces(app: &AppHandle, projects: &[serde_json::Value]) -> usize {
    let db = app.state::<Db>();
    let app_data_dir = app.path().app_data_dir().ok();
    let mut upserted = 0;

    for project in projects {
        let project_id = project.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let ws_name    = project.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let org_id     = project.get("org_id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        if project_id.is_empty() { continue; }

        // Look up integer organization_id from local orgs table by org_id ULID string.
        let organization_id: i64 = if org_id.is_empty() { 1 } else {
            let conn = db.0.lock().unwrap();
            conn.query_row(
                "SELECT id FROM organizations WHERE org_id = ?1 LIMIT 1",
                rusqlite::params![org_id],
                |r| r.get::<_, i64>(0),
            ).unwrap_or(1)
        };

        // Fix organization_id on existing rows (previous sync may have inserted with default=1).
        {
            let conn = db.0.lock().unwrap();
            let _ = conn.execute(
                "UPDATE workspaces SET organization_id = ?1, org_id = ?2 WHERE project_id = ?3",
                rusqlite::params![organization_id, org_id, project_id],
            );
        }

        // Insert only if not already present.
        let exists: bool = {
            let conn = db.0.lock().unwrap();
            conn.query_row(
                "SELECT COUNT(*) FROM workspaces WHERE project_id = ?1",
                rusqlite::params![project_id],
                |r| r.get::<_, i64>(0),
            ).unwrap_or(0) > 0
        };
        if exists { continue; }

        if crate::files::validate_slug(&project_id).is_err() { continue; }
        let ws_name = if ws_name.trim().is_empty() { format!("Project {}", short(&project_id)) } else { ws_name };
        let path_str = match &app_data_dir {
            Some(base) => {
                let _ = std::fs::create_dir_all(base);
                let Ok(p) = crate::files::safe_join(base, &format!("projects/{}", project_id)) else { continue; };
                p.to_string_lossy().to_string()
            }
            None => crate::device_sync::get_managed_project_path(&project_id, None).to_string_lossy().to_string(),
        };

        let res = {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT OR IGNORE INTO workspaces (name, path, cli, organization_id, org_id, project_id, is_archived) VALUES (?1,?2,'',?3,?4,?5,0)",
                rusqlite::params![ws_name, path_str, organization_id, org_id, project_id],
            )
        };
        eprintln!("[cdb] ws '{}' org_int={} res={:?}", ws_name, organization_id, res);
        upserted += 1;
    }
    let _ = app.emit("workspaces-changed", ());
    upserted
}

// ── UserDB ────────────────────────────────────────────────────────────────────

/// Pull userdb row from CentralDB → encrypt → write to localdb userdb table.
/// Same pattern as sync_llm: direct CentralDB query, skip if row already exists.
async fn sync_userdb(app: &AppHandle, client: &reqwest::Client, cfg: &TursoConfig, user_id: &str) {
    let db = app.state::<Db>();

    // Skip if disk row already exists for this user
    if db.get_userdb_config_row(user_id)
        .map(|r| !r.url.trim().is_empty() && !r.token_encrypted.trim().is_empty())
        .unwrap_or(false)
    {
        eprintln!("[cdb] userdb row exists — skip");
        return;
    }

    let result = match cloud::turso_execute(
        client, cfg,
        "SELECT url, token, off_platform FROM userdb WHERE user_id = ?",
        vec![Some(user_id.to_string())],
    ).await {
        Ok(r) => r,
        Err(e) => { eprintln!("[cdb] userdb query err={}", e); return; }
    };

    let Some(row) = rows(&result).into_iter().next() else {
        eprintln!("[cdb] userdb no row for user_id={}", short(user_id));
        return;
    };

    let url         = cell_text(&row, 0);
    let token       = cell_text(&row, 1);
    let off_platform = cell_text(&row, 2).parse::<i64>().unwrap_or(0);

    if url.trim().is_empty() || token.trim().is_empty() { return; }

    // seed_userdb_from_relay warms RAM cache + writes encrypted disk row
    crate::userdb::seed_userdb_from_relay(&db, &url, &token, off_platform);
    eprintln!("[cdb] userdb seeded from CentralDB for user_id={}", short(user_id));
}

// ── Entry point ───────────────────────────────────────────────────────────────

/// Full bootstrap sync from CentralDB → localdb.
/// Called from lib.rs after relay refresh. All operations idempotent.
///
/// Strategy:
///   Direct Turso (RAM token) = PRIMARY for every table.
///   Relay batch (/v1/sync/bootstrap) = FALLBACK — single relay call for all data.
///   No per-project loops through relay. Projects list reused from bootstrap.
pub async fn run(app: &AppHandle) {
    let Some((user_id, org_ids)) = crate::sync_manager::identity(app) else {
        eprintln!("[cdb] not signed in — skipping");
        return;
    };

    let relay_url = crate::worker_client::relay_url();
    let Some(token) = device_token(app) else {
        eprintln!("[cdb] no device token — skipping");
        return;
    };
    let synced_at = Utc::now().to_rfc3339();

    // 1. UserDB + user profile + orgs — best-effort direct Turso.
    //    Fails silently on iOS; userdb already seeded from relay on startup.
    if let Ok(cfg) = cloud::turso_config() {
        let client = reqwest::Client::new();
        sync_userdb(app, &client, &cfg, &user_id).await;
        sync_user_profile(app, &client, &cfg, &user_id).await;
        sync_organizations(app, &client, &cfg, &org_ids).await;
    }

    // 2. Fetch everything in bulk.
    //    Try direct Turso first (RAM token). If that fails, ONE relay call covers
    //    projects + all llm-keys + all connectors across all scopes.
    let mut projects: Vec<serde_json::Value> = vec![];
    let mut llm_via_direct   = false;
    let mut conns_via_direct = false;
    let mut ws_src = "relay";

    if let Ok(cfg) = cloud::turso_config() {
        let client = reqwest::Client::new();

        // ── Projects (direct) ─────────────────────────────────────────────────
        let sql = "SELECT p.id, p.name, p.org_id FROM projects p \
                   JOIN org_members om ON om.org_id = p.org_id \
                   WHERE om.user_id = ?";
        if let Ok(result) = cloud::turso_execute(&client, &cfg, sql, vec![Some(user_id.clone())]).await {
            projects = rows(&result).iter().map(|row| serde_json::json!({
                "id":     cell_text(row, 0),
                "name":   cell_text(row, 1),
                "org_id": cell_text(row, 2),
            })).collect();
            eprintln!("[cdb] projects got={} (direct)", projects.len());
            ws_src = "direct";
        }

        // ── LLM keys (direct batch) ───────────────────────────────────────────
        let project_ids_now: Vec<String> = projects.iter()
            .filter_map(|p| p.get("id").and_then(|v| v.as_str()).map(|s| s.to_string()))
            .collect();

        if let Ok(res) = cloud::turso_execute(&client, &cfg,
            "SELECT provider, api_key_encrypted, base_url, model, effort, extra_env \
             FROM account_llm_keys WHERE user_id = ?",
            vec![Some(user_id.clone())]).await
        {
            let keys: Vec<CachedLlmKey> = rows(&res).iter().map(|r| CachedLlmKey {
                provider: cell_text(r,0), credentials_encrypted: cell_opt(r,1),
                base_url: cell_opt(r,2),  model: cell_opt(r,3),
                effort:   cell_opt(r,4),  extra_env: cell_opt(r,5),
            }).collect();
            eprintln!("[cdb] llm account keys={} (direct)", keys.len());
            let _ = app.state::<Db>().replace_cached_llm_keys("account", &user_id, &keys, &synced_at);
            llm_via_direct = true;
        }
        if !org_ids.is_empty() {
            let ph = org_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
            if let Ok(res) = cloud::turso_execute(&client, &cfg,
                &format!("SELECT org_id, provider, api_key_encrypted, base_url, model, effort, extra_env \
                          FROM org_llm_keys WHERE org_id IN ({ph})"),
                org_ids.iter().map(|s| Some(s.clone())).collect()).await
            {
                for org_id in &org_ids {
                    let keys: Vec<CachedLlmKey> = rows(&res).iter()
                        .filter(|r| cell_text(r,0).as_str() == org_id.as_str())
                        .map(|r| CachedLlmKey {
                            provider: cell_text(r,1), credentials_encrypted: cell_opt(r,2),
                            base_url: cell_opt(r,3),  model: cell_opt(r,4),
                            effort:   cell_opt(r,5),  extra_env: cell_opt(r,6),
                        }).collect();
                    let _ = app.state::<Db>().replace_cached_llm_keys("org", org_id, &keys, &synced_at);
                }
                eprintln!("[cdb] llm orgs batch (direct)");
                llm_via_direct = true;
            }
        }
        if !project_ids_now.is_empty() {
            let ph = project_ids_now.iter().map(|_| "?").collect::<Vec<_>>().join(",");
            if let Ok(res) = cloud::turso_execute(&client, &cfg,
                &format!("SELECT project_id, provider, api_key_encrypted, base_url, model, effort, extra_env \
                          FROM project_llm_keys WHERE project_id IN ({ph})"),
                project_ids_now.iter().map(|s| Some(s.clone())).collect()).await
            {
                for pid in &project_ids_now {
                    let keys: Vec<CachedLlmKey> = rows(&res).iter()
                        .filter(|r| cell_text(r,0).as_str() == pid.as_str())
                        .map(|r| CachedLlmKey {
                            provider: cell_text(r,1), credentials_encrypted: cell_opt(r,2),
                            base_url: cell_opt(r,3),  model: cell_opt(r,4),
                            effort:   cell_opt(r,5),  extra_env: cell_opt(r,6),
                        }).collect();
                    let _ = app.state::<Db>().replace_cached_llm_keys("project", pid, &keys, &synced_at);
                }
                eprintln!("[cdb] llm projects batch (direct)");
                llm_via_direct = true;
            }
        }

        // ── Connectors (direct batch) ─────────────────────────────────────────
        if let Ok(res) = cloud::turso_execute(&client, &cfg,
            "SELECT service, status, credentials_encrypted FROM account_connectors WHERE user_id = ?",
            vec![Some(user_id.clone())]).await
        {
            let conns: Vec<CachedConnector> = rows(&res).iter().map(|r| CachedConnector {
                service: cell_text(r,0), status: cell_opt(r,1), credentials_encrypted: cell_opt(r,2),
            }).collect();
            eprintln!("[cdb] connectors account count={} (direct)", conns.len());
            let _ = app.state::<Db>().replace_cached_connectors("account", &user_id, &conns, &synced_at);
            conns_via_direct = true;
        }
        if !org_ids.is_empty() {
            let ph = org_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
            if let Ok(res) = cloud::turso_execute(&client, &cfg,
                &format!("SELECT org_id, service, status, credentials_encrypted \
                          FROM org_connectors WHERE org_id IN ({ph})"),
                org_ids.iter().map(|s| Some(s.clone())).collect()).await
            {
                for org_id in &org_ids {
                    let conns: Vec<CachedConnector> = rows(&res).iter()
                        .filter(|r| cell_text(r,0).as_str() == org_id.as_str())
                        .map(|r| CachedConnector {
                            service: cell_text(r,1), status: cell_opt(r,2), credentials_encrypted: cell_opt(r,3),
                        }).collect();
                    let _ = app.state::<Db>().replace_cached_connectors("org", org_id, &conns, &synced_at);
                }
                eprintln!("[cdb] connectors orgs batch (direct)");
                conns_via_direct = true;
            }
        }
        if !project_ids_now.is_empty() {
            let ph = project_ids_now.iter().map(|_| "?").collect::<Vec<_>>().join(",");
            if let Ok(res) = cloud::turso_execute(&client, &cfg,
                &format!("SELECT project_id, service, status, credentials_encrypted \
                          FROM project_connectors WHERE project_id IN ({ph})"),
                project_ids_now.iter().map(|s| Some(s.clone())).collect()).await
            {
                for pid in &project_ids_now {
                    let conns: Vec<CachedConnector> = rows(&res).iter()
                        .filter(|r| cell_text(r,0).as_str() == pid.as_str())
                        .map(|r| CachedConnector {
                            service: cell_text(r,1), status: cell_opt(r,2), credentials_encrypted: cell_opt(r,3),
                        }).collect();
                    let _ = app.state::<Db>().replace_cached_connectors("project", pid, &conns, &synced_at);
                }
                eprintln!("[cdb] connectors projects batch (direct)");
                conns_via_direct = true;
            }
        }
    }

    // 3. Relay FALLBACK — single batch call covers EVERYTHING missing from direct.
    //    Projects, llm-keys and connectors all in one HTTP request.
    let need_relay = projects.is_empty() || !llm_via_direct || !conns_via_direct;
    if need_relay {
        eprintln!("[cdb] relay batch bootstrap (projects_empty={} llm_direct={} conn_direct={})",
            projects.is_empty(), llm_via_direct, conns_via_direct);
        match crate::worker_client::fetch_bootstrap(&relay_url, &token).await {
            Ok(data) => {
                let arr_of = |key: &str| -> Vec<serde_json::Value> {
                    data.get(key).and_then(|v| v.as_array()).cloned().unwrap_or_default()
                };

                // Projects (if direct Turso failed)
                if projects.is_empty() {
                    projects = arr_of("projects");
                    ws_src = "relay";
                    eprintln!("[cdb] projects got={} (relay)", projects.len());
                }
                let project_ids: Vec<String> = projects.iter()
                    .filter_map(|p| p.get("id").and_then(|v| v.as_str()).map(|s| s.to_string()))
                    .collect();

                if !llm_via_direct {
                    let acct_keys: Vec<CachedLlmKey> = arr_of("account_llm_keys").iter().map(|v| CachedLlmKey {
                        provider: v.get("provider").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                        credentials_encrypted: v.get("api_key_encrypted").and_then(|x| x.as_str()).map(|s| s.to_string()),
                        base_url:  v.get("base_url").and_then(|x| x.as_str()).map(|s| s.to_string()),
                        model:     v.get("model").and_then(|x| x.as_str()).map(|s| s.to_string()),
                        effort:    v.get("effort").and_then(|x| x.as_str()).map(|s| s.to_string()),
                        extra_env: v.get("extra_env").and_then(|x| x.as_str()).map(|s| s.to_string()),
                    }).collect();
                    let _ = app.state::<Db>().replace_cached_llm_keys("account", &user_id, &acct_keys, &synced_at);
                    for org_id in &org_ids {
                        let org_keys: Vec<CachedLlmKey> = arr_of("org_llm_keys").iter()
                            .filter(|v| v.get("org_id").and_then(|x| x.as_str()) == Some(org_id.as_str()))
                            .map(|v| CachedLlmKey {
                                provider: v.get("provider").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                                credentials_encrypted: v.get("api_key_encrypted").and_then(|x| x.as_str()).map(|s| s.to_string()),
                                base_url:  v.get("base_url").and_then(|x| x.as_str()).map(|s| s.to_string()),
                                model:     v.get("model").and_then(|x| x.as_str()).map(|s| s.to_string()),
                                effort:    v.get("effort").and_then(|x| x.as_str()).map(|s| s.to_string()),
                                extra_env: v.get("extra_env").and_then(|x| x.as_str()).map(|s| s.to_string()),
                            }).collect();
                        let _ = app.state::<Db>().replace_cached_llm_keys("org", org_id, &org_keys, &synced_at);
                    }
                    for pid in &project_ids {
                        let proj_keys: Vec<CachedLlmKey> = arr_of("project_llm_keys").iter()
                            .filter(|v| v.get("project_id").and_then(|x| x.as_str()) == Some(pid.as_str()))
                            .map(|v| CachedLlmKey {
                                provider: v.get("provider").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                                credentials_encrypted: v.get("api_key_encrypted").and_then(|x| x.as_str()).map(|s| s.to_string()),
                                base_url:  v.get("base_url").and_then(|x| x.as_str()).map(|s| s.to_string()),
                                model:     v.get("model").and_then(|x| x.as_str()).map(|s| s.to_string()),
                                effort:    v.get("effort").and_then(|x| x.as_str()).map(|s| s.to_string()),
                                extra_env: v.get("extra_env").and_then(|x| x.as_str()).map(|s| s.to_string()),
                            }).collect();
                        let _ = app.state::<Db>().replace_cached_llm_keys("project", pid, &proj_keys, &synced_at);
                    }
                    eprintln!("[cdb] llm all scopes (relay batch)");
                }
                if !conns_via_direct {
                    let acct_conns: Vec<CachedConnector> = arr_of("account_connectors").iter().map(|v| CachedConnector {
                        service: v.get("service").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                        status:  v.get("status").and_then(|x| x.as_str()).map(|s| s.to_string()),
                        credentials_encrypted: v.get("credentials_encrypted").and_then(|x| x.as_str()).map(|s| s.to_string()),
                    }).collect();
                    let _ = app.state::<Db>().replace_cached_connectors("account", &user_id, &acct_conns, &synced_at);
                    for org_id in &org_ids {
                        let org_conns: Vec<CachedConnector> = arr_of("org_connectors").iter()
                            .filter(|v| v.get("org_id").and_then(|x| x.as_str()) == Some(org_id.as_str()))
                            .map(|v| CachedConnector {
                                service: v.get("service").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                                status:  v.get("status").and_then(|x| x.as_str()).map(|s| s.to_string()),
                                credentials_encrypted: v.get("credentials_encrypted").and_then(|x| x.as_str()).map(|s| s.to_string()),
                            }).collect();
                        let _ = app.state::<Db>().replace_cached_connectors("org", org_id, &org_conns, &synced_at);
                    }
                    for pid in &project_ids {
                        let proj_conns: Vec<CachedConnector> = arr_of("project_connectors").iter()
                            .filter(|v| v.get("project_id").and_then(|x| x.as_str()) == Some(pid.as_str()))
                            .map(|v| CachedConnector {
                                service: v.get("service").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                                status:  v.get("status").and_then(|x| x.as_str()).map(|s| s.to_string()),
                                credentials_encrypted: v.get("credentials_encrypted").and_then(|x| x.as_str()).map(|s| s.to_string()),
                            }).collect();
                        let _ = app.state::<Db>().replace_cached_connectors("project", pid, &proj_conns, &synced_at);
                    }
                    eprintln!("[cdb] connectors all scopes (relay batch)");
                }
            }
            Err(e) => eprintln!("[cdb] relay batch bootstrap err: {}", e),
        }
    }

    // 4. Upsert workspaces using whichever project list we have.
    upsert_workspaces(app, &projects).await;

    let src = match (llm_via_direct, conns_via_direct) {
        (true, true)   => "direct",
        (false, false) => "relay",
        _              => "mixed",
    };
    eprintln!("[cdb] bootstrap sync complete ws_src={} llm/conn_src={}", ws_src, src);
}

// ── helpers ───────────────────────────────────────────────────────────────────

fn short(s: &str) -> &str {
    &s[..s.len().min(8)]
}

// ── Tauri command ─────────────────────────────────────────────────────────────

/// Dev diagnostic: force a full CentralDB bootstrap pull and return counts.
#[tauri::command]
pub async fn debug_force_sync(#[allow(unused_variables)] app: tauri::AppHandle) -> String {
    #[cfg(not(debug_assertions))]
    {
        return "Disabled in release builds".to_string();
    }
    #[cfg(debug_assertions)]
    {
    let Some((user_id, org_ids)) = crate::sync_manager::identity(&app) else {
        return "FAIL: not signed in (no cloud_identity in localdb)".to_string();
    };

    let relay_url = crate::worker_client::relay_url();
    let token = device_token(&app);
    let relay_token_str = if token.is_some() { "relay_token=ok" } else { "relay_token=missing" };

    let db = app.state::<Db>();
    let count = |table: &str| -> i64 {
        let conn = db.0.lock().unwrap();
        conn.query_row(&format!("SELECT COUNT(*) FROM {}", table), [], |r| r.get(0)).unwrap_or(0)
    };
    let ws_before  = count("workspaces");
    let llm_before = count("account_llm_keys");
    let udb_before = count("userdb");
    let con_before = count("account_connectors");

    // Probe bootstrap endpoint to show what src will be used
    let probe_str = match &token {
        Some(tok) => match crate::worker_client::fetch_bootstrap(&relay_url, tok).await {
            Ok(data) => {
                let acct_llm = data.get("account_llm_keys").and_then(|v| v.as_array()).map(|a| a.len()).unwrap_or(0);
                let acct_con = data.get("account_connectors").and_then(|v| v.as_array()).map(|a| a.len()).unwrap_or(0);
                let projs    = data.get("projects").and_then(|v| v.as_array()).map(|a| a.len()).unwrap_or(0);
                format!("relay_ok projects_total={} acct_llm={} acct_conn={}", projs, acct_llm, acct_con)
            }
            Err(e) => format!("relay_err={}", &e[..e.len().min(60)]),
        },
        None => "relay=skip(no token)".to_string(),
    };

    run(&app).await;

    format!(
        "user={} orgs={} {} {} | ws:{}→{} llm:{}→{} connectors:{}→{} userdb:{}→{}",
        short(&user_id),
        org_ids.len(),
        relay_token_str,
        probe_str,
        ws_before,  count("workspaces"),
        llm_before, count("account_llm_keys"),
        con_before, count("account_connectors"),
        udb_before, count("userdb"),
    )
    }
}

// ── RAM token probe ───────────────────────────────────────────────────────────

/// Probe both RAM tokens in one shot — only tests the RAM path, never .env.
///   TURSO_AUTH_TOKEN_READ_ONLY → central_endpoint in RAM (read CentralDB)
///   TURSO_USAGE_AUTH_TOKEN     → usage_endpoint in RAM   (write UsageDB)
/// Returns a diagnostic string shown in the amber banner.
#[tauri::command]
pub async fn debug_probe_usage(#[allow(unused_variables)] app: tauri::AppHandle) -> String {
    #[cfg(not(debug_assertions))]
    {
        return "Disabled in release builds".to_string();
    }
    #[cfg(debug_assertions)]
    {
    let client = crate::cloud::create_shared_http_client();

    let already_central = crate::worker_client::get_central_endpoint().is_some();
    let already_usage   = crate::worker_client::get_usage_endpoint().is_some();
    let mut refresh_note = String::new();

    if !already_central || !already_usage {
        // Try a live refresh to populate RAM
        let data_dir = app.path().app_data_dir()
            .unwrap_or_else(|_| crate::device_sync::resolve_app_data_dir());
        let relay_url = crate::worker_client::relay_url();
        if let Some(sk) = crate::worker_client::load_session_key(&data_dir) {
            match crate::worker_client::refresh_device_session(&relay_url, &sk.device_token).await {
                Ok(resp) => {
                    let got_c = resp.central_endpoint.is_some();
                    let got_u = resp.usage_endpoint.is_some();
                    refresh_note = format!(" [probe-refresh: central={got_c} usage={got_u}]");
                    if let Some(ep) = resp.central_endpoint {
                        crate::worker_client::set_central_endpoint(ep);
                    }
                    if let Some(ep) = resp.usage_endpoint {
                        crate::worker_client::set_usage_endpoint(ep);
                    }
                }
                Err(e) => {
                    refresh_note = format!(" [probe-refresh ERR: {}]", e);
                }
            }
        } else {
            refresh_note = format!(" [no session.key @ {}]", data_dir.display());
        }
    }

    // ── 1. CentralDB — use RAM central_endpoint DIRECTLY (TURSO_AUTH_TOKEN_READ_ONLY) ──
    let central_result = match crate::worker_client::get_central_endpoint() {
        None => "central=✗ not in RAM (need login/session refresh)".to_string(),
        Some(ep) if ep.url.trim().is_empty() || ep.token.trim().is_empty() => {
            "central=✗ RAM endpoint empty (relay not delivering central_endpoint?)".to_string()
        }
        Some(ep) => {
            let url = ep.url.replacen("libsql://", "https://", 1).replacen("wss://", "https://", 1);
            let cfg = cloud::TursoConfig { url, token: ep.token.clone() };
            let url_short = cfg.url.split('.').next().unwrap_or("").to_string();
            match cloud::turso_execute(&client, &cfg, "SELECT COUNT(*) FROM projects", vec![]).await {
                Ok(res) => {
                    let n = rows(&res).first().map(|r| cell_text(r, 0)).unwrap_or_else(|| "?".to_string());
                    format!("central=RAM✓ {url_short} token=present projects={n}")
                }
                Err(e) => format!("central=RAM✗ {url_short} token=present err={}", &e[..e.len().min(80)]),
            }
        }
    };

    // ── 2. UsageDB — use RAM usage_endpoint DIRECTLY (TURSO_USAGE_AUTH_TOKEN) ──
    let usage_result = match crate::worker_client::get_usage_endpoint() {
        None => "usage=✗ not in RAM (need login/session refresh)".to_string(),
        Some(ep) if ep.url.trim().is_empty() || ep.token.trim().is_empty() => {
            "usage=✗ RAM endpoint empty (relay missing TURSO_USAGE_DATABASE_URL or TURSO_USAGE_AUTH_TOKEN?)".to_string()
        }
        Some(ep) => {
            let url = ep.url.replacen("libsql://", "https://", 1).replacen("wss://", "https://", 1);
            let cfg = cloud::TursoConfig { url, token: ep.token.clone() };
            let url_short = cfg.url.split('.').next().unwrap_or("").to_string();
            match cloud::turso_execute(&client, &cfg, "SELECT COUNT(*) FROM account_usage", vec![]).await {
                Ok(res) => {
                    let n = rows(&res).first().map(|r| cell_text(r, 0)).unwrap_or_else(|| "?".to_string());
                    format!("usage=RAM✓ {url_short} token=present account_usage={n}")
                }
                Err(e) => format!("usage=RAM✗ {url_short} token=present err={}", &e[..e.len().min(80)]),
            }
        }
    };

    format!("{central_result} | {usage_result}{refresh_note}")
    }
}
