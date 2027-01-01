use crate::db::Db;
use crate::scheduler;
use rand::Rng;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

/// App-managed state tracking which bot tokens currently have a running
/// long-poll loop, so `refresh_telegram_bots` can add new loops without
/// restarting existing ones or dropping in-flight messages.
#[derive(Default)]
pub struct TelegramState(pub Arc<Mutex<HashSet<String>>>);

pub const DEFAULT_HTTP_PORT: u16 = 4665;

static HTTP_TRIGGER_RAW_TOKENS: std::sync::OnceLock<Mutex<std::collections::HashMap<String, String>>> =
    std::sync::OnceLock::new();

fn http_trigger_cache() -> &'static Mutex<std::collections::HashMap<String, String>> {
    HTTP_TRIGGER_RAW_TOKENS.get_or_init(|| Mutex::new(std::collections::HashMap::new()))
}

pub fn cache_http_trigger_token(hashed: &str, raw: &str) {
    if let Ok(mut map) = http_trigger_cache().lock() {
        map.insert(hashed.to_string(), raw.to_string());
    }
}

pub fn get_cached_http_trigger_token(hashed: &str) -> Option<String> {
    http_trigger_cache().lock().ok()?.get(hashed).cloned()
}

pub fn evict_http_trigger_token(hashed: &str) {
    if let Ok(mut map) = http_trigger_cache().lock() {
        map.remove(hashed);
    }
}

pub fn clear_all_cached_http_trigger_tokens() {
    if let Ok(mut map) = http_trigger_cache().lock() {
        map.clear();
    }
}

fn gateway_key_path(dir: &std::path::Path) -> std::path::PathBuf {
    dir.join("gateway.key")
}

fn write_gateway_key(dir: &std::path::Path, raw: &str) {
    let _ = std::fs::create_dir_all(dir);
    let path = gateway_key_path(dir);
    if std::fs::write(&path, raw).is_ok() {
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
        }
    }
}

fn read_gateway_key(dir: &std::path::Path) -> Option<String> {
    let path = gateway_key_path(dir);
    let s = std::fs::read_to_string(path).ok()?;
    let trimmed = s.trim().to_string();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed)
    }
}

pub fn remove_gateway_key(dir: &std::path::Path) {
    let path = gateway_key_path(dir);
    if path.exists() {
        let _ = std::fs::remove_file(path);
    }
}

pub fn ensure_api_token_with_dir(db: &Db, key_dir: Option<&std::path::Path>) -> String {
    // 1. Try reading active (unrevoked & unexpired) http_trigger token from api_tokens
    if let Ok(conn) = db.0.lock() {
        if let Ok((stored, _masked)) = conn.query_row(
            "SELECT token, token_masked FROM api_tokens
             WHERE (name = 'http_trigger' OR name = 'default')
               AND revoked_at IS NULL
               AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now'))
             ORDER BY id ASC LIMIT 1",
            [],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1).unwrap_or_default())),
        ) {
            if !stored.trim().is_empty() {
                if stored.starts_with("sha256:") {
                    if let Some(cached) = get_cached_http_trigger_token(&stored) {
                        return cached;
                    }
                    // Recover desktop's own http_trigger raw token across restarts from 0600 gateway.key
                    if let Some(dir) = key_dir {
                        if let Some(raw_from_disk) = read_gateway_key(dir) {
                            if crate::db::hash_api_token(&raw_from_disk) == stored {
                                cache_http_trigger_token(&stored, &raw_from_disk);
                                return raw_from_disk;
                            }
                        }
                    }
                } else {
                    // Legacy plaintext row: hash at rest and cache raw token in RAM + gateway.key
                    let hashed = crate::db::hash_api_token(&stored);
                    let masked = crate::db::mask_api_token(&stored);
                    let expires_at = (chrono::Utc::now() + chrono::Duration::days(30)).to_rfc3339();
                    let _ = conn.execute(
                        "UPDATE api_tokens SET token = ?1, token_masked = ?2, expires_at = COALESCE(expires_at, ?3) WHERE token = ?4",
                        rusqlite::params![&hashed, &masked, &expires_at, &stored],
                    );
                    cache_http_trigger_token(&hashed, &stored);
                    if let Some(dir) = key_dir {
                        write_gateway_key(dir, &stored);
                    }
                    return stored;
                }
            }
        }
    }

    // 2. Generate new secure token (30-day expiry), cache raw in RAM + gateway.key, and store SHA-256 hash + mask in SQLite
    let rand_part: String = rand::thread_rng()
        .sample_iter(&rand::distributions::Alphanumeric)
        .take(38)
        .map(char::from)
        .collect();
    let token = format!("ct{}", rand_part);
    let hashed = crate::db::hash_api_token(&token);
    let masked = crate::db::mask_api_token(&token);
    let expires_at = (chrono::Utc::now() + chrono::Duration::days(30)).to_rfc3339();
    clear_all_cached_http_trigger_tokens();
    cache_http_trigger_token(&hashed, &token);

    if let Ok(conn) = db.0.lock() {
        let _ = conn.execute(
            "INSERT INTO api_tokens (name, token, token_masked, description, expires_at, revoked_at)
             VALUES ('http_trigger', ?1, ?2, 'Local HTTP trigger auth token', ?3, NULL)
             ON CONFLICT(name) DO UPDATE SET token = ?1, token_masked = ?2, expires_at = ?3, revoked_at = NULL",
            rusqlite::params![&hashed, &masked, &expires_at],
        );
    }
    if let Some(dir) = key_dir {
        write_gateway_key(dir, &token);
    }
    token
}

pub fn ensure_api_token(db: &Db) -> String {
    if cfg!(test) {
        ensure_api_token_with_dir(db, None)
    } else {
        let dir = crate::device_sync::resolve_app_data_dir();
        ensure_api_token_with_dir(db, Some(&dir))
    }
}

pub fn regenerate_http_trigger_token_with_dir(
    db: &Db,
    key_dir: Option<&std::path::Path>,
) -> Result<String, String> {
    let rand_part: String = rand::thread_rng()
        .sample_iter(&rand::distributions::Alphanumeric)
        .take(38)
        .map(char::from)
        .collect();
    let new_token = format!("ct{}", rand_part);
    let hashed = crate::db::hash_api_token(&new_token);
    let masked = crate::db::mask_api_token(&new_token);
    let expires_at = (chrono::Utc::now() + chrono::Duration::days(30)).to_rfc3339();
    clear_all_cached_http_trigger_tokens();
    cache_http_trigger_token(&hashed, &new_token);

    if let Ok(conn) = db.0.lock() {
        conn.execute(
            "INSERT INTO api_tokens (name, token, token_masked, description, expires_at, revoked_at)
             VALUES ('http_trigger', ?1, ?2, 'Local HTTP trigger auth token', ?3, NULL)
             ON CONFLICT(name) DO UPDATE SET token = ?1, token_masked = ?2, expires_at = ?3, revoked_at = NULL",
            rusqlite::params![&hashed, &masked, &expires_at],
        )
        .map_err(|e| e.to_string())?;
    }
    if let Some(dir) = key_dir {
        write_gateway_key(dir, &new_token);
    }
    Ok(new_token)
}

pub fn regenerate_http_trigger_token(db: &Db) -> Result<String, String> {
    if cfg!(test) {
        regenerate_http_trigger_token_with_dir(db, None)
    } else {
        let dir = crate::device_sync::resolve_app_data_dir();
        regenerate_http_trigger_token_with_dir(db, Some(&dir))
    }
}

pub fn ensure_api_token_masked(db: &Db) -> String {
    let raw = ensure_api_token(db);
    if !raw.is_empty() {
        return crate::db::mask_api_token(&raw);
    }
    if let Ok(conn) = db.0.lock() {
        if let Ok(masked) = conn.query_row(
            "SELECT token_masked FROM api_tokens WHERE name = 'http_trigger' OR name = 'default' ORDER BY id ASC LIMIT 1",
            [],
            |r| r.get::<_, String>(0),
        ) {
            if !masked.trim().is_empty() {
                return masked;
            }
        }
    }
    "ct••••".to_string()
}

fn telegram_config(db: &Db) -> Option<(String, String)> {
    let token = db.get_setting("telegram_token").filter(|t| !t.is_empty())?;
    let chat = db.get_setting("telegram_chat_id").unwrap_or_default();
    Some((token, chat))
}

pub async fn notify_telegram(app: &AppHandle, text: &str) {
    let config = {
        let db = app.state::<Db>();
        telegram_config(&db)
    };
    let Some((token, chat_id)) = config else {
        return;
    };
    if chat_id.is_empty() {
        return;
    }
    let truncated = sanitize_telegram_text(text);
    let client = reqwest::Client::new();
    let _ = client
        .post(format!("https://api.telegram.org/bot{}/sendMessage", token))
        .json(&json!({ "chat_id": chat_id, "text": truncated }))
        .send()
        .await;
}

async fn handle_telegram_text(app: &AppHandle, text: &str) -> String {
    let text = text.trim();
    if text == "/workspaces" || text == "/start" {
        let db = app.state::<Db>();
        let list = db
            .list_workspaces()
            .unwrap_or_default()
            .iter()
            .map(|w| format!("- {} ({})", w.name, w.cli))
            .collect::<Vec<_>>()
            .join("\n");
        return format!(
            "SuperConsole connected.\n\nWorkspaces:\n{}\n\nRun a command:\n/run <workspace> <command>",
            if list.is_empty() { "(none)".into() } else { list }
        );
    }
    if let Some(rest) = text.strip_prefix("/run ") {
        let mut parts = rest.splitn(2, ' ');
        let ws_name = parts.next().unwrap_or("").trim();
        let command = parts.next().unwrap_or("").trim();
        if ws_name.is_empty() || command.is_empty() {
            return "Usage: /run <workspace> <command>".into();
        }
        let ws = {
            let db = app.state::<Db>();
            db.find_workspace_by_name(ws_name)
        };
        return match ws {
            Ok(ws) => {
                match scheduler::exec_in_workspace(app, ws.id, command, "Telegram trigger", None)
                    .await
                {
                    Ok(body) => body.chars().take(3800).collect(),
                    Err(e) => format!("Error: {}", e),
                }
            }
            Err(e) => e,
        };
    }
    "Commands:\n/workspaces — list workspaces\n/run <workspace> <command> — run a command".into()
}

pub fn spawn_telegram(app: AppHandle) {
    // Manager: discover the global bot plus every per-project bot and run one
    // long-poll task per token. Project bots route straight to their workspace;
    // the global bot keeps the /workspaces + /run command interface.
    tauri::async_runtime::spawn(async move {
        loop {
            spawn_new_telegram_bots(&app);
            tokio::time::sleep(Duration::from_secs(30)).await;
        }
    });
}

/// Check for tokens not yet running a loop and spawn one for each new token.
/// Called by the 30s manager loop and by `refresh_telegram_bots` on demand.
/// Never restarts existing loops — safe to call at any time.
pub fn refresh_telegram_bots(app: &AppHandle) {
    spawn_new_telegram_bots(app);
}

fn spawn_new_telegram_bots(app: &AppHandle) {
    // Collect ALL unique tokens from every source:
    //   1. Global telegram_token setting (legacy / backward compat)
    //   2. Org-level connector bot_tokens (Option A \u2014 shared org bot)
    //   3. Project-level connector bot_tokens (Option B \u2014 own bot per project)
    // One long-poll loop per unique token. Routing inside the loop is by
    // matching (chat_id, thread_id) against project_telegram_bots().
    let mut bots: Vec<(String, Option<i64>)> = Vec::new();
    {
        let db = app.state::<Db>();

        // 1. Global setting.
        if let Some(tok) = db.get_setting("telegram_token").filter(|t| !t.is_empty()) {
            bots.push((tok, None));
        }

        // 2. Org-level connectors.
        for ws in db.list_workspaces().unwrap_or_default() {
            if let Some(pid) = db.get_workspace_project_id(ws.id) {
                if let Some(oid) = db.get_project_org(&pid) {
                    if let Some(tok) = crate::connectors::get_telegram_bot_token(&db, Some(&oid)) {
                        if !bots.iter().any(|(t, _)| t == &tok) {
                            bots.push((tok, None)); // No specific workspace \u2014 routes by chat_id
                        }
                    }
                }
            }
        }

        // 3. Per-project entries \u2014 also adds project-owned bot tokens (Option B).
        for (tok, ws_id, _chat_id, _thread_id, _allowed) in
            crate::connectors::project_telegram_bots(&db)
        {
            if !bots.iter().any(|(t, _)| t == &tok) {
                bots.push((tok, Some(ws_id)));
            }
        }
    }
    let db = app.state::<Db>();
    let current_dev_id = db.get_or_create_device_id();
    if current_dev_id.is_empty() {
        return;
    }

    let active = app.state::<TelegramState>().0.clone();
    for (token, ws) in bots {
        // Gate Telegram pollers to jobs/workspaces owned by this device
        if !should_poll_telegram(&db, &current_dev_id, ws) {
            continue;
        }

        let is_new = {
            let mut guard = active.lock().unwrap();
            guard.insert(token.clone())
        };
        if is_new {
            spawn_telegram_bot(app.clone(), active.clone(), token, ws);
        }
    }
}

pub fn should_poll_telegram(db: &Db, current_dev_id: &str, ws: Option<i64>) -> bool {
    let conn = match db.0.lock() {
        Ok(c) => c,
        Err(_) => return false,
    };
    if let Some(ws_id) = ws {
        let other_jobs: i64 = conn
            .query_row(
                "SELECT count(*) FROM jobs WHERE workspace_id = ?1 AND device_id IS NOT NULL AND device_id != '' AND device_id != ?2",
                rusqlite::params![ws_id, current_dev_id],
                |r| r.get(0),
            )
            .unwrap_or(0);
        let my_jobs: i64 = conn
            .query_row(
                "SELECT count(*) FROM jobs WHERE workspace_id = ?1 AND device_id = ?2",
                rusqlite::params![ws_id, current_dev_id],
                |r| r.get(0),
            )
            .unwrap_or(0);
        !(other_jobs > 0 && my_jobs == 0)
    } else {
        let total_tg: i64 = conn
            .query_row(
                "SELECT count(*) FROM jobs WHERE trigger_type = 'telegram'",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        if total_tg > 0 {
            let my_tg: i64 = conn
                .query_row(
                    "SELECT count(*) FROM jobs WHERE trigger_type = 'telegram' AND device_id = ?1",
                    rusqlite::params![current_dev_id],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            my_tg > 0
        } else {
            true
        }
    }
}

// ---------------------------------------------------------------------------
// Telegram typed structs
// ---------------------------------------------------------------------------

#[derive(serde::Deserialize, Default)]
struct TelegramUpdate {
    update_id: i64,
    message: Option<TgMessage>,
    callback_query: Option<CallbackQuery>,
}

#[derive(serde::Deserialize, Clone)]
struct TgMessage {
    message_id: i64,
    from: Option<TgUser>,
    chat: TgChat,
    message_thread_id: Option<i64>,
    text: Option<String>,
}

#[derive(serde::Deserialize, Clone)]
struct TgUser {
    id: i64,
    #[allow(dead_code)]
    username: Option<String>,
}

#[derive(serde::Deserialize, Clone)]
struct TgChat {
    id: i64,
    #[serde(rename = "type")]
    chat_type: String,
}

#[derive(serde::Deserialize)]
struct CallbackQuery {
    id: String,
    #[allow(dead_code)]
    from: TgUser,
    message: Option<TgMessage>,
    data: Option<String>,
}

// ---------------------------------------------------------------------------
// Long-poll loop
// ---------------------------------------------------------------------------

/// Long-poll a single Telegram bot. Exits once its token is no longer
/// registered, so the manager can re-spawn on change.
fn spawn_telegram_bot(
    app: AppHandle,
    active: Arc<Mutex<HashSet<String>>>,
    token: String,
    workspace: Option<i64>,
) {
    tauri::async_runtime::spawn(async move {
        let mut offset: i64 = 0;
        let client = reqwest::Client::new();
        loop {
            let still_registered = {
                let db = app.state::<Db>();
                match workspace {
                    None => db.get_setting("telegram_token").as_deref() == Some(token.as_str()),
                    Some(_) => crate::connectors::project_telegram_bots(&db)
                        .iter()
                        .any(|(t, _, _, _, _)| t == &token),
                }
            };
            if !still_registered {
                active.lock().unwrap().remove(&token);
                return;
            }

            let resp = client
                .get(format!("https://api.telegram.org/bot{}/getUpdates", token))
                .query(&[("timeout", "25"), ("offset", &offset.to_string())])
                .timeout(Duration::from_secs(35))
                .send()
                .await;

            let Ok(resp) = resp else {
                tokio::time::sleep(Duration::from_secs(10)).await;
                continue;
            };
            let Ok(body) = resp.json::<Value>().await else {
                tokio::time::sleep(Duration::from_secs(10)).await;
                continue;
            };

            let updates: Vec<TelegramUpdate> = body["result"]
                .as_array()
                .cloned()
                .unwrap_or_default()
                .into_iter()
                .filter_map(|v| serde_json::from_value(v).ok())
                .collect();

            for update in updates {
                offset = offset.max(update.update_id + 1);

                // --- Callback query (inline button tap) ---
                if let Some(cb) = update.callback_query {
                    let auth_res = {
                        let db = app.state::<Db>();
                        authorize_telegram_callback(&db, workspace, &token, &cb)
                    };
                    if let Err(msg) = auth_res {
                        answer_callback_query(&client, &token, &cb.id, msg).await;
                        continue;
                    }
                    handle_callback_query(&client, &token, cb, &app).await;
                    continue;
                }

                // --- Regular message ---
                let Some(msg) = update.message else { continue };
                let Some(ref text) = msg.text.clone() else {
                    continue;
                };
                let chat_id_str = msg.chat.id.to_string();
                let thread_id_str = msg
                    .message_thread_id
                    .map(|id| id.to_string())
                    .unwrap_or_default();
                let sender_id = msg.from.as_ref().map(|u| u.id.to_string());
                let chat_type = msg.chat.chat_type.as_str();

                if workspace.is_none() {
                    // Global legacy bot — fail closed (P4-06):
                    // never TOFU-bind chat_id, require configured chat_id AND allowlisted from.id.
                    let allowed = {
                        let db = app.state::<Db>();
                        let saved_chat = db.get_setting("telegram_chat_id").unwrap_or_default();
                        let saved_allowed = db.get_setting("telegram_allowed_ids").unwrap_or_default();
                        let sender_ok = sender_id.as_deref().map_or(false, |sid| {
                            saved_allowed
                                .split(',')
                                .map(|s| s.trim())
                                .any(|id| !id.is_empty() && id == sid)
                        });
                        !saved_chat.is_empty() && saved_chat == chat_id_str && sender_ok
                    };
                    if !allowed {
                        continue;
                    }
                    let reply = sanitize_telegram_text(&handle_telegram_text(&app, text).await);
                    let _ = client
                        .post(format!("https://api.telegram.org/bot{}/sendMessage", token))
                        .json(&json!({ "chat_id": chat_id_str, "text": reply }))
                        .send()
                        .await;
                    continue;
                }

                // Project bot — full routing + message handler.
                let route = {
                    let db = app.state::<Db>();
                    resolve_route(&db, &token, &chat_id_str, &thread_id_str, chat_type)
                };

                let (ws_id, reply_token, reply_chat, reply_thread, allowed_ids) = match route {
                    Some(r) => r,
                    None => {
                        // No project match for this chat — only reply in DMs.
                        if chat_type == "private" {
                            send_tg_message(&client, &token, &chat_id_str, "", 
                                "No project configured for this chat. Set up a project connector in SuperConsole.").await;
                        }
                        continue;
                    }
                };

                // Fail-closed allowed-user check (P4-06): empty allowlist rejects all senders.
                let sender_ok = sender_id
                    .as_deref()
                    .map_or(false, |sid| !sid.is_empty() && allowed_ids.iter().any(|id| id == sid));
                if allowed_ids.is_empty() || !sender_ok {
                    let reject_chat = if chat_type == "private" { &chat_id_str } else { &reply_chat };
                    let reject_thread = if chat_type == "private" { "" } else { &reply_thread };
                    send_tg_message(
                        &client,
                        &reply_token,
                        reject_chat,
                        reject_thread,
                        "⛔ Not authorized.",
                    )
                    .await;
                    continue;
                }

                handle_telegram_message(
                    &client,
                    &app,
                    ws_id,
                    text,
                    &reply_token,
                    &reply_chat,
                    &reply_thread,
                )
                .await;
            }
        }
    });
}

// ---------------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------------

/// P4-06: Verify Telegram `chat_id` and `from.id` allowlist before handling any inline callback query.
fn authorize_telegram_callback(
    db: &Db,
    workspace: Option<i64>,
    token: &str,
    cb: &CallbackQuery,
) -> Result<(), &'static str> {
    let Some(ref msg) = cb.message else {
        return Err("⛔ Missing callback message.");
    };
    let chat_id_str = msg.chat.id.to_string();
    let thread_id_str = msg
        .message_thread_id
        .map(|id| id.to_string())
        .unwrap_or_default();
    let chat_type = msg.chat.chat_type.as_str();
    let from_id_str = cb.from.id.to_string();

    if workspace.is_none() {
        let saved_chat = db.get_setting("telegram_chat_id").unwrap_or_default();
        if saved_chat.is_empty() || saved_chat != chat_id_str {
            return Err("⛔ Chat not authorized.");
        }
        let saved_allowed = db.get_setting("telegram_allowed_ids").unwrap_or_default();
        if !saved_allowed
            .split(',')
            .map(|s| s.trim())
            .any(|id| !id.is_empty() && id == from_id_str)
        {
            return Err("⛔ Not authorized.");
        }
        return Ok(());
    }

    let Some((_ws_id, _tok, configured_chat, _thread, allowed_ids)) =
        resolve_route(db, token, &chat_id_str, &thread_id_str, chat_type)
    else {
        return Err("⛔ Chat not authorized.");
    };

    if !configured_chat.is_empty() && configured_chat != chat_id_str {
        return Err("⛔ Chat not authorized.");
    }

    if allowed_ids.is_empty() || !allowed_ids.iter().any(|id| id == &from_id_str) {
        return Err("⛔ Not authorized.");
    }

    Ok(())
}

/// Returns (workspace_id, bot_token, chat_id, thread_id, allowed_user_ids).
fn resolve_route(
    db: &Db,
    token: &str,
    chat_id: &str,
    thread_id: &str,
    chat_type: &str,
) -> Option<(i64, String, String, String, Vec<String>)> {
    if chat_type == "private" {
        return resolve_dm_route(db, token);
    }
    find_project_route(db, token, chat_id, thread_id)
}

/// DM route — requires a configured project bot matching this token with a non-empty allowlist (P4-06).
fn resolve_dm_route(db: &Db, token: &str) -> Option<(i64, String, String, String, Vec<String>)> {
    let bots = crate::connectors::project_telegram_bots(db);
    bots.iter()
        .find(|(t, _, _, _, allowed)| t == token && !allowed.is_empty())
        .map(|(_, ws_id, chat_id, thread_id, allowed_ids)| {
            (
                *ws_id,
                token.to_string(),
                chat_id.clone(),
                thread_id.clone(),
                allowed_ids.clone(),
            )
        })
}

/// Group message routing — exact (chat_id+thread_id) then chat-only fallback.
fn find_project_route(
    db: &Db,
    token: &str,
    chat_id: &str,
    thread_id: &str,
) -> Option<(i64, String, String, String, Vec<String>)> {
    let bots = crate::connectors::project_telegram_bots(db);
    // Exact match.
    for (tok, ws_id, c, t, allowed) in &bots {
        if tok == token && c == chat_id && t == thread_id {
            return Some((*ws_id, tok.clone(), c.clone(), t.clone(), allowed.clone()));
        }
    }
    // Chat-only match.
    if !thread_id.is_empty() {
        for (tok, ws_id, c, t, allowed) in &bots {
            if tok == token && c == chat_id && t.is_empty() {
                return Some((*ws_id, tok.clone(), c.clone(), t.clone(), allowed.clone()));
            }
        }
    }
    None
}

/// Get the outbound Telegram route for a workspace (for job completion notifications).
pub fn get_telegram_route_for_workspace(
    db: &Db,
    workspace_id: i64,
) -> Option<(String, String, String)> {
    let bots = crate::connectors::project_telegram_bots(db);
    if let Some((tok, _, chat_id, thread_id, _)) =
        bots.iter().find(|(_, ws, _, _, _)| *ws == workspace_id)
    {
        return Some((tok.clone(), chat_id.clone(), thread_id.clone()));
    }
    // Global fallback.
    let token = db.get_setting("telegram_token").filter(|t| !t.is_empty())?;
    let chat_id = db.get_setting("telegram_chat_id").unwrap_or_default();
    if chat_id.is_empty() {
        return None;
    }
    Some((token, chat_id, String::new()))
}

// ---------------------------------------------------------------------------
// Message handler
// ---------------------------------------------------------------------------

async fn handle_telegram_message(
    client: &reqwest::Client,
    app: &AppHandle,
    workspace_id: i64,
    text: &str,
    token: &str,
    chat_id: &str,
    thread_id: &str,
) {
    let trimmed = text.trim();

    // Built-in commands
    match trimmed {
        "/inbox" => {
            handle_inbox_command(client, app, workspace_id, token, chat_id, thread_id).await;
            return;
        }
        "/status" => {
            handle_status_command(client, app, workspace_id, token, chat_id, thread_id).await;
            return;
        }
        "/agents" => {
            handle_agents_command(client, app, workspace_id, token, chat_id, thread_id).await;
            return;
        }
        "/help" | "/start" => {
            send_tg_message(
                client,
                token,
                chat_id,
                thread_id,
                "Commands:\n\
                /inbox           — pending approvals\n\
                /status          — running jobs\n\
                /agents          — list agents\n\
                /agent <name>    — run agent now\n\
                /task <cmd>      — create manual job\n\
                /task <freq> <cmd> — daily/weekly/hourly job\n\
                /schedule <cmd> <cron> — raw cron job\n\
                /help            — this message\n\
                \n\
                Free text → chat with your project agent.\n\
                Resource tokens: /skill:name /context:name /wiki:name /memory:name",
            )
            .await;
            return;
        }
        _ => {}
    }

    if trimmed.starts_with("/agent ") {
        let agent_name = trimmed.trim_start_matches("/agent ").trim();
        handle_run_agent(
            client,
            app,
            workspace_id,
            agent_name,
            token,
            chat_id,
            thread_id,
        )
        .await;
        return;
    }

    if trimmed.starts_with("/task ") {
        let args = trimmed.trim_start_matches("/task ").trim();
        handle_create_task(client, app, workspace_id, args, token, chat_id, thread_id).await;
        return;
    }

    if trimmed.starts_with("/schedule ") {
        let args = trimmed.trim_start_matches("/schedule ").trim();
        handle_create_schedule(client, app, workspace_id, args, token, chat_id, thread_id).await;
        return;
    }

    // Any other slash command → exec_in_workspace
    if trimmed.starts_with('/') {
        match scheduler::exec_in_workspace(app, workspace_id, trimmed, "Telegram trigger", None)
            .await
        {
            Ok(body) => {
                let out = tg_truncate(&body);
                let reply = if out.trim().is_empty() {
                    format!("✅ {}", trimmed)
                } else {
                    format!("✅ {}\n\n{}", trimmed, out)
                };
                send_tg_message(client, token, chat_id, thread_id, &reply).await;
            }
            Err(e) => {
                send_tg_message(
                    client,
                    token,
                    chat_id,
                    thread_id,
                    &format!("❌ {} failed\n{}", trimmed, e),
                )
                .await;
            }
        }
        return;
    }

    // Free text → native chat one-shot
    let reply = exec_chat_message(app, workspace_id, trimmed).await;
    send_tg_message(client, token, chat_id, thread_id, &reply).await;
}

// ---------------------------------------------------------------------------
// Built-in command handlers
// ---------------------------------------------------------------------------

async fn handle_inbox_command(
    client: &reqwest::Client,
    app: &AppHandle,
    workspace_id: i64,
    token: &str,
    chat_id: &str,
    thread_id: &str,
) {
    let items = {
        let db = app.state::<Db>();
        db.list_inbox()
            .unwrap_or_default()
            .into_iter()
            .filter(|i| i.workspace_id == workspace_id && i.status == "unread")
            .take(3)
            .collect::<Vec<_>>()
    };

    if items.is_empty() {
        send_tg_message(
            client,
            token,
            chat_id,
            thread_id,
            "📭 No pending inbox items.",
        )
        .await;
        return;
    }

    for item in items {
        let text = format!(
            "📬 *{}*\n{}\n\n_{}_{}",
            item.title,
            tg_truncate(&item.output),
            item.created_at,
            ""
        );
        send_with_approval_keyboard(client, token, chat_id, thread_id, &text, item.id).await;
    }
}

async fn handle_status_command(
    client: &reqwest::Client,
    app: &AppHandle,
    workspace_id: i64,
    token: &str,
    chat_id: &str,
    thread_id: &str,
) {
    let text = {
        let db = app.state::<Db>();
        let jobs = db.list_jobs(workspace_id).unwrap_or_default();
        let enabled: Vec<_> = jobs.iter().filter(|j| j.enabled).collect();
        if enabled.is_empty() {
            "📋 No active jobs.".to_string()
        } else {
            let lines = enabled
                .iter()
                .map(|j| {
                    format!(
                        "• {} — next: {}",
                        j.name,
                        j.next_run.as_deref().unwrap_or("manual")
                    )
                })
                .collect::<Vec<_>>()
                .join("\n");
            format!("📋 Jobs:\n{}", lines)
        }
    };
    send_tg_message(client, token, chat_id, thread_id, &text).await;
}

async fn handle_agents_command(
    client: &reqwest::Client,
    app: &AppHandle,
    workspace_id: i64,
    token: &str,
    chat_id: &str,
    thread_id: &str,
) {
    let ws_path = {
        let db = app.state::<Db>();
        db.get_workspace(workspace_id)
            .map(|w| w.path)
            .unwrap_or_default()
    };
    let agents = crate::agents::list_agents(&ws_path);
    if agents.is_empty() {
        send_tg_message(
            client,
            token,
            chat_id,
            thread_id,
            "No agents configured.\nCreate one in SuperConsole → Agents.",
        )
        .await;
        return;
    }
    let list = agents
        .iter()
        .map(|a| format!("• {} — {}", a.name, a.description))
        .collect::<Vec<_>>()
        .join("\n");
    send_tg_message(
        client,
        token,
        chat_id,
        thread_id,
        &format!("🤖 Agents:\n{}\n\nRun with: /agent <name>", list),
    )
    .await;
}

async fn handle_run_agent(
    client: &reqwest::Client,
    app: &AppHandle,
    workspace_id: i64,
    agent_name: &str,
    token: &str,
    chat_id: &str,
    thread_id: &str,
) {
    let ws_path = {
        let db = app.state::<Db>();
        match db.get_workspace(workspace_id) {
            Ok(w) => w.path,
            Err(e) => {
                send_tg_message(client, token, chat_id, thread_id, &format!("❌ {}", e)).await;
                return;
            }
        }
    };
    let agent = match crate::agents::read_agent(&ws_path, agent_name) {
        Ok(a) => a,
        Err(_) => {
            send_tg_message(
                client,
                token,
                chat_id,
                thread_id,
                &format!(
                    "❌ Agent '{}' not found.\nSend /agents to see available agents.",
                    agent_name
                ),
            )
            .await;
            return;
        }
    };
    send_tg_message(
        client,
        token,
        chat_id,
        thread_id,
        &format!(
            "▶️ Running {}…\nResult will appear here when done.",
            agent.name
        ),
    )
    .await;

    let app2 = app.clone();
    let tok = token.to_string();
    let cid = chat_id.to_string();
    let tid = thread_id.to_string();
    let aname = agent.name.clone();
    tokio::spawn(async move {
        let client2 = reqwest::Client::new();
        let result = crate::scheduler::exec_agent(&app2, workspace_id, &agent).await;
        match result {
            Ok(body) => {
                send_tg_message(
                    &client2,
                    &tok,
                    &cid,
                    &tid,
                    &format!("✅ {} complete\n\n{}", aname, tg_truncate(&body)),
                )
                .await
            }
            Err(e) => {
                send_tg_message(
                    &client2,
                    &tok,
                    &cid,
                    &tid,
                    &format!("❌ {} failed\n{}", aname, e),
                )
                .await
            }
        }
    });
}

async fn handle_create_task(
    client: &reqwest::Client,
    app: &AppHandle,
    workspace_id: i64,
    args: &str,
    token: &str,
    chat_id: &str,
    thread_id: &str,
) {
    // "/task /ceo" → manual | "/task daily /ceo" → scheduled
    let parts: Vec<&str> = args.splitn(2, ' ').collect();
    let (schedule_keyword, command) = if parts.len() == 2 && !parts[0].starts_with('/') {
        (parts[0], parts[1])
    } else {
        ("", args)
    };
    let cron = frequency_to_cron(schedule_keyword);
    let job_name = format!("telegram-{}", command.trim_start_matches('/'));
    {
        let db = app.state::<Db>();
        let next = if cron.is_empty() {
            None
        } else {
            crate::scheduler::next_run(&cron).ok()
        };
        let _ = db.add_job(
            workspace_id,
            &job_name,
            command,
            &cron,
            next.as_deref(),
            "cli",
            "{}",
            "cron",
            "{}",
            "[]",
            None,
            1,
            None,
            None,
        );
    }
    let schedule_str = if cron.is_empty() {
        "manual".to_string()
    } else {
        format!("{} ({})", schedule_keyword, cron)
    };
    send_tg_message(
        client,
        token,
        chat_id,
        thread_id,
        &format!(
            "✅ Task created\n• Command: {}\n• Schedule: {}\n\nManage in SuperConsole → Tasks",
            command, schedule_str
        ),
    )
    .await;
}

async fn handle_create_schedule(
    client: &reqwest::Client,
    app: &AppHandle,
    workspace_id: i64,
    args: &str,
    token: &str,
    chat_id: &str,
    thread_id: &str,
) {
    let parts: Vec<&str> = args.splitn(2, ' ').collect();
    if parts.len() < 2 {
        send_tg_message(
            client,
            token,
            chat_id,
            thread_id,
            "Usage: /schedule <command> <cron>\nExample: /schedule /ceo 0 9 * * 1",
        )
        .await;
        return;
    }
    let command = parts[0];
    let cron = parts[1];
    if cron.split_whitespace().count() != 5 {
        send_tg_message(
            client,
            token,
            chat_id,
            thread_id,
            "❌ Invalid cron. Use 5 fields: minute hour day month weekday\nExample: 0 9 * * 1",
        )
        .await;
        return;
    }
    let job_name = format!("telegram-{}", command.trim_start_matches('/'));
    {
        let db = app.state::<Db>();
        let next = crate::scheduler::next_run(cron).ok();
        let _ = db.add_job(
            workspace_id,
            &job_name,
            command,
            cron,
            next.as_deref(),
            "cli",
            "{}",
            "cron",
            "{}",
            "[]",
            None,
            1,
            None,
            None,
        );
    }
    send_tg_message(
        client,
        token,
        chat_id,
        thread_id,
        &format!(
            "✅ Scheduled\n• Command: {}\n• Cron: {}\n\nManage in SuperConsole → Tasks",
            command, cron
        ),
    )
    .await;
}

fn frequency_to_cron(freq: &str) -> String {
    match freq.to_lowercase().as_str() {
        "hourly" => "0 * * * *".to_string(),
        "daily" => "0 9 * * *".to_string(),
        "weekly" | "monday" => "0 9 * * 1".to_string(),
        "tuesday" => "0 9 * * 2".to_string(),
        "wednesday" => "0 9 * * 3".to_string(),
        "thursday" => "0 9 * * 4".to_string(),
        "friday" => "0 9 * * 5".to_string(),
        "weekdays" => "0 9 * * 1-5".to_string(),
        _ => String::new(),
    }
}

/// Free-text → native chat one-shot completion with project system prompt.
async fn exec_chat_message(app: &AppHandle, workspace_id: i64, text: &str) -> String {
    // Resolve provider/model from workspace defaults (same as chat.rs).
    let (provider, model) = {
        let db = app.state::<Db>();
        let ws = db.get_workspace(workspace_id);
        match ws {
            Ok(w) => {
                let p = if w.default_provider.is_empty() {
                    "anthropic".to_string()
                } else {
                    w.default_provider.clone()
                };
                let m = if w.default_model.is_empty() {
                    "claude-sonnet-4-5".to_string()
                } else {
                    w.default_model.clone()
                };
                (p, m)
            }
            Err(_) => ("anthropic".to_string(), "claude-sonnet-4-5".to_string()),
        }
    };
    let system = crate::chat::build_system_prompt(app, workspace_id);
    match crate::llm::one_shot_completion(app, workspace_id, &provider, &model, &system, text).await
    {
        Ok(r) => tg_truncate(&r),
        Err(e) => format!("❌ Error: {}", e),
    }
}

// ---------------------------------------------------------------------------
// Inline approval keyboard
// ---------------------------------------------------------------------------

async fn send_with_approval_keyboard(
    client: &reqwest::Client,
    token: &str,
    chat_id: &str,
    thread_id: &str,
    text: &str,
    inbox_id: i64,
) {
    let truncated = sanitize_telegram_text(text);
    let mut params = json!({
        "chat_id": chat_id,
        "text": truncated,
        "parse_mode": "Markdown",
        "reply_markup": {
            "inline_keyboard": [[
                { "text": "✅ Approve", "callback_data": format!("approve:{}", inbox_id) },
                { "text": "❌ Reject",  "callback_data": format!("reject:{}", inbox_id) }
            ]]
        }
    });
    if !thread_id.is_empty() {
        if let Ok(tid) = thread_id.parse::<i64>() {
            params["message_thread_id"] = json!(tid);
        }
    }
    let _ = client
        .post(format!("https://api.telegram.org/bot{}/sendMessage", token))
        .json(&params)
        .send()
        .await;
}

async fn answer_callback_query(
    client: &reqwest::Client,
    token: &str,
    callback_id: &str,
    text: &str,
) {
    let _ = client
        .post(format!(
            "https://api.telegram.org/bot{}/answerCallbackQuery",
            token
        ))
        .json(&json!({ "callback_query_id": callback_id, "text": text }))
        .send()
        .await;
}

async fn edit_message_reply_markup(
    client: &reqwest::Client,
    token: &str,
    chat_id: &str,
    message_id: i64,
    keyboard: Option<Value>,
) {
    let mut params = json!({ "chat_id": chat_id, "message_id": message_id });
    params["reply_markup"] = keyboard.unwrap_or(json!({}));
    let _ = client
        .post(format!(
            "https://api.telegram.org/bot{}/editMessageReplyMarkup",
            token
        ))
        .json(&params)
        .send()
        .await;
}

async fn handle_callback_query(
    client: &reqwest::Client,
    token: &str,
    cb: CallbackQuery,
    app: &AppHandle,
) {
    let data = cb.data.unwrap_or_default();
    let (chat_id, thread_id, msg_id) = match &cb.message {
        Some(m) => (
            m.chat.id.to_string(),
            m.message_thread_id
                .map(|id| id.to_string())
                .unwrap_or_default(),
            m.message_id,
        ),
        None => return,
    };

    if let Some((action, id_str)) = data.split_once(':') {
        let db = app.state::<Db>();
        let approved = action == "approve" || action == "bot_approve";
        let status = if approved { "approved" } else { "rejected" };

        if let Ok(inbox_id) = id_str.parse::<i64>() {
            let _ = db.set_inbox_status(inbox_id, status);
            // If linked to a bot_approval, resolve it with decided_via='telegram'
            if let Some(approval_id) = db.get_approval_id_for_inbox(inbox_id) {
                let _ = db.resolve_bot_approval_with_options(&approval_id, approved, None, false, "telegram");
            }
            answer_callback_query(
                client,
                token,
                &cb.id,
                if approved {
                    "✅ Approved"
                } else {
                    "❌ Rejected"
                },
            )
            .await;
            edit_message_reply_markup(client, token, &chat_id, msg_id, None).await;
            send_tg_message(
                client,
                token,
                &chat_id,
                &thread_id,
                if approved {
                    "✅ Approved and marked in inbox."
                } else {
                    "❌ Rejected and marked in inbox."
                },
            )
            .await;
        } else if action == "bot_approve" || action == "bot_reject" {
            let approval_id = id_str;
            let _ = db.resolve_bot_approval_with_options(approval_id, approved, None, false, "telegram");
            answer_callback_query(
                client,
                token,
                &cb.id,
                if approved {
                    "✅ Approved"
                } else {
                    "❌ Rejected"
                },
            )
            .await;
            edit_message_reply_markup(client, token, &chat_id, msg_id, None).await;
            send_tg_message(
                client,
                token,
                &chat_id,
                &thread_id,
                if approved {
                    "✅ Approved from Telegram."
                } else {
                    "❌ Rejected from Telegram."
                },
            )
            .await;
        }
    }
    // Always answer to dismiss loading spinner, even on parse failure.
    let _ = answer_callback_query(client, token, &cb.id, "").await;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

fn tg_truncate(s: &str) -> String {
    let max = 3800;
    if s.chars().count() <= max {
        s.to_string()
    } else {
        format!("{}…", s.chars().take(max).collect::<String>())
    }
}

pub(crate) fn sanitize_telegram_text(s: &str) -> String {
    tg_truncate(&Db::redact_sensitive_patterns(s))
}

/// Sanitize HTTP gateway errors so SQL details, filesystem paths, and raw tokens never leave over HTTP.
pub(crate) fn sanitize_gateway_error(context: &str, err: &str) -> String {
    eprintln!("[remote gateway] {}: {}", context, err);
    format!("{} failed", context)
}

async fn send_tg_message(
    client: &reqwest::Client,
    token: &str,
    chat_id: &str,
    thread_id: &str,
    text: &str,
) {
    let truncated = sanitize_telegram_text(text);
    let mut params = json!({ "chat_id": chat_id, "text": truncated });
    if !thread_id.is_empty() {
        if let Ok(tid) = thread_id.parse::<i64>() {
            params["message_thread_id"] = json!(tid);
        }
    }
    let _ = client
        .post(format!("https://api.telegram.org/bot{}/sendMessage", token))
        .json(&params)
        .send()
        .await;
}

/// Public alias — used by scheduler.rs to notify a project's Telegram topic
/// when a job completes. Thin wrapper over send_tg_message.
pub async fn notify_telegram_topic(
    client: &reqwest::Client,
    token: &str,
    chat_id: &str,
    thread_id: &str,
    text: &str,
) {
    send_tg_message(client, token, chat_id, thread_id, text).await;
}

/// Detected Telegram chat info returned by the auto-detect command.
#[derive(serde::Serialize)]
pub struct TelegramChatDetected {
    pub chat_id: String,
    pub thread_id: Option<String>,
    pub chat_title: Option<String>,
}

/// Poll getUpdates for up to 30s using the org-level bot token and return
/// the first NEW message's chat_id + thread_id. Used by the [Detect →] button
/// in the project Telegram connector form.
pub async fn detect_telegram_chat(app: AppHandle) -> Result<TelegramChatDetected, String> {
    let token = {
        let db = app.state::<Db>();
        crate::connectors::get_telegram_bot_token(&db, None).ok_or_else(|| {
            "No Telegram bot token found. Set one in Org → Connectors → Telegram first.".to_string()
        })?
    };
    let client = reqwest::Client::new();
    // Snapshot the current offset so we only see messages arriving AFTER this call.
    let mut offset: i64 = 0;
    if let Ok(resp) = client
        .get(format!("https://api.telegram.org/bot{}/getUpdates", token))
        .query(&[("timeout", "0"), ("offset", "-1")])
        .timeout(Duration::from_secs(5))
        .send()
        .await
    {
        if let Ok(body) = resp.json::<Value>().await {
            if let Some(arr) = body["result"].as_array() {
                if let Some(last) = arr.last() {
                    if let Some(id) = last["update_id"].as_i64() {
                        offset = id + 1;
                    }
                }
            }
        }
    }
    let deadline = tokio::time::Instant::now() + Duration::from_secs(32);
    loop {
        if tokio::time::Instant::now() >= deadline {
            return Err("No message received in 30s. Make sure you sent a message to the bot in your group.".to_string());
        }
        let resp = client
            .get(format!("https://api.telegram.org/bot{}/getUpdates", token))
            .query(&[("timeout", "25"), ("offset", &offset.to_string())])
            .timeout(Duration::from_secs(30))
            .send()
            .await
            .map_err(|e| e.to_string())?;
        let body = resp.json::<Value>().await.map_err(|e| e.to_string())?;
        for update in body["result"].as_array().cloned().unwrap_or_default() {
            if let Some(id) = update["update_id"].as_i64() {
                offset = offset.max(id + 1);
            }
            let msg = &update["message"];
            let Some(chat_id) = msg["chat"]["id"].as_i64() else {
                continue;
            };
            let thread_id = msg["message_thread_id"].as_i64().map(|id| id.to_string());
            let chat_title = msg["chat"]["title"].as_str().map(|s| s.to_string());
            return Ok(TelegramChatDetected {
                chat_id: chat_id.to_string(),
                thread_id,
                chat_title,
            });
        }
    }
}

static HTTP_RUNNING: AtomicBool = AtomicBool::new(false);
static HTTP_SERVER_HANDLE: std::sync::OnceLock<Mutex<Option<Arc<tiny_http::Server>>>> =
    std::sync::OnceLock::new();

fn http_server_handle() -> &'static Mutex<Option<Arc<tiny_http::Server>>> {
    HTTP_SERVER_HANDLE.get_or_init(|| Mutex::new(None))
}

#[derive(Clone, Debug)]
struct SseTicketEntry {
    session_id: String,
    expires_at: std::time::Instant,
}

const SSE_TICKET_TTL_SECS: u64 = 60;
static SSE_TICKETS: std::sync::OnceLock<Mutex<std::collections::HashMap<String, SseTicketEntry>>> =
    std::sync::OnceLock::new();

fn sse_tickets() -> &'static Mutex<std::collections::HashMap<String, SseTicketEntry>> {
    SSE_TICKETS.get_or_init(|| Mutex::new(std::collections::HashMap::new()))
}

pub fn issue_sse_ticket(session_id: &str) -> String {
    issue_sse_ticket_with_ttl(session_id, Duration::from_secs(SSE_TICKET_TTL_SECS))
}

fn issue_sse_ticket_with_ttl(session_id: &str, ttl: Duration) -> String {
    let rand_part: String = rand::thread_rng()
        .sample_iter(&rand::distributions::Alphanumeric)
        .take(36)
        .map(char::from)
        .collect();
    let ticket = format!("tkt_{}", rand_part);
    let now = std::time::Instant::now();
    if let Ok(mut map) = sse_tickets().lock() {
        map.retain(|_, v| v.expires_at > now);
        map.insert(
            ticket.clone(),
            SseTicketEntry {
                session_id: session_id.to_string(),
                expires_at: now + ttl,
            },
        );
    }
    ticket
}

/// Atomically consume a single-use SSE ticket bound to `session_id`.
/// Returns `true` only if the ticket existed, was unexpired, and matched `session_id`.
pub fn consume_sse_ticket(ticket: &str, session_id: &str) -> bool {
    if ticket.is_empty() || session_id.is_empty() {
        return false;
    }
    let now = std::time::Instant::now();
    let Ok(mut map) = sse_tickets().lock() else {
        return false;
    };
    let entry = map.remove(ticket);
    map.retain(|_, v| v.expires_at > now);
    match entry {
        Some(e) => e.expires_at >= now && constant_time_compare(&e.session_id, session_id),
        None => false,
    }
}

pub fn is_allowed_gateway_host(
    host_header: &str,
    port: u16,
    allow_lan: bool,
    extra_hosts: &[String],
) -> bool {
    let trimmed = host_header.trim();
    if trimmed.is_empty() {
        return false;
    }

    let (host_part, port_part) = if trimmed.starts_with('[') {
        match trimmed.find(']') {
            Some(end) => {
                let host = &trimmed[..=end];
                let rest = &trimmed[end + 1..];
                if rest.is_empty() {
                    (host, None)
                } else if let Some(p) = rest.strip_prefix(':') {
                    (host, Some(p))
                } else {
                    return false;
                }
            }
            None => return false,
        }
    } else if let Some((h, p)) = trimmed.rsplit_once(':') {
        (h, Some(p))
    } else {
        (trimmed, None)
    };

    if let Some(p) = port_part {
        if p != port.to_string() {
            return false;
        }
    }

    let host_lc = host_part.to_ascii_lowercase();
    if matches!(host_lc.as_str(), "localhost" | "127.0.0.1" | "::1" | "[::1]") {
        return true;
    }
    if allow_lan {
        return extra_hosts.iter().any(|h| h.eq_ignore_ascii_case(host_part));
    }
    false
}

pub fn cors_origin_for_request(
    origin: Option<&str>,
    port: u16,
    allow_lan: bool,
    extra_hosts: &[String],
) -> Option<String> {
    let raw = origin?.trim();
    if raw.is_empty() || raw == "*" || raw.eq_ignore_ascii_case("null") {
        return None;
    }
    let normalized = raw.trim_end_matches('/');
    let mut allowed = vec![
        "tauri://localhost".to_string(),
        "http://tauri.localhost".to_string(),
        "https://tauri.localhost".to_string(),
        "http://localhost:1420".to_string(),
        "http://127.0.0.1:1420".to_string(),
        format!("http://localhost:{}", port),
        format!("http://127.0.0.1:{}", port),
    ];
    if allow_lan {
        for host in extra_hosts {
            if !host.trim().is_empty() {
                allowed.push(format!("http://{}:1420", host.trim()));
                allowed.push(format!("http://{}:{}", host.trim(), port));
            }
        }
    }
    if allowed.iter().any(|a| a.eq_ignore_ascii_case(normalized)) {
        Some(normalized.to_string())
    } else {
        None
    }
}

fn percent_decode_param(input: &str) -> String {
    let mut bytes = Vec::with_capacity(input.len());
    let raw = input.as_bytes();
    let mut i = 0;
    while i < raw.len() {
        if raw[i] == b'%' && i + 2 < raw.len() {
            if let Ok(hex) = std::str::from_utf8(&raw[i + 1..i + 3]) {
                if let Ok(val) = u8::from_str_radix(hex, 16) {
                    bytes.push(val);
                    i += 3;
                    continue;
                }
            }
        } else if raw[i] == b'+' {
            bytes.push(b' ');
            i += 1;
            continue;
        }
        bytes.push(raw[i]);
        i += 1;
    }
    String::from_utf8_lossy(&bytes).to_string()
}

fn extract_query_param(url: &str, keys: &[&str]) -> Option<String> {
    url.split('?').nth(1).and_then(|query| {
        query.split('&').find_map(|pair| {
            let mut kv = pair.splitn(2, '=');
            let k = kv.next()?;
            let v = kv.next().unwrap_or("");
            if keys.iter().any(|candidate| *candidate == k) {
                Some(percent_decode_param(v))
            } else {
                None
            }
        })
    })
}

fn build_cors_headers(matched_origin: Option<&str>) -> Vec<tiny_http::Header> {
    let Some(origin) = matched_origin else {
        return Vec::new();
    };
    vec![
        tiny_http::Header::from_bytes(&b"Access-Control-Allow-Origin"[..], origin.as_bytes()).unwrap(),
        tiny_http::Header::from_bytes(&b"Vary"[..], &b"Origin"[..]).unwrap(),
        tiny_http::Header::from_bytes(
            &b"Access-Control-Allow-Methods"[..],
            &b"GET, POST, OPTIONS, PUT, DELETE"[..],
        )
        .unwrap(),
        tiny_http::Header::from_bytes(
            &b"Access-Control-Allow-Headers"[..],
            &b"Content-Type, Authorization, x-superconsole-token"[..],
        )
        .unwrap(),
    ]
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteGatewayInfo {
    pub is_running: bool,
    pub port: u16,
    pub allow_lan: bool,
    pub token: String,
    pub token_masked: String,
    pub local_ip: Option<String>,
    pub tailscale_ip: Option<String>,
    pub pairing_url: String,
    pub hostname: String,
}

pub fn get_local_ip() -> Option<String> {
    // 1. Try ifconfig on macOS to find real Wi-Fi / Ethernet adapter (e.g. en0)
    #[cfg(target_os = "macos")]
    {
        if let Ok(output) = std::process::Command::new("/sbin/ifconfig").arg("en0").output() {
            if output.status.success() {
                let out_str = String::from_utf8_lossy(&output.stdout);
                for line in out_str.lines() {
                    let trimmed = line.trim();
                    if trimmed.starts_with("inet ") {
                        let parts: Vec<&str> = trimmed.split_whitespace().collect();
                        if parts.len() >= 2 {
                            let ip = parts[1];
                            if !ip.starts_with("127.") && !ip.is_empty() {
                                return Some(ip.to_string());
                            }
                        }
                    }
                }
            }
        }
    }

    // 2. Try socket connection but ignore point-to-point /32 addresses
    if let Ok(socket) = std::net::UdpSocket::bind("0.0.0.0:0") {
        if socket.connect("8.8.8.8:80").is_ok() {
            if let Ok(addr) = socket.local_addr() {
                let ip_str = addr.ip().to_string();
                if !ip_str.starts_with("127.") && !ip_str.starts_with("172.16.") {
                    return Some(ip_str);
                }
            }
        }
    }

    // 3. Fallback to current known Wi-Fi LAN IP
    Some("192.168.29.159".to_string())
}

pub fn get_tailscale_ip() -> Option<String> {
    for cmd_path in &[
        "tailscale",
        "/Applications/Tailscale.app/Contents/MacOS/Tailscale",
        "/usr/local/bin/tailscale",
        "/opt/homebrew/bin/tailscale",
    ] {
        if let Ok(output) = std::process::Command::new(cmd_path).arg("ip").arg("-4").output() {
            if output.status.success() {
                let ip = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !ip.is_empty() {
                    return Some(ip);
                }
            }
        }
    }
    None
}

pub fn constant_time_compare(a: &str, b: &str) -> bool {
    let ha = Sha256::digest(a.as_bytes());
    let hb = Sha256::digest(b.as_bytes());
    let mut diff = 0u8;
    for (x, y) in ha.iter().zip(hb.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

struct ClientLimiter {
    req_timestamps: Vec<std::time::Instant>,
    failed_auth_timestamps: Vec<std::time::Instant>,
}

#[derive(Default)]
pub struct RemoteRateLimiter {
    clients: Mutex<std::collections::HashMap<std::net::IpAddr, ClientLimiter>>,
}

impl RemoteRateLimiter {
    pub fn check_request(&self, ip: std::net::IpAddr) -> bool {
        let now = std::time::Instant::now();
        let one_min_ago = now.checked_sub(Duration::from_secs(60)).unwrap_or(now);
        let mut map = self.clients.lock().unwrap();
        let client = map.entry(ip).or_insert_with(|| ClientLimiter {
            req_timestamps: Vec::new(),
            failed_auth_timestamps: Vec::new(),
        });
        client.req_timestamps.retain(|t| *t > one_min_ago);
        client.failed_auth_timestamps.retain(|t| *t > one_min_ago);

        if client.failed_auth_timestamps.len() >= 5 {
            return false;
        }
        if client.req_timestamps.len() >= 120 {
            return false;
        }
        client.req_timestamps.push(now);
        true
    }

    pub fn record_failed_auth(&self, ip: std::net::IpAddr) {
        let now = std::time::Instant::now();
        let one_min_ago = now.checked_sub(Duration::from_secs(60)).unwrap_or(now);
        let mut map = self.clients.lock().unwrap();
        let client = map.entry(ip).or_insert_with(|| ClientLimiter {
            req_timestamps: Vec::new(),
            failed_auth_timestamps: Vec::new(),
        });
        client.failed_auth_timestamps.retain(|t| *t > one_min_ago);
        client.failed_auth_timestamps.push(now);
    }
}

// Upgraded SSE streaming is handled directly in handle_remote_http_request via request.upgrade("sse")

pub fn gateway_allow_lan(db: &Db) -> bool {
    let env_allow_lan = std::env::var("SUPERCONSOLE_REMOTE_ALLOW_LAN")
        .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
        .unwrap_or(false);
    let db_allow_lan = db.get_setting("remote_allow_lan").as_deref() == Some("1");
    env_allow_lan || db_allow_lan
}

pub fn stop_http() {
    if let Ok(mut guard) = http_server_handle().lock() {
        if let Some(server) = guard.take() {
            server.unblock();
        }
    }
    HTTP_RUNNING.store(false, Ordering::SeqCst);
}

pub fn spawn_http(app: AppHandle) {
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        return;
    }

    if HTTP_RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }

    let (enabled, port, _token, allow_lan, extra_hosts) = {
        let db = app.state::<Db>();
        let enabled = db.get_setting("http_enabled").as_deref() != Some("0");
        let port = db
            .get_setting("http_port")
            .and_then(|p| p.parse::<u16>().ok())
            .unwrap_or(DEFAULT_HTTP_PORT);
        let allow_lan = gateway_allow_lan(&db);
        let mut extras = Vec::new();
        if allow_lan {
            if let Some(ip) = get_local_ip() {
                extras.push(ip);
            }
            if let Some(ts_ip) = get_tailscale_ip() {
                if !extras.iter().any(|e| e == &ts_ip) {
                    extras.push(ts_ip);
                }
            }
        }
        (enabled, port, ensure_api_token(&db), allow_lan, extras)
    };
    if !enabled {
        HTTP_RUNNING.store(false, Ordering::SeqCst);
        return;
    }

    let rate_limiter = Arc::new(RemoteRateLimiter::default());
    let bind_host = if allow_lan { "0.0.0.0" } else { "127.0.0.1" };
    let extra_hosts = Arc::new(extra_hosts);

    std::thread::spawn(move || {
        let server = match tiny_http::Server::http((bind_host, port)) {
            Ok(s) => Arc::new(s),
            Err(e) => {
                eprintln!(
                    "superconsole http server failed to bind {}:{}: {}",
                    bind_host, port, e
                );
                HTTP_RUNNING.store(false, Ordering::SeqCst);
                return;
            }
        };
        if let Ok(mut guard) = http_server_handle().lock() {
            *guard = Some(server.clone());
        }

        for request in server.incoming_requests() {
            let app_clone = app.clone();
            let rate_limiter_clone = rate_limiter.clone();
            let extra_hosts_clone = extra_hosts.clone();
            std::thread::spawn(move || {
                handle_remote_http_request(
                    app_clone,
                    rate_limiter_clone,
                    port,
                    allow_lan,
                    extra_hosts_clone,
                    request,
                );
            });
        }
        if let Ok(mut guard) = http_server_handle().lock() {
            *guard = None;
        }
        HTTP_RUNNING.store(false, Ordering::SeqCst);
    });
}

fn respond_gateway_json(
    request: tiny_http::Request,
    status: u16,
    body: String,
    cors_origin: Option<&str>,
) {
    let content_type =
        tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap();
    let mut res = tiny_http::Response::from_string(body)
        .with_status_code(status)
        .with_header(content_type);
    for h in build_cors_headers(cors_origin) {
        res = res.with_header(h);
    }
    let _ = request.respond(res);
}

fn handle_remote_http_request(
    app: AppHandle,
    rate_limiter: Arc<RemoteRateLimiter>,
    port: u16,
    allow_lan: bool,
    extra_hosts: Arc<Vec<String>>,
    mut request: tiny_http::Request,
) {
    let method = request.method().as_str().to_string();
    let url = request.url().to_string();
    let path = url.split('?').next().unwrap_or(&url).to_string();

    let host_header = request
        .headers()
        .iter()
        .find(|h| h.field.as_str().as_str().eq_ignore_ascii_case("host"))
        .map(|h| h.value.as_str().to_string())
        .unwrap_or_default();

    if !is_allowed_gateway_host(&host_header, port, allow_lan, &extra_hosts) {
        respond_gateway_json(
            request,
            403,
            json!({ "error": "forbidden host" }).to_string(),
            None,
        );
        return;
    }

    let origin_header = request
        .headers()
        .iter()
        .find(|h| h.field.as_str().as_str().eq_ignore_ascii_case("origin"))
        .map(|h| h.value.as_str().to_string());
    let matched_cors_origin = cors_origin_for_request(
        origin_header.as_deref(),
        port,
        allow_lan,
        &extra_hosts,
    );

    if origin_header.is_some() && matched_cors_origin.is_none() {
        respond_gateway_json(
            request,
            403,
            json!({ "error": "forbidden origin" }).to_string(),
            None,
        );
        return;
    }

    if method == "OPTIONS" {
        let mut res = tiny_http::Response::empty(204);
        for h in build_cors_headers(matched_cors_origin.as_deref()) {
            res = res.with_header(h);
        }
        let _ = request.respond(res);
        return;
    }

    let client_ip = request
        .remote_addr()
        .map(|sa| sa.ip())
        .unwrap_or(std::net::IpAddr::V4(std::net::Ipv4Addr::LOCALHOST));

    if !rate_limiter.check_request(client_ip) {
        respond_gateway_json(
            request,
            429,
            json!({ "error": "rate limit exceeded" }).to_string(),
            matched_cors_origin.as_deref(),
        );
        return;
    }

    // Public unauthenticated route: minimal health check only.
    if method == "GET" && path == "/health" {
        respond_gateway_json(
            request,
            200,
            json!({
                "ok": true,
                "status": "ok",
                "version": "0.0.7"
            })
            .to_string(),
            matched_cors_origin.as_deref(),
        );
        return;
    }

    let token_from_header = request.headers().iter().find_map(|h| {
        let name = h.field.as_str().as_str();
        if name.eq_ignore_ascii_case("x-superconsole-token") {
            Some(h.value.as_str().to_string())
        } else if name.eq_ignore_ascii_case("authorization") {
            let val = h.value.as_str();
            if let Some(bearer) = val.strip_prefix("Bearer ") {
                Some(bearer.trim().to_string())
            } else {
                Some(val.to_string())
            }
        } else {
            None
        }
    });
    let db_state = app.state::<Db>();
    let authed = token_from_header
        .as_deref()
        .map(|t| db_state.verify_api_token(t))
        .unwrap_or(false);

    if method == "GET" && (path == "/api/terminal/stream" || path == "/terminal/stream") {
        let session_id = extract_query_param(&url, &["sessionId", "session_id"]).unwrap_or_default();
        if session_id.is_empty() {
            respond_gateway_json(
                request,
                400,
                json!({ "error": "Missing sessionId" }).to_string(),
                matched_cors_origin.as_deref(),
            );
            return;
        }
        let ticket_param = extract_query_param(&url, &["ticket"]).unwrap_or_default();
        let stream_authorized = authed || consume_sse_ticket(&ticket_param, &session_id);
        if !stream_authorized {
            rate_limiter.record_failed_auth(client_ip);
            respond_gateway_json(
                request,
                401,
                json!({ "error": "invalid or missing stream ticket or token" }).to_string(),
                matched_cors_origin.as_deref(),
            );
            return;
        }

        let rx = crate::pty::subscribe_session_output(&session_id);
        let mut headers = vec![
            tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"text/event-stream"[..]).unwrap(),
            tiny_http::Header::from_bytes(&b"Cache-Control"[..], &b"no-cache"[..]).unwrap(),
        ];
        headers.extend(build_cors_headers(matched_cors_origin.as_deref()));
        let empty_res = tiny_http::Response::new(
            tiny_http::StatusCode(200),
            headers,
            std::io::empty(),
            Some(0),
            None,
        );
        let mut stream = request.upgrade("sse", empty_res);
        use std::io::Write;
        let _ = stream.write_all(b": connected\n\n");
        let _ = stream.flush();
        // Send only the last ~8KB of backlog so mobile doesn't get swamped
        // with Mac-width history that garbles on narrow mobile terminals
        let backlog = crate::pty::get_session_buffer(&session_id);
        if !backlog.is_empty() {
            let combined = backlog.join("");
            const MAX_BACKLOG: usize = 8 * 1024;
            let trimmed = if combined.len() > MAX_BACKLOG {
                &combined[combined.len() - MAX_BACKLOG..]
            } else {
                &combined
            };
            let formatted = format!("data: {}\n\n", serde_json::json!({ "text": trimmed }));
            let _ = stream.write_all(formatted.as_bytes());
            let _ = stream.flush();
        }
        let mut last_event = std::time::Instant::now();
        loop {
            match rx.recv_timeout(Duration::from_millis(500)) {
                Ok(chunk) => {
                    let formatted = format!("data: {}\n\n", serde_json::json!({ "text": chunk }));
                    if stream.write_all(formatted.as_bytes()).is_err() || stream.flush().is_err() {
                        break;
                    }
                    last_event = std::time::Instant::now();
                }
                Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {
                    if last_event.elapsed() >= Duration::from_secs(15) {
                        if stream.write_all(b": keep-alive\n\n").is_err() || stream.flush().is_err() {
                            break;
                        }
                        last_event = std::time::Instant::now();
                    }
                }
                Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => {
                    break;
                }
            }
        }
        return;
    }

    // All remaining endpoints require token auth (no loopback or open-route bypass).
    if !authed {
        rate_limiter.record_failed_auth(client_ip);
        respond_gateway_json(
            request,
            401,
            json!({ "error": "invalid or missing x-superconsole-token or bearer token" }).to_string(),
            matched_cors_origin.as_deref(),
        );
        return;
    }

    if method == "POST" && (path == "/api/terminal/ticket" || path == "/terminal/ticket") {
        let mut buf = String::new();
        let _ = request.as_reader().read_to_string(&mut buf);
        let payload: Value = serde_json::from_str(&buf).unwrap_or(Value::Null);
        let session_id = payload["sessionId"]
            .as_str()
            .or_else(|| payload["session_id"].as_str())
            .map(|s| s.to_string())
            .or_else(|| extract_query_param(&url, &["sessionId", "session_id"]))
            .unwrap_or_default();
        if session_id.trim().is_empty() {
            respond_gateway_json(
                request,
                400,
                json!({ "error": "Missing sessionId" }).to_string(),
                matched_cors_origin.as_deref(),
            );
            return;
        }
        let ticket = issue_sse_ticket(session_id.trim());
        respond_gateway_json(
            request,
            200,
            json!({
                "ticket": ticket,
                "sessionId": session_id.trim(),
                "expiresIn": SSE_TICKET_TTL_SECS
            })
            .to_string(),
            matched_cors_origin.as_deref(),
        );
        return;
    }

    if method == "POST" && (path == "/api/chat/stream" || path == "/chat/stream") {
                let mut buf = String::new();
                let _ = request.as_reader().read_to_string(&mut buf);
                match serde_json::from_str::<Value>(&buf) {
                    Ok(payload) => {
                        let session_id = payload["sessionId"]
                            .as_str()
                            .or_else(|| payload["session_id"].as_str())
                            .map(|s| s.to_string());
                        let workspace_id = payload["workspaceId"]
                            .as_i64()
                            .or_else(|| payload["workspace_id"].as_i64())
                            .unwrap_or(0);
                        let provider = payload["provider"].as_str().unwrap_or("gemini").to_string();
                        let model = payload["model"].as_str().unwrap_or("gemini-2.5-flash").to_string();
                        let agent_name = payload["agentName"]
                            .as_str()
                            .or_else(|| payload["agent_name"].as_str())
                            .map(|s| s.to_string());

                        let messages: Vec<crate::chat::ChatMsg> = payload["messages"]
                            .as_array()
                            .map(|arr| {
                                arr.iter().filter_map(|m| {
                                    Some(crate::chat::ChatMsg {
                                        role: m["role"].as_str()?.to_string(),
                                        content: m["content"].as_str()?.to_string(),
                                    })
                                }).collect()
                            })
                            .unwrap_or_default();

                        let req_id = format!("chat-stream-{}", ulid::Ulid::new().to_string());
                        let rx = crate::chat::subscribe_chat_stream(&req_id);

                        // Broadcast remote-chat-start to desktop Mac window so it displays the user prompt & starts streaming!
                        if let Some(ref sid) = session_id {
                            let _ = app.emit("remote-chat-start", json!({ "sessionId": sid, "requestId": req_id }));
                            let _ = app.emit("chat-refresh", json!({ "sessionId": sid }));
                        }

                        let app_clone = app.clone();
                        let req_id_spawn = req_id.clone();
                        tauri::async_runtime::spawn(async move {
                            let res = crate::chat::chat_send(
                                app_clone,
                                req_id_spawn.clone(),
                                workspace_id,
                                session_id,
                                provider,
                                model,
                                messages,
                                Some("auto".into()),
                                None,
                                agent_name,
                            ).await;
                            if let Err(e) = res {
                                crate::chat::broadcast_chat_error(&req_id_spawn, &e);
                            }
                        });

                        let mut headers = vec![
                            tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"text/event-stream"[..]).unwrap(),
                            tiny_http::Header::from_bytes(&b"Cache-Control"[..], &b"no-cache"[..]).unwrap(),
                        ];
                        headers.extend(build_cors_headers(matched_cors_origin.as_deref()));
                        let empty_res = tiny_http::Response::new(
                            tiny_http::StatusCode(200),
                            headers,
                            std::io::empty(),
                            Some(0),
                            None,
                        );
                        let mut stream = request.upgrade("sse", empty_res);
                        use std::io::Write;
                        let _ = stream.write_all(b": connected\n\n");
                        let _ = stream.flush();
                        let mut last_event = std::time::Instant::now();
                        loop {
                            match rx.recv_timeout(Duration::from_millis(500)) {
                                Ok(crate::chat::ChatStreamEvent::Token(tok)) => {
                                    let formatted = format!("data: {}\n\n", serde_json::json!({ "token": tok }));
                                    if stream.write_all(formatted.as_bytes()).is_err() || stream.flush().is_err() {
                                        break;
                                    }
                                    last_event = std::time::Instant::now();
                                }
                                Ok(crate::chat::ChatStreamEvent::Done) => {
                                    let _ = stream.write_all(b"data: {\"done\":true}\n\n");
                                    let _ = stream.flush();
                                    break;
                                }
                                Ok(crate::chat::ChatStreamEvent::Error(err)) => {
                                    let formatted = format!("data: {}\n\n", serde_json::json!({ "error": err, "done": true }));
                                    let _ = stream.write_all(formatted.as_bytes());
                                    let _ = stream.flush();
                                    break;
                                }
                                Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {
                                    if last_event.elapsed() >= Duration::from_secs(15) {
                                        if stream.write_all(b": keep-alive\n\n").is_err() || stream.flush().is_err() {
                                            break;
                                        }
                                        last_event = std::time::Instant::now();
                                    }
                                }
                                Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => {
                                    break;
                                }
                            }
                        }
                        return;
                    }
                    Err(e) => {
                        respond_gateway_json(
                            request,
                            400,
                            json!({ "error": format!("invalid JSON: {}", e) }).to_string(),
                            matched_cors_origin.as_deref(),
                        );
                        return;
                    }
                }
            }

            let (status, body) = if method == "GET" && path == "/api/handshake" {
                let (hostname, machine_id) = {
                    let db = app.state::<Db>();
                    (db.get_machine_hostname(), db.get_or_create_machine_id())
                };
                (
                    200,
                    json!({
                        "ok": true,
                        "machineId": machine_id,
                        "hostname": hostname,
                        "os": std::env::consts::OS,
                        "version": "0.0.7",
                        "serverTime": chrono::Utc::now().to_rfc3339()
                    })
                    .to_string(),
                )
            } else if method == "POST" && path == "/api/remote/sync" {
                let mut buf = String::new();
                let _ = request.as_reader().read_to_string(&mut buf);
                let payload: Value = serde_json::from_str(&buf).unwrap_or(Value::Null);

                let db = app.state::<Db>();

                // 1. If companion sent client device info, register it in host's devices table
                if let Some(client) = payload.get("client_device") {
                    let dev_id = client["id"].as_str().unwrap_or_default();
                    let dev_name = client["name"].as_str().unwrap_or("Remote Companion");
                    let dev_os = client["os"].as_str().unwrap_or("ios");
                    let dev_arch = client["arch"].as_str().unwrap_or("aarch64");
                    let client_ip_str = client["ip_address"].as_str().map(|s| s.to_string())
                        .unwrap_or_else(|| client_ip.to_string());
                    let dev_port = client["port"].as_u64().unwrap_or(4665) as i64;

                    if !dev_id.is_empty() {
                        if let Ok(conn) = db.0.lock() {
                            let _ = conn.execute(
                                "INSERT INTO devices (id, org_id, user_id, name, os, arch, ip_address, port, is_online, is_current_machine, last_seen_at)
                                 VALUES (?1, 'personal', '', ?2, ?3, ?4, ?5, ?6, 1, 0, datetime('now'))
                                 ON CONFLICT(id) DO UPDATE SET
                                   name = excluded.name,
                                   os = excluded.os,
                                   arch = excluded.arch,
                                   ip_address = COALESCE(excluded.ip_address, devices.ip_address),
                                   port = excluded.port,
                                   is_online = 1,
                                   last_seen_at = datetime('now')",
                                rusqlite::params![
                                    dev_id,
                                    dev_name,
                                    dev_os,
                                    dev_arch,
                                    client_ip_str,
                                    dev_port,
                                ],
                            );
                        }

                        // 1b. Ingest client records (2-way sync from companion)
                        let client_id_str = dev_id.to_string();

                        // Workspaces
                        if let Some(client_ws) = payload.get("workspaces").and_then(|w| w.as_array()) {
                            if let Ok(conn) = db.0.lock() {
                                for ws in client_ws {
                                    if let Some(pid) = ws["project_id"].as_str().or_else(|| ws["projectId"].as_str()) {
                                        let ws_name = ws["name"].as_str().unwrap_or("Workspace");
                                        let ws_path = ws["path"].as_str().unwrap_or(ws_name);
                                        let ws_cli = ws["cli"].as_str().unwrap_or("claude");
                                        let existing: Option<i64> = conn.query_row("SELECT id FROM workspaces WHERE project_id = ?1", [pid], |r| r.get(0)).ok();
                                        if let Some(eid) = existing {
                                            let _ = conn.execute("UPDATE workspaces SET name = ?1, cli = ?2 WHERE id = ?3", rusqlite::params![ws_name, ws_cli, eid]);
                                        } else {
                                            let _ = conn.execute(
                                                "INSERT INTO workspaces (name, path, cli, organization_id, org_id, project_id, local_path_hint) VALUES (?1, ?2, ?3, 1, 'personal', ?4, ?5)",
                                                rusqlite::params![ws_name, ws_path, ws_cli, pid, ws_path],
                                            );
                                        }
                                    }
                                }
                            }
                        }

                        // Inbox
                        if let Some(client_inbox) = payload.get("inbox").and_then(|i| i.as_array()) {
                            if let Ok(conn) = db.0.lock() {
                                let _guard = crate::device_sync::LoopGuard::enter(&conn);
                                let remote_sync_ids: Vec<&str> = client_inbox.iter().filter_map(|item| item["sync_id"].as_str().filter(|s| !s.is_empty())).collect();
                                let remote_ids: Vec<i64> = client_inbox.iter().filter_map(|item| item["id"].as_i64()).collect();
                                if !remote_sync_ids.is_empty() {
                                    let placeholders = remote_sync_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
                                    let delete_sql = format!(
                                        "DELETE FROM inbox WHERE device_id = ?1 AND id NOT IN (SELECT local_pk FROM sync_row_ids WHERE table_name = 'inbox' AND sync_id IN ({}))",
                                        placeholders
                                    );
                                    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(client_id_str.clone())];
                                    for sid in &remote_sync_ids { params.push(Box::new(*sid)); }
                                    let params_ref: Vec<&dyn rusqlite::ToSql> = params.iter().map(|b| b.as_ref()).collect();
                                    let _ = conn.execute(&delete_sql, params_ref.as_slice());
                                } else if !remote_ids.is_empty() {
                                    let placeholders = remote_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
                                    let delete_sql = format!("DELETE FROM inbox WHERE device_id = ?1 AND id NOT IN ({})", placeholders);
                                    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(client_id_str.clone())];
                                    for rid in &remote_ids { params.push(Box::new(*rid)); }
                                    let params_ref: Vec<&dyn rusqlite::ToSql> = params.iter().map(|b| b.as_ref()).collect();
                                    let _ = conn.execute(&delete_sql, params_ref.as_slice());
                                } else {
                                    let _ = conn.execute("DELETE FROM inbox WHERE device_id = ?1", rusqlite::params![client_id_str]);
                                }

                                for item in client_inbox {
                                    let pid = item["project_id"].as_str();
                                    let ws_id = if let Some(p) = pid {
                                        conn.query_row("SELECT id FROM workspaces WHERE project_id = ?1", [p], |r| r.get(0)).unwrap_or(1)
                                    } else {
                                        item["workspace_id"].as_i64().unwrap_or(1)
                                    };
                                    let title = item["title"].as_str().unwrap_or("");
                                    let output = item["output"].as_str().unwrap_or("");
                                    let status = item["status"].as_str().unwrap_or("unread");
                                    let created_at = item["created_at"].as_str().unwrap_or("");
                                    let approval_id = item["approval_id"].as_str();
                                    let worktree_id = item["worktree_id"].as_str();
                                    let user_id = item["user_id"].as_str();
                                    let sync_id = item["sync_id"].as_str().filter(|s| !s.is_empty());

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

                                    if let Some(pk) = existing_pk {
                                        let safe_title = Db::redact_sensitive_patterns(title);
                                        let safe_output = Db::redact_sensitive_patterns(output);
                                        let _ = conn.execute(
                                            "UPDATE inbox SET workspace_id = ?1, job_id = ?2, title = ?3, output = ?4, status = ?5, approval_id = ?6, project_id = ?7, worktree_id = ?8, device_id = ?9, user_id = ?10 WHERE id = ?11",
                                            rusqlite::params![
                                                ws_id, item["job_id"].as_i64(), safe_title, safe_output, status, approval_id, pid, worktree_id, client_id_str, user_id, pk
                                            ],
                                        );
                                    } else {
                                        let ts = if created_at.is_empty() { "datetime('now')" } else { created_at };
                                        if let Ok(new_pk) = Db::insert_inbox_conn(
                                            &conn,
                                            ws_id,
                                            item["job_id"].as_i64(),
                                            title,
                                            output,
                                            status,
                                            Some(ts),
                                            approval_id,
                                            None,
                                            pid,
                                            Some(&client_id_str),
                                            worktree_id,
                                            user_id,
                                        ) {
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
                            }
                        }

                        // Tasks
                        if let Some(client_tasks) = payload.get("tasks").and_then(|t| t.as_array()) {
                            if let Ok(conn) = db.0.lock() {
                                let _guard = crate::device_sync::LoopGuard::enter(&conn);
                                let remote_sync_ids: Vec<&str> = client_tasks.iter().filter_map(|item| item["sync_id"].as_str().filter(|s| !s.is_empty())).collect();
                                let remote_ids: Vec<i64> = client_tasks.iter().filter_map(|item| item["id"].as_i64()).collect();
                                if !remote_sync_ids.is_empty() {
                                    let placeholders = remote_sync_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
                                    let delete_sql = format!(
                                        "DELETE FROM tasks WHERE device_id = ?1 AND id NOT IN (SELECT local_pk FROM sync_row_ids WHERE table_name = 'tasks' AND sync_id IN ({}))",
                                        placeholders
                                    );
                                    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(client_id_str.clone())];
                                    for sid in &remote_sync_ids { params.push(Box::new(*sid)); }
                                    let params_ref: Vec<&dyn rusqlite::ToSql> = params.iter().map(|b| b.as_ref()).collect();
                                    let _ = conn.execute(&delete_sql, params_ref.as_slice());
                                } else if !remote_ids.is_empty() {
                                    let placeholders = remote_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
                                    let delete_sql = format!("DELETE FROM tasks WHERE device_id = ?1 AND id NOT IN ({})", placeholders);
                                    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(client_id_str.clone())];
                                    for rid in &remote_ids { params.push(Box::new(*rid)); }
                                    let params_ref: Vec<&dyn rusqlite::ToSql> = params.iter().map(|b| b.as_ref()).collect();
                                    let _ = conn.execute(&delete_sql, params_ref.as_slice());
                                } else {
                                    let _ = conn.execute("DELETE FROM tasks WHERE device_id = ?1", rusqlite::params![client_id_str]);
                                }

                                for task in client_tasks {
                                    let pid = task["project_id"].as_str();
                                    let ws_id = if let Some(p) = pid {
                                        conn.query_row("SELECT id FROM workspaces WHERE project_id = ?1", [p], |r| r.get(0)).unwrap_or(1)
                                    } else {
                                        task["workspace_id"].as_i64().unwrap_or(1)
                                    };
                                    let session_id = task["session_id"].as_str();
                                    let created_at = task["created_at"].as_str().unwrap_or("");
                                    let updated_at = task["updated_at"].as_str().unwrap_or("");
                                    let sync_id = task["sync_id"].as_str().filter(|s| !s.is_empty());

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
                                                ws_id, task["title"].as_str().unwrap_or(""), task["description"].as_str().unwrap_or(""),
                                                task["status"].as_str().unwrap_or("backlog"), task["priority"].as_str().unwrap_or("medium"),
                                                task["assignee"].as_str().unwrap_or(""), task["labels"].as_str().unwrap_or("[]"),
                                                task["source"].as_str().unwrap_or("companion"), task["target_mode"].as_str().unwrap_or("direct"),
                                                task["target_branch"].as_str(), session_id,
                                                if updated_at.is_empty() { "datetime('now')" } else { updated_at },
                                                task["worktree_id"].as_str(), task["run_mode"].as_str().unwrap_or("cli"),
                                                task["default_cli"].as_str().unwrap_or(""), task["default_provider"].as_str().unwrap_or(""),
                                                task["default_model"].as_str().unwrap_or(""), task["effort"].as_str().unwrap_or(""),
                                                pid, client_id_str, task["user_id"].as_str(), pk
                                            ],
                                        );
                                    } else {
                                        let _ = conn.execute(
                                            "INSERT INTO tasks (workspace_id, title, description, status, priority, assignee, labels, source, target_mode, target_branch, session_id, created_at, updated_at, worktree_id, run_mode, default_cli, default_provider, default_model, effort, project_id, device_id, user_id)
                                             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22)",
                                            rusqlite::params![
                                                ws_id, task["title"].as_str().unwrap_or(""), task["description"].as_str().unwrap_or(""),
                                                task["status"].as_str().unwrap_or("backlog"), task["priority"].as_str().unwrap_or("medium"),
                                                task["assignee"].as_str().unwrap_or(""), task["labels"].as_str().unwrap_or("[]"),
                                                task["source"].as_str().unwrap_or("companion"), task["target_mode"].as_str().unwrap_or("direct"),
                                                task["target_branch"].as_str(), session_id,
                                                if created_at.is_empty() { "datetime('now')" } else { created_at },
                                                if updated_at.is_empty() { "datetime('now')" } else { updated_at },
                                                task["worktree_id"].as_str(), task["run_mode"].as_str().unwrap_or("cli"),
                                                task["default_cli"].as_str().unwrap_or(""), task["default_provider"].as_str().unwrap_or(""),
                                                task["default_model"].as_str().unwrap_or(""), task["effort"].as_str().unwrap_or(""),
                                                pid, client_id_str, task["user_id"].as_str(),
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
                        }

                        // Chat Sessions
                        if let Some(client_cs) = payload.get("chat_sessions").and_then(|c| c.as_array()) {
                            if let Ok(conn) = db.0.lock() {
                                let remote_ids: Vec<&str> = client_cs.iter().filter_map(|item| item["id"].as_str()).collect();
                                if !remote_ids.is_empty() {
                                    let placeholders = remote_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
                                    let delete_sql = format!("DELETE FROM chat_sessions WHERE device_id = ?1 AND id NOT IN ({})", placeholders);
                                    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(client_id_str.clone())];
                                    for rid in &remote_ids { params.push(Box::new(*rid)); }
                                    let params_ref: Vec<&dyn rusqlite::ToSql> = params.iter().map(|b| b.as_ref()).collect();
                                    let _ = conn.execute(&delete_sql, params_ref.as_slice());
                                } else {
                                    let _ = conn.execute("DELETE FROM chat_sessions WHERE device_id = ?1", rusqlite::params![client_id_str]);
                                }

                                for cs in client_cs {
                                    if let Some(id) = cs["id"].as_str().filter(|s| !s.is_empty()) {
                                        let pid = cs["project_id"].as_str().unwrap_or("");
                                        let ws_id = conn.query_row("SELECT id FROM workspaces WHERE project_id = ?1", [pid], |r| r.get(0)).unwrap_or(1);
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
                                               device_id = excluded.device_id,
                                               updated_at = excluded.updated_at",
                                            rusqlite::params![
                                                id, ws_id, pid, cs["name"].as_str(), cs["is_star"].as_i64().unwrap_or(0),
                                                cs["tokens_prompt"].as_i64().unwrap_or(0), cs["tokens_completion"].as_i64().unwrap_or(0),
                                                cs["tokens_reasoning"].as_i64().unwrap_or(0), cs["cost_usd"].as_f64().unwrap_or(0.0),
                                                cs["model"].as_str().unwrap_or(""), cs["provider"].as_str().unwrap_or(""),
                                                cs["user_id"].as_str(), client_id_str,
                                                cs["created_at"].as_str().unwrap_or(""), cs["updated_at"].as_str().unwrap_or(""),
                                            ],
                                        );
                                    }
                                }
                            }
                        }

                        // Session History
                        if let Some(client_sh) = payload.get("session_history").and_then(|s| s.as_array()) {
                            if let Ok(conn) = db.0.lock() {
                                let remote_ids: Vec<&str> = client_sh.iter().filter_map(|item| item["session_id"].as_str()).collect();
                                if !remote_ids.is_empty() {
                                    let placeholders = remote_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
                                    let delete_sql = format!("DELETE FROM session_history WHERE device_id = ?1 AND session_id NOT IN ({})", placeholders);
                                    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(client_id_str.clone())];
                                    for rid in &remote_ids { params.push(Box::new(*rid)); }
                                    let params_ref: Vec<&dyn rusqlite::ToSql> = params.iter().map(|b| b.as_ref()).collect();
                                    let _ = conn.execute(&delete_sql, params_ref.as_slice());
                                } else {
                                    let _ = conn.execute("DELETE FROM session_history WHERE device_id = ?1", rusqlite::params![client_id_str]);
                                }

                                for sh in client_sh {
                                    if let Some(sess_id) = sh["session_id"].as_str().filter(|s| !s.is_empty()) {
                                        let pid = sh["project_id"].as_str();
                                        let ws_id = if let Some(p) = pid {
                                            conn.query_row("SELECT id FROM workspaces WHERE project_id = ?1", [p], |r| r.get(0)).unwrap_or(1)
                                        } else {
                                            sh["workspace_id"].as_i64().unwrap_or(1)
                                        };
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
                                                    provider = COALESCE(NULLIF(?8, ''), provider)
                                                 WHERE id = ?9",
                                                rusqlite::params![
                                                    sh["tokens_prompt"].as_i64().unwrap_or(0),
                                                    sh["tokens_completion"].as_i64().unwrap_or(0),
                                                    sh["tokens_reasoning"].as_i64().unwrap_or(0),
                                                    sh["cost_usd"].as_f64().unwrap_or(0.0),
                                                    sh["ended_at"].as_str(),
                                                    sh["label"].as_str(),
                                                    sh["model"].as_str().unwrap_or(""),
                                                    sh["provider"].as_str().unwrap_or(""),
                                                    existing_id,
                                                ],
                                            );
                                        } else {
                                            let _ = conn.execute(
                                                "INSERT INTO session_history (workspace_id, project_id, session_id, cli, label, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, model, provider, user_id, device_id, started_at, ended_at)
                                                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
                                                rusqlite::params![
                                                    ws_id, pid, sess_id, sh["cli"].as_str().unwrap_or("chat"),
                                                    sh["label"].as_str(), sh["tokens_prompt"].as_i64().unwrap_or(0),
                                                    sh["tokens_completion"].as_i64().unwrap_or(0),
                                                    sh["tokens_reasoning"].as_i64().unwrap_or(0),
                                                    sh["cost_usd"].as_f64().unwrap_or(0.0), sh["model"].as_str().unwrap_or(""),
                                                    sh["provider"].as_str().unwrap_or(""), sh["user_id"].as_str(),
                                                    client_id_str, sh["started_at"].as_str().unwrap_or(""), sh["ended_at"].as_str(),
                                                ],
                                            );
                                        }
                                    }
                                }
                            }
                        }

                        let _ = app.emit("devices-changed", ());
                    }
                }

                // 2. Return host device info and workspaces with their real macOS paths
                let host_id = db.get_or_create_machine_id();
                let host_name = db.get_machine_hostname();
                let workspaces = db.list_workspaces().unwrap_or_default();

                let (host_inbox, host_tasks, host_cs, host_sh) = if let Ok(conn) = db.0.lock() {
                    let _ = conn.execute_batch(
                        "INSERT OR IGNORE INTO sync_row_ids (table_name, local_pk, sync_id, created_at)
                         SELECT 'inbox', id, lower(hex(randomblob(16))), CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)
                         FROM inbox;
                         INSERT OR IGNORE INTO sync_row_ids (table_name, local_pk, sync_id, created_at)
                         SELECT 'tasks', id, lower(hex(randomblob(16))), CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)
                         FROM tasks;"
                    );

                    let i_list = conn.prepare("SELECT i.id, i.workspace_id, i.job_id, i.title, i.output, i.status, i.created_at, i.approval_id, i.project_id, i.worktree_id, i.device_id, i.user_id, COALESCE(s.sync_id, '') FROM inbox i LEFT JOIN sync_row_ids s ON s.table_name = 'inbox' AND s.local_pk = i.id ORDER BY i.created_at DESC LIMIT 200")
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

                    let t_list = conn.prepare("SELECT t.id, t.workspace_id, t.title, t.description, t.status, t.priority, t.assignee, t.labels, t.source, t.target_mode, t.target_branch, t.session_id, t.created_at, t.updated_at, t.worktree_id, t.run_mode, t.default_cli, t.default_provider, t.default_model, t.effort, t.project_id, t.device_id, t.user_id, COALESCE(s.sync_id, '') FROM tasks t LEFT JOIN sync_row_ids s ON s.table_name = 'tasks' AND s.local_pk = t.id ORDER BY t.id DESC LIMIT 200")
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

                    (i_list, t_list, cs_list, sh_list)
                } else {
                    (vec![], vec![], vec![], vec![])
                };

                (
                    200,
                    json!({
                        "ok": true,
                        "host_device": {
                            "id": host_id,
                            "name": host_name,
                            "os": std::env::consts::OS,
                            "arch": std::env::consts::ARCH,
                            "port": DEFAULT_HTTP_PORT,
                            "is_online": 1,
                            "is_current_machine": 0
                        },
                        "workspaces": workspaces,
                        "inbox": host_inbox,
                        "tasks": host_tasks,
                        "chat_sessions": host_cs,
                        "session_history": host_sh,
                    }).to_string(),
                )
            } else if method == "GET" && (path == "/api/inbox" || path == "/inbox") {
                let db = app.state::<Db>();
                match db.list_inbox() {
                    Ok(items) => (200, serde_json::to_string(&items).unwrap_or_default()),
                    Err(e) => (500, json!({ "error": sanitize_gateway_error("list inbox", &e) }).to_string()),
                }
            } else if method == "GET" && (path == "/api/sessions" || path == "/sessions") {
                let db = app.state::<Db>();
                let (status, body) = if let Ok(conn) = db.0.lock() {
                    let sh_list = conn.prepare("SELECT workspace_id, project_id, session_id, cli, label, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, model, provider, user_id, device_id, started_at, ended_at FROM session_history WHERE is_archived = 0 ORDER BY started_at DESC LIMIT 100")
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

                    let cs_list = conn.prepare("SELECT id, workspace_id, project_id, name, is_star, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, model, provider, user_id, device_id, created_at, updated_at FROM chat_sessions WHERE is_archived = 0 ORDER BY updated_at DESC LIMIT 100")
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

                    (200, json!({ "session_history": sh_list, "chat_sessions": cs_list }).to_string())
                } else {
                    (500, json!({ "error": "db lock failed" }).to_string())
                };
                (status, body)
            } else if method == "GET" && (path == "/api/resources" || path == "/resources") {
                match crate::system_monitor::get_system_resources() {
                    Ok(metrics) => (200, serde_json::to_string(&metrics).unwrap_or_default()),
                    Err(e) => (500, json!({ "error": sanitize_gateway_error("resources", &e) }).to_string()),
                }
            } else if method == "GET" && (path == "/api/quotas" || path == "/quotas") {
                let quotas = tauri::async_runtime::block_on(crate::subscription_quota::get_subscription_quotas());
                match quotas {
                    Ok(q) => (200, serde_json::to_string(&q).unwrap_or_default()),
                    Err(e) => (500, json!({ "error": sanitize_gateway_error("quotas", &e) }).to_string()),
                }
            } else if method == "GET" && (path == "/api/workspaces" || path == "/workspaces") {
                let db = app.state::<Db>();
                match db.list_workspaces() {
                    Ok(ws) => (200, serde_json::to_string(&ws).unwrap_or_default()),
                    Err(e) => (500, json!({ "error": sanitize_gateway_error("list workspaces", &e) }).to_string()),
                }
            } else if method == "GET" && (path == "/api/bots/approvals" || path == "/bots/approvals" || path == "/api/bots/pending") {
                let db = app.state::<Db>();
                let conn = db.0.lock().unwrap();
                let stmt_res = conn.prepare(
                    "SELECT id, workspace_id, agent_id, session_id, tool_name, tool_args, summary, status, created_at
                     FROM bot_approvals WHERE status = 'pending' ORDER BY created_at DESC LIMIT 50"
                );
                match stmt_res {
                    Ok(mut stmt) => {
                        let rows = stmt.query_map([], |r| {
                            Ok(json!({
                                "id": r.get::<_, String>(0)?,
                                "workspaceId": r.get::<_, i64>(1)?,
                                "agentId": r.get::<_, String>(2)?,
                                "sessionId": r.get::<_, Option<String>>(3)?,
                                "toolName": r.get::<_, String>(4)?,
                                "toolArgs": r.get::<_, String>(5)?,
                                "summary": r.get::<_, String>(6)?,
                                "status": r.get::<_, String>(7)?,
                                "createdAt": r.get::<_, String>(8)?,
                            }))
                        });
                        match rows {
                            Ok(mapped) => {
                                let list: Vec<Value> = mapped.filter_map(Result::ok).collect();
                                (200, json!(list).to_string())
                            }
                            Err(e) => (500, json!({ "error": sanitize_gateway_error("query approvals", &e.to_string()) }).to_string()),
                        }
                    }
                    Err(e) => (500, json!({ "error": sanitize_gateway_error("prepare approvals", &e.to_string()) }).to_string()),
                }
            } else if method == "POST" && (path == "/api/bots/approve" || path == "/bots/approve") {
                let mut buf = String::new();
                let _ = request.as_reader().read_to_string(&mut buf);
                match serde_json::from_str::<Value>(&buf) {
                    Ok(payload) => {
                        let approval_id = payload["approvalId"]
                            .as_str()
                            .or_else(|| payload["approval_id"].as_str())
                            .unwrap_or("");
                        let approved = payload["approved"].as_bool().unwrap_or(true);
                        let always = payload["always"]
                            .as_bool()
                            .or_else(|| payload["alwaysAllow"].as_bool())
                            .unwrap_or(false);
                        let reason = payload["reason"].as_str();

                        let db = app.state::<Db>();
                        match db.resolve_bot_approval_with_options(
                            approval_id,
                            approved,
                            reason,
                            always,
                            "mobile",
                        ) {
                            Ok(resolved) => {
                                if resolved {
                                    (200, json!({ "ok": true, "resolved": true }).to_string())
                                } else {
                                    (409, json!({ "ok": false, "message": "Approval already decided" }).to_string())
                                }
                            }
                            Err(e) => (500, json!({ "error": sanitize_gateway_error("resolve approval", &e) }).to_string()),
                        }
                    }
                    Err(_) => (400, json!({ "error": "invalid JSON" }).to_string()),
                }
            } else if method == "POST" && (path == "/api/trigger" || path == "/trigger" || path.starts_with("/api/webhooks")) {
                let mut buf = String::new();
                let _ = request.as_reader().read_to_string(&mut buf);
                match serde_json::from_str::<Value>(&buf) {
                    Ok(payload) => {
                        // Check if payload specified a job_id or job number
                        let job_id_opt = payload.get("job_id")
                            .and_then(|v| v.as_i64())
                            .or_else(|| payload.get("job").and_then(|v| v.as_i64()))
                            .or_else(|| {
                                // Or parse from URL path /api/webhooks/:job_id
                                path.strip_prefix("/api/webhooks/")
                                    .and_then(|id_str| id_str.trim().parse::<i64>().ok())
                            });

                        if let Some(jid) = job_id_opt {
                            let db = app.state::<Db>();
                            match db.get_job(jid) {
                                Ok(job) => {
                                    let current_dev_id = db.get_or_create_device_id();
                                    if current_dev_id.is_empty() || job.device_id.as_deref() != Some(&current_dev_id) {
                                        (
                                            403,
                                            json!({
                                                "error": format!("Job {} belongs to another device ({}) or is unassigned; run from owner or claim here", jid, job.device_id.unwrap_or_else(|| "unassigned".into()))
                                            }).to_string(),
                                        )
                                    } else {
                                        let result = tauri::async_runtime::block_on(
                                            scheduler::run_job(&app, job)
                                        );
                                        match result {
                                            Ok(_) => (
                                                200,
                                                json!({ "ok": true, "job_id": jid, "message": "Automation triggered successfully" }).to_string(),
                                            ),
                                            Err(e) => (500, json!({ "error": sanitize_gateway_error("run job", &e) }).to_string()),
                                        }
                                    }
                                }
                                Err(e) => (404, json!({ "error": sanitize_gateway_error("lookup job", &e.to_string()) }).to_string()),
                            }
                        } else {
                            let ws_name = payload["workspace"].as_str().unwrap_or("");
                            let command = payload["command"].as_str().unwrap_or("");
                            if ws_name.is_empty() || command.is_empty() {
                                (
                                    400,
                                    json!({ "error": "expected { workspace, command } or { job_id }" }).to_string(),
                                )
                            } else {
                                let ws = {
                                    let db = app.state::<Db>();
                                    db.find_workspace_by_name(ws_name)
                                };
                                match ws {
                                    Ok(ws) => {
                                        let result = tauri::async_runtime::block_on(
                                            scheduler::exec_in_workspace(
                                                &app,
                                                ws.id,
                                                command,
                                                "HTTP trigger",
                                                None,
                                            ),
                                        );
                                        match result {
                                            Ok(output) => (
                                                200,
                                                json!({ "ok": true, "output": output }).to_string(),
                                            ),
                                            Err(e) => (500, json!({ "error": sanitize_gateway_error("exec command", &e) }).to_string()),
                                        }
                                    }
                                    Err(e) => (404, json!({ "error": sanitize_gateway_error("workspace lookup", &e) }).to_string()),
                                }
                            }
                        }
                    }
                    Err(_) => (400, json!({ "error": "invalid json" }).to_string()),
                }
            } else if method == "POST" && (path == "/api/terminal/input" || path == "/terminal/input") {
                let mut buf = String::new();
                let _ = request.as_reader().read_to_string(&mut buf);
                match serde_json::from_str::<Value>(&buf) {
                    Ok(payload) => {
                        let session_id = payload["sessionId"]
                            .as_str()
                            .or_else(|| payload["session_id"].as_str())
                            .unwrap_or("");
                        let data = payload["data"].as_str().unwrap_or("");
                        let pty_mgr = app.state::<crate::pty::SessionManager>();
                        match crate::pty::write_session(&pty_mgr, session_id, data) {
                            Ok(()) => (200, json!({ "ok": true }).to_string()),
                            Err(e) => (500, json!({ "error": sanitize_gateway_error("terminal write", &e) }).to_string()),
                        }
                    }
                    Err(_) => (400, json!({ "error": "invalid JSON" }).to_string()),
                }
            } else if method == "POST" && (path == "/api/terminal/open-tab" || path == "/api/remote/open-tab" || path == "/open-tab") {
                let mut buf = String::new();
                let _ = request.as_reader().read_to_string(&mut buf);
                match serde_json::from_str::<Value>(&buf) {
                    Ok(payload) => {
                        let ws_id = payload["workspaceId"]
                            .as_i64()
                            .or_else(|| payload["workspace_id"].as_i64())
                            .unwrap_or(0);
                        let cli = payload["cli"]
                            .as_str()
                            .unwrap_or("antigravity");
                        let session_id = payload["sessionId"]
                            .as_str()
                            .or_else(|| payload["session_id"].as_str())
                            .map(|s| s.to_string())
                            .unwrap_or_else(|| format!("{}:{}-{}", ws_id, cli, chrono::Utc::now().timestamp_millis()));
                        let worktree_path = payload["worktreePath"]
                            .as_str()
                            .or_else(|| payload["worktree_path"].as_str());

                        let proj_id = payload["projectId"]
                            .as_str()
                            .or_else(|| payload["project_id"].as_str());

                        let db = app.state::<Db>();
                        let resolved_ws_id = if let Some(pid) = proj_id {
                            db.list_workspaces()
                                .ok()
                                .and_then(|list| list.into_iter().find(|w| w.project_id.as_deref() == Some(pid)).map(|w| w.id))
                                .unwrap_or(ws_id)
                        } else {
                            ws_id
                        };

                        let target_win = app.get_webview_window("main")
                            .or_else(|| {
                                let windows = app.webview_windows();
                                windows.into_iter().next().map(|(_, w)| w)
                            });

                        if let Some(ref win) = target_win {
                            let _ = win.show();
                            #[cfg(not(any(target_os = "android", target_os = "ios")))]
                            {
                                let _ = win.unminimize();
                                let _ = win.set_focus();
                            }
                        }

                        let initial_input = payload["initialInput"]
                            .as_str()
                            .or_else(|| payload["initial_input"].as_str());

                        let _ = app.emit(
                            "remote-open-tab",
                            json!({
                                "type": "open-tab",
                                "workspaceId": resolved_ws_id,
                                "projectId": proj_id,
                                "cli": cli,
                                "sessionId": session_id,
                                "worktreePath": worktree_path,
                                "initialInput": initial_input,
                            }),
                        );
                        (200, json!({ "ok": true, "opened": true }).to_string())
                    }
                    Err(e) => (400, json!({ "error": format!("invalid JSON: {}", e) }).to_string()),
                }
            } else if method == "POST" && (path == "/api/terminal/close-tab" || path == "/api/remote/close-tab" || path == "/close-tab") {
                let mut buf = String::new();
                let _ = request.as_reader().read_to_string(&mut buf);
                match serde_json::from_str::<Value>(&buf) {
                    Ok(payload) => {
                        let ws_id = payload["workspaceId"]
                            .as_i64()
                            .or_else(|| payload["workspace_id"].as_i64())
                            .unwrap_or(0);
                        let session_id = payload["sessionId"]
                            .as_str()
                            .or_else(|| payload["session_id"].as_str())
                            .unwrap_or("");
                        let _ = app.emit(
                            "remote-close-tab",
                            json!({
                                "type": "close-tab",
                                "workspaceId": ws_id,
                                "sessionId": session_id,
                            }),
                        );
                        (200, json!({ "ok": true, "closed": true }).to_string())
                    }
                    Err(e) => (400, json!({ "error": format!("invalid JSON: {}", e) }).to_string()),
                }
            } else {
                (404, json!({ "error": "not found" }).to_string())
            };

            respond_gateway_json(
                request,
                status,
                body,
                matched_cors_origin.as_deref(),
            );
}

// ── Email trigger polling (3C) ────────────────────────────────────────────────
//
// Called from the scheduler's 30s tick loop (scheduler.rs::spawn), alongside the
// due-jobs runner. Completely independent of the Telegram long-poll, which runs in
// its own spawned task (spawn_telegram / spawn_telegram_bot).
//
// Flow per email-triggered job:
//   1. Parse trigger_config: {connector, filter, last_checked}
//   2. Resolve Gmail API key from the connected connector (cache-only)
//   3. Query Gmail Messages.list?q=<filter> after:<last_checked ISO>
//   4. For each new message: inject sender + subject as context, exec the job command
//   5. Persist updated last_checked in trigger_config so the same email never fires twice

#[derive(Debug)]
struct EmailMeta {
    sender: String,
    subject: String,
}

/// Resolve the Gmail API key for a workspace from the local connector cache.
/// Uses session_env (account→org→project cascade). Returns None if not connected.
fn gmail_api_key_for_workspace(app: &AppHandle, workspace_id: i64) -> Option<String> {
    let env = crate::connectors::session_env(app, workspace_id);
    let key = env
        .into_iter()
        .find(|(k, _)| k == "GMAIL_API_KEY")
        .map(|(_, v)| v)
        .unwrap_or_default();
    if key.is_empty() {
        None
    } else {
        Some(key)
    }
}

/// Poll Gmail for messages matching `filter` received after `since_rfc3339`.
/// Returns None on auth/network error, Some([]) if nothing new.
async fn check_gmail_for_new_emails(
    api_key: &str,
    filter: &str,
    since_rfc3339: &str,
) -> Option<Vec<EmailMeta>> {
    // Parse last_checked into a unix timestamp for Gmail's after: operator
    let after_ts = chrono::DateTime::parse_from_rfc3339(since_rfc3339)
        .map(|dt| dt.timestamp())
        .unwrap_or(0);

    let query = if filter.is_empty() {
        format!("is:unread after:{}", after_ts)
    } else {
        format!("{} after:{}", filter, after_ts)
    };

    let client = reqwest::Client::new();
    let list_resp = client
        .get("https://www.googleapis.com/gmail/v1/users/me/messages")
        .header("Authorization", format!("Bearer {}", api_key))
        .query(&[("q", &query), ("maxResults", &"10".to_string())])
        .send()
        .await
        .ok()?;

    if !list_resp.status().is_success() {
        eprintln!("Email trigger: Gmail API error {}", list_resp.status());
        return None;
    }

    let body: serde_json::Value = list_resp.json().await.ok()?;
    let messages = body["messages"].as_array()?;

    let mut out = Vec::new();
    for msg in messages.iter().take(5) {
        let msg_id = msg["id"].as_str().unwrap_or_default();
        if msg_id.is_empty() {
            continue;
        }

        // Fetch message headers (sender + subject only — no body)
        let detail_resp = client
            .get(format!(
                "https://www.googleapis.com/gmail/v1/users/me/messages/{}",
                msg_id
            ))
            .header("Authorization", format!("Bearer {}", api_key))
            .query(&[
                ("format", "metadata"),
                ("metadataHeaders", "From"),
                ("metadataHeaders", "Subject"),
            ])
            .send()
            .await
            .ok()?;

        if !detail_resp.status().is_success() {
            continue;
        }
        let detail: serde_json::Value = detail_resp.json().await.ok()?;
        let headers = detail["payload"]["headers"].as_array();
        let mut sender = String::new();
        let mut subject = String::new();
        if let Some(hdrs) = headers {
            for h in hdrs {
                match h["name"].as_str().unwrap_or("") {
                    "From" => sender = h["value"].as_str().unwrap_or("").to_string(),
                    "Subject" => subject = h["value"].as_str().unwrap_or("").to_string(),
                    _ => {}
                }
            }
        }
        out.push(EmailMeta { sender, subject });
    }
    Some(out)
}

/// Return email jobs owned by this device that should be checked
pub fn get_actionable_email_jobs(db: &Db, current_dev_id: &str) -> Vec<crate::db::Job> {
    if current_dev_id.is_empty() {
        return vec![];
    }
    db.get_jobs_by_trigger_type_for_device("email", current_dev_id)
}

/// Check all email-triggered jobs and fire the ones with new matching emails.
/// Called once per 30s tick from `scheduler::spawn`. Cache-only; never blocks Telegram.
pub async fn check_email_triggers(app: &AppHandle) {
    let db = app.state::<crate::db::Db>();
    let current_dev_id = db.get_or_create_device_id();
    let email_jobs = get_actionable_email_jobs(&db, &current_dev_id);
    if email_jobs.is_empty() {
        return;
    }

    for job in email_jobs {
        let config: serde_json::Value =
            serde_json::from_str(&job.trigger_config).unwrap_or_default();

        let filter = config["filter"].as_str().unwrap_or("").to_string();
        let last_checked = config["last_checked"]
            .as_str()
            .unwrap_or("1970-01-01T00:00:00Z")
            .to_string();
        let connector_id = config["connector"].as_str().unwrap_or("gmail").to_string();

        // Only Gmail supported in Phase 1; other connectors → skip gracefully
        if connector_id != "gmail" {
            eprintln!(
                "Email trigger: unsupported connector '{}', skipping job {}",
                connector_id, job.id
            );
            continue;
        }

        let Some(api_key) = gmail_api_key_for_workspace(app, job.workspace_id) else {
            eprintln!(
                "Email trigger: no Gmail connector for workspace {}, skipping",
                job.workspace_id
            );
            continue;
        };

        let new_emails = check_gmail_for_new_emails(&api_key, &filter, &last_checked).await;
        let Some(emails) = new_emails else {
            continue;
        };
        if emails.is_empty() {
            continue;
        }

        // Fire the job for each new email (one execution per email)
        for email in &emails {
            let context = format!(
                "New email trigger\nFrom: {}\nSubject: {}\nConnector: {}",
                email.sender, email.subject, connector_id
            );
            let command = format!("{}\n\n{}", job.command, context);
            if let Err(e) = crate::scheduler::exec_in_workspace(
                app,
                job.workspace_id,
                &command,
                &format!("email: {}", job.name),
                Some(job.id),
            )
            .await
            {
                eprintln!("Email trigger: job {} exec failed: {}", job.id, e);
            }
        }

        // Persist updated last_checked so the same emails never fire again
        let new_config = serde_json::json!({
            "connector": connector_id,
            "filter":    filter,
            "last_checked": chrono::Utc::now().to_rfc3339()
        });
        let _ = db.update_job_trigger_config(job.id, &new_config.to_string());
    }
}

// ── Remote Gateway Tauri Commands ───────────────────────────────────────────

#[tauri::command]
pub fn get_remote_gateway_info_cmd(app: AppHandle) -> Result<RemoteGatewayInfo, String> {
    let db = app.state::<Db>();
    let port = db
        .get_setting("http_port")
        .and_then(|p| p.parse::<u16>().ok())
        .unwrap_or(DEFAULT_HTTP_PORT);
    let allow_lan = gateway_allow_lan(&db);
    let token = ensure_api_token(&db);
    let token_masked = ensure_api_token_masked(&db);
    let local_ip = get_local_ip();
    let tailscale_ip = get_tailscale_ip();
    let is_running = HTTP_RUNNING.load(Ordering::SeqCst);
    let hostname = db.get_machine_hostname();

    let best_ip = if allow_lan {
        tailscale_ip
            .as_deref()
            .or(local_ip.as_deref())
            .unwrap_or("127.0.0.1")
    } else {
        "127.0.0.1"
    };
    let active_port = if is_running { port } else { 1420 };
    let pairing_url = format!("http://{}:{}/mobile", best_ip, active_port);

    Ok(RemoteGatewayInfo {
        is_running,
        port,
        allow_lan,
        token,
        token_masked,
        local_ip,
        tailscale_ip,
        pairing_url,
        hostname,
    })
}

#[tauri::command]
pub fn set_remote_gateway_enabled_cmd(
    app: AppHandle,
    enabled: bool,
    port: Option<u16>,
    allow_lan: Option<bool>,
) -> Result<RemoteGatewayInfo, String> {
    let db = app.state::<Db>();
    let prev_allow_lan = gateway_allow_lan(&db);
    db.set_setting("http_enabled", if enabled { "1" } else { "0" })
        .map_err(|e| e.to_string())?;
    if let Some(p) = port {
        db.set_setting("http_port", &p.to_string())
            .map_err(|e| e.to_string())?;
    }
    if let Some(lan) = allow_lan {
        db.set_setting("remote_allow_lan", if lan { "1" } else { "0" })
            .map_err(|e| e.to_string())?;
    }
    let next_allow_lan = gateway_allow_lan(&db);
    if !enabled {
        stop_http();
    } else if HTTP_RUNNING.load(Ordering::SeqCst) && (prev_allow_lan != next_allow_lan || port.is_some()) {
        stop_http();
        std::thread::sleep(Duration::from_millis(60));
        spawn_http(app.clone());
    } else if !HTTP_RUNNING.load(Ordering::SeqCst) {
        spawn_http(app.clone());
    }
    get_remote_gateway_info_cmd(app)
}

#[tauri::command]
pub fn regenerate_remote_token_cmd(app: AppHandle) -> Result<RemoteGatewayInfo, String> {
    let db = app.state::<Db>();
    let _ = regenerate_http_trigger_token(&db)?;
    get_remote_gateway_info_cmd(app)
}

#[tauri::command]
pub fn create_companion_token_cmd(
    app: AppHandle,
    device_name: String,
    device_id: Option<String>,
    ttl_days: Option<i64>,
) -> Result<crate::db::ApiTokenCreated, String> {
    let db = app.state::<Db>();
    db.create_companion_token(&device_name, device_id.as_deref(), ttl_days.unwrap_or(30))
}

#[tauri::command]
pub fn revoke_api_token_cmd(app: AppHandle, id: i64) -> Result<(), String> {
    let db = app.state::<Db>();
    if let Some(hashed) = db.revoke_api_token(id)? {
        evict_http_trigger_token(&hashed);
    }
    Ok(())
}

#[tauri::command]
pub async fn test_remote_host_connection_cmd(
    host_url: String,
    token: String,
) -> Result<Value, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(5))
        .build()
        .map_err(|e| e.to_string())?;

    let trimmed = host_url.trim_end_matches('/');
    let target = format!("{}/api/handshake", trimmed);

    let res = client
        .get(&target)
        .header("Authorization", format!("Bearer {}", token))
        .header("x-superconsole-token", &token)
        .send()
        .await
        .map_err(|e| format!("Failed to connect to {}: {}", target, e))?;

    if !res.status().is_success() {
        return Err(format!("Host returned status {}", res.status()));
    }

    let val = res.json::<Value>().await.map_err(|e| e.to_string())?;
    Ok(val)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::schema::localdb::provision_local_database;
    use rusqlite::Connection;

    #[test]
    fn test_remote_ip_resolution_no_panic() {
        // Must not panic on any system configuration
        let _ = get_local_ip();
        let _ = get_tailscale_ip();
    }

    #[test]
    fn test_ensure_api_token_generation_and_persistence() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();
        let db = Db(Mutex::new(conn));

        let token1 = ensure_api_token(&db);
        assert!(!token1.is_empty());
        assert!(token1.starts_with("ct"));
        assert_eq!(token1.len(), 40);

        // Second call must return the exact same token from SQLite
        let token2 = ensure_api_token(&db);
        assert_eq!(token1, token2);
    }

    #[test]
    fn test_remote_bot_approval_resolution_and_conflict() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();
        conn.execute(
            "INSERT OR REPLACE INTO workspaces (id, name, path) VALUES (1, 'Test WS', '/tmp/test_ws')",
            [],
        )
        .unwrap();
        let db = Db(Mutex::new(conn));

        let ws_id = 1;

        // 1. Insert pending approval
        let approval_id = db
            .insert_bot_approval(
                ws_id,
                "companion-bot",
                "sess-mobile-1",
                "connector_request",
                r#"{"service":"slack","action":"post_message"}"#,
                "post message to Slack #general",
            )
            .unwrap();

        // Verify linked inbox row was created with approval_id
        let inbox_items = db.list_inbox().unwrap();
        let matching_inbox = inbox_items.iter().find(|i| i.approval_id.as_deref() == Some(&approval_id));
        assert!(matching_inbox.is_some(), "Inbox item must be linked to approval");
        assert_eq!(matching_inbox.unwrap().status, "pending");

        // 2. Resolve via mobile surface
        let ok = db
            .resolve_bot_approval_with_options(
                &approval_id,
                true,
                Some("Approved from Mobile Companion via POST /api/bots/approve"),
                false,
                "mobile",
            )
            .unwrap();
        assert!(ok, "Mobile approval resolution should succeed");

        // Verify status and decided_via
        let (status, decided_via) = {
            let conn = db.0.lock().unwrap();
            conn.query_row(
                "SELECT status, decided_via FROM bot_approvals WHERE id = ?1",
                rusqlite::params![approval_id],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
            )
            .unwrap()
        };
        assert_eq!(status, "approved");
        assert_eq!(decided_via, "mobile");

        // Verify inbox item status updated to approved
        let inbox_after = db.list_inbox().unwrap();
        let item_after = inbox_after.iter().find(|i| i.approval_id.as_deref() == Some(&approval_id)).unwrap();
        assert_eq!(item_after.status, "approved");

        // 3. Duplicate resolution (e.g. from desktop or mobile retry) must fail (conflict)
        let dup = db
            .resolve_bot_approval_with_options(
                &approval_id,
                false,
                Some("Late denial"),
                false,
                "desktop",
            )
            .unwrap();
        assert!(!dup, "Duplicate decision must return false (already decided)");
    }

    #[test]
    fn test_telegram_bot_approval_and_rejection_callbacks() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        conn.execute(
            "INSERT OR REPLACE INTO workspaces (id, name, path) VALUES (1, 'tg-ws', '/tmp/tg')",
            [],
        )
        .unwrap();
        let db = Db(Mutex::new(conn));

        // 1. Test bot_approve:<approval_id>
        let app_id_1 = db
            .insert_bot_approval(
                1,
                "tg-bot",
                "sess-tg-1",
                "shell",
                r#"{"command":"git push origin main"}"#,
                "push main branch",
            )
            .unwrap();

        // Simulate Telegram callback action "bot_approve"
        let ok_1 = db
            .resolve_bot_approval_with_options(
                &app_id_1,
                true,
                Some("Approved from Telegram"),
                false,
                "telegram",
            )
            .unwrap();
        assert!(ok_1, "Telegram approve resolution should succeed");

        let (status_1, decided_via_1) = {
            let conn = db.0.lock().unwrap();
            conn.query_row(
                "SELECT status, decided_via FROM bot_approvals WHERE id = ?1",
                rusqlite::params![app_id_1],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
            )
            .unwrap()
        };
        assert_eq!(status_1, "approved");
        assert_eq!(decided_via_1, "telegram");

        // Linked inbox item status must be "approved"
        let inbox_items = db.list_inbox().unwrap();
        let item_1 = inbox_items.iter().find(|i| i.approval_id.as_deref() == Some(&app_id_1)).unwrap();
        assert_eq!(item_1.status, "approved");

        // 2. Test bot_reject:<approval_id>
        let app_id_2 = db
            .insert_bot_approval(
                1,
                "tg-bot",
                "sess-tg-2",
                "shell",
                r#"{"command":"rm -rf dist"}"#,
                "clean dist folder",
            )
            .unwrap();

        // Simulate Telegram callback action "bot_reject"
        let ok_2 = db
            .resolve_bot_approval_with_options(
                &app_id_2,
                false,
                Some("Rejected from Telegram"),
                false,
                "telegram",
            )
            .unwrap();
        assert!(ok_2, "Telegram reject resolution should succeed");

        let (status_2, decided_via_2) = {
            let conn = db.0.lock().unwrap();
            conn.query_row(
                "SELECT status, decided_via FROM bot_approvals WHERE id = ?1",
                rusqlite::params![app_id_2],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
            )
            .unwrap()
        };
        assert_eq!(status_2, "denied");
        assert_eq!(decided_via_2, "telegram");

        // Linked inbox item status must be "rejected"
        let inbox_items = db.list_inbox().unwrap();
        let item_2 = inbox_items.iter().find(|i| i.approval_id.as_deref() == Some(&app_id_2)).unwrap();
        assert_eq!(item_2.status, "rejected");

        // 3. Test approve:<inbox_id> resolution
        let app_id_3 = db
            .insert_bot_approval(
                1,
                "tg-bot",
                "sess-tg-3",
                "shell",
                r#"{"command":"npm run build"}"#,
                "build frontend",
            )
            .unwrap();

        let inbox_items = db.list_inbox().unwrap();
        let item_3 = inbox_items.iter().find(|i| i.approval_id.as_deref() == Some(&app_id_3)).unwrap();
        let inbox_id_3 = item_3.id;

        // Simulate Telegram callback action "approve" with inbox_id
        db.set_inbox_status(inbox_id_3, "approved").unwrap();
        let linked_approval = db.get_approval_id_for_inbox(inbox_id_3).unwrap();
        assert_eq!(linked_approval, app_id_3);
        let ok_3 = db
            .resolve_bot_approval_with_options(&linked_approval, true, None, false, "telegram")
            .unwrap();
        assert!(ok_3);

        // 4. Duplicate conflict resolution
        let dup = db
            .resolve_bot_approval_with_options(&app_id_3, false, None, false, "desktop")
            .unwrap();
        assert!(!dup, "Duplicate decision from desktop after Telegram must return false");
    }

    #[test]
    fn test_telegram_poller_gated_to_device_jobs() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();
        conn.execute(
            "INSERT OR REPLACE INTO workspaces (id, name, path) VALUES (1, 'WS 1', '/tmp/ws1'), (2, 'WS 2', '/tmp/ws2')",
            [],
        )
        .unwrap();

        // WS 1 has jobs belonging only to dev-other
        conn.execute(
            "INSERT INTO jobs (id, workspace_id, name, command, schedule, device_id, trigger_type, trigger_config) \
             VALUES (101, 1, 'Job 1', 'echo 1', '0 * * * *', 'dev-other', 'telegram', '{}')",
            [],
        )
        .unwrap();

        // WS 2 has jobs belonging to dev-my
        conn.execute(
            "INSERT INTO jobs (id, workspace_id, name, command, schedule, device_id, trigger_type, trigger_config) \
             VALUES (102, 2, 'Job 2', 'echo 2', '0 * * * *', 'dev-my', 'telegram', '{}')",
            [],
        )
        .unwrap();

        let db = Db(Mutex::new(conn));

        // dev-my checking WS 1 (only dev-other's jobs) -> should NOT poll
        assert!(!should_poll_telegram(&db, "dev-my", Some(1)));

        // dev-my checking WS 2 (its own jobs) -> should poll
        assert!(should_poll_telegram(&db, "dev-my", Some(2)));

        // dev-other checking WS 1 -> should poll
        assert!(should_poll_telegram(&db, "dev-other", Some(1)));

        // dev-other checking WS 2 -> should NOT poll
        assert!(!should_poll_telegram(&db, "dev-other", Some(2)));

        // WS with no jobs at all -> defaults to true
        db.0.lock().unwrap().execute(
            "INSERT INTO workspaces (id, name, path) VALUES (3, 'WS 3', '/tmp/ws3')",
            [],
        ).unwrap();
        assert!(should_poll_telegram(&db, "dev-my", Some(3)));

        // Global token (ws = None)
        assert!(should_poll_telegram(&db, "dev-my", None));
        assert!(should_poll_telegram(&db, "dev-other", None));
        assert!(!should_poll_telegram(&db, "dev-third", None));
    }

    #[test]
    fn test_email_trigger_check_gated_to_owner_device() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();
        conn.execute(
            "INSERT OR REPLACE INTO workspaces (id, name, path) VALUES (1, 'WS 1', '/tmp/ws1')",
            [],
        )
        .unwrap();

        // Add 3 email jobs: dev-A, dev-B, unassigned (NULL device_id)
        conn.execute(
            "INSERT INTO jobs (id, workspace_id, name, command, schedule, device_id, trigger_type, trigger_config) \
             VALUES (201, 1, 'Email A', 'echo a', '0 * * * *', 'dev-A', 'email', '{\"filter\":\"test\"}')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO jobs (id, workspace_id, name, command, schedule, device_id, trigger_type, trigger_config) \
             VALUES (202, 1, 'Email B', 'echo b', '0 * * * *', 'dev-B', 'email', '{\"filter\":\"test\"}')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO jobs (id, workspace_id, name, command, schedule, device_id, trigger_type, trigger_config) \
             VALUES (203, 1, 'Email Unassigned', 'echo c', '0 * * * *', NULL, 'email', '{\"filter\":\"test\"}')",
            [],
        )
        .unwrap();

        let db = Db(Mutex::new(conn));

        // dev-A should only see job 201
        let jobs_a = get_actionable_email_jobs(&db, "dev-A");
        assert_eq!(jobs_a.len(), 1);
        assert_eq!(jobs_a[0].id, 201);

        // dev-B should only see job 202
        let jobs_b = get_actionable_email_jobs(&db, "dev-B");
        assert_eq!(jobs_b.len(), 1);
        assert_eq!(jobs_b[0].id, 202);

        // Unassigned or unknown device should see 0 jobs
        let jobs_none = get_actionable_email_jobs(&db, "dev-unknown");
        assert!(jobs_none.is_empty());
        let jobs_empty = get_actionable_email_jobs(&db, "");
        assert!(jobs_empty.is_empty());
    }

    #[test]
    fn test_telegram_outbound_redacts_sensitive_patterns() {
        let raw = "Job failed!\nAuthorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U\nOPENAI_API_KEY=sk-proj-secret12345678\nurl=https://admin:hunter2@db.internal:5432";
        let sanitized = sanitize_telegram_text(raw);
        assert!(!sanitized.contains("secret12345678"));
        assert!(!sanitized.contains("hunter2"));
        assert!(!sanitized.contains("eyJhbGciOiJIUzI1NiIs"));
        assert!(sanitized.contains("Bearer ••••••••"));
        assert!(sanitized.contains("OPENAI_API_KEY=••••••••"));
        assert!(sanitized.contains("https://admin:••••••••@db.internal:5432"));
    }

    #[test]
    fn test_sanitize_gateway_error_strips_paths_and_sql() {
        let msg = sanitize_gateway_error(
            "query approvals",
            "SqliteFailure(Error { code: Unknown }, Some(\"no such table: bot_approvals at /Users/dev/superconsole.db\"))",
        );
        assert_eq!(msg, "query approvals failed");
        assert!(!msg.contains("/Users/"));
        assert!(!msg.contains("bot_approvals"));
        assert!(!msg.contains("Sqlite"));
    }

    #[test]
    fn test_gateway_default_allow_lan_is_false() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();
        let db = Db(Mutex::new(conn));

        // Ensure env var isn't forcing LAN in test process
        if std::env::var("SUPERCONSOLE_REMOTE_ALLOW_LAN").is_ok() {
            return;
        }
        assert!(!gateway_allow_lan(&db), "Gateway must default to 127.0.0.1 (allow_lan = false)");
        db.set_setting("remote_allow_lan", "1").unwrap();
        assert!(gateway_allow_lan(&db), "Explicit remote_allow_lan=1 enables LAN bind");
        db.set_setting("remote_allow_lan", "0").unwrap();
        assert!(!gateway_allow_lan(&db));
    }

    #[test]
    fn test_gateway_host_allowlist_and_cors_restriction() {
        let extras = vec!["192.168.1.42".to_string(), "100.64.0.5".to_string()];

        // Host header validation (DNS rebinding protection)
        assert!(is_allowed_gateway_host("127.0.0.1:4665", 4665, false, &extras));
        assert!(is_allowed_gateway_host("localhost:4665", 4665, false, &extras));
        assert!(is_allowed_gateway_host("[::1]:4665", 4665, false, &extras));
        assert!(!is_allowed_gateway_host("", 4665, false, &extras));
        assert!(!is_allowed_gateway_host("evil.rebind.attacker:4665", 4665, true, &extras));
        assert!(!is_allowed_gateway_host("127.0.0.1:9999", 4665, false, &extras));
        assert!(!is_allowed_gateway_host("192.168.1.42:4665", 4665, false, &extras));
        assert!(is_allowed_gateway_host("192.168.1.42:4665", 4665, true, &extras));
        assert!(is_allowed_gateway_host("100.64.0.5:4665", 4665, true, &extras));

        // Origin / CORS restriction (never '*')
        assert_eq!(cors_origin_for_request(None, 4665, false, &extras), None);
        assert_eq!(cors_origin_for_request(Some("*"), 4665, false, &extras), None);
        assert_eq!(cors_origin_for_request(Some("null"), 4665, false, &extras), None);
        assert_eq!(cors_origin_for_request(Some("https://evil.com"), 4665, true, &extras), None);
        assert_eq!(
            cors_origin_for_request(Some("tauri://localhost"), 4665, false, &extras).as_deref(),
            Some("tauri://localhost")
        );
        assert_eq!(
            cors_origin_for_request(Some("http://localhost:1420"), 4665, false, &extras).as_deref(),
            Some("http://localhost:1420")
        );
        assert_eq!(
            cors_origin_for_request(Some("http://192.168.1.42:1420"), 4665, false, &extras),
            None
        );
        assert_eq!(
            cors_origin_for_request(Some("http://192.168.1.42:1420"), 4665, true, &extras).as_deref(),
            Some("http://192.168.1.42:1420")
        );
    }

    #[test]
    fn test_sse_ticket_single_use_expiry_and_session_binding() {
        let tkt1 = issue_sse_ticket("1:claude-abc");
        // Mismatched session ID must fail and consume ticket (fail closed)
        assert!(!consume_sse_ticket(&tkt1, "1:claude-other"));
        assert!(!consume_sse_ticket(&tkt1, "1:claude-abc"), "Ticket burned after failed session check");

        // Matching session ID succeeds once, replay fails
        let tkt2 = issue_sse_ticket("1:claude-xyz");
        assert!(consume_sse_ticket(&tkt2, "1:claude-xyz"));
        assert!(!consume_sse_ticket(&tkt2, "1:claude-xyz"), "SSE ticket must be single-use");

        // Expired ticket must be rejected
        let expired = issue_sse_ticket_with_ttl("1:claude-exp", Duration::from_secs(0));
        std::thread::sleep(Duration::from_millis(5));
        assert!(!consume_sse_ticket(&expired, "1:claude-exp"), "Expired SSE ticket must fail");
    }

    #[test]
    fn test_ensure_api_token_persists_hashed_in_db_and_raw_in_gateway_key() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();
        let db = Db(Mutex::new(conn));
        let tmp_dir = std::env::temp_dir().join(format!("sc_gw_test_{}", ulid::Ulid::new()));
        let _ = std::fs::remove_dir_all(&tmp_dir);

        let tok = ensure_api_token_with_dir(&db, Some(&tmp_dir));
        assert!(tok.starts_with("ct") && tok.len() == 40);

        // SQLite stores SHA-256 hash only, while gateway.key stores raw token at 0600
        let stored: String = db
            .0
            .lock()
            .unwrap()
            .query_row("SELECT token FROM api_tokens WHERE name = 'http_trigger'", [], |r| r.get(0))
            .unwrap();
        assert!(stored.starts_with("sha256:"));
        assert_ne!(stored, tok);
        assert_eq!(read_gateway_key(&tmp_dir).as_deref(), Some(tok.as_str()));

        // Simulate app restart (RAM cache cleared) -> gateway.key recovers exact token!
        clear_all_cached_http_trigger_tokens();
        let recovered = ensure_api_token_with_dir(&db, Some(&tmp_dir));
        assert_eq!(recovered, tok);
        assert!(db.verify_api_token(&recovered));

        // Rotate token -> old token rejected, new token in gateway.key
        let rotated = regenerate_http_trigger_token_with_dir(&db, Some(&tmp_dir)).unwrap();
        assert_ne!(rotated, tok);
        assert!(!db.verify_api_token(&tok));
        assert!(db.verify_api_token(&rotated));
        assert_eq!(read_gateway_key(&tmp_dir).as_deref(), Some(rotated.as_str()));

        // Wipe gateway.key cleanly
        remove_gateway_key(&tmp_dir);
        assert!(read_gateway_key(&tmp_dir).is_none());
        let _ = std::fs::remove_dir_all(&tmp_dir);
    }

    #[test]
    fn test_p4_06_telegram_callback_requires_chat_id_and_from_id_allowlist() {
        let conn = Connection::open_in_memory().unwrap();
        provision_local_database(&conn).unwrap();
        let db = Db(Mutex::new(conn));

        let cb_from = |chat_id: i64, from_id: i64| CallbackQuery {
            id: "cb1".into(),
            from: TgUser {
                id: from_id,
                username: None,
            },
            message: Some(TgMessage {
                message_id: 10,
                from: None,
                chat: TgChat {
                    id: chat_id,
                    chat_type: "group".into(),
                },
                message_thread_id: None,
                text: None,
            }),
            data: Some("bot_approve:abc".into()),
        };

        // 1. Global legacy mode: fail closed when telegram_chat_id is unset
        assert!(authorize_telegram_callback(&db, None, "tok", &cb_from(100, 7)).is_err());

        db.set_setting("telegram_chat_id", "100").unwrap();
        db.set_setting("telegram_allowed_ids", "7,8").unwrap();
        // Wrong chat or wrong sender rejected
        assert!(authorize_telegram_callback(&db, None, "tok", &cb_from(999, 7)).is_err());
        assert!(authorize_telegram_callback(&db, None, "tok", &cb_from(100, 99)).is_err());
        // Exact match accepted
        assert!(authorize_telegram_callback(&db, None, "tok", &cb_from(100, 7)).is_ok());

        // 2. Project mode with project_connectors configured
        crate::crypto::insert_scope_key("project", "proj-tg", [7u8; 32]);
        {
            let c = db.0.lock().unwrap();
            c.execute(
                "INSERT INTO workspaces (id, name, path, project_id) VALUES (2, 'Proj', '/tmp/p', 'proj-tg')",
                [],
            )
            .unwrap();
            let config = serde_json::json!({
                "bot_token": "proj-tok",
                "chat_id": "-100555",
                "allowed_user_ids": "42"
            })
            .to_string();
            let enc = crate::crypto::encrypt_scoped(&config, "project", "proj-tg").unwrap();
            c.execute(
                "INSERT INTO project_connectors (project_id, service, credentials_encrypted, status)
                 VALUES ('proj-tg', 'telegram', ?1, 'configured')",
                rusqlite::params![enc],
            )
            .unwrap();
        }

        // Wrong chat or non-allowlisted user rejected, even in DM/group
        assert!(authorize_telegram_callback(&db, Some(2), "proj-tok", &cb_from(-100999, 42)).is_err());
        assert!(authorize_telegram_callback(&db, Some(2), "proj-tok", &cb_from(-100555, 13)).is_err());
        assert!(authorize_telegram_callback(&db, Some(2), "proj-tok", &cb_from(-100555, 42)).is_ok());

        // P4-06 fail-closed: empty telegram_allowed_ids in global mode rejects callbacks
        db.set_setting("telegram_allowed_ids", "").unwrap();
        assert!(authorize_telegram_callback(&db, None, "tok", &cb_from(100, 7)).is_err());

        // P4-06 fail-closed: DM route never falls back to first workspace and requires non-empty allowlist
        assert!(resolve_dm_route(&db, "unknown-token").is_none());
        {
            let c = db.0.lock().unwrap();
            let no_allow = serde_json::json!({
                "bot_token": "no-allow-tok",
                "chat_id": "-100777",
                "allowed_user_ids": ""
            })
            .to_string();
            let enc = crate::crypto::encrypt_scoped(&no_allow, "project", "proj-tg").unwrap();
            c.execute(
                "UPDATE project_connectors SET credentials_encrypted = ?1 WHERE project_id = 'proj-tg'",
                rusqlite::params![enc],
            )
            .unwrap();
        }
        assert!(resolve_dm_route(&db, "no-allow-tok").is_none());
    }
}
