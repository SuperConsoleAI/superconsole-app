mod agents;
mod auth;
mod chat;
mod cli_sessions;
mod cloud;
mod commands;
mod connectors;
mod context;
mod crypto;
mod db;
mod files;
mod git;
mod hooks;
pub mod devices;
mod llm;
mod localdb;
mod mcp;
mod mcp_server;
mod memory;
mod plugins;
mod pty;
mod remote;
mod rules;
mod scheduler;
mod session_logs;
mod skills;
mod subscription_quota;
mod sync_manager;
mod sync_from_centraldb;
pub mod sync_to_remote;
mod system_monitor;
mod team;
mod usage;
mod userdb;
mod vector_memory;
mod wiki;
mod worktree;
mod tasks;
pub mod sync_manifest;
pub mod device_sync;
pub mod worker_client;


use auth::AuthState;

use db::{
    AgentRow, ChatMessage, Db, InboxItem, Job, Organization, SessionFeedItem, SessionLog, Workspace,
};
use files::FileEntry;
use pty::{SessionInfo, SessionManager};
use std::path::Path;
use tauri::{AppHandle, Emitter, Manager, State};

#[tauri::command]
fn list_workspaces(db: State<Db>) -> Result<Vec<Workspace>, String> {
    db.list_workspaces()
}

#[tauri::command]
fn get_mobile_workspaces_dir(app: AppHandle) -> Result<String, String> {
    let base = app
        .path()
        .document_dir()
        .or_else(|_| app.path().app_data_dir())
        .map_err(|e| format!("Could not resolve workspaces directory: {}", e))?;
    let dir = base.join("Workspaces");
    std::fs::create_dir_all(&dir)
        .map_err(|e| format!("Could not create Workspaces directory: {}", e))?;
    Ok(dir.to_string_lossy().to_string())
}

#[cfg(target_os = "ios")]
#[tauri::command]
async fn pick_mobile_folder() -> Result<Option<String>, String> {
    use std::ffi::{CStr, c_char, c_void};
    use tokio::sync::oneshot;

    type Callback = extern "C" fn(*const c_char, *mut c_void);

    extern "C" {
        fn sc_ios_pick_folder(callback: Callback, ctx: *mut c_void);
    }

    extern "C" fn on_picked(path: *const c_char, ctx: *mut c_void) {
        let tx = unsafe { Box::from_raw(ctx as *mut oneshot::Sender<Option<String>>) };
        let res = if path.is_null() {
            None
        } else {
            Some(unsafe { CStr::from_ptr(path) }.to_string_lossy().to_string())
        };
        let _ = tx.send(res);
    }

    let (tx, rx) = oneshot::channel::<Option<String>>();
    let ctx = Box::into_raw(Box::new(tx)) as *mut c_void;
    unsafe { sc_ios_pick_folder(on_picked, ctx) };

    rx.await.map_err(|_| "Folder picker was interrupted".to_string())
}

#[cfg(not(target_os = "ios"))]
#[tauri::command]
async fn pick_mobile_folder() -> Result<Option<String>, String> {
    Err("Native mobile folder picker is only available on iOS.".to_string())
}

#[tauri::command]
async fn add_workspace(
    app: AppHandle,
    db: State<'_, Db>,
    name: String,
    path: String,
    cli: String,
    organization_id: i64,
    org_id: Option<String>,
    project_id: Option<String>,
) -> Result<Workspace, String> {
    let p = std::path::Path::new(&path);
    if p.exists() {
        if !p.is_dir() {
            return Err(format!("Not a folder: {}", path));
        }
    } else {
        std::fs::create_dir_all(p).map_err(|e| format!("Could not create folder: {}", e))?;
    }
    let ws = db.add_workspace(
        &name,
        &path,
        &cli,
        organization_id,
        org_id.as_deref(),
        project_id.as_deref(),
    )?;
    // Best-effort scaffold — never blocks workspace creation.
    let _ = files::scaffold_superconsole_dir(&path);

    // Auto-link to Turso immediately using the specified org_id or from cached auth.
    // Best-effort: workspace is usable even if this fails.
    let cloud_org_id: Option<String> = ws.org_id.clone().or_else(|| {
        db.get_cloud_identity()
            .and_then(|json| serde_json::from_str::<serde_json::Value>(&json).ok())
            .and_then(|v| {
                v["orgs"]
                    .as_array()
                    .and_then(|a| a.first())
                    .and_then(|o| o["id"].as_str().map(|s| s.to_string()))
            })
    });

    if let Some(target_org) = cloud_org_id {
        let app2 = app.clone();
        let ws_id = ws.id;
        // Spawn so the response returns immediately to the UI.
        tauri::async_runtime::spawn(async move {
            let _ = crate::llm::ensure_workspace_project(app2, ws_id, target_org).await;
        });
    }

    Ok(ws)
}

#[derive(Default)]
pub struct WindowOrgMap(pub std::sync::Mutex<std::collections::HashMap<String, String>>);

#[tauri::command]
fn register_window_org(
    window: tauri::WebviewWindow,
    window_orgs: State<WindowOrgMap>,
    org_id: String,
) -> Result<(), String> {
    let mut map = window_orgs.0.lock().map_err(|e| e.to_string())?;
    let label = window.label().to_string();
    map.insert(org_id.clone(), label.clone());
    let slug = org_id.replace(|c: char| !c.is_alphanumeric(), "_");
    map.insert(slug, label);
    Ok(())
}

#[tauri::command]
async fn open_workspace_window(
    app: AppHandle,
    workspace_id: Option<i64>,
    org_id: Option<String>,
    title: Option<String>,
    cli: Option<String>,
    session_id: Option<String>,
) -> Result<(), String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        use tauri::{WebviewUrl, WebviewWindowBuilder};
        #[cfg(target_os = "macos")]
        use tauri::TitleBarStyle;

        let timestamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis();

        let mut query_params: Vec<String> = Vec::new();
        if let Some(ref o_id) = org_id {
            query_params.push(format!("org={}", o_id));
        }
        if let Some(ref c) = cli {
            query_params.push(format!("cli={}", c));
        }
        if let Some(ref s) = session_id {
            query_params.push(format!("sessionId={}", s));
        }
        let qs = if query_params.is_empty() {
            String::new()
        } else {
            format!("?{}", query_params.join("&"))
        };

        let target_url = match workspace_id {
            Some(ws_id) => format!("/workspace/{}{}", ws_id, qs),
            None => format!("/{}", qs),
        };

        let label = if let Some(ref o_id) = org_id {
            format!("org-win-{}", o_id.replace(|c: char| !c.is_alphanumeric(), "_"))
        } else {
            format!("win-{}", timestamp)
        };

        let window_orgs = app.try_state::<WindowOrgMap>();
        let mapped_label = org_id.as_ref().and_then(|o_id| {
            window_orgs.as_ref().and_then(|m| m.0.lock().ok()?.get(o_id).cloned())
        });

        let existing_window = mapped_label
            .as_ref()
            .and_then(|l| app.get_webview_window(l))
            .or_else(|| app.get_webview_window(&label));

        if let Some(target_win) = existing_window {
            let _ = target_win.show();
            let _ = target_win.unminimize();
            let _ = target_win.set_focus();

            if let Some(ws_id) = workspace_id {
                if let Some(ref c) = cli {
                    let s_id = session_id.clone().unwrap_or_else(|| {
                        format!("{}:{}-{}", ws_id, c, chrono::Utc::now().timestamp_millis())
                    });
                    let _ = target_win.emit(
                        "remote-open-tab",
                        serde_json::json!({
                            "type": "open-tab",
                            "workspaceId": ws_id,
                            "cli": c,
                            "sessionId": s_id,
                        }),
                    );
                } else {
                    let _ = target_win.emit(
                        "remote-switch-workspace",
                        serde_json::json!({
                            "workspaceId": ws_id,
                        }),
                    );
                }
            }
            return Ok(());
        }

        let window_title = title.unwrap_or_else(|| "SuperConsole".to_string());

        let mut builder = WebviewWindowBuilder::new(&app, &label, WebviewUrl::App(target_url.into()))
            .title(&window_title)
            .inner_size(1280.0, 800.0)
            .min_inner_size(360.0, 480.0)
            .resizable(true)
            .center();

        #[cfg(target_os = "macos")]
        {
            builder = builder
                .decorations(true)
                .title_bar_style(TitleBarStyle::Overlay)
                .hidden_title(true)
                .traffic_light_position(tauri::LogicalPosition::new(18.0, 22.0));
        }

        #[cfg(any(target_os = "windows", target_os = "linux"))]
        {
            builder = builder.decorations(false);
        }

        let win = match builder.build() {
            Ok(w) => w,
            Err(e) => {
                if let Some(target_win) = app.get_webview_window(&label) {
                    let _ = target_win.show();
                    let _ = target_win.unminimize();
                    let _ = target_win.set_focus();
                    return Ok(());
                }
                return Err(e.to_string());
            }
        };
        let _ = win.show();
        let _ = win.set_focus();

        if let Some(ref o_id) = org_id {
            if let Some(w_orgs) = app.try_state::<WindowOrgMap>() {
                if let Ok(mut map) = w_orgs.0.lock() {
                    map.insert(o_id.clone(), label.clone());
                    let slug = o_id.replace(|c: char| !c.is_alphanumeric(), "_");
                    map.insert(slug, label);
                }
            }
        }
    }

    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = (app, workspace_id, org_id, title, cli, session_id);
    }

    Ok(())
}

#[tauri::command]
fn scaffold_superconsole_dir(db: State<Db>, workspace_id: i64) -> Result<Vec<String>, String> {
    let ws = db.get_workspace(workspace_id)?;
    files::scaffold_superconsole_dir(&ws.path)
}

#[tauri::command]
fn list_organizations(db: State<Db>) -> Result<Vec<Organization>, String> {
    db.list_organizations()
}

#[tauri::command]
async fn add_organization(
    app: AppHandle,
    db: State<'_, Db>,
    name: String,
    org_id: Option<String>,
) -> Result<Organization, String> {
    let final_org_id = org_id.unwrap_or_else(|| ulid::Ulid::new().to_string());

    // 1. Create on CentralDB via Relay Worker first if authenticated
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| crate::device_sync::resolve_app_data_dir());

    if let Some(sk) = crate::worker_client::load_session_key(&data_dir) {
        let relay_url = crate::worker_client::relay_url();
        let payload = serde_json::json!({
            "id": final_org_id,
            "name": name,
        });
        if let Ok(resp) = crate::worker_client::create_organization(&relay_url, &sk.device_token, &payload).await {
            if let Some(key) = resp.get("scope_key").and_then(|k| k.as_str()) {
                let mut updated_sk = sk.clone();
                updated_sk.scope_keys.insert(format!("org:{}", final_org_id), key.to_string());
                let _ = crate::worker_client::save_session_key(&data_dir, &updated_sk);
                let _ = crate::crypto::insert_scope_key_base64("org", &final_org_id, key);
            }
        }
    } else if let Ok(cfg) = crate::cloud::turso_config() {
        let client = reqwest::Client::new();
        let user_id = crate::llm::cached_user_id(&db);
        if let Some(uid) = user_id {
            let _ = crate::cloud::turso_execute(
                &client,
                &cfg,
                "INSERT OR IGNORE INTO organizations (id, name, plan, owner_id) VALUES (?, ?, 'free', ?)",
                vec![Some(final_org_id.clone()), Some(name.clone()), Some(uid.clone())],
            )
            .await;

            let _ = crate::cloud::turso_execute(
                &client,
                &cfg,
                "INSERT OR IGNORE INTO org_members (org_id, user_id, role) VALUES (?, ?, 'owner')",
                vec![Some(final_org_id.clone()), Some(uid)],
            )
            .await;
        }
    }

    // 2. Insert into local SQLite organizations table with final_org_id
    let org = db.add_organization(&name, Some(&final_org_id))?;

    // 3. Update cached cloud_identity with the new org
    if let Some(payload_str) = db.get_cloud_identity() {
        if let Ok(mut v) = serde_json::from_str::<serde_json::Value>(&payload_str) {
            if let Some(orgs_arr) = v.get_mut("orgs").and_then(|o| o.as_array_mut()) {
                if !orgs_arr.iter().any(|o| o["id"].as_str() == Some(&final_org_id)) {
                    orgs_arr.push(serde_json::json!({
                        "id": final_org_id,
                        "name": name,
                        "role": "owner"
                    }));
                    let _ = db.set_cloud_identity(&v.to_string());
                }
            }
        }
    }

    Ok(org)
}

#[tauri::command]
fn remove_workspace(db: State<Db>, sessions: State<SessionManager>, id: i64) -> Result<(), String> {
    pty::stop_workspace_sessions(&sessions, id);
    db.remove_workspace(id)
}

#[tauri::command]
async fn start_session(
    app: AppHandle,
    sessions: State<'_, SessionManager>,
    workspace_id: i64,
    session_id: String,
    cli: String,
    rows: u16,
    cols: u16,
    resume_session_id: Option<String>,
    is_dark: Option<bool>,
    worktree_path: Option<String>,
    initial_input: Option<String>,
) -> Result<SessionInfo, String> {
    let (mut ws_path, env_files, account_env_files, account_env_vars, was_active, ws_org_id, ws_project_id) = {
        let db = app.state::<Db>();
        let ws = db.get_workspace(workspace_id)?;
        let account_files = db.get_setting("account_env_files").unwrap_or_default();
        let account_vars = db.get_setting("account_env_vars").unwrap_or_default();
        (
            ws.path,
            ws.env_files,
            account_files,
            account_vars,
            pty::session_active(&sessions, &session_id),
            ws.org_id,
            ws.project_id,
        )
    };
    let base_ws_path = ws_path.clone();
    let mut active_worktree: Option<String> = None;
    if let Some(ref wt_p) = worktree_path {
        if !wt_p.trim().is_empty() {
            let wt_canon = std::path::Path::new(wt_p).canonicalize().ok();
            let ws_canon = std::path::Path::new(&base_ws_path).canonicalize().ok();
            if wt_canon.is_some() && wt_canon == ws_canon {
                ws_path = wt_canon.unwrap().to_string_lossy().to_string();
            } else {
                let contained = crate::worktree::resolve_contained_worktree(&base_ws_path, wt_p)?;
                let c_str = contained.to_string_lossy().to_string();
                ws_path = c_str.clone();
                active_worktree = Some(c_str);
            }
        }
    }
    // Refresh the SuperConsole MCP config (fresh token, trust-gated) across all supported CLIs
    // on both the workspace root and active worktree path (P4-01).
    if let Some(ctx) = mcp::native_ctx_with_path(&app, workspace_id, active_worktree.as_deref()) {
        let db = app.state::<Db>();
        let trusted = db.is_workspace_trusted_effective(workspace_id, &base_ws_path);
        mcp::sync_project_mcp_trust(&ctx.ws_path, trusted);
        if ctx.ws_path != base_ws_path {
            mcp::sync_project_mcp_trust(&base_ws_path, trusted);
        }
        if cli == "claude" || cli == "droid" || cli == "warp" || cli == "warp-agent" || cli == "cursor" || cli == "cursor-agent" || cli == "opencode" || cli == "grok" || cli == "grok-build" || cli == "xai" || cli == "x-ai" {
            let mcps = connectors::workspace_connector_mcps(&app, workspace_id);
            let _ = mcp::write_mcp_config_with_trust(&ctx, &mcps, trusted);
        } else if cli == "codex" {
            if trusted {
                let _ = mcp::write_codex_mcp_config(&ctx);
            }
        } else if cli == "antigravity" {
            let _ = mcp::write_antigravity_mcp_config_with_trust(&ctx, trusted);
        }
    }
    // Ensure CLI model config on disk is synchronized with resolved runner config (project -> org -> account -> workspace default) before session starts
    if cli != "shell" && cli != "bash" && cli != "zsh" {
        if let Ok(home) = std::env::var("HOME").map(std::path::PathBuf::from) {
            let db = app.state::<Db>();
            let resolved_runner = db.resolve_cli_runner_config(workspace_id, &cli);
            let target_model = resolved_runner
                .model
                .as_ref()
                .filter(|m| !m.is_empty() && cli_sessions::is_model_valid_for_cli(&cli, m))
                .cloned()
                .or_else(|| {
                    db.get_workspace(workspace_id).ok()
                        .map(|ws| ws.default_model)
                        .filter(|m| !m.is_empty() && cli_sessions::is_model_valid_for_cli(&cli, m))
                });
            let target_effort = resolved_runner.effort.as_deref();

            if let Some(m) = target_model {
                let _ = cli_sessions::update_cli_config(&home, &cli, &m, target_effort);
            }
        }
    }
    let resolved = llm::session_env(&app, workspace_id);
    // Env loads after the workspace .env (applied inside pty::start_session) but
    // before cloud LLM keys/connectors, which win. Account scope is the base;
    // per-workspace files override it.
    let mut env = {
        let db = app.state::<Db>();
        let mut pairs = db.get_account_env_pairs();
        if pairs.is_empty() {
            pairs = pty::parse_env_vars_json(&account_env_vars);
        }
        if let Some(ref org_id) = ws_org_id {
            if !org_id.trim().is_empty() {
                pairs.extend(db.get_scoped_env_pairs("org", org_id));
            }
        }
        if let Some(ref proj_id) = ws_project_id {
            if !proj_id.trim().is_empty() {
                pairs.extend(db.get_scoped_env_pairs("project", proj_id));
            }
        }
        pairs
    };
    env.extend(pty::extra_env_files(&ws_path, &account_env_files));
    env.extend(pty::extra_env_files(&ws_path, &env_files));
    env.extend(resolved.env);
    env.extend(connectors::session_env(&app, workspace_id));
    {
        let db = app.state::<Db>();
        let runner = db.resolve_cli_runner_config(workspace_id, &cli);
        if let Some(ref extra_json) = runner.extra_env {
            if let Ok(map) = serde_json::from_str::<std::collections::HashMap<String, String>>(extra_json) {
                for (k, v) in map {
                    env.push((k, v));
                }
            }
        }
        if runner.hooks_enabled == Some(false) {
            env.push(("SUPERCONSOLE_HOOKS_DISABLED".into(), "1".into()));
        }
    }
    let info = pty::start_session(
        &app,
        &sessions,
        &session_id,
        workspace_id,
        &ws_path,
        &cli,
        rows,
        cols,
        &env,
        &resolved.providers,
        resume_session_id.as_deref(),
        is_dark,
        initial_input.as_deref(),
    )?;
    if !was_active && cli != "shell" && !cli.is_empty() {
        let db = app.state::<Db>();
        let target_sess_id = resume_session_id.as_deref().unwrap_or(&session_id);
        let _ = db.log_session(workspace_id, target_sess_id, &cli, None, None);
        if let Some(ref wt_p) = worktree_path {
            if let Ok(conn) = db.0.lock() {
                let _ = conn.execute(
                    "UPDATE session_history SET worktree_id = ?1 WHERE session_id = ?2",
                    rusqlite::params![wt_p, target_sess_id],
                );
            }
        }
    }
    Ok(info)
}

#[tauri::command]
fn write_session(
    sessions: State<SessionManager>,
    session_id: String,
    data: String,
) -> Result<(), String> {
    pty::write_session(&sessions, &session_id, &data)
}

#[tauri::command]
fn get_session_buffer(session_id: String) -> Vec<String> {
    pty::get_session_buffer(&session_id)
}

#[tauri::command]
async fn open_remote_tab(
    app: AppHandle,
    workspace_id: i64,
    cli: String,
    session_id: Option<String>,
    worktree_path: Option<String>,
    initial_input: Option<String>,
) -> Result<(), String> {
    let s_id = session_id.unwrap_or_else(|| {
        format!("{}:{}-{}", workspace_id, cli, chrono::Utc::now().timestamp_millis())
    });

    let db = app.state::<Db>();
    let ws = db.get_workspace(workspace_id).ok();
    let org = ws.as_ref().and_then(|w| db.get_organization(w.organization_id).ok());
    let org_slug: Option<String> = org
        .as_ref()
        .and_then(|o| o.org_id.clone())
        .or_else(|| ws.as_ref().map(|w| w.organization_id.to_string()));

    let default_label = org_slug.as_ref().map(|o_id| {
        format!("org-win-{}", o_id.replace(|c: char| !c.is_alphanumeric(), "_"))
    });

    let window_orgs = app.try_state::<WindowOrgMap>();
    let mapped_label = org_slug.as_ref().and_then(|slug| {
        window_orgs.as_ref().and_then(|m| m.0.lock().ok()?.get(slug).cloned())
    });

    let target_win = mapped_label
        .as_ref()
        .and_then(|l| app.get_webview_window(l))
        .or_else(|| default_label.as_ref().and_then(|l| app.get_webview_window(l)))
        .or_else(|| app.get_webview_window("main"));

    // 1. If target window for this organization is already open, send event directly to it
    if let Some(win) = target_win {
        let _ = win.show();
        #[cfg(not(any(target_os = "android", target_os = "ios")))]
        let _ = win.unminimize();
        let _ = win.set_focus();
        let _ = win.emit(
            "remote-open-tab",
            serde_json::json!({
                "type": "open-tab",
                "workspaceId": workspace_id,
                "cli": cli,
                "sessionId": s_id,
                "worktreePath": worktree_path,
                "initialInput": initial_input,
            }),
        );
        return Ok(());
    }

    // 2. If no window is currently open (fallback only), spawn it directly with cli & sessionId
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    if let (Some(o_slug), Some(ws_obj)) = (org_slug, ws) {
        let title = format!("{} — SuperConsole", ws_obj.name);
        return open_workspace_window(
            app,
            Some(workspace_id),
            Some(o_slug),
            Some(title),
            Some(cli),
            Some(s_id),
        ).await;
    }

    // 3. Fallback broadcast
    app.emit(
        "remote-open-tab",
        serde_json::json!({
            "type": "open-tab",
            "workspaceId": workspace_id,
            "cli": cli,
            "sessionId": s_id,
            "worktreePath": worktree_path,
            "initialInput": initial_input,
        }),
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
async fn remote_switch_worktree(
    app: AppHandle,
    workspace_id: i64,
    worktree_path: Option<String>,
) -> Result<(), String> {
    app.emit(
        "remote-switch-worktree",
        serde_json::json!({
            "type": "switch-worktree",
            "workspaceId": workspace_id,
            "worktreePath": worktree_path,
        }),
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
async fn close_remote_tab(
    app: AppHandle,
    workspace_id: i64,
    session_id: String,
) -> Result<(), String> {
    let sessions = app.state::<SessionManager>();
    let _ = pty::stop_session(&sessions, &session_id);

    app.emit(
        "remote-close-tab",
        serde_json::json!({
            "type": "close-tab",
            "workspaceId": workspace_id,
            "sessionId": session_id,
        }),
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
async fn open_remote_workspace(
    app: AppHandle,
    workspace_id: i64,
    org_id: Option<String>,
) -> Result<(), String> {
    let db = app.state::<Db>();
    let ws = db.get_workspace(workspace_id).ok();
    let org = ws.as_ref().and_then(|w| db.get_organization(w.organization_id).ok());
    let org_slug: Option<String> = org
        .as_ref()
        .and_then(|o| o.org_id.clone())
        .or_else(|| ws.as_ref().map(|w| w.organization_id.to_string()))
        .or(org_id);

    let default_label = org_slug.as_ref().map(|o_id| {
        format!("org-win-{}", o_id.replace(|c: char| !c.is_alphanumeric(), "_"))
    });

    let window_orgs = app.try_state::<WindowOrgMap>();
    let mapped_label = org_slug.as_ref().and_then(|slug| {
        window_orgs.as_ref().and_then(|m| m.0.lock().ok()?.get(slug).cloned())
    });

    let target_win = mapped_label
        .as_ref()
        .and_then(|l| app.get_webview_window(l))
        .or_else(|| default_label.as_ref().and_then(|l| app.get_webview_window(l)))
        .or_else(|| app.get_webview_window("main"));

    // 1. If target window for this organization is already open, focus it and switch workspace
    if let Some(win) = target_win {
        let _ = win.show();
        #[cfg(not(any(target_os = "android", target_os = "ios")))]
        let _ = win.unminimize();
        let _ = win.set_focus();
        let _ = win.emit(
            "remote-switch-workspace",
            serde_json::json!({
                "workspaceId": workspace_id,
            }),
        );
        return Ok(());
    }

    // 2. Dedicated window not yet open for this organization: open it proactively!
    let title = ws.as_ref().map(|w| format!("{} — SuperConsole", w.name)).unwrap_or_else(|| "SuperConsole".to_string());
    if let Some(o_slug) = org_slug {
        return open_workspace_window(
            app,
            Some(workspace_id),
            Some(o_slug),
            Some(title),
            None,
            None,
        ).await;
    }

    Ok(())
}

/// Read one usage aggregate row from the local display cache (mirror of the
/// Turso shared totals). `level` is project|org|account.
#[tauri::command]
fn get_usage(
    app: AppHandle,
    sessions: State<pty::SessionManager>,
    level: String,
    id: String,
) -> Result<serde_json::Value, String> {
    if !matches!(level.as_str(), "project" | "org" | "user" | "account" | "agent") {
        return Err("invalid usage level".into());
    }
    pty::sync_all_active_sessions(&app, &sessions);
    let db = app.state::<Db>();
    Ok(crate::usage::recompute_local_usage(&db, &level, &id))
}

#[tauri::command]
fn get_model_rates(model: Option<String>, provider: Option<String>) -> Result<serde_json::Value, String> {
    let m = model.as_deref().unwrap_or("");
    let p = provider.as_deref().unwrap_or("");
    let (prompt, cached, completion, reasoning) = crate::usage::pricing_for(m, p);
    Ok(serde_json::json!({
        "promptPer1M": prompt,
        "cachedPer1M": cached,
        "completionPer1M": completion,
        "reasoningPer1M": reasoning
    }))
}

#[tauri::command]
fn resize_session(
    sessions: State<SessionManager>,
    session_id: String,
    rows: u16,
    cols: u16,
) -> Result<(), String> {
    pty::resize_session(&sessions, &session_id, rows, cols)
}

#[tauri::command]
fn stop_session(
    db: State<Db>,
    sessions: State<SessionManager>,
    session_id: String,
) -> Result<(), String> {
    let _ = db.close_session_log(&session_id);
    db.finalize_cli_session_cost(&session_id);
    pty::stop_session(&sessions, &session_id)
}

#[tauri::command]
fn session_active(sessions: State<SessionManager>, session_id: String) -> bool {
    pty::session_active(&sessions, &session_id)
}

#[tauri::command]
fn update_workspace_cli(db: State<Db>, id: i64, cli: String) -> Result<(), String> {
    db.update_workspace_cli(id, &cli)
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
async fn update_workspace(
    app: AppHandle,
    id: i64,
    default_run_mode: String,
    default_cli: String,
    default_provider: String,
    default_model: String,
    script_setup: String,
    script_run: String,
    script_teardown: String,
    script_auto_run: bool,
    repo_url: String,
    description: String,
    tagline: Option<String>,
    details: Option<String>,
    logo_url: Option<String>,
    image_url: Option<String>,
    slider: Option<String>,
) -> Result<(), String> {
    let (project_id, ws) = {
        let db = app.state::<Db>();
        db.update_workspace(
            id,
            &default_run_mode,
            &default_cli,
            &default_provider,
            &default_model,
            &script_setup,
            &script_run,
            &script_teardown,
            script_auto_run,
            &repo_url,
            &description,
            tagline.as_deref(),
            details.as_deref(),
            logo_url.as_deref(),
            image_url.as_deref(),
            slider.as_deref(),
        )?;
        (db.get_workspace_project_id(id), db.get_workspace(id).ok())
    };
    // Mirror the shareable subset to the cloud projects row when linked.
    if let (Some(pid), Some(ws)) = (project_id, ws) {
        let data_dir = app
            .path()
            .app_data_dir()
            .unwrap_or_else(|_| crate::device_sync::resolve_app_data_dir());
        llm::push_project_settings(&data_dir, &pid, &ws).await;
    }
    Ok(())
}

#[tauri::command]
async fn update_workspace_flags(
    app: AppHandle,
    db: State<'_, Db>,
    id: i64,
    is_active: Option<bool>,
    is_public: Option<bool>,
    show_usage: Option<bool>,
    show_team: Option<bool>,
) -> Result<Workspace, String> {
    let ws = db.update_workspace_flags(id, is_active, is_public, show_usage, show_team)?;
    if let Some(ref pid) = ws.project_id {
        let data_dir = app
            .path()
            .app_data_dir()
            .unwrap_or_else(|_| crate::device_sync::resolve_app_data_dir());
        if let Some(sk) = crate::worker_client::load_session_key(&data_dir) {
            let relay_url = crate::worker_client::relay_url();
            let payload = serde_json::json!({
                "project_id": pid,
                "is_active": is_active,
                "is_public": is_public,
                "show_usage": show_usage,
                "show_team": show_team,
            });
            if let Err(e) = crate::worker_client::push_project_settings(&relay_url, &sk.device_token, &payload).await {
                eprintln!("Warning: CentralDB project flags sync via relay failed: {}", e);
            }
        }
    }
    Ok(ws)
}

#[tauri::command]
fn set_workspace_env_files(
    db: State<Db>,
    workspace_id: i64,
    env_files: Vec<String>,
) -> Result<(), String> {
    let json = serde_json::to_string(&env_files).map_err(|e| e.to_string())?;
    db.set_workspace_env_files(workspace_id, &json)
}

#[tauri::command]
fn set_workspace_slider(
    db: State<Db>,
    workspace_id: i64,
    slider: Vec<String>,
) -> Result<(), String> {
    let json = serde_json::to_string(&slider).map_err(|e| e.to_string())?;
    db.set_workspace_slider(workspace_id, &json)
}

#[tauri::command]
fn read_env_file(db: State<Db>, workspace_id: i64) -> Result<Vec<files::EnvEntry>, String> {
    let ws = db.get_workspace(workspace_id)?;
    let mut disk_entries = files::read_env_file(&ws.path)?;

    // Synchronize between disk .env and env_vars table if project_id exists
    if let Ok(project_id) = db.get_or_create_workspace_project_id(workspace_id) {
        if let Ok(db_entries) = db.get_env_vars(Some("project"), Some(&project_id)) {
            let db_map: std::collections::HashMap<String, (String, bool)> = db_entries
                .into_iter()
                .map(|e| (e.key, (e.value, e.is_secret)))
                .collect();

            let uid = db.current_user_id();

            // 1. Any disk entry not in env_vars -> save to env_vars so it gets synced
            for entry in &disk_entries {
                if !db_map.contains_key(&entry.key) {
                    let _ = db.set_env_var(
                        "project",
                        &project_id,
                        &entry.key,
                        &entry.value,
                        entry.is_secret,
                        uid.as_deref(),
                    );
                }
            }

            // 2. Any env_vars entry from sync not yet on disk -> add to disk entries
            let disk_keys: std::collections::HashSet<String> =
                disk_entries.iter().map(|e| e.key.clone()).collect();
            let mut disk_needs_write = false;
            for (k, (v, is_sec)) in &db_map {
                if !disk_keys.contains(k) {
                    disk_entries.push(files::EnvEntry {
                        key: k.clone(),
                        value: v.clone(),
                        comment: None,
                        is_secret: *is_sec,
                    });
                    disk_needs_write = true;
                }
            }

            if disk_needs_write {
                let _ = files::write_env_file(&ws.path, &disk_entries);
            }
        }
    }

    Ok(disk_entries)
}

#[tauri::command]
fn write_env_file(
    db: State<Db>,
    workspace_id: i64,
    entries: Vec<files::EnvEntry>,
) -> Result<(), String> {
    let ws = db.get_workspace(workspace_id)?;
    files::write_env_file(&ws.path, &entries)?;

    if let Ok(project_id) = db.get_or_create_workspace_project_id(workspace_id) {
        let uid = db.current_user_id();
        for entry in &entries {
            let _ = db.set_env_var(
                "project",
                &project_id,
                &entry.key,
                &entry.value,
                entry.is_secret,
                uid.as_deref(),
            );
        }
    }
    Ok(())
}

#[tauri::command]
fn set_env_entry(
    db: State<Db>,
    workspace_id: i64,
    key: String,
    value: String,
) -> Result<(), String> {
    let ws = db.get_workspace(workspace_id)?;
    files::set_env_entry(&ws.path, &key, &value)?;

    if let Ok(project_id) = db.get_or_create_workspace_project_id(workspace_id) {
        let is_sec = files::key_is_secret(&key);
        let uid = db.current_user_id();
        let _ = db.set_env_var("project", &project_id, &key, &value, is_sec, uid.as_deref());
    }
    Ok(())
}

#[tauri::command]
fn delete_env_entry(db: State<Db>, workspace_id: i64, key: String) -> Result<(), String> {
    let ws = db.get_workspace(workspace_id)?;
    files::delete_env_entry(&ws.path, &key)?;

    if let Some(project_id) = db.get_workspace_project_id(workspace_id) {
        let _ = db.delete_env_var("project", Some(&project_id), &key);
    }
    Ok(())
}

#[tauri::command]
fn list_dir(
    db: State<Db>,
    workspace_id: i64,
    rel: String,
    worktree_path: Option<String>,
) -> Result<Vec<FileEntry>, String> {
    let ws = db.get_workspace(workspace_id)?;
    let base = worktree_path.as_deref().filter(|s| !s.is_empty()).unwrap_or(&ws.path);
    files::list_dir(base, &rel)
}

#[tauri::command]
fn read_file(
    db: State<Db>,
    workspace_id: i64,
    rel: String,
    worktree_path: Option<String>,
) -> Result<String, String> {
    let ws = db.get_workspace(workspace_id)?;
    let base = worktree_path.as_deref().filter(|s| !s.is_empty()).unwrap_or(&ws.path);
    files::read_file(base, &rel)
}

#[tauri::command]
fn write_file(
    db: State<Db>,
    workspace_id: i64,
    rel: String,
    content: String,
    worktree_path: Option<String>,
) -> Result<(), String> {
    let ws = db.get_workspace(workspace_id)?;
    let base = worktree_path.as_deref().filter(|s| !s.is_empty()).unwrap_or(&ws.path);
    files::write_file(base, &rel, &content)
}

#[tauri::command]
fn create_entry(
    db: State<Db>,
    workspace_id: i64,
    rel: String,
    is_dir: bool,
    worktree_path: Option<String>,
) -> Result<(), String> {
    let ws = db.get_workspace(workspace_id)?;
    let base = worktree_path.as_deref().filter(|s| !s.is_empty()).unwrap_or(&ws.path);
    files::create_entry(base, &rel, is_dir)
}

#[tauri::command]
fn delete_entry(
    db: State<Db>,
    workspace_id: i64,
    rel: String,
    worktree_path: Option<String>,
) -> Result<(), String> {
    let ws = db.get_workspace(workspace_id)?;
    let base = worktree_path.as_deref().filter(|s| !s.is_empty()).unwrap_or(&ws.path);
    files::delete_entry(base, &rel)
}

#[tauri::command]
fn list_cli_sessions(
    app: AppHandle,
    workspace_path: String,
    cli: String,
) -> Result<Vec<cli_sessions::CliSession>, String> {
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    cli_sessions::list_sessions(&home, &workspace_path, &cli)
}

#[tauri::command]
fn read_cli_session(
    app: AppHandle,
    file_path: String,
    cli: String,
) -> Result<Vec<cli_sessions::CliSessionMessage>, String> {
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    cli_sessions::read_session(&home, &file_path, &cli)
}

#[tauri::command]
fn get_cli_config(
    app: AppHandle,
    cli: String,
) -> Result<cli_sessions::CliConfigInfo, String> {
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    cli_sessions::get_cli_config(&home, &cli)
}

#[tauri::command]
fn update_cli_config(
    app: AppHandle,
    cli: String,
    model: String,
    effort: Option<String>,
) -> Result<(), String> {
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    cli_sessions::update_cli_config(&home, &cli, &model, effort.as_deref())
}

#[tauri::command]
fn list_cli_runner_configs(
    db: State<Db>,
    scope: String,
    scope_id: String,
) -> Result<Vec<db::CliRunnerConfig>, String> {
    Ok(db.get_cli_runner_configs(&scope, &scope_id))
}

#[tauri::command]
fn save_cli_runner_config(
    app: AppHandle,
    scope: String,
    scope_id: String,
    mut config: db::CliRunnerConfig,
) -> Result<(), String> {
    let db = app.state::<Db>();
    let current_user_id = db.current_user_id();
    if config.updated_by.is_none() {
        config.updated_by = current_user_id.clone();
    }
    if config.user_id.is_none() {
        config.user_id = current_user_id;
    }
    db.upsert_cli_runner_config(&scope, &scope_id, &config)
}

#[tauri::command]
fn delete_cli_runner_config(
    db: State<Db>,
    scope: String,
    scope_id: String,
    cli: String,
) -> Result<(), String> {
    db.delete_cli_runner_config(&scope, &scope_id, &cli)
}

#[tauri::command]
fn resolve_cli_runner_config(
    db: State<Db>,
    workspace_id: i64,
    cli: String,
) -> Result<db::CliRunnerConfig, String> {
    Ok(db.resolve_cli_runner_config(workspace_id, &cli))
}

#[tauri::command]
fn list_jobs(db: State<Db>, workspace_id: i64) -> Result<Vec<Job>, String> {
    db.list_jobs(workspace_id)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
fn add_job(
    db: State<Db>,
    workspace_id: i64,
    name: String,
    command: String,
    schedule: String,
    run_mode: Option<String>,
    run_config: Option<String>,
    trigger_type: Option<String>,
    trigger_config: Option<String>,
    allowed_connectors: Option<String>,
    exit_condition: Option<String>,
    max_attempts: Option<i64>,
    worktree_id: Option<String>,
    effort: Option<String>,
) -> Result<Job, String> {
    let trigger_type = trigger_type.unwrap_or_else(|| "cron".into());
    let next = if trigger_type == "cron" {
        Some(scheduler::next_run(&schedule)?)
    } else {
        None
    };
    db.add_job(
        workspace_id,
        &name,
        &command,
        &schedule,
        next.as_deref(),
        &run_mode.unwrap_or_else(|| "cli".into()),
        &run_config.unwrap_or_else(|| "{}".into()),
        &trigger_type,
        &trigger_config.unwrap_or_else(|| "{}".into()),
        &allowed_connectors.unwrap_or_else(|| "[]".into()),
        exit_condition.as_deref(),
        max_attempts.unwrap_or(1),
        worktree_id.as_deref(),
        effort.as_deref(),
    )
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
fn update_job(
    db: State<Db>,
    id: i64,
    name: String,
    command: String,
    schedule: String,
    run_mode: String,
    run_config: String,
    trigger_type: String,
    trigger_config: String,
    allowed_connectors: String,
    exit_condition: Option<String>,
    max_attempts: Option<i64>,
    worktree_id: Option<String>,
    effort: Option<String>,
) -> Result<Job, String> {
    let existing = db.get_job(id)?;
    let next = if trigger_type == "cron" {
        if existing.enabled {
            Some(scheduler::next_run(&schedule)?)
        } else {
            existing.next_run.clone()
        }
    } else {
        None
    };
    db.update_job(
        id,
        &name,
        &command,
        &schedule,
        next.as_deref(),
        &run_mode,
        &run_config,
        &trigger_type,
        &trigger_config,
        &allowed_connectors,
        exit_condition.as_deref(),
        max_attempts.unwrap_or(1),
        worktree_id.as_deref(),
        effort.as_deref(),
    )
}

#[tauri::command]
fn list_workspace_connectors(
    app: AppHandle,
    workspace_id: i64,
) -> Result<Vec<connectors::WorkspaceConnector>, String> {
    Ok(connectors::workspace_connectors(&app, workspace_id))
}

#[tauri::command]
fn set_job_enabled(db: State<Db>, id: i64, enabled: bool) -> Result<(), String> {
    let next = if enabled {
        let job = db.get_job(id)?;
        Some(scheduler::next_run(&job.schedule)?)
    } else {
        None
    };
    db.set_job_enabled(id, enabled, next.as_deref())
}

#[tauri::command]
fn delete_job(db: State<Db>, id: i64) -> Result<(), String> {
    db.delete_job(id)
}

#[tauri::command]
async fn run_job_now(app: AppHandle, id: i64) -> Result<(), String> {
    let job = {
        let db = app.state::<Db>();
        db.get_job(id)?
    };
    scheduler::run_job(&app, job).await
}

#[tauri::command]
fn run_job_here(db: State<Db>, id: i64) -> Result<(), String> {
    let device_id = db.get_or_create_device_id();
    db.set_job_device(id, &device_id)
}

// --- agents (file-defined workers in .superconsole/agents/<name>/agent.md) ---

#[tauri::command]
fn list_agents(db: State<Db>, workspace_id: i64) -> Result<Vec<agents::Agent>, String> {
    let ws = db.get_workspace(workspace_id)?;
    Ok(agents::list_agents(&ws.path))
}

#[tauri::command]
fn read_agent(db: State<Db>, workspace_id: i64, name: String) -> Result<agents::Agent, String> {
    let ws = db.get_workspace(workspace_id)?;
    agents::read_agent(&ws.path, &name)
}

#[tauri::command]
fn save_agent(db: State<Db>, workspace_id: i64, agent: agents::Agent) -> Result<(), String> {
    let ws = db.get_workspace(workspace_id)?;
    agents::write_agent(&ws.path, &agent)
}

#[tauri::command]
fn delete_agent(db: State<Db>, workspace_id: i64, name: String) -> Result<(), String> {
    let ws = db.get_workspace(workspace_id)?;
    agents::delete_agent(&ws.path, &name)
}

// ── SuperBots commands ─────────────────────────────────────────────────────────

#[tauri::command]
fn list_bots(db: State<Db>, workspace_id: i64) -> Result<Vec<db::AgentRow>, String> {
    db.list_bots(workspace_id)
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreateBotInput {
    name: String,
    display_name: String,
    job_description: String,
    approval_mode: Option<String>,
    memory_scope: Option<String>,
    budget_usd_weekly: Option<f64>,
    worktree_id: Option<String>,
    default_run_mode: Option<String>,
    default_cli: Option<String>,
    default_provider: Option<String>,
    default_model: Option<String>,
    effort: Option<String>,
}

#[tauri::command]
fn create_bot(
    db: State<Db>,
    workspace_id: i64,
    input: CreateBotInput,
) -> Result<db::AgentRow, String> {
    let ws = db.get_workspace(workspace_id)?;
    let slug = input.name
        .to_lowercase()
        .replace(' ', "-")
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect::<String>();
    if slug.is_empty() {
        return Err("Invalid bot name".to_string());
    }
    let agents_root = crate::files::safe_join(std::path::Path::new(&ws.path), ".superconsole/agents")?;
    std::fs::create_dir_all(&agents_root).map_err(|e| e.to_string())?;
    let agent_dir = crate::files::safe_join(&agents_root, &slug)?;
    std::fs::create_dir_all(&agent_dir).map_err(|e| e.to_string())?;

    // Build agent.md with bot frontmatter
    let agent = agents::Agent {
        name: slug.clone(),
        description: input.job_description.clone(),
        skills: vec![],
        connectors: vec![],
        context: vec![],
        instructions: format!(
            "## Job\n{}\n\n## Standing orders\n- Verify before reporting\n",
            input.job_description
        ),
        folder_path: String::new(),
        readme: None,
        bot: true,
        display_name: Some(input.display_name.clone()),
        label: None,
        approval_mode: Some(input.approval_mode.clone().unwrap_or_else(|| "sensitive".to_string())),
        memory_scope: Some(input.memory_scope.clone().unwrap_or_else(|| "all".to_string())),
        budget_usd_weekly: input.budget_usd_weekly,
        avatar_color: None,
        avatar_style: None,
        worktree_id: input.worktree_id.clone(),
        effort: input.effort.clone(),
    };
    agents::write_agent_at(&agent_dir, &agent)
        .map_err(|e| e.to_string())?;

    // Scaffold companion files
    let write_if_missing = |path: std::path::PathBuf, content: &str| {
        if !path.exists() {
            let _ = std::fs::write(path, content);
        }
    };
    write_if_missing(
        agent_dir.join("SOUL.md"),
        &format!("# Soul — {}\n\n_Edit this file to give {} a voice, values, and working style._\n", input.display_name, input.display_name),
    );
    write_if_missing(
        agent_dir.join("MEMORY.md"),
        "## Facts\n\n## Preferences\n\n## Commitments\n",
    );
    write_if_missing(
        agent_dir.join("HEARTBEAT.md"),
        "# Heartbeat checklist\n\n_Disabled by default. Add items for this bot to check on each heartbeat._\n",
    );

    // Upsert DB row
    let id = ulid::Ulid::new().to_string();
    let default_prov = input.default_provider.as_deref().unwrap_or_else(|| {
        if ws.default_provider.is_empty() {
            "gemini"
        } else {
            &ws.default_provider
        }
    });
    let default_cli = input.default_cli.as_deref().unwrap_or_else(|| {
        if ws.default_cli.is_empty() {
            "gemini"
        } else {
            &ws.default_cli
        }
    });
    let default_run_mode = input.default_run_mode.as_deref().unwrap_or("native");
    let default_model = input.default_model.as_deref().unwrap_or("");
    db.upsert_agent_row_full(
        &id, workspace_id, &slug, &input.job_description, "",
        default_run_mode, default_cli, default_prov, default_model,
        "", "", true, None, None, "",
        true,
        Some(&input.display_name),
        None, false,
        &input.approval_mode.unwrap_or_else(|| "sensitive".to_string()),
        &input.memory_scope.unwrap_or_else(|| "all".to_string()),
        input.budget_usd_weekly,
        None, None,
        input.worktree_id.as_deref(),
        input.effort.as_deref(),
    )
}

#[tauri::command]
fn set_bot_worktree(
    db: State<Db>,
    workspace_id: i64,
    agent_name: String,
    worktree_id: Option<String>,
) -> Result<(), String> {
    db.set_bot_worktree(workspace_id, &agent_name, worktree_id.as_deref())
}

#[tauri::command]
fn set_bot_runner(
    db: State<Db>,
    workspace_id: i64,
    agent_name: String,
    default_run_mode: String,
    default_cli: String,
    default_provider: String,
    default_model: String,
    effort: Option<String>,
) -> Result<(), String> {
    db.set_bot_runner(
        workspace_id,
        &agent_name,
        &default_run_mode,
        &default_cli,
        &default_provider,
        &default_model,
        effort.as_deref(),
    )
}

#[tauri::command]
fn pause_bot(db: State<Db>, workspace_id: i64, name: String) -> Result<(), String> {
    db.set_bot_paused(workspace_id, &name, true)
}

#[tauri::command]
fn resume_bot(db: State<Db>, workspace_id: i64, name: String) -> Result<(), String> {
    db.set_bot_paused(workspace_id, &name, false)
}

#[tauri::command]
fn set_bot_approval_mode(
    db: State<Db>,
    workspace_id: i64,
    agent_name: String,
    mode: String,
) -> Result<(), String> {
    db.set_bot_approval_mode(workspace_id, &agent_name, &mode)
}

#[tauri::command]
async fn list_catalog_agents() -> Result<Vec<agents::CatalogAgent>, String> {
    agents::list_catalog_agents().await
}

#[tauri::command]
async fn upsert_catalog_agent(input: agents::CatalogAgentInput) -> Result<(), String> {
    agents::upsert_catalog_agent(input).await
}

#[tauri::command]
async fn import_repo_agents(repo: String, git_ref: String) -> Result<u32, String> {
    agents::import_repo_agents(repo, git_ref).await
}

#[tauri::command]
async fn detect_repo_agents(
    repo: String,
    git_ref: String,
) -> Result<Vec<agents::CatalogAgentInput>, String> {
    agents::detect_repo_agents(repo, git_ref).await
}

#[tauri::command]
async fn delete_catalog_agent(id: String) -> Result<(), String> {
    agents::delete_catalog_agent(id).await
}

#[tauri::command]
async fn install_catalog_agent(
    app: AppHandle,
    workspace_id: i64,
    id: String,
) -> Result<(), String> {
    let ws_path = app.state::<Db>().get_workspace(workspace_id)?.path;
    agents::install_catalog_agent(&ws_path, &id).await
}

#[tauri::command]
async fn install_repo_agent(
    app: AppHandle,
    workspace_id: i64,
    repo: String,
    git_ref: String,
) -> Result<String, String> {
    let ws_path = app.state::<Db>().get_workspace(workspace_id)?.path;
    agents::install_repo_agent(&ws_path, repo, git_ref).await
}

#[tauri::command]
async fn scaffold_project_from_repo(
    parent_dir: String,
    repo: String,
    git_ref: String,
) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        agents::scaffold_project_from_repo(&parent_dir, repo, git_ref)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn run_agent_now(app: AppHandle, workspace_id: i64, name: String) -> Result<(), String> {
    let agent = {
        let db = app.state::<Db>();
        let ws = db.get_workspace(workspace_id)?;
        agents::read_agent(&ws.path, &name)?
    };
    scheduler::exec_agent(&app, workspace_id, &agent).await?;
    Ok(())
}

/// List the local agent metadata rows for a workspace (merged with file presence).
#[tauri::command]
fn list_workspace_agents(db: State<Db>, workspace_id: i64) -> Result<Vec<AgentRow>, String> {
    db.list_agent_rows(workspace_id)
}

/// Upsert an agent metadata row — called when saving an agent from the UI.
#[allow(clippy::too_many_arguments)]
#[tauri::command]
async fn upsert_agent_metadata(
    app: AppHandle,
    workspace_id: i64,
    name: String,
    description: String,
    schedule: String,
    default_run_mode: String,
    default_cli: String,
    default_provider: String,
    default_model: String,
    skills: String,
    connectors: String,
    is_active: bool,
) -> Result<AgentRow, String> {
    let (row, project_id) = {
        let db = app.state::<Db>();
        let id = ulid::Ulid::new().to_string();
        let row = db.upsert_agent_row(
            &id,
            workspace_id,
            &name,
            &description,
            &schedule,
            &default_run_mode,
            &default_cli,
            &default_provider,
            &default_model,
            &skills,
            &connectors,
            is_active,
            None,
            None,
            "",
        )?;
        let pid = db.get_workspace_project_id(workspace_id);
        (row, pid)
    };
    // Mirror to Turso if the workspace is linked to a cloud project.
    agents::push_agent_to_cloud(
        &app,
        project_id.as_deref(),
        &row.id,
        &name,
        &description,
        &schedule,
        &default_run_mode,
        &default_cli,
        &default_provider,
        &default_model,
        &skills,
        &connectors,
        is_active,
        row.agent_catalog_id.as_deref(),
        &row.author,
        row.last_run.as_deref(),
    )
    .await;
    Ok(row)
}

/// Delete an agent metadata row (does NOT delete the agent.md file).
#[tauri::command]
async fn delete_agent_metadata(
    app: AppHandle,
    workspace_id: i64,
    name: String,
) -> Result<(), String> {
    let project_id = {
        let db = app.state::<Db>();
        db.delete_agent_row(workspace_id, &name)?;
        db.get_workspace_project_id(workspace_id)
    };
    agents::delete_agent_from_cloud(&app, project_id.as_deref(), &name).await;
    Ok(())
}

/// Toggle an agent's active flag (pauses/resumes scheduled runs).
#[tauri::command]
fn set_agent_active(
    db: State<Db>,
    workspace_id: i64,
    name: String,
    is_active: bool,
) -> Result<(), String> {
    db.set_agent_active(workspace_id, &name, is_active)
}

/// List sessions attributed to a specific agent (for the Activity tab).
#[tauri::command]
fn list_agent_sessions(
    db: State<Db>,
    workspace_id: i64,
    agent_name: String,
) -> Result<Vec<SessionFeedItem>, String> {
    db.list_agent_sessions(workspace_id, &agent_name)
}

#[tauri::command]
fn list_inbox(db: State<Db>) -> Result<Vec<InboxItem>, String> {
    db.list_inbox()
}

#[tauri::command]
fn inbox_unread_count(db: State<Db>) -> Result<i64, String> {
    db.unread_count()
}

#[tauri::command]
fn mark_inbox_read(db: State<Db>, id: i64) -> Result<(), String> {
    db.mark_inbox_read(id)
}

#[tauri::command]
fn delete_inbox_item(db: State<Db>, id: i64) -> Result<(), String> {
    db.delete_inbox_item(id)
}

#[tauri::command]
fn set_inbox_status(db: State<Db>, id: i64, status: String) -> Result<(), String> {
    db.set_inbox_status(id, &status)
}

#[tauri::command]
fn log_session(
    db: State<Db>,
    workspace_id: i64,
    session_id: String,
    cli: String,
    label: Option<String>,
    model: Option<String>,
) -> Result<(), String> {
    db.log_session_with_meta(workspace_id, &session_id, &cli, label.as_deref(), model.as_deref())
}

#[tauri::command]
fn list_session_history(
    app: AppHandle,
    sessions: State<pty::SessionManager>,
    db: State<Db>,
    workspace_id: i64,
) -> Result<Vec<SessionLog>, String> {
    pty::sync_all_active_sessions(&app, &sessions);
    db.list_session_history(workspace_id)
}

#[tauri::command]
fn list_user_sessions(
    db: State<Db>,
    workspace_id: Option<i64>,
) -> Result<Vec<SessionFeedItem>, String> {
    db.list_user_sessions(workspace_id)
}

#[tauri::command]
fn list_job_sessions(db: State<Db>, job_id: i64) -> Result<Vec<SessionFeedItem>, String> {
    db.list_job_sessions(job_id)
}

#[tauri::command]
fn list_all_job_sessions(
    db: State<Db>,
    workspace_id: Option<i64>,
) -> Result<Vec<SessionFeedItem>, String> {
    db.list_all_job_sessions(workspace_id)
}

#[tauri::command]
fn get_inbox_session(db: State<Db>, inbox_id: i64) -> Result<Option<SessionFeedItem>, String> {
    db.get_inbox_session(inbox_id)
}

#[tauri::command]
fn get_settings(db: State<Db>) -> Result<std::collections::HashMap<String, String>, String> {
    let token = remote::ensure_api_token(&db);
    let mut map = db.all_settings()?;
    if !token.is_empty() {
        map.insert("api_token".to_string(), token);
    }
    Ok(map)
}

#[tauri::command]
fn get_api_token(db: State<Db>) -> Result<String, String> {
    Ok(remote::ensure_api_token(&db))
}

#[tauri::command]
fn regenerate_api_token(db: State<Db>) -> Result<String, String> {
    remote::regenerate_http_trigger_token(&db)
}

#[tauri::command]
fn set_setting(db: State<Db>, key: String, value: String) -> Result<(), String> {
    let trimmed = key.trim();
    if trimmed.is_empty() || trimmed.len() > 128 {
        return Err(format!("Invalid setting key '{}'", key));
    }
    db.set_setting(trimmed, &value)
}

#[tauri::command]
fn get_env_vars(
    db: State<Db>,
    scope: Option<String>,
    scope_id: Option<String>,
) -> Result<Vec<crate::db::EnvVarRecord>, String> {
    db.get_env_vars(scope.as_deref(), scope_id.as_deref())
}

#[tauri::command]
fn set_env_var(
    db: State<Db>,
    scope: String,
    scope_id: String,
    key: String,
    value: String,
    is_secret: bool,
    user_id: Option<String>,
) -> Result<(), String> {
    let trimmed = key.trim();
    if trimmed.is_empty() || trimmed.len() > 128 {
        return Err(format!("Invalid env key '{}'", key));
    }
    db.set_env_var(&scope, &scope_id, trimmed, &value, is_secret, user_id.as_deref())
}

#[tauri::command]
fn delete_env_var(
    db: State<Db>,
    scope: String,
    scope_id: String,
    key: String,
) -> Result<(), String> {
    db.delete_env_var(&scope, Some(&scope_id), key.trim())
}

#[tauri::command]
fn list_slash_commands(app: AppHandle, workspace_id: i64) -> Result<Vec<String>, String> {
    let ws = app.state::<Db>().get_workspace(workspace_id)?;
    let mut commands: Vec<String> = vec![
        "/clear", "/compact", "/config", "/cost", "/help", "/init", "/memory", "/model", "/resume",
        "/review", "/status",
    ]
    .into_iter()
    .map(String::from)
    .collect();

    let commands_dir = Path::new(&ws.path).join(".claude").join("commands");
    if let Ok(entries) = std::fs::read_dir(commands_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) == Some("md") {
                if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                    commands.push(format!("/{}", stem));
                }
            }
        }
    }
    for (name, _) in skills::active_skills(&app, workspace_id) {
        commands.push(format!("/{}", name));
    }
    for c in commands::all(&app, &ws.path) {
        commands.push(c.slash);
    }
    commands.sort();
    commands.dedup();
    Ok(commands)
}

#[tauri::command]
async fn sync_cloud_cache(app: AppHandle) -> Result<(), String> {
    // Pull CentralDB → localdb first (new device bootstrap: workspaces, orgs, llm, connectors, userdb)
    // central_endpoint is in RAM after login (set by exchange_code_for_session or startup refresh)
    crate::sync_from_centraldb::run(&app).await;
    sync_manager::sync_on_startup(&app).await;
    Ok(())
}

#[tauri::command]
fn get_chat_session(db: State<Db>, id: String) -> Result<db::ChatSession, String> {
    db.get_chat_session(&id)
}

#[tauri::command]
fn list_chat_sessions(db: State<Db>, project_id: String) -> Result<Vec<db::ChatSession>, String> {
    db.list_chat_sessions(&project_id)
}

#[tauri::command]
fn create_chat_session(
    _app: tauri::AppHandle,
    db: State<Db>,
    project_id: String,
    worktree_id: Option<String>,
) -> Result<db::ChatSession, String> {
    db.create_chat_session_with_worktree(&project_id, worktree_id.as_deref())
}

#[tauri::command]
fn create_bot_chat_session(
    db: State<Db>,
    project_id: String,
    workspace_id: i64,
    agent_name: String,
) -> Result<db::ChatSession, String> {
    db.create_bot_chat_session(&project_id, workspace_id, &agent_name)
}

// ── SuperBots: approval gate commands ────────────────────────────────────────

#[tauri::command]
fn approve_bot_action(
    db: State<Db>,
    approval_id: String,
    reason: Option<String>,
    always: Option<bool>,
) -> Result<bool, String> {
    db.resolve_bot_approval_with_options(&approval_id, true, reason.as_deref(), always.unwrap_or(false), "desktop")
}

#[tauri::command]
fn deny_bot_action(
    db: State<Db>,
    approval_id: String,
    reason: Option<String>,
) -> Result<bool, String> {
    db.resolve_bot_approval_with_options(&approval_id, false, reason.as_deref(), false, "desktop")
}

#[tauri::command]
fn get_bot_allowlist(
    db: State<Db>,
    workspace_id: i64,
    agent_name: String,
) -> Result<Vec<String>, String> {
    Ok(db.get_bot_allowlist(workspace_id, &agent_name))
}

#[tauri::command]
fn add_bot_allowlist_rule(
    db: State<Db>,
    workspace_id: i64,
    agent_name: String,
    rule: String,
) -> Result<(), String> {
    db.add_bot_allowlist_rule(workspace_id, &agent_name, &rule)
}

#[tauri::command]
fn set_bot_allowlist(
    db: State<Db>,
    workspace_id: i64,
    agent_name: String,
    rules: Vec<String>,
) -> Result<(), String> {
    db.set_bot_allowlist(workspace_id, &agent_name, &rules)
}

#[tauri::command]
fn list_bot_approvals(
    db: State<Db>,
    workspace_id: i64,
    agent_name: String,
) -> Result<Vec<db::BotApprovalRow>, String> {
    db.list_bot_approvals(workspace_id, &agent_name)
}

#[tauri::command]
fn list_pending_approvals(db: State<Db>) -> Result<Vec<db::BotApprovalRow>, String> {
    db.list_pending_approvals()
}

#[tauri::command]
fn bot_weekly_cost(
    db: State<Db>,
    workspace_id: i64,
    agent_name: String,
) -> Result<f64, String> {
    db.bot_weekly_cost_usd(workspace_id, &agent_name)
}

#[tauri::command]
fn get_bot_usage(
    db: State<Db>,
    project_id: Option<String>,
    agent_id: String,
    from: Option<String>,
    to: Option<String>,
) -> Result<db::BotUsageSummary, String> {
    db.bot_usage(project_id.as_deref().unwrap_or(""), &agent_id, from.as_deref(), to.as_deref())
}

#[tauri::command]
fn get_agent_usage(
    app: AppHandle,
    sessions: State<pty::SessionManager>,
    db: State<Db>,
    project_id: Option<String>,
    agent_id: String,
) -> Result<Option<serde_json::Value>, String> {
    pty::sync_all_active_sessions(&app, &sessions);
    let p = project_id.as_deref().unwrap_or("");
    let key = if !p.is_empty() {
        format!("{}:{}", p, agent_id)
    } else {
        agent_id.clone()
    };
    Ok(db.get_usage_row("agent_usage", &key).or_else(|| db.get_usage_row("agent_usage", &agent_id)))
}

#[tauri::command]
async fn rebuild_agent_usage(
    db: State<'_, Db>,
    project_id: String,
) -> Result<Vec<serde_json::Value>, String> {
    let rows = db.rebuild_agent_usage(&project_id)?;
    if let Ok(cfg) = crate::cloud::turso_usage_config() {
        let client = crate::cloud::create_shared_http_client();
        if crate::usage::ensure_usage_tables(&client, &cfg).await.is_ok() {
            for row in &rows {
                let _ = crate::usage::write_cloud_row(&client, &cfg, "agent_usage", row).await;
            }
        }
    }
    Ok(rows)
}

#[tauri::command]
async fn sync_usage_to_cloud() -> Result<usize, String> {
    crate::db::schema::usagedb::sync_local_usage_to_usagedb().await
}

// ── Phase 4: headless runner + templates ─────────────────────────────────────

/// Export a bot's current config as a reusable template.
#[tauri::command]
fn export_bot_template(
    db: State<Db>,
    workspace_id: i64,
    agent_name: String,
    version: Option<String>,
    tags: Option<String>,
) -> Result<crate::db::BotTemplateRow, String> {
    db.export_bot_as_template(
        workspace_id,
        &agent_name,
        version.as_deref().unwrap_or("1.0.0"),
        tags.as_deref().unwrap_or("[]"),
    )
}

/// List all saved bot templates for this workspace.
#[tauri::command]
fn list_bot_templates(
    db: State<Db>,
    workspace_id: i64,
) -> Result<Vec<crate::db::BotTemplateRow>, String> {
    db.list_bot_templates(workspace_id)
}

/// List recent background run records for a bot.
#[tauri::command]
fn list_background_runs(
    db: State<Db>,
    workspace_id: i64,
    agent_name: String,
) -> Result<Vec<crate::db::BackgroundRunRow>, String> {
    db.list_background_runs(workspace_id, &agent_name)
}

/// List recent headless run records for a bot (alias for list_background_runs).
#[tauri::command]
fn list_headless_runs(
    db: State<Db>,
    workspace_id: i64,
    agent_name: String,
) -> Result<Vec<crate::db::HeadlessRunRow>, String> {
    db.list_background_runs(workspace_id, &agent_name)
}

/// Trigger a bot to run headlessly (without opening a chat tab).
/// Records a `headless_runs` row, dispatches `exec_agent` on a Tokio task,
/// and returns the run_id immediately. The caller can poll `list_headless_runs`
/// to observe completion.
#[tauri::command]
async fn run_bot_headless(
    app: AppHandle,
    workspace_id: i64,
    agent_name: String,
    trigger: Option<String>,
) -> Result<String, String> {
    let (agent, host_id) = {
        let db = app.state::<Db>();
        let ws = db.get_workspace(workspace_id)?;
        let agent = crate::agents::read_agent(&ws.path, &agent_name)?;
        // Find the current machine's device ID from the devices table
        let org_id = ws.org_id.clone().unwrap_or_default();
        let hid = db.list_devices(&org_id)
            .into_iter()
            .find(|h| h.is_current_machine)
            .map(|h| h.id);
        (agent, hid)
    };
    let run_id = {
        let db = app.state::<Db>();
        db.start_background_run(
            workspace_id,
            &agent_name,
            host_id.as_deref(),
            trigger.as_deref().unwrap_or("manual"),
        )?
    };
    let run_id_clone = run_id.clone();
    let app_clone = app.clone();
    tauri::async_runtime::spawn(async move {
        let result = crate::scheduler::exec_agent(&app_clone, workspace_id, &agent).await;
        let db = app_clone.state::<Db>();
        let (status, exit_reason) = match &result {
            Ok(_) => ("done", None),
            Err(e) => ("failed", Some(e.as_str())),
        };
        let _ = db.finish_background_run(
            &run_id_clone,
            status,
            None,
            None,
            None,
            exit_reason,
        );
    });
    Ok(run_id)
}

/// Trigger a bot to run in the background (alias for run_bot_headless).
#[tauri::command]
async fn run_bot_background(
    app: AppHandle,
    workspace_id: i64,
    agent_name: String,
    trigger: Option<String>,
) -> Result<String, String> {
    run_bot_headless(app, workspace_id, agent_name, trigger).await
}

#[tauri::command]
fn list_chat_messages(db: State<Db>, session_id: String) -> Result<Vec<ChatMessage>, String> {
    db.list_chat_messages(&session_id)
}

#[tauri::command]
fn add_chat_message(
    db: State<Db>,
    session_id: String,
    role: String,
    content: String,
    provider: Option<String>,
    model: Option<String>,
) -> Result<ChatMessage, String> {
    db.add_chat_message(
        &session_id,
        &role,
        &content,
        provider.as_deref(),
        model.as_deref(),
    )
}

#[tauri::command]
fn delete_cli_session(db: State<'_, Db>, id: i64) -> Result<(), String> {
    db.delete_session_log(id)
}

#[tauri::command]
fn rename_cli_session(db: State<'_, Db>, id: i64, label: Option<String>) -> Result<(), String> {
    db.rename_session_log(id, label.as_deref())
}

#[tauri::command]
fn rename_chat_session(db: State<'_, Db>, id: String, name: String) -> Result<(), String> {
    db.rename_chat_session(&id, &name)
}

#[tauri::command]
fn star_chat_session(db: State<'_, Db>, id: String, is_star: bool) -> Result<(), String> {
    db.star_chat_session(&id, is_star)
}

#[tauri::command]
fn delete_chat_session(db: State<'_, Db>, id: String) -> Result<(), String> {
    db.delete_chat_session(&id)
}

#[tauri::command]
fn archive_chat_session(db: State<'_, Db>, id: String) -> Result<(), String> {
    db.archive_session(&id)
}

#[tauri::command]
fn restore_chat_session(db: State<'_, Db>, id: String) -> Result<(), String> {
    db.restore_session(&id)
}

#[tauri::command]
fn delete_chat_session_permanently(db: State<'_, Db>, id: String) -> Result<(), String> {
    db.delete_session_permanently(&id)
}

#[tauri::command]
fn list_archived_chat_sessions(db: State<'_, Db>, project_id: String) -> Result<Vec<db::ChatSession>, String> {
    db.list_archived_chat_sessions(&project_id)
}

#[tauri::command]
fn list_archived_session_history(db: State<'_, Db>, workspace_id: i64) -> Result<Vec<db::SessionLog>, String> {
    db.list_archived_session_history(workspace_id)
}

#[tauri::command]
fn list_bot_usage_sessions(
    app: AppHandle,
    sessions: State<pty::SessionManager>,
    db: State<'_, Db>,
    workspace_id: i64,
    agent_id: String,
) -> Result<Vec<db::BotUsageSessionItem>, String> {
    pty::sync_all_active_sessions(&app, &sessions);
    db.list_bot_usage_sessions(workspace_id, &agent_id)
}

#[tauri::command]
fn delete_chat_message(db: State<Db>, id: i64) -> Result<(), String> {
    db.delete_chat_message(id)
}

#[tauri::command]
fn read_attachment(path: String) -> Result<String, String> {
    files::read_attachment(&path)
}

#[derive(serde::Serialize)]
struct GitInfo {
    branch: Option<String>,
    insertions: i64,
    deletions: i64,
}

#[tauri::command]
fn git_info(
    db: State<Db>,
    workspace_id: i64,
    worktree_path: Option<String>,
) -> Result<GitInfo, String> {
    let ws = db.get_workspace(workspace_id).map_err(|e| e.to_string())?;
    let base_path = worktree_path.as_deref().filter(|p| !p.is_empty()).unwrap_or(&ws.path);
    let git = |args: &[&str]| {
        std::process::Command::new("git")
            .arg("-C")
            .arg(base_path)
            .args(args)
            .env("PATH", pty::enriched_path())
            .output()
            .ok()
            .filter(|o| o.status.success())
            .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
    };

    let branch = git(&["rev-parse", "--abbrev-ref", "HEAD"]).filter(|b| !b.is_empty());

    // Total working-tree changes vs HEAD (staged + unstaged).
    let mut insertions = 0;
    let mut deletions = 0;
    if let Some(stat) = git(&["diff", "HEAD", "--shortstat"]) {
        for part in stat.split(',') {
            let p = part.trim();
            let n: i64 = p
                .split_whitespace()
                .next()
                .and_then(|s| s.parse().ok())
                .unwrap_or(0);
            if p.contains("insertion") {
                insertions = n;
            } else if p.contains("deletion") {
                deletions = n;
            }
        }
    }

    Ok(GitInfo {
        branch,
        insertions,
        deletions,
    })
}

// ── Git commit/push commands ──────────────────────────────────────────────────

#[derive(serde::Serialize)]
struct GitPushResult {
    branch: String,
    pr_url: Option<String>,
}

/// Generate a commit message from diff using LLM. Falls back gracefully.
/// Never blocks — has a 10s timeout and skips LLM if no key is configured.
async fn generate_commit_message(app: &AppHandle, workspace_id: i64) -> String {
    // Get workspace path + provider/model + check key exists — all sync DB reads
    let (ws_path, provider, model, has_key) = {
        let db = app.state::<Db>();
        let Ok(ws) = db.get_workspace(workspace_id) else {
            return "Update files".to_string();
        };
        let p = if ws.default_provider.is_empty() {
            "anthropic".to_string()
        } else {
            ws.default_provider.clone()
        };
        let m = if ws.default_model.is_empty() {
            "claude-haiku-4-5".to_string()
        } else {
            ws.default_model.clone()
        };
        // Check if a key is configured before even trying
        let has_key = p == "local"
            || llm::resolve_provider_credentials(app, workspace_id, &p)
                .map(|c| c.api_key.is_some())
                .unwrap_or(false);
        (ws.path, p, m, has_key)
    };

    // Run git diff off the async runtime (potentially slow on large repos)
    let diff = tokio::task::spawn_blocking(move || git::git_diff(&ws_path))
        .await
        .ok()
        .and_then(|r| r.ok());

    let diff = match diff {
        Some(d) if !d.files_changed.is_empty() => d,
        _ => return "Update files".to_string(),
    };

    // Skip LLM entirely if no key — return a decent heuristic message instantly
    if !has_key {
        return smart_fallback_message(&diff);
    }

    // Build a compact prompt (cap at 50 files to keep it small)
    let files = diff
        .files_changed
        .iter()
        .take(50)
        .map(|f| format!("{} {}", f.status, f.path))
        .collect::<Vec<_>>()
        .join("\n");
    let summary_line = diff.summary.lines().last().unwrap_or("").to_string();
    let prompt = format!(
        "Write a concise git commit message (max 72 chars, imperative mood) for these changes:\n\n{}\n\nSummary: {}",
        files, summary_line
    );
    let system = "You write concise git commit messages. Imperative mood. Under 72 chars. No quotes. No markdown.";

    // 10s timeout — if LLM is slow or unreachable, fall back immediately
    let fallback = smart_fallback_message(&diff);
    tokio::time::timeout(
        std::time::Duration::from_secs(10),
        llm::one_shot_completion(app, workspace_id, &provider, &model, system, &prompt),
    )
    .await
    .ok()
    .and_then(|r| r.ok())
    .and_then(|s| {
        if s.trim().is_empty() {
            None
        } else {
            Some(s.trim().to_string())
        }
    })
    .unwrap_or(fallback)
}

/// Generate a readable commit message from the file list without LLM.
fn smart_fallback_message(diff: &git::GitDiff) -> String {
    let total = diff.total_files;
    // Find the most common directory touched
    let dirs: Vec<&str> = diff
        .files_changed
        .iter()
        .filter_map(|f| f.path.split('/').next())
        .collect();
    let main_area = dirs.first().copied().unwrap_or("files");
    if total == 1 {
        let f = &diff.files_changed[0];
        let action = match f.status.as_str() {
            "A" => "Add",
            "D" => "Remove",
            "R" => "Rename",
            _ => "Update",
        };
        format!("{} {}", action, f.path)
    } else if total <= 5 {
        format!("Update {} files in {}", total, main_area)
    } else {
        format!("Update {} files", total)
    }
}

#[tauri::command]
async fn git_status_cmd(db: State<'_, Db>, workspace_id: i64) -> Result<git::GitStatus, String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    tokio::task::spawn_blocking(move || git::git_status(&ws_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_diff_summary(db: State<'_, Db>, workspace_id: i64) -> Result<git::GitDiff, String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    tokio::task::spawn_blocking(move || git::git_diff(&ws_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_generate_commit_message(app: AppHandle, workspace_id: i64) -> Result<String, String> {
    Ok(generate_commit_message(&app, workspace_id).await)
}

#[tauri::command]
async fn git_commit_changes(
    db: State<'_, Db>,
    workspace_id: i64,
    message: String,
    worktree_path: Option<String>,
) -> Result<(), String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    let base_path = worktree_path.unwrap_or(ws_path);
    tokio::task::spawn_blocking(move || git::git_commit(&base_path, &message))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_init_repo(db: State<'_, Db>, workspace_id: i64) -> Result<(), String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    tokio::task::spawn_blocking(move || git::git_init(&ws_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_commit_and_push(
    app: AppHandle,
    workspace_id: i64,
    message: String,
    create_pr: bool,
    pr_title: Option<String>,
    pr_body: Option<String>,
    worktree_path: Option<String>,
) -> Result<GitPushResult, String> {
    let ws_path = {
        let db = app.state::<Db>();
        let path = db.get_workspace(workspace_id)?.path;
        worktree_path.unwrap_or(path)
    };

    // Run all blocking git shell calls off the async runtime
    let msg = message.clone();
    let path = ws_path.clone();
    let (branch, pr_url) =
        tokio::task::spawn_blocking(move || -> Result<(String, Option<String>), String> {
            let status = git::git_status(&path)?;
            git::git_commit(&path, &msg)?;
            let pr_url = if create_pr {
                git::git_push_and_get_pr_url(
                    &path,
                    &status.branch,
                    pr_title.as_deref().unwrap_or(&msg),
                    pr_body.as_deref().unwrap_or(""),
                )?
            } else {
                git::git_push(&path).ok();
                None
            };
            Ok((status.branch, pr_url))
        })
        .await
        .map_err(|e| e.to_string())??;

    Ok(GitPushResult { branch, pr_url })
}

#[tauri::command]
async fn git_get_extended_status(
    db: State<'_, Db>,
    workspace_id: i64,
    worktree_path: Option<String>,
) -> Result<git::ExtendedGitStatus, String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    let base_path = worktree_path.unwrap_or(ws_path);
    tokio::task::spawn_blocking(move || git::git_extended_status(&base_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_get_pr_details(
    db: State<'_, Db>,
    workspace_id: i64,
    worktree_path: Option<String>,
) -> Result<git::GitPrDetails, String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    let target_path = worktree_path.unwrap_or(ws_path);
    tokio::task::spawn_blocking(move || git::git_get_pr_details(&target_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_stage_paths_cmd(
    db: State<'_, Db>,
    workspace_id: i64,
    paths: Vec<String>,
    worktree_path: Option<String>,
) -> Result<(), String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    let base_path = worktree_path.unwrap_or(ws_path);
    tokio::task::spawn_blocking(move || git::git_stage_paths(&base_path, &paths))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_unstage_paths_cmd(
    db: State<'_, Db>,
    workspace_id: i64,
    paths: Vec<String>,
    worktree_path: Option<String>,
) -> Result<(), String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    let base_path = worktree_path.unwrap_or(ws_path);
    tokio::task::spawn_blocking(move || git::git_unstage_paths(&base_path, &paths))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_discard_paths_cmd(
    db: State<'_, Db>,
    workspace_id: i64,
    paths: Vec<String>,
    worktree_path: Option<String>,
) -> Result<(), String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    let base_path = worktree_path.unwrap_or(ws_path);
    tokio::task::spawn_blocking(move || git::git_discard_paths(&base_path, &paths))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_list_commits_ahead_cmd(
    db: State<'_, Db>,
    workspace_id: i64,
    base_branch: Option<String>,
    worktree_path: Option<String>,
) -> Result<Vec<git::GitCommitItem>, String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    let base_path = worktree_path.unwrap_or(ws_path);
    tokio::task::spawn_blocking(move || {
        git::git_list_commits_ahead(&base_path, base_branch.as_deref())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_list_branches_detailed_cmd(
    db: State<'_, Db>,
    workspace_id: i64,
    worktree_path: Option<String>,
) -> Result<Vec<git::GitBranchItem>, String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    let base_path = worktree_path.unwrap_or(ws_path);
    tokio::task::spawn_blocking(move || git::git_list_branches_detailed(&base_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_get_file_diff_cmd(
    db: State<'_, Db>,
    workspace_id: i64,
    path: String,
    staged: bool,
    worktree_path: Option<String>,
) -> Result<git::FileDiffDetail, String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    let base_path = worktree_path.unwrap_or(ws_path);
    tokio::task::spawn_blocking(move || git::git_file_diff(&base_path, &path, staged))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_worktree_list_cmd(
    db: State<'_, Db>,
    workspace_id: i64,
) -> Result<Vec<worktree::WorktreeItem>, String> {
    let ws = db.get_workspace(workspace_id)?;
    let ws_path = ws.path.clone();
    let mut items = tokio::task::spawn_blocking(move || worktree::git_worktree_list(&ws_path))
        .await
        .map_err(|e| e.to_string())??;

    // Enrich with database records, and auto-sync records for any worktrees present on disk
    let records = db.list_worktree_records(workspace_id).unwrap_or_default();
    let base_default = "main";
    for item in &mut items {
        if let Some(rec) = records.iter().find(|r| r.path == item.path || r.branch == item.branch) {
            item.id = Some(rec.id);
            item.workspace_id = Some(rec.workspace_id);
            item.is_active = Some(rec.is_active);
            item.is_archived = Some(rec.is_archived);
            item.created_at = Some(rec.created_at.clone());
        } else if !item.is_bare && item.path != ws.path {
            // Found on disk but not in DB yet (e.g. created via CLI) -> auto-register in DB!
            if let Ok(new_rec) = db.create_worktree_record(
                workspace_id,
                ws.project_id.as_deref(),
                ws.org_id.as_deref(),
                &item.branch,
                base_default,
                &item.path,
            ) {
                item.id = Some(new_rec.id);
                item.workspace_id = Some(new_rec.workspace_id);
                item.is_active = Some(new_rec.is_active);
                item.is_archived = Some(new_rec.is_archived);
                item.created_at = Some(new_rec.created_at);
            }
        }
    }
    Ok(items)
}

#[tauri::command]
async fn git_worktree_create_cmd(
    db: State<'_, Db>,
    workspace_id: i64,
    branch: String,
    base_branch: Option<String>,
) -> Result<worktree::WorktreeItem, String> {
    let ws = db.get_workspace(workspace_id)?;
    let ws_path = ws.path.clone();
    let base_b = base_branch.clone();
    let branch_clone = branch.clone();
    let mut item = tokio::task::spawn_blocking(move || {
        worktree::git_worktree_create(&ws_path, &branch_clone, base_b.as_deref())
    })
    .await
    .map_err(|e| e.to_string())??;

    // Record in database
    let base_str = base_branch.as_deref().unwrap_or("main");
    if let Ok(rec) = db.create_worktree_record(
        workspace_id,
        ws.project_id.as_deref(),
        ws.org_id.as_deref(),
        &branch,
        base_str,
        &item.path,
    ) {
        item.id = Some(rec.id);
        item.workspace_id = Some(rec.workspace_id);
        item.is_active = Some(rec.is_active);
        item.is_archived = Some(rec.is_archived);
        item.created_at = Some(rec.created_at);
    }
    Ok(item)
}

#[tauri::command]
async fn git_worktree_remove_cmd(
    db: State<'_, Db>,
    workspace_id: i64,
    worktree_path: String,
    force: bool,
    hard_delete: Option<bool>,
) -> Result<(), String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    let wt_path = worktree_path.clone();
    tokio::task::spawn_blocking(move || {
        worktree::git_worktree_remove(&ws_path, &wt_path, force)
    })
    .await
    .map_err(|e| e.to_string())??;

    let is_hard = hard_delete.unwrap_or(true);
    let _ = db.delete_worktree_record(workspace_id, &worktree_path, is_hard);
    Ok(())
}

#[tauri::command]
async fn git_checkout_branch_cmd(
    db: State<'_, Db>,
    workspace_id: i64,
    branch: String,
) -> Result<(), String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    tokio::task::spawn_blocking(move || git::git_checkout_branch(&ws_path, &branch))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_create_and_checkout_branch_cmd(
    db: State<'_, Db>,
    workspace_id: i64,
    branch: String,
    base_branch: Option<String>,
) -> Result<(), String> {
    let ws_path = db.get_workspace(workspace_id)?.path;
    tokio::task::spawn_blocking(move || {
        git::git_create_and_checkout_branch(&ws_path, &branch, base_branch.as_deref())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn move_chat_session(db: State<Db>, id: String, to_project: String) -> Result<(), String> {
    db.move_chat_session(&id, &to_project)
}

#[tauri::command]
async fn refresh_telegram_bots(app: AppHandle) {
    remote::refresh_telegram_bots(&app);
}

#[tauri::command]
async fn detect_telegram_chat(app: AppHandle) -> Result<remote::TelegramChatDetected, String> {
    remote::detect_telegram_chat(app).await
}

/// Remove all locally cached cloud data + the derived encryption key from this
/// machine. Does not sign out and does not touch Turso.
#[tauri::command]
fn clear_local_cloud_data(db: State<Db>) -> Result<(), String> {
    db.clear_cloud_cache()?;
    crypto::clear_keyring();
    Ok(())
}

#[tauri::command]
async fn sync_org_cache(app: AppHandle, org_id: String) -> Result<(), String> {
    sync_manager::sync_on_update(&app, "org", &org_id).await;
    Ok(())
}

#[tauri::command]
fn eval_webview(app: AppHandle, label: String, script: String) -> Result<(), String> {
    if !label.starts_with("browser-") {
        return Err("eval_webview only permitted on browser tab webviews".to_string());
    }
    let safe_script = match script.trim() {
        "window.history.back()" => "window.history.back()",
        "window.history.forward()" => "window.history.forward()",
        _ => return Err("Unsupported webview navigation action".to_string()),
    };
    if let Some(webview) = app.get_webview_window(&label) {
        webview.eval(safe_script).map_err(|e| e.to_string())
    } else {
        Err(format!("Webview {} not found", label))
    }
}

#[tauri::command]
fn open_webview_devtools(app: AppHandle, label: String) -> Result<(), String> {
    if let Some(_webview) = app.get_webview_window(&label) {
        #[cfg(debug_assertions)]
        _webview.open_devtools();
        #[cfg(not(debug_assertions))]
        println!(
            "Devtools not available in release build for webview {}",
            label
        );
        Ok(())
    } else {
        Err(format!("Webview {} not found", label))
    }
}

// ── Hook command wrappers (Phase Plugins) ─────────────────────────────────────

#[tauri::command]
fn list_hooks_cmd(db: State<Db>, workspace_id: i64) -> Result<Vec<hooks::HookFile>, String> {
    let ws = db.get_workspace(workspace_id)?;
    Ok(hooks::list_hooks(&ws.path))
}

#[tauri::command]
fn read_hook_cmd(db: State<Db>, workspace_id: i64, hook_type: String) -> Result<String, String> {
    let ws = db.get_workspace(workspace_id)?;
    hooks::read_hook(&ws.path, &hook_type)
}

#[tauri::command]
fn write_hook_cmd(
    db: State<Db>,
    workspace_id: i64,
    hook_type: String,
    content: String,
) -> Result<(), String> {
    let ws = db.get_workspace(workspace_id)?;
    hooks::write_hook(&ws.path, &hook_type, &content)
}

#[tauri::command]
fn delete_hook_cmd(db: State<Db>, workspace_id: i64, hook_type: String) -> Result<(), String> {
    let ws = db.get_workspace(workspace_id)?;
    hooks::delete_hook(&ws.path, &hook_type)
}

#[tauri::command]
fn get_workspace_trust_info(
    db: State<Db>,
    workspace_id: i64,
) -> Result<hooks::WorkspaceTrustInfo, String> {
    let (trusted, saved_hashes, ws_path, script_setup, script_run, script_teardown) =
        db.get_workspace_trust_state(workspace_id)?;
    Ok(hooks::inspect_workspace_trust(
        workspace_id,
        &ws_path,
        trusted,
        &saved_hashes,
        &script_setup,
        &script_run,
        &script_teardown,
    ))
}

#[tauri::command]
fn approve_workspace_trust(
    app: AppHandle,
    db: State<Db>,
    workspace_id: i64,
) -> Result<hooks::WorkspaceTrustInfo, String> {
    let (_trusted, _saved_hashes, ws_path, script_setup, script_run, script_teardown) =
        db.get_workspace_trust_state(workspace_id)?;

    // Restore neutralized project MCP configs and reconcile trusted connector MCPs BEFORE
    // computing and persisting trusted_hashes, otherwise subsequent checks see restored/connector
    // servers missing from trusted_hashes and keep re-prompting "Trust This Workspace?".
    mcp::sync_project_mcp_trust(&ws_path, true);
    if let Some(ctx) = mcp::native_ctx(&app, workspace_id) {
        let mcps = connectors::workspace_connector_mcps(&app, workspace_id);
        let _ = mcp::write_mcp_config_with_trust(&ctx, &mcps, true);
    }

    let info = hooks::inspect_workspace_trust(
        workspace_id,
        &ws_path,
        true,
        "{}",
        &script_setup,
        &script_run,
        &script_teardown,
    );
    let hashes_json =
        serde_json::to_string(&info.current_hashes).unwrap_or_else(|_| "{}".to_string());
    db.set_workspace_trust(workspace_id, true, &hashes_json)?;
    Ok(hooks::WorkspaceTrustInfo {
        trusted: true,
        requires_reapproval: false,
        reason: "Workspace trusted and current SHA-256 hashes approved.".to_string(),
        ..info
    })
}

#[tauri::command]
async fn vector_memory_upsert(
    store: State<'_, vector_memory::VectorMemoryStore>,
    id: String,
    workspace_id: i64,
    category: String,
    slug: String,
    title: String,
    summary: String,
    content: String,
    embedding: Vec<f32>,
    project_id: Option<String>,
    agent_id: Option<String>,
) -> Result<(), String> {
    store
        .upsert(
            &id,
            workspace_id,
            &category,
            &slug,
            &title,
            &summary,
            &content,
            &embedding,
            project_id.as_deref(),
            agent_id.as_deref(),
        )
        .await
}

#[tauri::command]
async fn vector_memory_search(
    store: State<'_, vector_memory::VectorMemoryStore>,
    workspace_id: Option<i64>,
    embedding: Vec<f32>,
    limit: Option<usize>,
) -> Result<Vec<vector_memory::MemoryVectorMatch>, String> {
    store.search(workspace_id, &embedding, limit.unwrap_or(5)).await
}

#[tauri::command]
async fn vector_memory_list(
    store: State<'_, vector_memory::VectorMemoryStore>,
    workspace_id: Option<i64>,
    limit: Option<usize>,
) -> Result<Vec<vector_memory::MemoryVectorEntry>, String> {
    store.list(workspace_id, limit.unwrap_or(50)).await
}

#[tauri::command]
async fn vector_memory_delete(
    store: State<'_, vector_memory::VectorMemoryStore>,
    id: String,
) -> Result<(), String> {
    store.delete(&id).await
}

#[tauri::command]
fn open_path_in_app(path: String, app: Option<String>) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let mut cmd = std::process::Command::new("open");
        if let Some(ref app_name) = app {
            if !app_name.trim().is_empty() {
                cmd.arg("-a").arg(app_name);
            }
        }
        cmd.arg(&path);
        cmd.spawn().map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(target_os = "windows")]
    {
        if let Some(ref app_name) = app {
            std::process::Command::new("cmd")
                .args(["/C", "start", app_name, &path])
                .spawn()
                .map_err(|e| e.to_string())?;
        } else {
            std::process::Command::new("explorer")
                .arg(&path)
                .spawn()
                .map_err(|e| e.to_string())?;
        }
        Ok(())
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        if let Some(ref app_name) = app {
            std::process::Command::new(app_name)
                .arg(&path)
                .spawn()
                .map_err(|e| e.to_string())?;
        } else {
            std::process::Command::new("xdg-open")
                .arg(&path)
                .spawn()
                .map_err(|e| e.to_string())?;
        }
        Ok(())
    }
}

pub(crate) fn resolve_workspace_reveal_target(db: &Db, path: &str) -> Result<std::path::PathBuf, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Path cannot be empty".to_string());
    }
    let target = std::fs::canonicalize(trimmed)
        .map_err(|e| format!("Invalid reveal path: {}", e))?;

    let mut allowed_roots: Vec<std::path::PathBuf> = Vec::new();
    for ws in db.list_workspaces()? {
        if let Ok(canon) = std::fs::canonicalize(&ws.path) {
            allowed_roots.push(canon);
        }
    }
    if let Ok(conn) = db.0.lock() {
        if let Ok(mut stmt) = conn.prepare("SELECT path FROM worktrees WHERE path IS NOT NULL AND path != ''") {
            if let Ok(rows) = stmt.query_map([], |row| row.get::<_, String>(0)) {
                for row in rows.flatten() {
                    if let Ok(canon) = std::fs::canonicalize(&row) {
                        allowed_roots.push(canon);
                    }
                }
            }
        }
    }

    if !allowed_roots.iter().any(|root| target.starts_with(root)) {
        return Err("Access denied: reveal path must be inside a registered workspace or worktree".to_string());
    }

    Ok(target)
}

#[tauri::command]
fn reveal_item_in_workspace(app: AppHandle, db: State<Db>, path: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let target = resolve_workspace_reveal_target(&db, &path)?;
    app.opener()
        .reveal_item_in_dir(&target)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_api_tokens_cmd(db: State<Db>) -> Result<Vec<db::ApiTokenRecord>, String> {
    db.list_api_tokens()
}

#[tauri::command]
fn create_api_token_cmd(
    db: State<Db>,
    name: String,
    description: Option<String>,
) -> Result<db::ApiTokenCreated, String> {
    db.create_api_token(&name, description.as_deref().unwrap_or(""))
}

#[tauri::command]
fn delete_api_token_cmd(db: State<Db>, id: i64) -> Result<(), String> {
    db.delete_api_token(id)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Ensure a rustls 0.23 CryptoProvider is installed before reqwest/tauri dev proxy
    // or libsql initializes TLS (prevents panic in reqwest's rustls-no-provider build).
    let _ = rustls::crypto::ring::default_provider().install_default();

    // Headless MCP stdio server: `superconsole mcp --session <token>`.
    // Spawned by Claude Code / Droid from the auto-generated .mcp.json.
    let args: Vec<String> = std::env::args().collect();
    if args.get(1).map(|s| s.as_str()) == Some("mcp") {
        let token = args
            .iter()
            .position(|a| a == "--session")
            .and_then(|i| args.get(i + 1))
            .cloned()
            .unwrap_or_default();
        mcp_server::run_stdio(token);
        return;
    }

    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init());

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    }

    builder
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let (db, db_path) = Db::init(data_dir).map_err(|e| std::io::Error::other(e))?;
            let _ = db.expire_orphaned_approvals();
            let _ = db.prune_old_bot_actions(90);
            let auth_state = AuthState::load_from_db(&db);
            if let Ok(conn) = db.0.lock() {
                let _ = crate::db::schema::localdb::encrypt_legacy_env_vars(&conn);
            }
            app.manage(db);
            app.manage(db_path);
            app.manage(SessionManager::default());
            app.manage(chat::ChatCancel::default());
            app.manage(auth_state);
            app.manage(remote::TelegramState::default());
            app.manage(WindowOrgMap::default());

            let superconsole_db_path = app.path().app_data_dir()?.join("superconsole.db");
            let vector_store = tauri::async_runtime::block_on(async {
                vector_memory::VectorMemoryStore::init(&superconsole_db_path).await
            }).map_err(|e| std::io::Error::other(e))?;
            app.manage(vector_store);

            scheduler::spawn(app.handle().clone());
            sync_manager::spawn(app.handle().clone());
            remote::spawn_http(app.handle().clone());
            remote::spawn_telegram(app.handle().clone());
            devices::spawn_heartbeat(app.handle().clone());
            pty::spawn_usage_watcher(app.handle().clone());
            let handle_pricing = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                crate::usage::sync_openrouter_pricing(&handle_pricing).await;
            });

            // On startup: hydrate session, scope keys, and UsageDB endpoint
            let handle_refresh = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let data_dir = handle_refresh
                    .path()
                    .app_data_dir()
                    .unwrap_or_else(|_| crate::device_sync::resolve_app_data_dir());
                let relay_url = crate::worker_client::relay_url();

                if let Some(sk) = crate::worker_client::load_session_key(&data_dir) {
                    let db_pre = handle_refresh.state::<Db>();

                    if let Ok(resp) = crate::worker_client::refresh_device_session(&relay_url, &sk.device_token).await {
                        eprintln!("[refresh] central={} usage={}", resp.central_endpoint.is_some(), resp.usage_endpoint.is_some());
                        crate::crypto::load_keyring_from_map(&resp.scope_keys);
                        if let Ok(conn) = db_pre.0.lock() {
                            let _ = crate::db::schema::localdb::encrypt_legacy_env_vars(&conn);
                        }
                        if let Some(endpoint) = resp.usage_endpoint {
                            crate::worker_client::set_usage_endpoint(endpoint);
                            if let Ok(cfg) = crate::cloud::turso_usage_config() {
                                let client = crate::cloud::create_shared_http_client();
                                let _ = crate::usage::ensure_usage_tables(&client, &cfg).await;
                            }
                        }
                        // Cache CentralDB read-only token strictly in RAM — enables turso_config() on iOS/Android
                        if let Some(ep) = resp.central_endpoint {
                            crate::worker_client::set_central_endpoint(ep);
                        }
                        // Seed UserDB url+token from relay into localdb (only if not already set)
                        if let Some(seed) = resp.userdb {
                            let db_seed = handle_refresh.state::<Db>();
                            crate::userdb::seed_userdb_from_relay(&db_seed, &seed.url, &seed.token, seed.off_platform);
                        }
                        // Re-run sync now that CentralDB token is in RAM (fixes iOS first-boot)
                        let app_sync = handle_refresh.clone();
                        tauri::async_runtime::spawn(async move {
                            // Pull workspaces from CentralDB for new devices (idempotent)
                            crate::sync_from_centraldb::run(&app_sync).await;
                            crate::sync_manager::sync_on_startup(&app_sync).await;
                        });
                    }
                } else {
                    // Fail closed when session.key is missing: require interactive sign-in
                    // via WorkOS OAuth instead of unauthenticated session recovery.
                    eprintln!("[auth] No session.key present at launch; sign-in required for cloud sync.");
                }
            });
            #[cfg(any(target_os = "windows", target_os = "linux"))]
            {
                if let Some(main_win) = app.get_webview_window("main") {
                    let _ = main_win.set_decorations(false);
                }
            }

            crate::mcp::set_global_app(app.handle().clone());

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            open_workspace_window,
            get_mobile_workspaces_dir,
            pick_mobile_folder,
            list_workspaces,
            add_workspace,
            scaffold_superconsole_dir,
            remove_workspace,
            start_session,
            write_session,
            get_session_buffer,
            get_usage,
            get_model_rates,
            resize_session,
            stop_session,
            session_active,
            open_remote_tab,
            close_remote_tab,
            open_remote_workspace,
            remote_switch_worktree,
            register_window_org,
            list_slash_commands,
            update_workspace_cli,
            update_workspace,
            update_workspace_flags,
            set_workspace_env_files,
            set_workspace_slider,
            read_env_file,
            write_env_file,
            set_env_entry,
            delete_env_entry,
            list_dir,
            read_file,
            write_file,
            create_entry,
            rules::tauri_list_rules,
            rules::tauri_read_rule,
            rules::tauri_write_rule,
            rules::tauri_delete_rule,
            delete_entry,
            list_cli_sessions,
            read_cli_session,
            get_cli_config,
            update_cli_config,
            list_cli_runner_configs,
            save_cli_runner_config,
            delete_cli_runner_config,
            resolve_cli_runner_config,
            list_jobs,
            add_job,
            update_job,
            list_workspace_connectors,
            set_job_enabled,
            delete_job,
            run_job_now,
            run_job_here,
            tasks::list_tasks,
            tasks::get_task,
            tasks::create_task,
            tasks::update_task_status,
            tasks::update_task_session,
            tasks::delete_task,
            tasks::delegate_task,
            list_agents,
            read_agent,
            save_agent,
            delete_agent,
            // SuperBots commands
            list_bots,
            create_bot,
            pause_bot,
            resume_bot,
            set_bot_approval_mode,
            set_bot_worktree,
            set_bot_runner,
            create_bot_chat_session,
            approve_bot_action,
            deny_bot_action,
            get_bot_allowlist,
            add_bot_allowlist_rule,
            set_bot_allowlist,
            list_bot_approvals,
            list_pending_approvals,
            bot_weekly_cost,
            get_bot_usage,
            get_agent_usage,
            rebuild_agent_usage,
            sync_usage_to_cloud,
            // Phase 4: headless runner + templates
            export_bot_template,
            list_bot_templates,
            list_background_runs,
            list_headless_runs,
            run_bot_background,
            run_bot_headless,
            run_agent_now,
            list_catalog_agents,
            upsert_catalog_agent,
            import_repo_agents,
            detect_repo_agents,
            delete_catalog_agent,
            install_catalog_agent,
            install_repo_agent,
            scaffold_project_from_repo,
            list_inbox,
            inbox_unread_count,
            mark_inbox_read,
            delete_inbox_item,
            get_settings,
            set_setting,
            get_api_token,
            regenerate_api_token,
            get_env_vars,
            set_env_var,
            delete_env_var,
            list_organizations,
            add_organization,
            set_inbox_status,
            log_session,
            list_session_history,
            auth::sign_in,
            auth::auth_status,
            auth::sign_out,
            auth::delete_account,
            auth::update_user_profile,
            llm::ensure_workspace_project,
            llm::list_llm_keys,
            llm::set_llm_key,
            llm::delete_llm_key,
            llm::test_llm_key,
            llm::list_openrouter_models,
            sync_cloud_cache,
            sync_org_cache,
            chat::chat_send,
            chat::stop_chat,
            chat::has_provider_key,
            chat::compact_chat_session,
            get_chat_session,
            list_chat_sessions,
            create_chat_session,
            list_chat_messages,
            add_chat_message,
            delete_cli_session,
            rename_cli_session,
            rename_chat_session,
            star_chat_session,
            delete_chat_session,
            archive_chat_session,
            restore_chat_session,
            delete_chat_session_permanently,
            list_archived_chat_sessions,
            list_archived_session_history,
            list_bot_usage_sessions,
            delete_chat_message,
            read_attachment,
            git_info,
            git_status_cmd,
            git_diff_summary,
            git_generate_commit_message,
            git_commit_changes,
            git_init_repo,
            git_commit_and_push,
            git_get_extended_status,
            git_get_pr_details,
            git_stage_paths_cmd,
            git_unstage_paths_cmd,
            git_discard_paths_cmd,
            git_list_commits_ahead_cmd,
            git_list_branches_detailed_cmd,
            git_checkout_branch_cmd,
            git_create_and_checkout_branch_cmd,
            git_get_file_diff_cmd,
            git_worktree_list_cmd,
            git_worktree_create_cmd,
            git_worktree_remove_cmd,
            move_chat_session,
            clear_local_cloud_data,
            team::list_org_members,
            team::invite_org_member,
            team::update_org_member_role,
            team::remove_org_member,
            team::cancel_org_invitation,
            team::list_project_members,
            team::list_addable_project_members,
            team::add_project_member,
            team::update_project_member_role,
            team::remove_project_member,
            connectors::list_connectors,
            connectors::set_connector,
            connectors::delete_connector,
            connectors::test_connector_cmd,
            skills::list_skills,
            skills::scan_detected_skills,
            skills::read_workspace_skill,
            skills::create_skill,
            skills::update_skill,
            skills::delete_skill,
            skills::set_skill_active,
            skills::attach_skill_to_project,
            skills::detach_skill_from_project,
            skills::materialize_skill_to_workspace,
            skills::list_skill_library,
            skills::list_global_skills,
            skills::get_global_skill,
            skills::create_global_skill,
            skills::update_global_skill,
            skills::delete_global_skill,
            skills::install_library_skill_global,
            skills::import_global_skill_from_url,
            skills::list_org_skills,
            skills::attach_org_skill,
            skills::detach_org_skill,
            memory::list_memory,
            memory::search_memory,
            memory::write_memory,
            memory::delete_memory,
            memory::wipe_memory,
            memory::list_org_memory,
            memory::write_org_memory,
            memory::delete_org_memory,
            wiki::list_wiki,
            wiki::read_wiki,
            wiki::search_wiki,
            wiki::write_wiki,
            wiki::delete_wiki,
            wiki::seed_wiki_from_files,
            context::list_context_files,
            context::read_context_file,
            context::write_context_file,
            context::delete_context_file,
            context::seed_context_files,
            commands::list_commands,
            commands::read_command,
            commands::write_command,
            commands::delete_command,
            commands::list_global_commands,
            commands::read_global_command,
            commands::write_global_command,
            commands::delete_global_command,
            mcp::ensure_mcp_config,
            list_user_sessions,
            list_job_sessions,
            list_all_job_sessions,
            get_inbox_session,
            refresh_telegram_bots,
            detect_telegram_chat,
            list_workspace_agents,
            upsert_agent_metadata,
            delete_agent_metadata,
            set_agent_active,
            list_agent_sessions,
            // Phase B — session log files
            session_logs::save_session_log,
            session_logs::list_session_logs,
            session_logs::delete_session_log,
            // Phase C — skill GitHub library + catalog
            skills::install_skill_from_github_url,
            skills::fetch_skill_catalog,
            skills::submit_to_skill_catalog,
            // Phase Plugins — Hooks CRUD
            list_hooks_cmd,
            read_hook_cmd,
            write_hook_cmd,
            delete_hook_cmd,
            get_workspace_trust_info,
            approve_workspace_trust,
            // Phase Plugins — Plugin catalog + install
            plugins::list_plugins_catalog,
            plugins::search_plugins_catalog,
            plugins::get_plugin,
            plugins::preview_plugin_install,
            plugins::preview_plugin_from_url,
            plugins::install_plugin,
            plugins::uninstall_plugin,
            plugins::list_installed_plugins,
            plugins::install_plugin_from_url,
            plugins::list_connector_catalog,
            plugins::list_mcp_catalog,
            plugins::list_commands_catalog,
            plugins::list_hooks_catalog_cmd,
            plugins::submit_plugin_to_cloud,
            plugins::submit_connector_to_cloud,
            plugins::submit_mcp_to_cloud,
            plugins::submit_command_to_cloud,
            eval_webview,
            open_webview_devtools,
            // LocalDB Studio commands
            localdb::local_db_list_tables,
            localdb::local_db_get_table_schema,
            localdb::local_db_get_table_data,
            localdb::local_db_execute_sql,
            // UserDB commands
            userdb::userdb_get_config,
            userdb::userdb_save_config,
            userdb::userdb_test_connection,
            userdb::userdb_provision,
            userdb::userdb_set_off_platform,
            userdb::userdb_get_status,
            userdb::userdb_sync_all,
            sync_from_centraldb::debug_force_sync,
            sync_from_centraldb::debug_probe_usage,
            // Vector Memory commands
            vector_memory_upsert,
            vector_memory_search,
            vector_memory_list,
            vector_memory_delete,
            // Devices
            devices::list_devices,
            devices::heartbeat_device,
            devices::get_current_device_id,
            devices::set_device_offline,
            devices::device_sync_get_status,
            devices::device_sync_list_conflicts,
            devices::device_sync_restore_conflict,
            devices::device_sync_toggle_pause,
            devices::device_sync_trigger_sync,
            devices::device_sync_reset_database,
            devices::device_sync_apply_deletions,
            devices::device_sync_keep_files,
            devices::device_sync_set_write_multiplier,
            devices::link_workspace_folder_cmd,
            // Subscription Quotas
            subscription_quota::get_subscription_quotas,
            // System Resource Monitor
            system_monitor::get_system_resources,
            // API Tokens & Keys
            list_api_tokens_cmd,
            create_api_token_cmd,
            delete_api_token_cmd,
            // Remote Gateway & Pairing
            remote::get_remote_gateway_info_cmd,
            remote::set_remote_gateway_enabled_cmd,
            remote::regenerate_remote_token_cmd,
            remote::create_companion_token_cmd,
            remote::revoke_api_token_cmd,
            remote::test_remote_host_connection_cmd,
            sync_to_remote::sync_to_remote_cmd,
            open_path_in_app,
            reveal_item_in_workspace,
        ])
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|app_handle, event| {
            match event {
                tauri::RunEvent::ExitRequested { .. } => {
                    // Item 3: run one bounded push (max 5 s), then exit
                    crate::device_sync::run_bounded_quit_push(app_handle, std::time::Duration::from_secs(5));
                }
                tauri::RunEvent::WindowEvent {
                    event: tauri::WindowEvent::CloseRequested { .. },
                    ..
                } => {
                    // Item 3: window close triggers bounded push (max 5 s)
                    crate::device_sync::run_bounded_quit_push(app_handle, std::time::Duration::from_secs(5));
                }
                _ => {}
            }
        });
}

#[cfg(test)]
mod p3_security_tests {
    use super::*;
    use rusqlite::Connection;

    #[test]
    fn test_reveal_workspace_scope_allows_workspace_and_blocks_outside() {
        let dir = tempfile::tempdir().unwrap();
        let ws_dir = dir.path().join("my_ws");
        let sub_dir = ws_dir.join("src");
        let outside_dir = dir.path().join("outside");
        std::fs::create_dir_all(&sub_dir).unwrap();
        std::fs::create_dir_all(&outside_dir).unwrap();

        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        conn.execute(
            "INSERT INTO workspaces (name, path) VALUES (?1, ?2)",
            ["my_ws", ws_dir.to_str().unwrap()],
        )
        .unwrap();
        let db = Db(std::sync::Mutex::new(conn));

        assert!(resolve_workspace_reveal_target(&db, ws_dir.to_str().unwrap()).is_ok());
        assert!(resolve_workspace_reveal_target(&db, sub_dir.to_str().unwrap()).is_ok());
        let err = resolve_workspace_reveal_target(&db, outside_dir.to_str().unwrap())
            .expect_err("outside path must be rejected");
        assert!(err.contains("Access denied"));

        #[cfg(unix)]
        {
            let escape_link = ws_dir.join("escape");
            std::os::unix::fs::symlink(&outside_dir, &escape_link).unwrap();
            let link_err = resolve_workspace_reveal_target(&db, escape_link.to_str().unwrap())
                .expect_err("symlink escaping workspace must be rejected");
            assert!(link_err.contains("Access denied"));
        }
    }
}
