// Shared cloud helpers: dev-only env loading + Turso HTTP (/v2/pipeline) access.

use serde_json::{json, Value};
use std::sync::Once;

pub fn create_shared_http_client() -> reqwest::Client {
    // native-tls delegates TLS to the OS (Apple Security.framework on iOS/macOS,
    // SChannel on Windows, OpenSSL on Linux). No cert store loading needed —
    // the OS handles CA verification. Works on iOS sandbox without special entitlements.
    reqwest::Client::builder()
        .user_agent("SuperConsole/1.0")
        .connect_timeout(std::time::Duration::from_secs(15))
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new())
}

static ENV_INIT: Once = Once::new();

pub fn ensure_env() {
    #[cfg(any(debug_assertions, test))]
    ENV_INIT.call_once(|| {
        for path in [".env", "../.env", "../../.env"] {
            if dotenvy::from_path(path).is_ok() {
                break;
            }
        }
    });
    #[cfg(not(any(debug_assertions, test)))]
    let _ = &ENV_INIT;
}

#[derive(Clone)]
pub struct TursoConfig {
    pub url: String,
    pub token: String,
}

pub fn turso_config() -> Result<TursoConfig, String> {
    // 1. RAM read-only endpoint from relay — zero .env dependency on release/mobile.
    if let Some(ep) = crate::worker_client::get_central_endpoint() {
        if !ep.url.trim().is_empty() && !ep.token.trim().is_empty() {
            let url = ep.url
                .replacen("libsql://", "https://", 1)
                .replacen("wss://", "https://", 1);
            return Ok(TursoConfig { url, token: ep.token.clone() });
        }
    }
    // 2. Fallback: .env / dev secrets (dev & test builds only)
    #[cfg(any(debug_assertions, test))]
    {
        ensure_env();
        let raw = option_env!("TURSO_DATABASE_URL")
            .filter(|s| !s.trim().is_empty())
            .map(String::from)
            .or_else(|| std::env::var("TURSO_DATABASE_URL").ok().filter(|s| !s.trim().is_empty()))
            .ok_or_else(|| "TURSO_DATABASE_URL is not set".to_string())?;
        let token = option_env!("TURSO_AUTH_TOKEN")
            .filter(|s| !s.trim().is_empty())
            .map(String::from)
            .or_else(|| std::env::var("TURSO_AUTH_TOKEN").ok().filter(|s| !s.trim().is_empty()))
            .ok_or_else(|| "TURSO_AUTH_TOKEN is not set".to_string())?;
        let url = raw
            .replacen("libsql://", "https://", 1)
            .replacen("wss://", "https://", 1);
        return Ok(TursoConfig { url, token });
    }
    #[cfg(not(any(debug_assertions, test)))]
    Err("CentralDB endpoint not hydrated in RAM".to_string())
}

/// Feature flag controlling whether the client may open direct Turso UsageDB connections.
/// Disabled (`false`) per P4-07: clients batch usage via authenticated Relay `POST /v1/usage`
/// and never receive `TURSO_USAGE_AUTH_TOKEN`.
pub const DIRECT_USAGE_PIPELINE_ENABLED: bool = false;

/// Resolves Turso UsageDB configuration (disabled on clients unless `DIRECT_USAGE_PIPELINE_ENABLED`).
pub fn turso_usage_config() -> Result<TursoConfig, String> {
    if !DIRECT_USAGE_PIPELINE_ENABLED {
        return Err("Direct UsageDB client pipeline disabled; telemetry routes via Relay POST /v1/usage".to_string());
    }

    // Check in-memory RAM cache from worker relay
    if let Some(ep) = crate::worker_client::get_usage_endpoint() {
        if !ep.url.trim().is_empty() && !ep.token.trim().is_empty() {
            let url = ep.url
                .replacen("libsql://", "https://", 1)
                .replacen("wss://", "https://", 1);
            return Ok(TursoConfig {
                url,
                token: ep.token.clone(),
            });
        }
    }

    #[cfg(any(debug_assertions, test))]
    {
        ensure_env();
        let raw = option_env!("TURSO_USAGE_DATABASE_URL")
            .filter(|s| !s.trim().is_empty())
            .map(String::from)
            .or_else(|| std::env::var("TURSO_USAGE_DATABASE_URL").ok().filter(|s| !s.trim().is_empty()));

        let token = option_env!("TURSO_USAGE_AUTH_TOKEN")
            .filter(|s| !s.trim().is_empty())
            .map(String::from)
            .or_else(|| std::env::var("TURSO_USAGE_AUTH_TOKEN").ok().filter(|s| !s.trim().is_empty()));

        if let (Some(r), Some(t)) = (raw, token) {
            let url = r
                .replacen("libsql://", "https://", 1)
                .replacen("wss://", "https://", 1);
            return Ok(TursoConfig { url, token: t });
        }
    }

    // Fallback to central turso_config if separate usage db is not yet configured
    turso_config()
}

/// Returns true if UsageDB config came from RAM (relay session), false if from .env or baked.
#[allow(dead_code)]
pub fn turso_usage_config_is_ram() -> bool {
    if let Some(ep) = crate::worker_client::get_usage_endpoint() {
        !ep.url.trim().is_empty() && !ep.token.trim().is_empty()
    } else {
        false
    }
}

pub async fn turso_execute(
    client: &reqwest::Client,
    cfg: &TursoConfig,
    sql: &str,
    args: Vec<Option<String>>,
) -> Result<Value, String> {
    let stmt_args: Vec<Value> = args
        .into_iter()
        .map(|a| match a {
            Some(v) => json!({ "type": "text", "value": v }),
            None => json!({ "type": "null" }),
        })
        .collect();

    let raw_url = cfg.url.trim().trim_end_matches('/');
    let clean_url = if raw_url.starts_with("libsql://") {
        raw_url.replacen("libsql://", "https://", 1)
    } else if raw_url.starts_with("wss://") {
        raw_url.replacen("wss://", "https://", 1)
    } else {
        raw_url.to_string()
    };

    let resp = client
        .post(format!("{}/v2/pipeline", clean_url))
        .bearer_auth(&cfg.token)
        .json(&json!({
            "requests": [
                { "type": "execute", "stmt": { "sql": sql, "args": stmt_args } },
                { "type": "close" }
            ]
        }))
        .send()
        .await
        .map_err(|e| format!("Turso request failed: {}", e.without_url()))?;

    let body: Value = resp
        .json()
        .await
        .map_err(|e| format!("Turso response parse failed: {}", e))?;

    if let Some(err) = body["results"][0]["error"].as_object() {
        let msg = err
            .get("message")
            .and_then(|m| m.as_str())
            .unwrap_or("unknown Turso error");
        return Err(format!("Turso error: {}", msg));
    }
    Ok(body["results"][0]["response"]["result"].clone())
}

/// Blocking version of `turso_execute` using `reqwest::blocking::Client`.
/// Safe to call from `tokio::task::spawn_blocking` — does NOT require or touch
/// any async runtime, so it cannot deadlock the Tokio thread pool.
pub fn turso_execute_blocking(
    cfg: &TursoConfig,
    sql: &str,
    args: Vec<Option<String>>,
) -> Result<Value, String> {
    let stmt_args: Vec<Value> = args
        .into_iter()
        .map(|a| match a {
            Some(v) => json!({ "type": "text", "value": v }),
            None => json!({ "type": "null" }),
        })
        .collect();

    let raw_url = cfg.url.trim().trim_end_matches('/');
    let clean_url = if raw_url.starts_with("libsql://") {
        raw_url.replacen("libsql://", "https://", 1)
    } else if raw_url.starts_with("wss://") {
        raw_url.replacen("wss://", "https://", 1)
    } else {
        raw_url.to_string()
    };

    let client = reqwest::blocking::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(10))
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))?;

    let resp = client
        .post(format!("{}/v2/pipeline", clean_url))
        .bearer_auth(&cfg.token)
        .json(&json!({
            "requests": [
                { "type": "execute", "stmt": { "sql": sql, "args": stmt_args } },
                { "type": "close" }
            ]
        }))
        .send()
        .map_err(|e| format!("Turso request failed: {}", e.without_url()))?;

    let body: Value = resp
        .json()
        .map_err(|e| format!("Turso response parse failed: {e}"))?;

    if let Some(err) = body["results"][0]["error"].as_object() {
        let msg = err
            .get("message")
            .and_then(|m| m.as_str())
            .unwrap_or("unknown Turso error");
        return Err(format!("Turso error: {}", msg));
    }
    Ok(body["results"][0]["response"]["result"].clone())
}

/// Blocking batch version — sends multiple SQL statements in one Hrana pipeline request.
/// Safe to call from `tokio::task::spawn_blocking`.
pub fn turso_execute_batch_blocking(
    cfg: &TursoConfig,
    statements: &[(String, Vec<serde_json::Value>)],
) -> Result<(), String> {
    let raw_url = cfg.url.trim().trim_end_matches('/');
    let clean_url = if raw_url.starts_with("libsql://") {
        raw_url.replacen("libsql://", "https://", 1)
    } else if raw_url.starts_with("wss://") {
        raw_url.replacen("wss://", "https://", 1)
    } else {
        raw_url.to_string()
    };

    // Chunk into batches of 200 statements to stay within Turso's pipeline size limits.
    // Sending thousands of statements in a single request causes payload rejection.
    // 200 statements ≈ 100 rows per push call (each row = 1 upsert + 1 sync_changes insert).
    const HRANA_CHUNK_SIZE: usize = 200;
    let chunks: Vec<&[(String, Vec<serde_json::Value>)]> = statements.chunks(HRANA_CHUNK_SIZE).collect();

    for chunk in chunks {
        let requests: Vec<Value> = chunk
            .iter()
            .map(|(sql, args)| {
                json!({
                    "type": "execute",
                    "stmt": { "sql": sql, "args": args }
                })
            })
            .chain(std::iter::once(json!({ "type": "close" })))
            .collect();

        let client = reqwest::blocking::Client::builder()
            .connect_timeout(std::time::Duration::from_secs(10))
            .timeout(std::time::Duration::from_secs(15))
            .build()
            .map_err(|e| format!("Failed to build HTTP client: {e}"))?;

        let resp = client
            .post(format!("{}/v2/pipeline", clean_url))
            .bearer_auth(&cfg.token)
            .json(&json!({ "requests": requests }))
            .send()
            .map_err(|e| format!("Turso batch request failed: {}", e.without_url()))?;

        let body: Value = resp
            .json()
            .map_err(|e| format!("Turso batch response parse failed: {e}"))?;

        if let Some(results) = body["results"].as_array() {
            for result in results {
                if let Some(err) = result["error"].as_object() {
                    let msg = err
                        .get("message")
                        .and_then(|m| m.as_str())
                        .unwrap_or("unknown Turso error");
                    return Err(format!("Turso error: {}", msg));
                }
            }
        }
    }
    Ok(())
}

pub fn rows(result: &Value) -> Vec<Value> {
    result["rows"].as_array().cloned().unwrap_or_default()
}

pub fn cell_text(row: &Value, idx: usize) -> String {
    row.get(idx)
        .and_then(|c| c["value"].as_str())
        .unwrap_or("")
        .to_string()
}

pub fn cell_opt(row: &Value, idx: usize) -> Option<String> {
    let cell = row.get(idx)?;
    if cell["type"].as_str() == Some("null") {
        return None;
    }
    cell["value"].as_str().map(|s| s.to_string())
}

/// Idempotently add the desktop-managed project settings columns to the cloud
/// `projects` table. The web migration also adds them; this is a fallback so
/// the desktop never fails against an un-migrated DB. Duplicate-column errors
/// are expected and ignored.
pub async fn ensure_project_settings_columns(
    client: &reqwest::Client,
    cfg: &TursoConfig,
) -> Result<(), String> {
    for stmt in [
        "ALTER TABLE projects ADD COLUMN default_run_mode TEXT NOT NULL DEFAULT 'cli'",
        "ALTER TABLE projects ADD COLUMN default_cli TEXT NOT NULL DEFAULT 'claude'",
        "ALTER TABLE projects ADD COLUMN default_provider TEXT NOT NULL DEFAULT 'anthropic'",
        "ALTER TABLE projects ADD COLUMN default_model TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE projects ADD COLUMN script_setup TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE projects ADD COLUMN script_run TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE projects ADD COLUMN script_teardown TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE projects ADD COLUMN script_auto_run INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE projects ADD COLUMN repo_url TEXT",
        "ALTER TABLE projects ADD COLUMN description TEXT",
        "ALTER TABLE projects ADD COLUMN tagline TEXT",
        "ALTER TABLE projects ADD COLUMN details TEXT",
        "ALTER TABLE projects ADD COLUMN logo_url TEXT",
        "ALTER TABLE projects ADD COLUMN image_url TEXT",
        "ALTER TABLE projects ADD COLUMN slider TEXT NOT NULL DEFAULT '[]'",
        "ALTER TABLE projects ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE projects ADD COLUMN is_public INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE projects ADD COLUMN show_usage INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE projects ADD COLUMN show_team INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE projects ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''",
        "UPDATE projects SET updated_at = datetime('now') WHERE updated_at = ''",
        "ALTER TABLE users ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''",
        "UPDATE users SET updated_at = datetime('now') WHERE updated_at = ''",
    ] {
        let _ = turso_execute(client, cfg, stmt, vec![]).await;
    }
    Ok(())
}

/// Establish a strongly-typed connection to a remote Turso database (CentralDB or UserDB)
/// using the official libSQL client with connection pooling and typed parameters.
pub async fn libsql_connect(cfg: &TursoConfig) -> Result<libsql::Connection, String> {
    let clean_url = cfg
        .url
        .trim()
        .replacen("libsql://", "https://", 1)
        .replacen("wss://", "https://", 1);
    let db = libsql::Builder::new_remote(clean_url, cfg.token.clone())
        .build()
        .await
        .map_err(|e| format!("Failed to build libSQL client: {}", e))?;
    db.connect()
        .map_err(|e| format!("Failed to connect via libSQL: {}", e))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_libsql_remote_connection_if_configured() {
        if let Ok(cfg) = turso_config() {
            let conn = libsql_connect(&cfg).await.expect("Must connect to remote Turso");
            let mut rows = conn
                .query("SELECT 1", ())
                .await
                .expect("Must query remote Turso via libSQL");
            let row = rows.next().await.unwrap().expect("Must return row");
            let val: i64 = row.get(0).unwrap();
            assert_eq!(val, 1);
        }
    }
}

