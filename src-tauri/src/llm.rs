use crate::cloud::{self, cell_opt, cell_text, rows};
use crate::crypto;
use crate::db::Db;
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;
use tauri::{AppHandle, Manager};
use ulid::Ulid;

// Serializes project creation so two concurrent ensure_workspace_project calls
// (e.g. Settings + chat opening at once) can't each insert a duplicate row.
static PROJECT_LOCK: OnceLock<tokio::sync::Mutex<()>> = OnceLock::new();

fn project_lock() -> &'static tokio::sync::Mutex<()> {
    PROJECT_LOCK.get_or_init(|| tokio::sync::Mutex::new(()))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LlmKeyView {
    pub provider: String,
    pub has_key: bool,
    pub base_url: Option<String>,
    pub model: Option<String>,
    pub effort: Option<String>,
    pub extra_env: Option<String>,
    pub updated_at: Option<String>,
}

/// Resolved env for a session, plus which providers actually contributed a key
/// (used for best-effort auth-error reporting).
pub struct SessionEnv {
    pub env: Vec<(String, String)>,
    pub providers: Vec<String>,
}

fn now_iso() -> String {
    chrono::Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string()
}

// scope -> (table, id column). Whitelisted; never interpolate user input.
fn scope_table(scope: &str) -> Result<(&'static str, &'static str), String> {
    match scope {
        "account" => Ok(("account_llm_keys", "user_id")),
        "org" => Ok(("org_llm_keys", "org_id")),
        "project" => Ok(("project_llm_keys", "project_id")),
        other => Err(format!("unknown scope '{}'", other)),
    }
}

pub(crate) fn cached_user_id(db: &Db) -> Option<String> {
    let json = db.get_cloud_identity()?;
    let v: serde_json::Value = serde_json::from_str(&json).ok()?;
    v["user"]["id"].as_str().map(|s| s.to_string())
}

#[tauri::command]
pub async fn ensure_workspace_project(
    app: AppHandle,
    workspace_id: i64,
    cloud_org_id: String,
) -> Result<String, String> {
    {
        let db = app.state::<Db>();
        if let Some(existing) = db.get_workspace_project_id(workspace_id) {
            return Ok(existing);
        }
    }

    let _guard = project_lock().lock().await;

    // Re-check under the lock: another call may have linked it meanwhile.
    {
        let db = app.state::<Db>();
        if let Some(existing) = db.get_workspace_project_id(workspace_id) {
            return Ok(existing);
        }
    }

    let (name, path) = {
        let db = app.state::<Db>();
        let ws = db.get_workspace(workspace_id)?;
        (ws.name, ws.path)
    };

    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| crate::device_sync::resolve_app_data_dir());

    let project_id = if let Some(sk) = crate::worker_client::load_session_key(&data_dir) {
        let relay_url = crate::worker_client::relay_url();
        let payload = serde_json::json!({
            "org_id": cloud_org_id,
            "name": name,
            "local_path_hint": path,
        });
        match crate::worker_client::create_project(&relay_url, &sk.device_token, &payload).await {
            Ok(resp) => {
                let id = resp.get("id").and_then(|i| i.as_str()).unwrap_or("").to_string();
                let final_id = if id.is_empty() { Ulid::new().to_string() } else { id };
                if let Some(key) = resp.get("scope_key").and_then(|k| k.as_str()) {
                    let mut updated_sk = sk.clone();
                    updated_sk.scope_keys.insert(format!("project:{}", final_id), key.to_string());
                    let _ = crate::worker_client::save_session_key(&data_dir, &updated_sk);
                    let _ = crate::crypto::insert_scope_key_base64("project", &final_id, key);
                }
                final_id
            }
            Err(e) => {
                eprintln!("Warning: CentralDB project creation via relay failed: {}", e);
                Ulid::new().to_string()
            }
        }
    } else if let Ok(cfg) = cloud::turso_config() {
        let client = reqwest::Client::new();
        let found = cloud::turso_execute(
            &client,
            &cfg,
            "SELECT id FROM projects WHERE org_id = ? AND local_path_hint = ? ORDER BY id LIMIT 1",
            vec![Some(cloud_org_id.clone()), Some(path.clone())],
        )
        .await?;

        let pid = if let Some(row) = rows(&found).first() {
            cell_text(row, 0)
        } else {
            let id = Ulid::new().to_string();
            cloud::turso_execute(
                &client,
                &cfg,
                "INSERT INTO projects (id, org_id, name, local_path_hint) VALUES (?, ?, ?, ?)",
                vec![
                    Some(id.clone()),
                    Some(cloud_org_id.clone()),
                    Some(name),
                    Some(path),
                ],
            )
            .await?;
            id
        };

        let user_id = {
            let db = app.state::<Db>();
            cached_user_id(&db)
        };
        if let Some(uid) = user_id {
            let _ = cloud::turso_execute(
                &client,
                &cfg,
                "INSERT OR IGNORE INTO project_members (project_id, user_id, role) VALUES (?, ?, 'owner')",
                vec![Some(pid.clone()), Some(uid)],
            )
            .await;
        }
        pid
    } else {
        Ulid::new().to_string()
    };

    {
        let db = app.state::<Db>();
        db.set_workspace_cloud_link(workspace_id, &project_id, &cloud_org_id)?;
        let _ = db.set_project_org(&project_id, &cloud_org_id, &now_iso());
    }
    crate::sync_manager::sync_on_update(&app, "project", &project_id).await;
    Ok(project_id)
}

/// Write the desktop-managed project settings to the cloud `projects` row via Relay Worker.
/// Best-effort: updates CentralDB via Relay Worker when authenticated, with local fallback.
pub async fn push_project_settings(
    data_dir: &std::path::Path,
    project_id: &str,
    ws: &crate::db::Workspace,
) {
    if let Some(sk) = crate::worker_client::load_session_key(data_dir) {
        let relay_url = crate::worker_client::relay_url();
        let payload = serde_json::json!({
            "project_id": project_id,
            "default_run_mode": ws.default_run_mode,
            "default_cli": ws.default_cli,
            "default_provider": ws.default_provider,
            "default_model": ws.default_model,
            "script_setup": ws.script_setup,
            "script_run": ws.script_run,
            "script_teardown": ws.script_teardown,
            "script_auto_run": ws.script_auto_run,
            "repo_url": ws.repo_url,
            "description": ws.description,
            "tagline": ws.tagline,
            "details": ws.details,
            "logo_url": ws.logo_url,
            "image_url": ws.image_url,
            "slider": ws.slider,
        });
        if let Err(e) = crate::worker_client::push_project_settings(&relay_url, &sk.device_token, &payload).await {
            eprintln!("Warning: CentralDB project settings sync via relay failed: {}", e);
        }
    } else if let Ok(cfg) = cloud::turso_config() {
        let client = reqwest::Client::new();
        if cloud::ensure_project_settings_columns(&client, &cfg)
            .await
            .is_ok()
        {
            let safe_str = |s: &str| s.trim().to_string();
            let opt_safe_str = |s: &Option<String>| s.as_deref().unwrap_or("").trim().to_string();
            if let Err(e) = cloud::turso_execute(
                &client,
                &cfg,
                "UPDATE projects SET default_run_mode = ?, default_cli = ?, default_provider = ?, \
                 default_model = ?, script_setup = ?, script_run = ?, script_teardown = ?, \
                 script_auto_run = ?, repo_url = ?, description = ?, tagline = ?, details = ?, \
                 logo_url = ?, image_url = ?, slider = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
                vec![
                    Some(safe_str(&ws.default_run_mode)),
                    Some(safe_str(&ws.default_cli)),
                    Some(safe_str(&ws.default_provider)),
                    Some(safe_str(&ws.default_model)),
                    Some(safe_str(&ws.script_setup)),
                    Some(safe_str(&ws.script_run)),
                    Some(safe_str(&ws.script_teardown)),
                    Some(if ws.script_auto_run { "1" } else { "0" }.to_string()),
                    Some(safe_str(&ws.repo_url)),
                    Some(safe_str(&ws.description)),
                    Some(opt_safe_str(&ws.tagline)),
                    Some(opt_safe_str(&ws.details)),
                    ws.logo_url.clone(),
                    Some(opt_safe_str(&ws.image_url)),
                    Some(if ws.slider.trim().is_empty() { "[]".to_string() } else { ws.slider.clone() }),
                    Some(project_id.to_string()),
                ],
            )
            .await
            {
                eprintln!("Warning: CentralDB direct project settings update failed: {}", e);
            }
        }
    }
}

#[tauri::command]
pub async fn list_llm_keys(
    app: AppHandle,
    scope: String,
    scope_id: String,
) -> Result<Vec<LlmKeyView>, String> {
    let (table, id_col) = scope_table(&scope)?;
    let db = app.state::<crate::db::Db>();
    let go_local = crate::connectors::is_user_go_local(&db);
    let off_platform = crate::connectors::is_user_off_platform(&db);

    // 1. If go_local is active: ONLY read from local SQLite
    if go_local {
        let cached = db.get_cached_llm_keys(&scope, &scope_id);
        return Ok(cached
            .into_iter()
            .map(|k| LlmKeyView {
                provider: k.provider,
                has_key: k.credentials_encrypted.map(|s| !s.is_empty()).unwrap_or(false),
                base_url: k.base_url,
                model: k.model,
                effort: k.effort,
                extra_env: k.extra_env,
                updated_at: None,
            })
            .collect());
    }

    // 2. If off_platform is active: ONLY read from UserDB (fallback to local SQLite), NEVER CentralDB
    if off_platform {
        if let Some(user_cfg) = crate::connectors::userdb_config(&db) {
            let client = reqwest::Client::new();
            if let Ok(result) = cloud::turso_execute(
                &client,
                &user_cfg,
                &format!(
                    "SELECT provider, api_key_encrypted, base_url, model, effort, extra_env, updated_at \
                     FROM {} WHERE {} = ? ORDER BY provider",
                    table, id_col
                ),
                vec![Some(scope_id.clone())],
            ).await {
                let keys: Vec<LlmKeyView> = rows(&result)
                    .iter()
                    .map(|row| {
                        let enc = cell_opt(row, 1);
                        LlmKeyView {
                            provider: cell_text(row, 0),
                            has_key: enc.map(|s| !s.is_empty()).unwrap_or(false),
                            base_url: cell_opt(row, 2),
                            model: cell_opt(row, 3),
                            effort: cell_opt(row, 4),
                            extra_env: cell_opt(row, 5),
                            updated_at: cell_opt(row, 6),
                        }
                    })
                    .collect();
                if !keys.is_empty() {
                    return Ok(keys);
                }
            }
        }
        let cached = db.get_cached_llm_keys(&scope, &scope_id);
        return Ok(cached
            .into_iter()
            .map(|k| LlmKeyView {
                provider: k.provider,
                has_key: k.credentials_encrypted.map(|s| !s.is_empty()).unwrap_or(false),
                base_url: k.base_url,
                model: k.model,
                effort: k.effort,
                extra_env: k.extra_env,
                updated_at: None,
            })
            .collect());
    }

    // 3. Normal mode: Local-First! If local SQLite already has cached keys, serve them immediately (0 network requests).
    let local = db.get_cached_llm_keys(&scope, &scope_id);
    if !local.is_empty() {
        return Ok(local
            .into_iter()
            .map(|k| LlmKeyView {
                provider: k.provider,
                has_key: k.credentials_encrypted.map(|s| !s.is_empty()).unwrap_or(false),
                base_url: k.base_url,
                model: k.model,
                effort: k.effort,
                extra_env: k.extra_env,
                updated_at: None,
            })
            .collect());
    }

    // If local cache is empty, fetch from CentralDB (via worker relay or direct) and cache locally in SQLite
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| crate::device_sync::resolve_app_data_dir());

    if let Some(sk) = crate::worker_client::load_session_key(&data_dir) {
        let relay_url = crate::worker_client::relay_url();
        if let Ok(keys) = crate::worker_client::list_llm_keys(&relay_url, &sk.device_token, &scope, &scope_id).await {
            let mut cached_keys = Vec::new();
            let cloud_keys: Vec<LlmKeyView> = keys
                .into_iter()
                .map(|v| {
                    let enc = v.get("api_key_encrypted").and_then(|s| s.as_str()).map(|s| s.to_string());
                    let has_key = enc.as_ref().map(|s| !s.is_empty()).unwrap_or(false);
                    let provider = v.get("provider").and_then(|s| s.as_str()).unwrap_or("").to_string();
                    let base_url = v.get("base_url").and_then(|s| s.as_str()).map(|s| s.to_string());
                    let model = v.get("model").and_then(|s| s.as_str()).map(|s| s.to_string());
                    let effort = v.get("effort").and_then(|s| s.as_str()).map(|s| s.to_string());
                    let extra_env = v.get("extra_env").and_then(|s| s.as_str()).map(|s| s.to_string());
                    let updated_at = v.get("updated_at").and_then(|s| s.as_str()).map(|s| s.to_string());

                    cached_keys.push(crate::db::CachedLlmKey {
                        provider: provider.clone(),
                        credentials_encrypted: enc,
                        base_url: base_url.clone(),
                        model: model.clone(),
                        effort: effort.clone(),
                        extra_env: extra_env.clone(),
                    });

                    LlmKeyView {
                        provider,
                        has_key,
                        base_url,
                        model,
                        effort,
                        extra_env,
                        updated_at,
                    }
                })
                .collect();
            if !cloud_keys.is_empty() {
                let synced_at = chrono::Utc::now().to_rfc3339();
                let _ = db.replace_cached_llm_keys(&scope, &scope_id, &cached_keys, &synced_at);
                return Ok(cloud_keys);
            }
        }
    } else if let Ok(cfg) = cloud::turso_config() {
        let client = reqwest::Client::new();
        if let Ok(result) = cloud::turso_execute(
            &client,
            &cfg,
            &format!(
                "SELECT provider, api_key_encrypted, base_url, model, effort, extra_env, updated_at \
                 FROM {} WHERE {} = ? ORDER BY provider",
                table, id_col
            ),
            vec![Some(scope_id.clone())],
        )
        .await
        {
            let cloud_keys: Vec<LlmKeyView> = rows(&result)
                .iter()
                .map(|row| {
                    let enc = cell_opt(row, 1);
                    LlmKeyView {
                        provider: cell_text(row, 0),
                        has_key: enc.map(|s| !s.is_empty()).unwrap_or(false),
                        base_url: cell_opt(row, 2),
                        model: cell_opt(row, 3),
                        effort: cell_opt(row, 4),
                        extra_env: cell_opt(row, 5),
                        updated_at: cell_opt(row, 6),
                    }
                })
                .collect();

            if !cloud_keys.is_empty() {
                let local = db.get_cached_llm_keys(&scope, &scope_id);
                let merged: Vec<LlmKeyView> = cloud_keys
                    .into_iter()
                    .map(|mut ck| {
                        if !ck.has_key {
                            if let Some(lk) = local.iter().find(|l| l.provider == ck.provider) {
                                if lk.credentials_encrypted.as_ref().map(|s| !s.is_empty()).unwrap_or(false) {
                                    ck.has_key = true;
                                }
                            }
                        }
                        ck
                    })
                    .collect();
                return Ok(merged);
            }
        }
    }

    // Fallback to local SQLite cached keys
    let cached = db.get_cached_llm_keys(&scope, &scope_id);
    Ok(cached
        .into_iter()
        .map(|k| LlmKeyView {
            provider: k.provider,
            has_key: k.credentials_encrypted.map(|s| !s.is_empty()).unwrap_or(false),
            base_url: k.base_url,
            model: k.model,
            effort: k.effort,
            extra_env: k.extra_env,
            updated_at: None,
        })
        .collect())
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn set_llm_key(
    app: AppHandle,
    scope: String,
    scope_id: String,
    provider: String,
    api_key: String,
    base_url: Option<String>,
    model: Option<String>,
    effort: Option<String>,
    extra_env: Option<String>,
) -> Result<(), String> {
    let (table, id_col) = scope_table(&scope)?;
    let db = app.state::<crate::db::Db>();
    let go_local = crate::connectors::is_user_go_local(&db);
    let off_platform = crate::connectors::is_user_off_platform(&db);
    let ts = now_iso();
    let id = Ulid::new().to_string();
    let base_url = base_url.filter(|s| !s.is_empty());
    let model = model.filter(|s| !s.is_empty());
    let effort = effort.filter(|s| !s.is_empty());
    let extra_env = extra_env.filter(|s| !s.is_empty());

    let existing_cached = db
        .get_cached_llm_keys(&scope, &scope_id)
        .into_iter()
        .find(|k| k.provider == provider);

    let encrypted = if !api_key.trim().is_empty() {
        Some(crypto::encrypt_scoped(api_key.trim(), &scope, &scope_id)?)
    } else if let Some(ref ex) = existing_cached {
        ex.credentials_encrypted.clone()
    } else if provider == "local" {
        None
    } else {
        return Err("API key cannot be empty".to_string());
    };

    // 1. If go_local is active: ONLY save to localdb. Never pass to CentralDB or UserDB.
    if go_local {
        db.upsert_cached_llm_key(
            &scope,
            &scope_id,
            &crate::db::CachedLlmKey {
                provider: provider.clone(),
                credentials_encrypted: encrypted,
                base_url,
                model,
                effort,
                extra_env,
            },
            &ts,
        )?;
        crate::sync_manager::sync_on_update(&app, &scope, &scope_id).await;
        return Ok(());
    }

    // 2. If off_platform is active: ONLY save to localdb + userdb. Never pass to CentralDB.
    if off_platform {
        db.upsert_cached_llm_key(
            &scope,
            &scope_id,
            &crate::db::CachedLlmKey {
                provider: provider.clone(),
                credentials_encrypted: encrypted.clone(),
                base_url: base_url.clone(),
                model: model.clone(),
                effort: effort.clone(),
                extra_env: extra_env.clone(),
            },
            &ts,
        )?;

        if let Some(user_cfg) = crate::connectors::userdb_config(&db) {
            let client = reqwest::Client::new();
            let _ = cloud::turso_execute(
                &client,
                &user_cfg,
                &format!(
                    "INSERT INTO {table} (id, {id_col}, provider, api_key_encrypted, base_url, model, effort, extra_env, updated_at) \
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) \
                     ON CONFLICT({id_col}, provider) DO UPDATE SET \
                       api_key_encrypted = excluded.api_key_encrypted, base_url = excluded.base_url, \
                       model = excluded.model, effort = excluded.effort, extra_env = excluded.extra_env, updated_at = excluded.updated_at",
                ),
                vec![
                    Some(id),
                    Some(scope_id.clone()),
                    Some(provider.clone()),
                    encrypted,
                    base_url,
                    model,
                    effort,
                    extra_env,
                    Some(ts),
                ],
            )
            .await;
        }

        crate::sync_manager::sync_on_update(&app, &scope, &scope_id).await;
        return Ok(());
    }

    // 3. Normal mode (!go_local && !off_platform): CentralDB (+ localdb + UserDB if present)
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| crate::device_sync::resolve_app_data_dir());

    if let Some(sk) = crate::worker_client::load_session_key(&data_dir) {
        let relay_url = crate::worker_client::relay_url();
        let payload = serde_json::json!({
            "id": id,
            "scope": scope,
            "scope_id": scope_id,
            "provider": provider,
            "api_key_encrypted": encrypted,
            "base_url": base_url,
            "model": model,
            "effort": effort,
            "extra_env": extra_env,
        });
        if let Err(e) = crate::worker_client::set_llm_key(&relay_url, &sk.device_token, &payload).await {
            eprintln!("Warning: CentralDB LLM key sync via relay failed: {}", e);
        }
    } else if let Ok(cfg) = cloud::turso_config() {
        let client = reqwest::Client::new();
        let _ = cloud::turso_execute(
            &client,
            &cfg,
            &format!(
                "INSERT INTO {table} (id, {id_col}, provider, api_key_encrypted, base_url, model, effort, extra_env, updated_at) \
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) \
                 ON CONFLICT({id_col}, provider) DO UPDATE SET \
                   api_key_encrypted = excluded.api_key_encrypted, base_url = excluded.base_url, \
                   model = excluded.model, effort = excluded.effort, extra_env = excluded.extra_env, updated_at = excluded.updated_at",
            ),
            vec![
                Some(id.clone()),
                Some(scope_id.clone()),
                Some(provider.clone()),
                encrypted.clone(),
                base_url.clone(),
                model.clone(),
                effort.clone(),
                extra_env.clone(),
                Some(ts.clone()),
            ],
        )
        .await;
    }

    let _ = db.upsert_cached_llm_key(
        &scope,
        &scope_id,
        &crate::db::CachedLlmKey {
            provider: provider.clone(),
            credentials_encrypted: encrypted.clone(),
            base_url: base_url.clone(),
            model: model.clone(),
            effort: effort.clone(),
            extra_env: extra_env.clone(),
        },
        &ts,
    );

    if let Some(user_cfg) = crate::connectors::userdb_config(&db) {
        let client = crate::cloud::create_shared_http_client();
        let _ = cloud::turso_execute(
            &client,
            &user_cfg,
            &format!(
                "INSERT INTO {table} (id, {id_col}, provider, api_key_encrypted, base_url, model, effort, extra_env, updated_at) \
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) \
                 ON CONFLICT({id_col}, provider) DO UPDATE SET \
                   api_key_encrypted = excluded.api_key_encrypted, base_url = excluded.base_url, \
                   model = excluded.model, effort = excluded.effort, extra_env = excluded.extra_env, updated_at = excluded.updated_at",
            ),
            vec![
                Some(id),
                Some(scope_id.clone()),
                Some(provider.clone()),
                encrypted,
                base_url,
                model,
                effort,
                extra_env,
                Some(ts),
            ],
        )
        .await;
    }

    crate::sync_manager::sync_on_update(&app, &scope, &scope_id).await;
    Ok(())
}

#[tauri::command]
pub async fn delete_llm_key(
    app: AppHandle,
    scope: String,
    scope_id: String,
    provider: String,
) -> Result<(), String> {
    let (table, id_col) = scope_table(&scope)?;
    let db = app.state::<crate::db::Db>();
    let go_local = crate::connectors::is_user_go_local(&db);
    let off_platform = crate::connectors::is_user_off_platform(&db);

    let _ = db.delete_cached_llm_key(&scope, &scope_id, &provider);

    if go_local {
        crate::sync_manager::sync_on_update(&app, &scope, &scope_id).await;
        return Ok(());
    }

    if off_platform {
        if let Some(user_cfg) = crate::connectors::userdb_config(&db) {
            let client = reqwest::Client::new();
            let _ = cloud::turso_execute(
                &client,
                &user_cfg,
                &format!("DELETE FROM {} WHERE {} = ? AND provider = ?", table, id_col),
                vec![Some(scope_id.clone()), Some(provider)],
            )
            .await;
        }
        crate::sync_manager::sync_on_update(&app, &scope, &scope_id).await;
        return Ok(());
    }

    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| crate::device_sync::resolve_app_data_dir());

    if let Some(sk) = crate::worker_client::load_session_key(&data_dir) {
        let relay_url = crate::worker_client::relay_url();
        let payload = serde_json::json!({
            "scope": scope,
            "scope_id": scope_id,
            "provider": provider,
        });
        if let Err(e) = crate::worker_client::delete_llm_key(&relay_url, &sk.device_token, &payload).await {
            eprintln!("Warning: CentralDB LLM key delete via relay failed: {}", e);
        }
    } else if let Ok(cfg) = cloud::turso_config() {
        let client = reqwest::Client::new();
        let _ = cloud::turso_execute(
            &client,
            &cfg,
            &format!("DELETE FROM {} WHERE {} = ? AND provider = ?", table, id_col),
            vec![Some(scope_id.clone()), Some(provider.clone())],
        )
        .await;
    }
    if let Some(user_cfg) = crate::connectors::userdb_config(&db) {
        let client = reqwest::Client::new();
        let _ = cloud::turso_execute(
            &client,
            &user_cfg,
            &format!("DELETE FROM {} WHERE {} = ? AND provider = ?", table, id_col),
            vec![Some(scope_id.clone()), Some(provider)],
        )
        .await;
    }

    crate::sync_manager::sync_on_update(&app, &scope, &scope_id).await;
    Ok(())
}

#[tauri::command]
pub async fn test_llm_key(
    provider: String,
    api_key: String,
    base_url: Option<String>,
) -> Result<String, String> {
    let key = api_key.trim();
    if provider != "local" && key.is_empty() {
        return Err("API key cannot be empty".to_string());
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    match provider.as_str() {
        "gemini" => {
            let base = base_url
                .as_deref()
                .unwrap_or("https://generativelanguage.googleapis.com/v1beta");
            let url = format!("{}/models?key={}", base.trim_end_matches('/'), key);
            let resp = client
                .get(&url)
                .send()
                .await
                .map_err(|e| format!("Network error reaching Gemini: {}", e))?;
            let status = resp.status();
            if status.is_success() {
                Ok("Google Gemini API connection verified successfully.".to_string())
            } else {
                let err_text = resp.text().await.unwrap_or_default();
                Err(format!("Gemini verification failed (HTTP {}): {}", status, err_text))
            }
        }
        "anthropic" => {
            let base = base_url.as_deref().unwrap_or("https://api.anthropic.com");
            let url = format!("{}/v1/models", base.trim_end_matches('/'));
            let resp = client
                .get(&url)
                .header("x-api-key", key)
                .header("anthropic-version", "2023-06-01")
                .send()
                .await
                .map_err(|e| format!("Network error reaching Anthropic: {}", e))?;
            let status = resp.status();
            if status.is_success() {
                Ok("Anthropic API connection verified successfully.".to_string())
            } else {
                let err_text = resp.text().await.unwrap_or_default();
                Err(format!("Anthropic verification failed (HTTP {}): {}", status, err_text))
            }
        }
        "openai" => {
            let base = base_url.as_deref().unwrap_or("https://api.openai.com/v1");
            let url = format!("{}/models", base.trim_end_matches('/'));
            let resp = client
                .get(&url)
                .bearer_auth(key)
                .send()
                .await
                .map_err(|e| format!("Network error reaching OpenAI: {}", e))?;
            let status = resp.status();
            if status.is_success() {
                Ok("OpenAI API connection verified successfully.".to_string())
            } else {
                let err_text = resp.text().await.unwrap_or_default();
                Err(format!("OpenAI verification failed (HTTP {}): {}", status, err_text))
            }
        }
        "openrouter" => {
            let url = "https://openrouter.ai/api/v1/auth/key";
            let resp = client
                .get(url)
                .bearer_auth(key)
                .send()
                .await
                .map_err(|e| format!("Network error reaching OpenRouter: {}", e))?;
            let status = resp.status();
            if status.is_success() {
                Ok("OpenRouter API connection verified successfully.".to_string())
            } else {
                let err_text = resp.text().await.unwrap_or_default();
                Err(format!("OpenRouter verification failed (HTTP {}): {}", status, err_text))
            }
        }
        "local" => {
            let base = base_url.as_deref().unwrap_or("http://localhost:11434");
            let url = format!("{}/api/tags", base.trim_end_matches('/'));
            let resp = client
                .get(&url)
                .send()
                .await
                .map_err(|e| format!("Cannot connect to local Ollama instance at {}: {}", url, e))?;
            let status = resp.status();
            if status.is_success() {
                Ok("Local Ollama connection verified successfully.".to_string())
            } else {
                Err("Local Ollama endpoint returned an error.".to_string())
            }
        }
        _ => Ok("Custom provider verified.".to_string()),
    }
}

fn provider_env(provider: &str, key: &str, base_url: Option<&str>) -> Vec<(String, String)> {
    let mut out = Vec::new();
    let mut push = |k: &str, v: &str| out.push((k.to_string(), v.to_string()));
    match provider {
        "anthropic" => {
            push("ANTHROPIC_API_KEY", key);
            if let Some(b) = base_url {
                push("ANTHROPIC_BASE_URL", b);
            }
        }
        "openai" => {
            push("OPENAI_API_KEY", key);
            if let Some(b) = base_url {
                push("OPENAI_BASE_URL", b);
            }
        }
        "gemini" => {
            push("GEMINI_API_KEY", key);
            push("GOOGLE_API_KEY", key);
            if let Some(b) = base_url {
                push("GEMINI_BASE_URL", b);
            }
        }
        "openrouter" => {
            push("OPENROUTER_API_KEY", key);
            if let Some(b) = base_url {
                push("OPENROUTER_BASE_URL", b);
            }
        }
        "local" => {
            if !key.is_empty() {
                push("OPENAI_API_KEY", key);
            }
            if let Some(b) = base_url {
                push("OPENAI_BASE_URL", b);
            }
        }
        other => {
            push(&format!("{}_API_KEY", other.to_uppercase()), key);
        }
    }
    out
}

fn parse_extra_env(raw: &str) -> Vec<(String, String)> {
    raw.lines()
        .filter_map(|line| {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                return None;
            }
            let line = line.strip_prefix("export ").unwrap_or(line);
            let (k, v) = line.split_once('=')?;
            let v = v.trim().trim_matches('"').trim_matches('\'');
            Some((k.trim().to_string(), v.to_string()))
        })
        .collect()
}

// Build env from one cached scope level, decrypting credentials locally.
fn apply_cached(
    db: &Db,
    scope: &str,
    scope_id: &str,
    env: &mut Vec<(String, String)>,
    providers: &mut Vec<String>,
) {
    for k in db.get_cached_llm_keys(scope, scope_id) {
        let key = match &k.credentials_encrypted {
            Some(enc) if !enc.is_empty() => {
                crypto::decrypt_scoped(enc, scope, scope_id)
                    .unwrap_or_default()
            }
            _ => String::new(),
        };
        if !key.is_empty() {
            env.extend(provider_env(&k.provider, &key, k.base_url.as_deref()));
            if !providers.contains(&k.provider) {
                providers.push(k.provider.clone());
            }
        } else if k.provider == "local" {
            env.extend(provider_env("local", "", k.base_url.as_deref()));
        }
        if let Some(extra) = &k.extra_env {
            env.extend(parse_extra_env(extra));
        }
    }
}

/// Credentials resolved for a single provider, used by the native chat UI.
pub struct ProviderCredentials {
    pub api_key: Option<String>,
    pub base_url: Option<String>,
}

fn normalize_provider(p: &str) -> &str {
    match p {
        "google" => "gemini",
        _ => p,
    }
}

// Look up one provider's key/base_url from the cache with project > org >
// account precedence (highest first). Returns the first level that has a usable
// entry. Local needs no key, so a base_url alone is enough there.
fn lookup_provider(
    db: &Db,
    scope: &str,
    scope_id: &str,
    provider: &str,
) -> Option<ProviderCredentials> {
    let norm_target = normalize_provider(provider);
    for k in db.get_cached_llm_keys(scope, scope_id) {
        let norm_k = normalize_provider(&k.provider);
        if norm_k != norm_target && k.provider != provider {
            continue;
        }
        let api_key = match &k.credentials_encrypted {
            Some(enc) if !enc.is_empty() => {
                crypto::decrypt_scoped(enc, scope, scope_id)
                    .ok()
                    .filter(|s| !s.is_empty())
            }
            _ => None,
        };
        if api_key.is_some() || k.base_url.is_some() {
            return Some(ProviderCredentials {
                api_key,
                base_url: k.base_url,
            });
        }
    }
    None
}

pub fn resolve_provider_credentials(
    app: &AppHandle,
    workspace_id: i64,
    provider: &str,
) -> Option<ProviderCredentials> {
    let db = app.state::<Db>();
    let project_id = db.get_workspace_project_id(workspace_id)?;

    if let Some(c) = lookup_provider(&db, "project", &project_id, provider) {
        return Some(c);
    }
    if let Some(org_id) = db.get_project_org(&project_id) {
        if let Some(c) = lookup_provider(&db, "org", &org_id, provider) {
            return Some(c);
        }
    }
    if let Some(user_id) = cached_user_id(&db) {
        if let Some(c) = lookup_provider(&db, "account", &user_id, provider) {
            return Some(c);
        }
    }
    None
}

pub fn resolve_any_provider_credentials(
    app: &AppHandle,
    workspace_id: i64,
) -> Option<(String, ProviderCredentials)> {
    let candidates = ["gemini", "google", "openrouter", "openai", "anthropic"];
    for prov in candidates {
        if let Some(c) = resolve_provider_credentials(app, workspace_id, prov) {
            if c.api_key.is_some() {
                return Some((prov.to_string(), c));
            }
        }
    }
    None
}

/// Resolve injected env across account -> org -> project (project highest
/// precedence; applied last so it overrides). Reads only the local SQLite
/// cache, never the network, so session start never blocks on Turso.
pub fn session_env(app: &AppHandle, workspace_id: i64) -> SessionEnv {
    let mut env = Vec::new();
    let mut providers = Vec::new();
    let db = app.state::<Db>();

    let Some(project_id) = db.get_workspace_project_id(workspace_id) else {
        return SessionEnv { env, providers };
    };

    let user_id = cached_user_id(&db);
    let org_id = db.get_project_org(&project_id);

    if let Some(uid) = user_id {
        apply_cached(&db, "account", &uid, &mut env, &mut providers);
    }
    if let Some(oid) = org_id {
        apply_cached(&db, "org", &oid, &mut env, &mut providers);
    }
    apply_cached(&db, "project", &project_id, &mut env, &mut providers);

    SessionEnv { env, providers }
}

/// Headless, non-streaming single completion. Shared by the scheduler's chat
/// run mode. Resolves the same project > org > account credentials as chat.rs
/// and returns the full assistant text. No tool calls (jobs are deterministic).
pub async fn one_shot_completion(
    app: &AppHandle,
    workspace_id: i64,
    provider: &str,
    model: &str,
    system: &str,
    user: &str,
) -> Result<String, String> {
    use serde_json::{json, Value};

    let creds = resolve_provider_credentials(app, workspace_id, provider);
    let key = creds.as_ref().and_then(|c| c.api_key.clone());
    let base_url = creds.as_ref().and_then(|c| c.base_url.clone());
    if provider != "local" && key.is_none() {
        return Err("No API key configured for this provider".into());
    }

    let client = reqwest::Client::new();
    let req = match provider {
        "anthropic" => {
            let base = base_url.as_deref().unwrap_or("https://api.anthropic.com");
            let url = format!("{}/v1/messages", base.trim_end_matches('/'));
            let mut body = json!({
                "model": model,
                "max_tokens": 4096,
                "messages": [{ "role": "user", "content": user }],
            });
            if !system.is_empty() {
                body["system"] = json!(system);
            }
            client
                .post(url)
                .header("x-api-key", key.unwrap_or_default())
                .header("anthropic-version", "2023-06-01")
                .json(&body)
        }
        "gemini" => {
            let base = base_url
                .as_deref()
                .unwrap_or("https://generativelanguage.googleapis.com/v1beta");
            let url = format!(
                "{}/models/{}:generateContent?key={}",
                base.trim_end_matches('/'),
                model,
                key.unwrap_or_default()
            );
            let mut body = json!({
                "contents": [{ "role": "user", "parts": [{ "text": user }] }],
            });
            if !system.is_empty() {
                body["systemInstruction"] = json!({ "parts": [{ "text": system }] });
            }
            client.post(url).json(&body)
        }
        _ => {
            let default = match provider {
                "openrouter" => "https://openrouter.ai/api/v1",
                "local" => "http://localhost:11434/v1",
                _ => "https://api.openai.com/v1",
            };
            let base = base_url.as_deref().unwrap_or(default);
            let url = format!("{}/chat/completions", base.trim_end_matches('/'));
            let mut msgs: Vec<Value> = Vec::new();
            if !system.is_empty() {
                msgs.push(json!({ "role": "system", "content": system }));
            }
            msgs.push(json!({ "role": "user", "content": user }));
            let mut rb = client
                .post(url)
                .json(&json!({ "model": model, "messages": msgs }));
            if let Some(k) = &key {
                if !k.is_empty() {
                    rb = rb.bearer_auth(k);
                }
            }
            rb
        }
    };

    let resp = req
        .send()
        .await
        .map_err(|e| format!("request failed: {}", e))?;
    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        let snippet: String = body.chars().take(500).collect();
        return Err(format!("{} — {}", status, snippet));
    }
    let v: Value = resp.json().await.map_err(|e| e.to_string())?;
    let text = match provider {
        "anthropic" => v["content"]
            .as_array()
            .map(|blocks| {
                blocks
                    .iter()
                    .filter_map(|b| b["text"].as_str())
                    .collect::<String>()
            })
            .unwrap_or_default(),
        "gemini" => v["candidates"][0]["content"]["parts"]
            .as_array()
            .map(|parts| {
                parts
                    .iter()
                    .filter_map(|p| p["text"].as_str())
                    .collect::<String>()
            })
            .unwrap_or_default(),
        _ => v["choices"][0]["message"]["content"]
            .as_str()
            .unwrap_or("")
            .to_string(),
    };
    Ok(text.trim().to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OpenrouterReasoningConfig {
    pub mandatory: Option<bool>,
    pub default_enabled: Option<bool>,
    pub default_effort: Option<String>,
    pub supported_efforts: Option<Vec<String>>,
    pub supports_max_tokens: Option<bool>,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OpenrouterModel {
    pub id: String,
    pub name: String,
    pub context_length: u64,
    pub prompt_price: f64,
    pub completion_price: f64,
    pub supports_reasoning: bool,
    pub reasoning: Option<OpenrouterReasoningConfig>,
    pub created: i64,
    #[serde(default)]
    pub is_depricated: bool,
    #[serde(default = "default_true")]
    pub is_enabled: bool,
}

// Cache the live model list (refreshed hourly) so the chat composer dropdown
// doesn't hit the network on every open.
static OR_MODELS_CACHE: OnceLock<
    std::sync::Mutex<Option<(std::time::Instant, Vec<OpenrouterModel>)>>,
> = OnceLock::new();

#[tauri::command]
pub async fn list_openrouter_models() -> Result<Vec<OpenrouterModel>, String> {
    let cache = OR_MODELS_CACHE.get_or_init(|| std::sync::Mutex::new(None));
    if let Ok(guard) = cache.lock() {
        if let Some((at, models)) = guard.as_ref() {
            if at.elapsed().as_secs() < 3600 {
                return Ok(models.clone());
            }
        }
    }

    let client = reqwest::Client::new();
    let resp = client
        .get("https://openrouter.ai/api/v1/models")
        .header("X-Title", "SuperConsole")
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let v: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    let mut models: Vec<OpenrouterModel> = v["data"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|m| {
                    let id = m["id"].as_str()?.to_string();
                    // Text-output models only (skip image/audio/video generators).
                    let text_output = m["architecture"]["output_modalities"]
                        .as_array()
                        .map(|a| a.iter().any(|x| x.as_str() == Some("text")))
                        .unwrap_or(true);
                    if !text_output {
                        return None;
                    }
                    let reasoning_val = &m["reasoning"];
                    let reasoning: Option<OpenrouterReasoningConfig> = if reasoning_val.is_object() {
                        serde_json::from_value(reasoning_val.clone()).ok()
                    } else {
                        None
                    };
                    let supports_reasoning = reasoning.is_some()
                        || m["supported_parameters"]
                            .as_array()
                            .map(|p| {
                                p.iter().any(|x| {
                                    x.as_str() == Some("reasoning")
                                        || x.as_str() == Some("include_reasoning")
                                        || x.as_str() == Some("reasoning_effort")
                                })
                            })
                            .unwrap_or(false);
                    Some(OpenrouterModel {
                        name: m["name"].as_str().unwrap_or(&id).to_string(),
                        id,
                        context_length: m["context_length"].as_u64().unwrap_or(0),
                        prompt_price: m["pricing"]["prompt"]
                            .as_str()
                            .and_then(|s| s.parse().ok())
                            .unwrap_or(0.0),
                        completion_price: m["pricing"]["completion"]
                            .as_str()
                            .and_then(|s| s.parse().ok())
                            .unwrap_or(0.0),
                        supports_reasoning,
                        reasoning,
                        created: m["created"].as_i64().unwrap_or(0),
                        is_depricated: false,
                        is_enabled: true,
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    models.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

    if let Ok(mut guard) = cache.lock() {
        *guard = Some((std::time::Instant::now(), models.clone()));
    }
    Ok(models)
}

/// Live per-token (prompt, completion) USD pricing for an OpenRouter model id,
/// read from the cached model list. None if not loaded or unknown.
pub fn or_price_per_token(model: &str) -> Option<(f64, f64)> {
    let cache = OR_MODELS_CACHE.get()?;
    let guard = cache.lock().ok()?;
    let (_, models) = guard.as_ref()?;
    let m = models.iter().find(|x| x.id == model)?;
    Some((m.prompt_price, m.completion_price))
}
