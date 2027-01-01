//! Cloudflare Worker Relay Client for SuperConsole
//!
//! Handles communication with `superconsole-relay` for authentication, session verification,
//! and scoped key brokering without embedding any platform secrets in the client binary.

use serde::{Deserialize, Deserializer, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

/// Accepts both integer 0 and string "0" for SQLite columns with TEXT affinity.
/// Turso/SQLite sometimes returns INTEGER columns as JSON strings depending on affinity.
fn deserialize_i64_flexible<'de, D: Deserializer<'de>>(d: D) -> Result<i64, D::Error> {
    use serde::de::{self, Visitor};
    struct FlexI64;
    impl<'de> Visitor<'de> for FlexI64 {
        type Value = i64;
        fn expecting(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
            f.write_str("i64 or string parseable as i64")
        }
        fn visit_i64<E: de::Error>(self, v: i64) -> Result<i64, E> { Ok(v) }
        fn visit_u64<E: de::Error>(self, v: u64) -> Result<i64, E> { Ok(v as i64) }
        fn visit_f64<E: de::Error>(self, v: f64) -> Result<i64, E> { Ok(v as i64) }
        fn visit_str<E: de::Error>(self, v: &str) -> Result<i64, E> {
            v.trim().parse::<i64>().map_err(de::Error::custom)
        }
        fn visit_bool<E: de::Error>(self, v: bool) -> Result<i64, E> { Ok(v as i64) }
    }
    d.deserialize_any(FlexI64)
}

pub const DEFAULT_RELAY_URL: &str = "https://superconsole-relay.badboybusiness-com.workers.dev";

pub fn relay_url() -> String {
    std::env::var("SUPERCONSOLE_RELAY_URL")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| DEFAULT_RELAY_URL.to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionKeyFile {
    pub device_token: String,
    pub scope_keys: HashMap<String, String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkerUser {
    pub id: String,
    pub workos_id: String,
    pub email: String,
    pub name: Option<String>,
    pub avatar_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkerOrg {
    pub id: String,
    pub name: String,
    pub plan: String,
    pub role: String,
    pub logo_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, zeroize::Zeroize, zeroize::ZeroizeOnDrop)]
pub struct UsageEndpoint {
    pub url: String,
    pub token: String,
}

/// CentralDB read-only endpoint delivered by relay on login/refresh.
/// Stored in RAM only — never written to disk. Allows direct CentralDB reads
/// on iOS/Android without .env secrets. Writes still go through relay.
#[derive(Debug, Clone, Serialize, Deserialize, zeroize::Zeroize, zeroize::ZeroizeOnDrop)]
pub struct CentralEndpoint {
    pub url: String,
    pub token: String,
}

/// UserDB seed from relay — plaintext url+token sent over HTTPS, stored encrypted on disk.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserDbSeed {
    pub url: String,
    pub token: String,
    #[serde(default, deserialize_with = "deserialize_i64_flexible")]
    pub off_platform: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionResponse {
    pub user: WorkerUser,
    pub orgs: Vec<WorkerOrg>,
    pub device_token: String,
    pub scope_keys: HashMap<String, String>,
    #[serde(default)]
    pub usage_endpoint: Option<UsageEndpoint>,
    /// CentralDB read-only endpoint — cached in RAM for direct reads on all platforms.
    #[serde(default)]
    pub central_endpoint: Option<CentralEndpoint>,
    /// UserDB seed — url+token for user's personal Turso DB, seeded from relay on startup.
    #[serde(default)]
    pub userdb: Option<UserDbSeed>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RefreshResponse {
    pub user: WorkerUser,
    pub orgs: Vec<WorkerOrg>,
    pub scope_keys: HashMap<String, String>,
    #[serde(default)]
    pub usage_endpoint: Option<UsageEndpoint>,
    /// CentralDB read-only endpoint — refreshed on every startup session refresh.
    #[serde(default)]
    pub central_endpoint: Option<CentralEndpoint>,
    /// UserDB seed — url+token for user's personal Turso DB, seeded from relay on startup.
    #[serde(default)]
    pub userdb: Option<UserDbSeed>,
}

// ── In-Memory RAM Cache for Usage Endpoint (Never persisted to disk) ──────────
static USAGE_ENDPOINT_CACHE: std::sync::RwLock<Option<UsageEndpoint>> = std::sync::RwLock::new(None);

pub fn set_usage_endpoint(endpoint: UsageEndpoint) {
    if let Ok(mut lock) = USAGE_ENDPOINT_CACHE.write() {
        *lock = Some(endpoint);
    }
}

pub fn get_usage_endpoint() -> Option<UsageEndpoint> {
    USAGE_ENDPOINT_CACHE.read().ok().and_then(|lock| lock.clone())
}

pub fn clear_usage_endpoint() {
    use zeroize::Zeroize;
    if let Ok(mut lock) = USAGE_ENDPOINT_CACHE.write() {
        if let Some(mut ep) = lock.take() {
            ep.zeroize();
        }
    }
}

// ── In-Memory RAM Cache for CentralDB read-only endpoint ──────────────────────
static CENTRAL_ENDPOINT_CACHE: std::sync::RwLock<Option<CentralEndpoint>> = std::sync::RwLock::new(None);

pub fn set_central_endpoint(endpoint: CentralEndpoint) {
    if let Ok(mut lock) = CENTRAL_ENDPOINT_CACHE.write() {
        *lock = Some(endpoint);
    }
}

pub fn get_central_endpoint() -> Option<CentralEndpoint> {
    CENTRAL_ENDPOINT_CACHE.read().ok().and_then(|lock| lock.clone())
}

pub fn clear_central_endpoint() {
    use zeroize::Zeroize;
    if let Ok(mut lock) = CENTRAL_ENDPOINT_CACHE.write() {
        if let Some(mut ep) = lock.take() {
            ep.zeroize();
        }
    }
}

// ── Local session.key File Storage (0600 POSIX permissions) ───────────────────

fn session_key_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("session.key")
}

pub fn save_session_key(app_data_dir: &Path, file: &SessionKeyFile) -> Result<(), String> {
    let path = session_key_path(app_data_dir);
    let json = serde_json::to_string_pretty(file).map_err(|e| e.to_string())?;
    std::fs::write(&path, json).map_err(|e| e.to_string())?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
    }

    Ok(())
}

pub fn load_session_key(app_data_dir: &Path) -> Option<SessionKeyFile> {
    let path = session_key_path(app_data_dir);
    let contents = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(&contents).ok()
}

pub fn clear_session_key(app_data_dir: &Path) -> Result<(), String> {
    let path = session_key_path(app_data_dir);
    if path.exists() {
        std::fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

// ── Worker Relay API Endpoints ────────────────────────────────────────────────

fn sanitize_relay_error_body(status: reqwest::StatusCode, body: &str) -> String {
    if let Ok(v) = serde_json::from_str::<serde_json::Value>(body) {
        if let Some(msg) = v.get("error").and_then(|e| e.as_str()) {
            let truncated: String = msg.chars().take(200).collect();
            return format!("Relay error ({}): {}", status, truncated);
        }
    }
    format!("Relay error ({})", status)
}

pub async fn exchange_code_for_session(
    relay_base: &str,
    code: &str,
    device_id: &str,
    device_name: &str,
    redirect_uri: &str,
    code_verifier: &str,
) -> Result<SessionResponse, String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/session", relay_base.trim_end_matches('/'));
    let payload = serde_json::json!({
        "code": code,
        "device_id": device_id,
        "device_name": device_name,
        "redirect_uri": redirect_uri,
        "code_verifier": code_verifier,
    });

    // Retry ONLY on connection errors — OAuth codes are single-use, never retry after relay contact.
    for attempt in 1..=3u8 {
        let res = match client.post(&url).json(&payload).send().await {
            Ok(r) => r,
            Err(e) => {
                let err = format!("Failed to connect to relay: {}", e.without_url());
                eprintln!("[session] attempt {} connect fail: {}", attempt, err);
                tokio::time::sleep(std::time::Duration::from_millis(800 * attempt as u64)).await;
                continue;
            }
        };
        // Once relay responds, do NOT retry — the OAuth code is consumed.
        let status = res.status();
        let body_text = res.text().await.unwrap_or_default();
        if !status.is_success() {
            return Err(sanitize_relay_error_body(status, &body_text));
        }
        return serde_json::from_str::<SessionResponse>(&body_text)
            .map_err(|e| format!("Failed to parse session response: {}", e))
            .map(|resp| {
                // Auto-cache both endpoints in RAM so sync_from_centraldb::run()
                // has the tokens available immediately after login (auth.rs doesn't handle it).
                if let Some(ep) = &resp.central_endpoint {
                    set_central_endpoint(ep.clone());
                }
                if let Some(ep) = &resp.usage_endpoint {
                    set_usage_endpoint(ep.clone());
                }
                resp
            });
    }
    Err("Failed to connect to relay after 3 attempts".to_string())
}

pub async fn refresh_device_session(
    relay_base: &str,
    device_token: &str,
) -> Result<RefreshResponse, String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/session/refresh", relay_base.trim_end_matches('/'));

    let mut last_err = String::new();
    for attempt in 1..=3u8 {
        let res = match client
            .post(&url)
            .header("Authorization", format!("Bearer {}", device_token))
            .send()
            .await
        {
            Ok(r) => r,
            Err(e) => {
                last_err = format!("Failed to connect to relay: {}", e.without_url());
                tokio::time::sleep(std::time::Duration::from_millis(800 * attempt as u64)).await;
                continue;
            }
        };
        let status = res.status();
        let body_text = res.text().await.unwrap_or_default();
        if !status.is_success() {
            return Err(sanitize_relay_error_body(status, &body_text));
        }
        match serde_json::from_str::<RefreshResponse>(&body_text) {
            Ok(parsed) => {
                // Cache both endpoints in RAM — refresh is the main startup path on iPad.
                if let Some(ep) = &parsed.central_endpoint {
                    set_central_endpoint(ep.clone());
                }
                if let Some(ep) = &parsed.usage_endpoint {
                    set_usage_endpoint(ep.clone());
                }
                return Ok(parsed);
            }
            Err(e) => {
                last_err = format!("Failed to parse refresh response: {}", e);
                eprintln!("[refresh] attempt {} parse fail: {}", attempt, last_err);
                tokio::time::sleep(std::time::Duration::from_millis(800 * attempt as u64)).await;
            }
        }
    }
    Err(last_err)
}

pub async fn push_daily_usage(
    relay_base: &str,
    device_token: &str,
    date: &str,
    total_tokens: i64,
    total_cost_usd: f64,
    session_count: i64,
) -> Result<(), String> {
    push_daily_usage_with_models(
        relay_base,
        device_token,
        date,
        total_tokens,
        total_cost_usd,
        session_count,
        &[],
    )
    .await
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct RelayUsageModelEntry {
    pub model: String,
    pub input_tokens: i64,
    pub cached_tokens: i64,
    pub output_tokens: i64,
    pub reasoning_tokens: i64,
}

pub async fn push_daily_usage_with_models(
    relay_base: &str,
    device_token: &str,
    date: &str,
    total_tokens: i64,
    _client_cost_hint: f64,
    session_count: i64,
    models: &[RelayUsageModelEntry],
) -> Result<(), String> {
    let client = crate::cloud::create_shared_http_client();

    let url = format!("{}/v1/usage", relay_base.trim_end_matches('/'));
    let payload = serde_json::json!({
        "date": date,
        "total_tokens": total_tokens,
        "session_count": session_count,
        "models": models,
    });

    let res = client
        .post(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Failed to push usage to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }

    Ok(())
}

/// Calls relay `DELETE /v1/account` to permanently delete CentralDB account, memberships,
/// invitations, sessions, and UsageDB records (leaving remote UserDB untouched).
pub async fn delete_cloud_account(relay_base: &str, device_token: &str) -> Result<bool, String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/account", relay_base.trim_end_matches('/'));
    let res = client
        .delete(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .send()
        .await
        .map_err(|e| format!("Failed to connect to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }

    let val = res.json::<serde_json::Value>().await.unwrap_or_default();
    Ok(val
        .get("userdb_untouched")
        .and_then(|v| v.as_bool())
        .unwrap_or(true))
}

pub async fn revoke_device_session(
    relay_base: &str,
    device_token: &str,
) -> Result<(), String> {
    let client = crate::cloud::create_shared_http_client();

    let url = format!("{}/v1/session", relay_base.trim_end_matches('/'));
    let res = client
        .delete(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .send()
        .await
        .map_err(|e| format!("Failed to connect to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }

    Ok(())
}

pub async fn update_user_profile(
    relay_base: &str,
    device_token: &str,
    payload: &serde_json::Value,
) -> Result<(), String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/profile", relay_base.trim_end_matches('/'));
    let res = client
        .post(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .json(payload)
        .send()
        .await
        .map_err(|e| format!("Failed to connect to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }

    Ok(())
}

pub async fn push_project_settings(
    relay_base: &str,
    device_token: &str,
    payload: &serde_json::Value,
) -> Result<(), String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/project/settings", relay_base.trim_end_matches('/'));
    let res = client
        .post(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .json(payload)
        .send()
        .await
        .map_err(|e| format!("Failed to connect to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }

    Ok(())
}

pub async fn create_organization(
    relay_base: &str,
    device_token: &str,
    payload: &serde_json::Value,
) -> Result<serde_json::Value, String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/org", relay_base.trim_end_matches('/'));
    let res = client
        .post(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .json(payload)
        .send()
        .await
        .map_err(|e| format!("Failed to connect to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }

    let val = res
        .json::<serde_json::Value>()
        .await
        .map_err(|e| format!("Invalid JSON from relay: {}", e))?;
    Ok(val)
}

pub async fn create_project(
    relay_base: &str,
    device_token: &str,
    payload: &serde_json::Value,
) -> Result<serde_json::Value, String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/project", relay_base.trim_end_matches('/'));
    let res = client
        .post(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .json(payload)
        .send()
        .await
        .map_err(|e| format!("Failed to connect to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }

    let val = res
        .json::<serde_json::Value>()
        .await
        .map_err(|e| format!("Invalid JSON from relay: {}", e))?;
    Ok(val)
}

pub async fn set_llm_key(
    relay_base: &str,
    device_token: &str,
    payload: &serde_json::Value,
) -> Result<(), String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/llm-keys", relay_base.trim_end_matches('/'));
    let res = client
        .post(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .json(payload)
        .send()
        .await
        .map_err(|e| format!("Failed to connect to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }
    Ok(())
}

pub async fn delete_llm_key(
    relay_base: &str,
    device_token: &str,
    payload: &serde_json::Value,
) -> Result<(), String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/llm-keys", relay_base.trim_end_matches('/'));
    let res = client
        .delete(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .json(payload)
        .send()
        .await
        .map_err(|e| format!("Failed to connect to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }
    Ok(())
}

pub async fn set_connector(
    relay_base: &str,
    device_token: &str,
    payload: &serde_json::Value,
) -> Result<(), String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/connectors", relay_base.trim_end_matches('/'));
    let res = client
        .post(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .json(payload)
        .send()
        .await
        .map_err(|e| format!("Failed to connect to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }
    Ok(())
}

pub async fn delete_connector(
    relay_base: &str,
    device_token: &str,
    payload: &serde_json::Value,
) -> Result<(), String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/connectors", relay_base.trim_end_matches('/'));
    let res = client
        .delete(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .json(payload)
        .send()
        .await
        .map_err(|e| format!("Failed to connect to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }
    Ok(())
}

pub async fn list_llm_keys(
    relay_base: &str,
    device_token: &str,
    scope: &str,
    scope_id: &str,
) -> Result<Vec<serde_json::Value>, String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/llm-keys", relay_base.trim_end_matches('/'));
    let res = client
        .get(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .query(&[("scope", scope), ("scope_id", scope_id)])
        .send()
        .await
        .map_err(|e| format!("Failed to connect to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }

    let body: serde_json::Value = res
        .json()
        .await
        .map_err(|e| format!("Failed to parse response: {}", e))?;

    let keys = body
        .get("keys")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    Ok(keys)
}

pub async fn list_connectors(
    relay_base: &str,
    device_token: &str,
    scope: &str,
    scope_id: &str,
) -> Result<Vec<serde_json::Value>, String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/connectors", relay_base.trim_end_matches('/'));
    let res = client
        .get(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .query(&[("scope", scope), ("scope_id", scope_id)])
        .send()
        .await
        .map_err(|e| format!("Failed to connect to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }

    let body: serde_json::Value = res
        .json()
        .await
        .map_err(|e| format!("Failed to parse response: {}", e))?;

    let connectors = body
        .get("connectors")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    Ok(connectors)
}

pub async fn list_projects(
    relay_base: &str,
    device_token: &str,
) -> Result<Vec<serde_json::Value>, String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/projects", relay_base.trim_end_matches('/'));
    let res = client
        .get(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .send()
        .await
        .map_err(|e| format!("Failed to connect to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }

    let body: serde_json::Value = res
        .json()
        .await
        .map_err(|e| format!("Failed to parse response: {}", e))?;

    Ok(body
        .get("projects")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default())
}

/// Single-call batch bootstrap: returns all llm-keys + connectors + projects
/// for the signed-in user. Replaces N×2 per-project relay calls.
pub async fn fetch_bootstrap(
    relay_base: &str,
    device_token: &str,
) -> Result<serde_json::Value, String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/sync/bootstrap", relay_base.trim_end_matches('/'));
    let res = client
        .get(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .send()
        .await
        .map_err(|e| format!("bootstrap relay connect err: {}", e.without_url()))?;
    let status = res.status();
    if !status.is_success() {
        let body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &body));
    }
    res.json::<serde_json::Value>()
        .await
        .map_err(|e| format!("bootstrap relay parse err: {}", e))
}

pub async fn list_org_members(
    relay_base: &str,
    device_token: &str,
    org_id: &str,
) -> Result<Vec<serde_json::Value>, String> {
    let client = crate::cloud::create_shared_http_client();
    let url = format!("{}/v1/org/members", relay_base.trim_end_matches('/'));
    let res = client
        .get(&url)
        .header("Authorization", format!("Bearer {}", device_token))
        .query(&[("org_id", org_id)])
        .send()
        .await
        .map_err(|e| format!("Failed to connect to relay: {}", e.without_url()))?;

    let status = res.status();
    if !status.is_success() {
        let err_body = res.text().await.unwrap_or_default();
        return Err(sanitize_relay_error_body(status, &err_body));
    }

    let body: serde_json::Value = res
        .json()
        .await
        .map_err(|e| format!("Failed to parse response: {}", e))?;

    let members = body
        .get("members")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    Ok(members)
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_session_key_file_save_and_load() {
        let temp_dir = std::env::temp_dir().join(format!("sc_test_{}", ulid::Ulid::new()));
        std::fs::create_dir_all(&temp_dir).unwrap();

        let mut scope_keys = HashMap::new();
        scope_keys.insert("account:usr_1".to_string(), "test_key_base64".to_string());
        scope_keys.insert("org:org_1".to_string(), "org_key_base64".to_string());

        let session = SessionKeyFile {
            device_token: "sc_token_12345".to_string(),
            scope_keys,
            updated_at: "2026-10-24T00:00:00Z".to_string(),
        };

        save_session_key(&temp_dir, &session).unwrap();

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let meta = std::fs::metadata(session_key_path(&temp_dir)).unwrap();
            let mode = meta.permissions().mode() & 0o777;
            assert_eq!(mode, 0o600, "session.key must have 0600 POSIX permissions");
        }

        let loaded = load_session_key(&temp_dir).expect("Must load session.key");
        assert_eq!(loaded.device_token, "sc_token_12345");
        assert_eq!(loaded.scope_keys.get("account:usr_1").unwrap(), "test_key_base64");

        clear_session_key(&temp_dir).unwrap();
        assert!(load_session_key(&temp_dir).is_none());
        let _ = std::fs::remove_dir_all(&temp_dir);
    }

    #[tokio::test]
    async fn test_relay_live_health_endpoint() {
        let url = relay_url();
        let client = reqwest::Client::new();
        let res = client.get(format!("{}/health", url.trim_end_matches('/'))).send().await;
        if let Ok(resp) = res {
            assert!(resp.status().is_success());
            let body: serde_json::Value = resp.json().await.unwrap();
            assert_eq!(body["status"], "ok");
            assert_eq!(body["service"], "superconsole-relay");
        }
    }

    #[tokio::test]
    async fn test_relay_rejects_unauthorized_token() {
        let url = relay_url();
        let res = refresh_device_session(&url, "invalid_sc_token_dummy").await;
        assert!(res.is_err(), "Relay must reject bogus token with 401");
        let err = res.err().unwrap();
        assert!(err.contains("401"), "Error message must report 401: {}", err);
    }

    #[test]
    fn test_clear_endpoints_zeroizes_ram_caches() {
        set_usage_endpoint(UsageEndpoint {
            url: "https://usage.example.turso.io".to_string(),
            token: "eyJ_secret_usage_token".to_string(),
        });
        set_central_endpoint(CentralEndpoint {
            url: "https://central.example.turso.io".to_string(),
            token: "eyJ_secret_central_token".to_string(),
        });
        assert!(get_usage_endpoint().is_some());
        assert!(get_central_endpoint().is_some());

        clear_usage_endpoint();
        clear_central_endpoint();
        assert!(get_usage_endpoint().is_none());
        assert!(get_central_endpoint().is_none());
    }

    #[test]
    fn test_sanitize_relay_error_body_strips_raw_payload() {
        let raw = "<html>secret_token=eyJhbGciOi...</html>";
        let sanitized = sanitize_relay_error_body(reqwest::StatusCode::BAD_GATEWAY, raw);
        assert_eq!(sanitized, "Relay error (502 Bad Gateway)");
        assert!(!sanitized.contains("eyJhbGciOi"));

        let json_err = r#"{"error":"Unauthorized"}"#;
        let sanitized_json = sanitize_relay_error_body(reqwest::StatusCode::UNAUTHORIZED, json_err);
        assert_eq!(sanitized_json, "Relay error (401 Unauthorized): Unauthorized");
    }
}

