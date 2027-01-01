// Phase 7b — WorkOS auth (desktop, identity only).
//
// SECURITY / PRODUCTION TODO:
// This module reads WORKOS_API_KEY and TURSO_AUTH_TOKEN from the repo-root .env
// at runtime. These are SERVER-SIDE SECRETS and must NOT ship inside a
// distributed desktop binary. Before any public/distributed build, move the
// token-exchange and Turso writes behind the Cloudflare Worker (web portal,
// Phase 7c) and have the desktop talk to that worker instead. This direct
// approach is a deliberate dev-phase tradeoff only.

use crate::cloud;
use crate::db::Db;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

// Fixed loopback port so the redirect URI is stable and can be registered in
// the WorkOS dashboard. Register exactly: http://localhost:4666/callback
const CALLBACK_PORT: u16 = 4666;
const REDIRECT_URI: &str = "http://localhost:4666/callback";

#[derive(Clone, Serialize, Deserialize)]
pub struct AuthUser {
    pub id: String,
    pub workos_id: String,
    pub email: String,
    pub name: Option<String>,
    #[serde(default)]
    pub username: Option<String>,
    #[serde(default)]
    pub full_name: Option<String>,
    #[serde(default)]
    pub avatar_url: Option<String>,
    #[serde(default)]
    pub logo_url: Option<String>,
    #[serde(default)]
    pub banner: Option<String>,
    #[serde(default)]
    pub bio: Option<String>,
    #[serde(default = "default_empty_json_arr")]
    pub social: String,
    #[serde(default = "default_empty_json_arr")]
    pub theme: String,
    #[serde(default = "default_one")]
    pub is_active: i64,
    #[serde(default)]
    pub is_public: i64,
    #[serde(default)]
    pub show_team: i64,
    #[serde(default = "default_one")]
    pub show_projects: i64,
    #[serde(default)]
    pub show_usage: i64,
    #[serde(default)]
    pub off_platform: i64,
    #[serde(default)]
    pub go_local: i64,
    #[serde(default = "default_empty_json_arr")]
    pub presets: String,
    #[serde(default)]
    pub leaderboard: i64,
}

fn default_empty_json_arr() -> String {
    "[]".to_string()
}

fn default_one() -> i64 {
    1
}

impl Default for AuthUser {
    fn default() -> Self {
        Self {
            id: String::new(),
            workos_id: String::new(),
            email: String::new(),
            name: None,
            username: None,
            full_name: None,
            avatar_url: None,
            logo_url: None,
            banner: None,
            bio: None,
            social: default_empty_json_arr(),
            theme: default_empty_json_arr(),
            is_active: 1,
            is_public: 0,
            show_team: 0,
            show_projects: 1,
            show_usage: 0,
            off_platform: 0,
            go_local: 0,
            presets: default_empty_json_arr(),
            leaderboard: 0,
        }
    }
}

#[derive(Clone, Serialize, Deserialize)]
pub struct CloudOrg {
    pub id: String,
    pub name: String,
    pub plan: String,
    pub role: String,
    #[serde(default)]
    pub logo_url: Option<String>,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct AuthInfo {
    pub user: AuthUser,
    pub orgs: Vec<CloudOrg>,
}

#[derive(Clone, Serialize, Deserialize)]
struct StoredSession {
    user: AuthUser,
    access_token: String,
    refresh_token: Option<String>,
}

#[derive(Default)]
pub struct AuthState {
    session: Mutex<Option<StoredSession>>,
}

fn is_userdb_configured_for_user(db: &Db, user_id: &str) -> bool {
    if let Some(row) = db.get_userdb_config_row(user_id) {
        if !row.url.trim().is_empty() && !row.token_encrypted.trim().is_empty() {
            return true;
        }
    }
    false
}

impl AuthState {
    pub fn load_from_db(db: &Db) -> Self {
        // Automatically restore scoped encryption keys into RAM KeyRing if session.key exists
        let data_dir = crate::device_sync::resolve_app_data_dir();
        if let Some(sk) = crate::worker_client::load_session_key(&data_dir) {
            crate::crypto::load_keyring_from_map(&sk.scope_keys);
        }

        let session = if let Some(json) = db.get_cloud_identity() {
            if let Ok(mut info) = serde_json::from_str::<AuthInfo>(&json) {
                if let Ok(conn) = db.0.lock() {
                    crate::db::schema::localdb::rescope_local_env_vars_to_user(&conn, &info.user.id);
                    crate::db::schema::localdb::encrypt_legacy_env_vars(&conn);
                }
                if info.user.off_platform == 1 && !is_userdb_configured_for_user(db, &info.user.id) {
                    info.user.off_platform = 0;
                    let _ = db.set_setting("off_platform", "0");
                    if let Ok(payload) = serde_json::to_string(&info) {
                        let _ = db.set_cloud_identity(&payload);
                    }
                }
                Some(StoredSession {
                    user: info.user,
                    access_token: String::new(),
                    refresh_token: None,
                })
            } else {
                None
            }
        } else {
            None
        };
        AuthState {
            session: Mutex::new(session),
        }
    }
}

#[derive(Clone)]
pub struct WorkosConfig {
    pub client_id: String,
}

pub fn workos_config() -> Result<WorkosConfig, String> {
    cloud::ensure_env();
    let client_id = option_env!("WORKOS_CLIENT_ID")
        .filter(|s| !s.trim().is_empty())
        .map(String::from)
        .or_else(|| std::env::var("WORKOS_CLIENT_ID").ok().filter(|s| !s.trim().is_empty()))
        .unwrap_or_else(|| "client_01KV2X6QQ2GNMB3J4GC3G0KT6K".to_string());
    Ok(WorkosConfig { client_id })
}

fn pkce_challenge_for_verifier(verifier: &str) -> String {
    use base64::Engine as _;
    use sha2::{Digest, Sha256};
    let digest = Sha256::digest(verifier.as_bytes());
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(digest)
}

fn generate_pkce_pair() -> (String, String) {
    use base64::Engine as _;
    use rand::RngCore as _;
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    let verifier = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(bytes);
    let challenge = pkce_challenge_for_verifier(&verifier);
    (verifier, challenge)
}

fn authorize_url(
    cfg: &WorkosConfig,
    redirect_uri: &str,
    state: &str,
    code_challenge: &str,
) -> String {
    format!(
        "https://api.workos.com/user_management/authorize?response_type=code&provider=authkit&client_id={}&redirect_uri={}&state={}&code_challenge={}&code_challenge_method=S256",
        urlencode(&cfg.client_id),
        urlencode(redirect_uri),
        urlencode(state),
        urlencode(code_challenge),
    )
}

fn urlencode(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

fn parse_query(url: &str) -> std::collections::HashMap<String, String> {
    let mut map = std::collections::HashMap::new();
    if let Some(q) = url.split_once('?').map(|(_, q)| q) {
        for pair in q.split('&') {
            if let Some((k, v)) = pair.split_once('=') {
                map.insert(k.to_string(), v.replace('+', " "));
            }
        }
    }
    map
}

async fn complete_login(
    app: &AppHandle,
    _wcfg: &WorkosConfig,
    code: &str,
    code_verifier: &str,
) -> Result<AuthInfo, String> {
    let db = app.state::<Db>();
    let device_id = db.get_or_create_device_id();
    let device_name = db.get_machine_hostname();
    let relay_url = crate::worker_client::relay_url();

    let session_resp = crate::worker_client::exchange_code_for_session(
        &relay_url,
        code,
        &device_id,
        &device_name,
        REDIRECT_URI,
        code_verifier,
    )
    .await?;

    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| crate::device_sync::resolve_app_data_dir());

    // Save session.key locally with 0600 POSIX permissions
    let session_key_file = crate::worker_client::SessionKeyFile {
        device_token: session_resp.device_token.clone(),
        scope_keys: session_resp.scope_keys.clone(),
        updated_at: chrono::Utc::now().to_rfc3339(),
    };
    let _ = crate::worker_client::save_session_key(&data_dir, &session_key_file);

    // Populate in-memory KeyRing immediately so all scoped decryptions/encryptions work
    crate::crypto::load_keyring_from_map(&session_resp.scope_keys);

    // Cache UsageDB credentials in RAM only (if provided by relay)
    if let Some(endpoint) = session_resp.usage_endpoint {
        crate::worker_client::set_usage_endpoint(endpoint);
    }

    let info = AuthInfo {
        user: AuthUser {
            id: session_resp.user.id,
            workos_id: session_resp.user.workos_id,
            email: session_resp.user.email,
            name: session_resp.user.name.clone(),
            logo_url: session_resp.user.avatar_url.clone(),
            full_name: session_resp.user.name,
            avatar_url: session_resp.user.avatar_url,
            ..Default::default()
        },
        orgs: session_resp
            .orgs
            .into_iter()
            .map(|o| CloudOrg {
                id: o.id,
                name: o.name,
                plan: o.plan,
                role: o.role,
                logo_url: o.logo_url,
            })
            .collect(),
    };

    // Cache identity in local SQLite and RAM
    let stored = StoredSession {
        user: info.user.clone(),
        access_token: session_resp.device_token,
        refresh_token: None,
    };

    // P1-07 order: 1) set cloud identity, 2) re-scope 'local' env_vars to uid, 3) upgrade encryption
    {
        let _ = db.set_cloud_identity(&serde_json::to_string(&info).map_err(|e| e.to_string())?);
    }
    if let Ok(conn) = db.0.lock() {
        let _ = crate::db::schema::localdb::rescope_local_env_vars_to_user(&conn, &info.user.id);
        let _ = crate::db::schema::localdb::encrypt_legacy_env_vars(&conn);
    }
    {
        let state = app.state::<AuthState>();
        *state.session.lock().unwrap() = Some(stored);
    }

    Ok(info)
}

static ACTIVE_CANCEL_NONCE: Mutex<Option<String>> = Mutex::new(None);

fn generate_cancel_nonce() -> String {
    use rand::RngCore as _;
    let mut b = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut b);
    b.iter().map(|x| format!("{:02x}", x)).collect()
}

fn is_allowed_callback_host(host: Option<&str>) -> bool {
    match host {
        Some(h) => {
            let clean = h.trim().to_ascii_lowercase();
            clean == "127.0.0.1:4666"
                || clean == "localhost:4666"
                || clean == "127.0.0.1"
                || clean == "localhost"
        }
        None => false,
    }
}

fn verify_cancel_request(host: Option<&str>, token_param: Option<&str>, expected_nonce: &str) -> bool {
    if !is_allowed_callback_host(host) {
        return false;
    }
    let Some(t) = token_param else {
        return false;
    };
    crate::remote::constant_time_compare(t, expected_nonce)
}

fn callback_html(message: &str) -> String {
    format!(
        "<!doctype html><html><head><meta charset=\"utf-8\"><title>SuperConsole</title>\
        <style>body{{font-family:-apple-system,system-ui,sans-serif;background:#262624;color:#f0eee7;\
        display:flex;height:100vh;margin:0;align-items:center;justify-content:center}}\
        .c{{text-align:center}}</style></head><body><div class=\"c\"><h2>{}</h2>\
        <p>You can close this window and return to SuperConsole.</p></div></body></html>",
        message
    )
}

fn run_callback(
    app: AppHandle,
    server: tiny_http::Server,
    wcfg: WorkosConfig,
    expected_state: String,
    code_verifier: String,
    cancel_nonce: String,
) {
    let deadline = std::time::Instant::now() + Duration::from_secs(300);
    let respond = |request: tiny_http::Request, msg: &str, code: u16| {
        let header =
            tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"text/html; charset=utf-8"[..])
                .unwrap();
        let _ = request.respond(
            tiny_http::Response::from_string(callback_html(msg))
                .with_status_code(tiny_http::StatusCode(code))
                .with_header(header),
        );
    };

    loop {
        let Some(remaining) = deadline.checked_duration_since(std::time::Instant::now()) else {
            let _ = app.emit("auth-error", "Sign-in timed out".to_string());
            break;
        };
        let request = match server.recv_timeout(remaining) {
            Ok(Some(r)) => r,
            Ok(None) => {
                let _ = app.emit("auth-error", "Sign-in timed out".to_string());
                break;
            }
            Err(_) => break,
        };

        let host_hdr = request
            .headers()
            .iter()
            .find(|h| h.field.equiv("Host"))
            .map(|h| h.value.as_str());
        if !is_allowed_callback_host(host_hdr) {
            let _ = request.respond(
                tiny_http::Response::from_string("Forbidden")
                    .with_status_code(tiny_http::StatusCode(403)),
            );
            continue;
        }

        let path = request.url().split('?').next().unwrap_or("");
        let params = parse_query(request.url());

        if path == "/__cancel" {
            let token_ok = verify_cancel_request(
                host_hdr,
                params.get("token").map(|s| s.as_str()),
                &cancel_nonce,
            );
            if token_ok {
                let header =
                    tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"text/plain"[..]).unwrap();
                let _ = request.respond(tiny_http::Response::from_string("ok").with_header(header));
                break;
            }
            let _ = request.respond(
                tiny_http::Response::from_string("Forbidden")
                    .with_status_code(tiny_http::StatusCode(403)),
            );
            continue;
        }

        let state = params.get("state").cloned().unwrap_or_default();
        if state != expected_state {
            respond(request, "Invalid sign-in state", 400);
            continue;
        }

        if let Some(err) = params.get("error") {
            respond(request, "Sign-in failed", 400);
            let _ = app.emit("auth-error", err.clone());
            break;
        }

        let code = params.get("code").cloned().unwrap_or_default();
        if code.is_empty() {
            respond(request, "Sign-in failed", 400);
            let _ = app.emit("auth-error", "No authorization code returned".to_string());
            break;
        }

        respond(request, "Signed in", 200);

        match tauri::async_runtime::block_on(complete_login(&app, &wcfg, &code, &code_verifier)) {
            Ok(info) => {
                let _ = app.emit("auth-changed", info);
            }
            Err(e) => {
                eprintln!("superconsole auth: {}", e);
                let _ = app.emit("auth-error", e);
            }
        }
        break;
    }

    if let Ok(mut active) = ACTIVE_CANCEL_NONCE.lock() {
        if active.as_deref() == Some(cancel_nonce.as_str()) {
            *active = None;
        }
    }
}

// --- Tauri commands ---

#[tauri::command]
pub fn sign_in(app: AppHandle) -> Result<String, String> {
    let wcfg = workos_config()?;
    // Loopback listener (RFC 8252) on a fixed port; REDIRECT_URI must be
    // registered in the WorkOS dashboard.
    // If port 4666 is already held by a previous attempt, signal cancellation using its nonce and retry.
    let mut server = tiny_http::Server::http(("127.0.0.1", CALLBACK_PORT)).ok();
    if server.is_none() {
        let prev_nonce = ACTIVE_CANCEL_NONCE.lock().ok().and_then(|g| g.clone());
        if let Some(nonce) = prev_nonce {
            if let Ok(mut stream) = std::net::TcpStream::connect(("127.0.0.1", CALLBACK_PORT)) {
                use std::io::Write;
                let req = format!(
                    "GET /__cancel?token={} HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\n\r\n",
                    nonce, CALLBACK_PORT
                );
                let _ = stream.write_all(req.as_bytes());
                let _ = stream.flush();
            }
            std::thread::sleep(Duration::from_millis(250));
        }
        server = tiny_http::Server::http(("127.0.0.1", CALLBACK_PORT)).ok();
    }

    let server = server.ok_or_else(|| {
        format!(
            "failed to start callback server on port {}: address already in use. Please check if another sign-in window is open.",
            CALLBACK_PORT
        )
    })?;
    let state = ulid::Ulid::new().to_string();
    let (code_verifier, code_challenge) = generate_pkce_pair();
    let cancel_nonce = generate_cancel_nonce();
    if let Ok(mut active) = ACTIVE_CANCEL_NONCE.lock() {
        *active = Some(cancel_nonce.clone());
    }
    let url = authorize_url(&wcfg, REDIRECT_URI, &state, &code_challenge);

    std::thread::spawn(move || {
        run_callback(app, server, wcfg, state, code_verifier, cancel_nonce)
    });
    Ok(url)
}

#[tauri::command]
pub fn auth_status(db: State<Db>, state: State<AuthState>) -> Result<Option<AuthInfo>, String> {
    if state.session.lock().unwrap().is_none() {
        return Ok(None);
    }
    match db.get_cloud_identity() {
        Some(json) => {
            if let Ok(mut info) = serde_json::from_str::<AuthInfo>(&json) {
                if info.user.off_platform == 1 && !is_userdb_configured_for_user(&db, &info.user.id) {
                    info.user.off_platform = 0;
                    let _ = db.set_setting("off_platform", "0");
                    if let Ok(payload) = serde_json::to_string(&info) {
                        let _ = db.set_cloud_identity(&payload);
                    }
                }
                Ok(Some(info))
            } else {
                Ok(None)
            }
        }
        None => Ok(None),
    }
}

#[tauri::command]
pub fn sign_out(app: AppHandle, db: State<Db>, state: State<AuthState>) -> Result<(), String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| crate::device_sync::resolve_app_data_dir());

    if let Some(sk) = crate::worker_client::load_session_key(&data_dir) {
        let relay_url = crate::worker_client::relay_url();
        tauri::async_runtime::spawn(async move {
            let _ = crate::worker_client::revoke_device_session(&relay_url, &sk.device_token).await;
        });
    }

    let _ = crate::worker_client::clear_session_key(&data_dir);
    crate::worker_client::clear_usage_endpoint();
    crate::worker_client::clear_central_endpoint();
    crate::crypto::clear_keyring();
    let _ = db.delete_setting("cloud_central_url");
    let _ = db.delete_setting("cloud_central_token");
    let _ = db.delete_setting("cloud_usage_url");
    let _ = db.delete_setting("cloud_usage_token");
    let _ = db.clear_cloud_identity();
    *state.session.lock().unwrap() = None;
    crate::userdb::clear_memory_userdb_config();
    Ok(())
}

/// Permanently delete the user's cloud account (CentralDB + UsageDB via relay `DELETE /v1/account`),
/// revoke sessions, wipe `superconsole.db`, remove `session.key` and `mcp.key`, and zeroize RAM.
/// Leaves the user's remote UserDB database untouched.
#[tauri::command]
pub async fn delete_account(
    app: AppHandle,
    db: State<'_, Db>,
    state: State<'_, AuthState>,
) -> Result<serde_json::Value, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| crate::device_sync::resolve_app_data_dir());

    let sk = crate::worker_client::load_session_key(&data_dir)
        .ok_or_else(|| "Not signed in. Sign in before deleting your cloud account.".to_string())?;

    let relay_url = crate::worker_client::relay_url();
    let userdb_untouched =
        crate::worker_client::delete_cloud_account(&relay_url, &sk.device_token).await?;

    // Clear all RAM caches and credentials
    let _ = crate::worker_client::clear_session_key(&data_dir);
    let _ = std::fs::remove_file(data_dir.join("mcp.key"));
    crate::remote::remove_gateway_key(&data_dir);
    crate::crypto::clear_local_env_key(Some(&data_dir));
    crate::worker_client::clear_usage_endpoint();
    crate::worker_client::clear_central_endpoint();
    crate::crypto::clear_keyring();
    crate::remote::clear_all_cached_http_trigger_tokens();
    *state.session.lock().unwrap() = None;
    crate::userdb::clear_memory_userdb_config();

    // Wipe local database without triggering sync_outbox deletions to UserDB
    db.wipe_all_local_data()?;

    Ok(serde_json::json!({
        "success": true,
        "userdbUntouched": userdb_untouched
    }))
}

#[tauri::command]
pub async fn update_user_profile(
    app: AppHandle,
    db: State<'_, Db>,
    state: State<'_, AuthState>,
    username: Option<String>,
    full_name: Option<String>,
    avatar_url: Option<String>,
    bio: Option<String>,
    is_public: Option<bool>,
    off_platform: Option<bool>,
    go_local: Option<bool>,
    presets: Option<Vec<String>>,
    leaderboard: Option<bool>,
) -> Result<AuthInfo, String> {
    let mut info: AuthInfo = match db.get_cloud_identity() {
        Some(json) => serde_json::from_str(&json).map_err(|e| e.to_string())?,
        None => return Err("Not signed in".to_string()),
    };

    if let Some(u) = username {
        let trimmed = u.trim().to_string();
        info.user.username = if trimmed.is_empty() { None } else { Some(trimmed) };
    }
    if let Some(fn_val) = full_name {
        let trimmed = fn_val.trim().to_string();
        info.user.full_name = if trimmed.is_empty() { None } else { Some(trimmed.clone()) };
        info.user.name = info.user.full_name.clone();
    }
    if let Some(av) = avatar_url {
        let trimmed = av.trim().to_string();
        info.user.avatar_url = if trimmed.is_empty() { None } else { Some(trimmed.clone()) };
        info.user.logo_url = info.user.avatar_url.clone();
    }
    if let Some(b) = bio {
        let trimmed = b.trim().to_string();
        info.user.bio = if trimmed.is_empty() { None } else { Some(trimmed) };
    }
    if let Some(pub_flag) = is_public {
        info.user.is_public = if pub_flag { 1 } else { 0 };
    }
    if let Some(off_flag) = off_platform {
        if off_flag && !is_userdb_configured_for_user(&db, &info.user.id) {
            return Err("Cannot enable Off-Platform Privacy Mode without a configured UserDB. Please configure your private UserDB in Settings > UserDB first.".to_string());
        }
        let off_val = if off_flag { 1 } else { 0 };
        info.user.off_platform = off_val;
        let _ = db.set_setting("off_platform", if off_flag { "1" } else { "0" });
        let uid = info.user.id.clone();
        if let Some(row) = db.get_userdb_config_row(&uid) {
            let _ = db.upsert_userdb_config_row(&uid, &row.url, &row.token_encrypted, off_val);
        }
    }
    if let Some(gl_flag) = go_local {
        let gl_val = if gl_flag { 1 } else { 0 };
        info.user.go_local = gl_val;
        let _ = db.set_setting("go_local", if gl_flag { "1" } else { "0" });
    }
    if let Some(p) = presets {
        let p_json = serde_json::to_string(&p).unwrap_or_else(|_| "[]".to_string());
        info.user.presets = p_json.clone();
        let _ = db.set_setting("user_presets", &p_json);
    }
    if let Some(lb_flag) = leaderboard {
        let lb_val = if lb_flag { 1 } else { 0 };
        info.user.leaderboard = lb_val;
        let _ = db.set_setting("leaderboard", if lb_flag { "1" } else { "0" });
    }

    // Update CentralDB via the Cloudflare Relay Worker
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| crate::device_sync::resolve_app_data_dir());

    if let Some(sk) = crate::worker_client::load_session_key(&data_dir) {
        let relay_url = crate::worker_client::relay_url();
        let update_payload = serde_json::json!({
            "username": info.user.username,
            "name": info.user.name.clone().or_else(|| info.user.full_name.clone()),
            "logo_url": info.user.logo_url.clone().or_else(|| info.user.avatar_url.clone()),
            "bio": info.user.bio,
            "is_public": info.user.is_public == 1,
            "off_platform": info.user.off_platform == 1,
            "go_local": info.user.go_local == 1,
            "presets": info.user.presets,
            "leaderboard": info.user.leaderboard == 1,
        });
        if let Err(e) = crate::worker_client::update_user_profile(&relay_url, &sk.device_token, &update_payload).await {
            eprintln!("Warning: CentralDB profile sync via relay failed: {}", e);
        }
    } else if let Ok(cfg) = crate::cloud::turso_config() {
        let client = reqwest::Client::new();
        let _ = crate::cloud::turso_execute(
            &client,
            &cfg,
            "UPDATE users SET username = COALESCE(?, username), name = COALESCE(?, name), logo_url = COALESCE(?, logo_url), bio = COALESCE(?, bio, ''), is_public = COALESCE(?, is_public), off_platform = COALESCE(?, off_platform), go_local = COALESCE(?, go_local), presets = COALESCE(?, presets, '[]'), leaderboard = COALESCE(?, leaderboard) WHERE id = ?",
            vec![
                info.user.username.clone(),
                info.user.name.clone().or_else(|| info.user.full_name.clone()),
                info.user.logo_url.clone().or_else(|| info.user.avatar_url.clone()),
                info.user.bio.clone(),
                Some(if info.user.is_public == 1 { "1" } else { "0" }.to_string()),
                Some(if info.user.off_platform == 1 { "1" } else { "0" }.to_string()),
                Some(if info.user.go_local == 1 { "1" } else { "0" }.to_string()),
                Some(info.user.presets.clone()),
                Some(if info.user.leaderboard == 1 { "1" } else { "0" }.to_string()),
                Some(info.user.id.clone()),
            ],
        )
        .await;
    }

    let payload = serde_json::to_string(&info).map_err(|e| e.to_string())?;
    db.set_cloud_identity(&payload)?;

    if let Ok(mut lock) = state.session.lock() {
        if let Some(ref mut s) = *lock {
            s.user = info.user.clone();
        }
    }

    let _ = app.emit("auth-changed", info.clone());
    Ok(info)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;
    use rusqlite::Connection;

    #[test]
    fn test_is_userdb_configured_for_user() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        let db = Db(std::sync::Mutex::new(conn));

        // 1. Initially false
        assert!(!is_userdb_configured_for_user(&db, "test_user"));

        // 2. Configure userdb row
        db.upsert_userdb_config_row("test_user", "https://my-turso.turso.io", "encrypted_token_123", 0).unwrap();

        // 3. Now should be true
        assert!(is_userdb_configured_for_user(&db, "test_user"));
    }

    #[test]
    fn test_auth_state_load_from_db_heals_unconfigured_off_platform() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        let db = Db(std::sync::Mutex::new(conn));

        // Save cloud_identity with off_platform = 1, but no userdb row exists
        let fake_info = AuthInfo {
            user: AuthUser {
                id: "user_orphan".to_string(),
                workos_id: "workos_1".to_string(),
                email: "test@example.com".to_string(),
                off_platform: 1,
                ..Default::default()
            },
            orgs: vec![],
        };
        db.set_cloud_identity(&serde_json::to_string(&fake_info).unwrap()).unwrap();

        // Load into AuthState
        let state = AuthState::load_from_db(&db);
        let session = state.session.lock().unwrap();
        let loaded = session.as_ref().expect("Session must be loaded");

        // Must self-heal to off_platform = 0 because no userdb row exists
        assert_eq!(loaded.user.off_platform, 0);

        // SQLite cloud_identity must also be healed
        let saved_json = db.get_cloud_identity().unwrap();
        let saved: AuthInfo = serde_json::from_str(&saved_json).unwrap();
        assert_eq!(saved.user.off_platform, 0);
        assert_eq!(saved.user.leaderboard, 0);
    }

    #[test]
    fn test_auth_user_leaderboard_field() {
        // 1. Omitted field defaults to 0
        let json_without_lb = r#"{"id":"u1","workos_id":"w1","email":"e@test.com"}"#;
        let user: AuthUser = serde_json::from_str(json_without_lb).unwrap();
        assert_eq!(user.leaderboard, 0);

        // 2. Explicit field preserved
        let json_with_lb = r#"{"id":"u1","workos_id":"w1","email":"e@test.com","leaderboard":1}"#;
        let user2: AuthUser = serde_json::from_str(json_with_lb).unwrap();
        assert_eq!(user2.leaderboard, 1);
    }

    #[test]
    fn test_pkce_s256_challenge_derivation_and_authorize_url() {
        // RFC 7636 Appendix B test vector
        let verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
        let expected_challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
        assert_eq!(pkce_challenge_for_verifier(verifier), expected_challenge);

        let (v1, c1) = generate_pkce_pair();
        assert_eq!(v1.len(), 43);
        assert!(!v1.contains('=') && !c1.contains('='));
        assert_eq!(pkce_challenge_for_verifier(&v1), c1);

        let cfg = WorkosConfig { client_id: "client_123".to_string() };
        let url = authorize_url(&cfg, REDIRECT_URI, "st_1", &c1);
        assert!(url.contains("code_challenge_method=S256"));
        assert!(url.contains(&format!("code_challenge={}", c1)));
    }

    #[test]
    fn test_callback_host_and_cancel_nonce_validation() {
        assert!(is_allowed_callback_host(Some("127.0.0.1:4666")));
        assert!(is_allowed_callback_host(Some("localhost:4666")));
        assert!(!is_allowed_callback_host(Some("evil.attacker.com:4666")));
        assert!(!is_allowed_callback_host(None));

        let nonce = generate_cancel_nonce();
        assert_eq!(nonce.len(), 32);
        assert!(verify_cancel_request(Some("127.0.0.1:4666"), Some(&nonce), &nonce));
        assert!(!verify_cancel_request(Some("127.0.0.1:4666"), Some("wrong"), &nonce));
        assert!(!verify_cancel_request(Some("127.0.0.1:4666"), None, &nonce));
        assert!(!verify_cancel_request(Some("evil.com"), Some(&nonce), &nonce));
    }
}



