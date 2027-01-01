use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::fs::File;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::time::SystemTime;

#[derive(Serialize)]
pub struct CliSession {
    pub id: String,
    pub cli: String,
    pub workspace_path: String,
    pub file_path: String,
    pub size_bytes: u64,
    pub modified_at: String,
    pub message_count: u64,
    pub title: Option<String>,
    pub preview: Option<String>,
}

#[derive(Serialize)]
pub struct CliSessionMessage {
    pub role: String,
    pub content: String,
    pub timestamp: Option<String>,
    pub model: Option<String>,
}

fn iso(t: SystemTime) -> String {
    let dt: DateTime<Utc> = t.into();
    dt.to_rfc3339()
}

/// Encode a workspace absolute path the way Claude Code names its project
/// directories: every non-alphanumeric character becomes `-`.
fn claude_encode(path: &str) -> String {
    path.chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect()
}

/// Droid names its session dirs by replacing only `/` with `-` (dots kept),
/// e.g. `/Users/x/superconsole` -> `-Users-x-superconsole`.
fn droid_encode(path: &str) -> String {
    path.replace('/', "-")
}

/// Grok names session dirs by replacing `/` with `%2F`.
fn grok_encode(path: &str) -> String {
    path.replace('/', "%2F")
}

/// Roots we are allowed to read CLI session content from.
fn allowed_roots(home: &Path) -> Vec<PathBuf> {
    vec![
        home.join(".claude"),
        home.join(".factory"),
        home.join(".antigravity"),
        home.join(".gemini"),
        home.join(".codex"),
        home.join(".grok"),
        home.join(".xai"),
        home.join(".warp"),
        home.join(".cursor"),
        home.join(".opencode"),
        home.join(".superconsole"),
    ]
}

fn is_allowed(home: &Path, target: &Path) -> bool {
    let canon = target
        .canonicalize()
        .unwrap_or_else(|_| target.to_path_buf());
    allowed_roots(home).iter().any(|root| {
        let r = root.canonicalize().unwrap_or_else(|_| root.clone());
        canon.starts_with(&r)
    })
}

fn count_lines(path: &Path) -> u64 {
    match File::open(path) {
        Ok(f) => BufReader::new(f)
            .lines()
            .filter(|l| l.as_ref().map(|s| !s.trim().is_empty()).unwrap_or(false))
            .count() as u64,
        Err(_) => 0,
    }
}

/// Resolve the on-disk session directory for a workspace + CLI, if it exists.
fn session_dir(home: &Path, workspace_path: &str, cli: &str) -> Option<PathBuf> {
    match cli {
        "claude" => {
            let base = home.join(".claude").join("projects");
            let encoded = claude_encode(workspace_path);
            let direct = crate::files::safe_join(home, &format!(".claude/projects/{}", encoded)).ok();
            if let Some(d) = direct.filter(|p| p.is_dir()) {
                return Some(d);
            }
            std::fs::read_dir(&base).ok()?.flatten().find_map(|e| {
                let name = e.file_name().to_string_lossy().to_string();
                if name == encoded && e.path().is_dir() {
                    Some(e.path())
                } else {
                    None
                }
            })
        }
        "droid" => {
            let encoded = droid_encode(workspace_path);
            let dir = crate::files::safe_join(home, &format!(".factory/sessions/{}", encoded)).ok()?;
            if dir.is_dir() {
                Some(dir)
            } else {
                None
            }
        }
        "cursor" | "cursor-agent" => {
            let dir = home.join(".cursor").join("sessions");
            if dir.is_dir() {
                Some(dir)
            } else {
                None
            }
        }
        "warp" | "warp-agent" => {
            let dir = home.join(".warp").join("sessions");
            if dir.is_dir() {
                Some(dir)
            } else {
                None
            }
        }
        "opencode" => {
            let dir = home.join(".opencode").join("sessions");
            if dir.is_dir() {
                Some(dir)
            } else {
                None
            }
        }
        _ => None,
    }
}

/// Recursively collect `.jsonl` files under a directory.
fn collect_jsonl(dir: &Path, out: &mut Vec<PathBuf>) {
    if let Ok(rd) = std::fs::read_dir(dir) {
        for entry in rd.flatten() {
            let path = entry.path();
            if path.is_dir() {
                collect_jsonl(&path, out);
            } else if path.extension().and_then(|e| e.to_str()) == Some("jsonl") {
                out.push(path);
            }
        }
    }
}

/// Read the first non-empty line of a file and parse it as JSON.
fn first_json_line(path: &Path) -> Option<serde_json::Value> {
    let file = File::open(path).ok()?;
    for line in BufReader::new(file).lines() {
        let line = line.ok()?;
        if line.trim().is_empty() {
            continue;
        }
        return serde_json::from_str::<serde_json::Value>(&line).ok();
    }
    None
}

/// Codex sessions live in `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl`.
fn list_codex_sessions(home: &Path, workspace_path: &str) -> Result<Vec<CliSession>, String> {
    let base = home.join(".codex").join("sessions");
    if !base.is_dir() {
        return Ok(Vec::new());
    }
    let mut files = Vec::new();
    collect_jsonl(&base, &mut files);

    let mut out: Vec<CliSession> = files
        .into_iter()
        .filter_map(|path| {
            let meta_line = first_json_line(&path)?;
            let payload = meta_line.get("payload").unwrap_or(&meta_line);
            let cwd = payload.get("cwd").and_then(|c| c.as_str())?;
            if cwd != workspace_path {
                return None;
            }
            let id = payload
                .get("id")
                .and_then(|i| i.as_str())
                .map(|s| s.to_string())
                .or_else(|| {
                    let stem = path.file_stem()?.to_str()?;
                    let parts: Vec<&str> = stem.split('-').collect();
                    if parts.len() >= 5 {
                        Some(parts[parts.len() - 5..].join("-"))
                    } else {
                        None
                    }
                })?;
            let fs_meta = std::fs::metadata(&path).ok()?;
            let modified = fs_meta.modified().unwrap_or(SystemTime::UNIX_EPOCH);
            Some(CliSession {
                id,
                cli: "codex".to_string(),
                workspace_path: workspace_path.to_string(),
                file_path: path.to_string_lossy().to_string(),
                size_bytes: fs_meta.len(),
                modified_at: iso(modified),
                message_count: count_lines(&path),
                title: None,
                preview: None,
            })
        })
        .collect();
    out.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
    Ok(out)
}

/// Antigravity sessions live under ~/.gemini/antigravity-cli/brain/<uuid>/.system_generated/logs/transcript.jsonl
fn list_antigravity_sessions(home: &Path, workspace_path: &str) -> Result<Vec<CliSession>, String> {
    let mut out: Vec<CliSession> = Vec::new();
    let mut seen_ids = std::collections::HashSet::new();

    // 1. Check conversation metadata index files (strictly match workspace)
    for metadata_path in [
        home.join(".gemini").join("antigravity-cli").join("cache").join("conversation_metadata.json"),
        home.join(".gemini").join("antigravity-ide").join("cache").join("conversation_metadata.json"),
    ] {
        if let Ok(content) = std::fs::read_to_string(&metadata_path) {
            if let Ok(map) = serde_json::from_str::<serde_json::Value>(&content) {
                let target = map.get("conversations").unwrap_or(&map);
                if let Some(convs) = target.as_object() {
                    for (id, val) in convs {
                    if seen_ids.contains(id) {
                        continue;
                    }
                    let summary = val.get("summary").unwrap_or(val);
                    let uris = summary.get("WorkspaceURIs").and_then(|u| u.as_array());
                    let matches_workspace = match uris {
                        Some(arr) if !arr.is_empty() => arr.iter().any(|u| {
                            u.as_str().map(|s| {
                                s == workspace_path
                                    || s.ends_with(workspace_path)
                                    || s == &format!("file://{}", workspace_path)
                            }).unwrap_or(false)
                        }),
                        _ => false, // Only match if explicitly belonging to this workspace
                    };
                    if !matches_workspace {
                        continue;
                    }

                    let title = summary.get("Title").and_then(|t| t.as_str()).filter(|t| !t.trim().is_empty()).map(|s| s.to_string());
                    let preview = summary.get("Preview").and_then(|p| p.as_str()).filter(|p| !p.trim().is_empty()).map(|s| s.to_string());

                    let candidates: Vec<PathBuf> = if crate::files::validate_slug(id).is_ok() {
                        [
                            crate::files::safe_join(home, &format!(".gemini/antigravity-cli/brain/{}/.system_generated/logs/transcript.jsonl", id)),
                            crate::files::safe_join(home, &format!(".gemini/antigravity-ide/brain/{}/.system_generated/logs/transcript.jsonl", id)),
                            crate::files::safe_join(home, &format!(".gemini/antigravity-cli/brain/{}/.system_generated/logs/transcript_full.jsonl", id)),
                            crate::files::safe_join(home, &format!(".gemini/antigravity-ide/brain/{}/.system_generated/logs/transcript_full.jsonl", id)),
                        ]
                        .into_iter()
                        .filter_map(Result::ok)
                        .collect()
                    } else {
                        Vec::new()
                    };
                    if let Some(p) = candidates.into_iter().find(|p| p.exists()) {
                        let meta = std::fs::metadata(&p).ok();
                        let modified = meta.as_ref().and_then(|m| m.modified().ok()).unwrap_or(SystemTime::UNIX_EPOCH);
                        seen_ids.insert(id.clone());
                        out.push(CliSession {
                            id: id.clone(),
                            cli: "antigravity".to_string(),
                            workspace_path: workspace_path.to_string(),
                            file_path: p.to_string_lossy().to_string(),
                            size_bytes: meta.map(|m| m.len()).unwrap_or(0),
                            modified_at: iso(modified),
                            message_count: count_lines(&p),
                            title,
                            preview,
                        });
                    }
                }
            }
        }
    }
}

    // 2. Check history.jsonl for any sessions explicitly executed in this workspace
    for hist_path in [
        home.join(".gemini").join("antigravity-cli").join("history.jsonl"),
        home.join(".gemini").join("antigravity-ide").join("history.jsonl"),
    ] {
        if let Ok(file) = File::open(&hist_path) {
            for line in BufReader::new(file).lines().flatten() {
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(&line) {
                    if let Some(ws) = v.get("workspace").and_then(|w| w.as_str()) {
                        if ws == workspace_path || ws.ends_with(workspace_path) {
                            if let Some(id) = v.get("conversationId").and_then(|c| c.as_str()) {
                                if !seen_ids.contains(id) {
                                    let candidates: Vec<PathBuf> = if crate::files::validate_slug(id).is_ok() {
                                        [
                                            crate::files::safe_join(home, &format!(".gemini/antigravity-cli/brain/{}/.system_generated/logs/transcript.jsonl", id)),
                                            crate::files::safe_join(home, &format!(".gemini/antigravity-ide/brain/{}/.system_generated/logs/transcript.jsonl", id)),
                                        ]
                                        .into_iter()
                                        .filter_map(Result::ok)
                                        .collect()
                                    } else {
                                        Vec::new()
                                    };
                                    if let Some(p) = candidates.into_iter().find(|p| p.exists()) {
                                        let meta = std::fs::metadata(&p).ok();
                                        let modified = meta.as_ref().and_then(|m| m.modified().ok()).unwrap_or(SystemTime::UNIX_EPOCH);
                                        seen_ids.insert(id.to_string());
                                        out.push(CliSession {
                                            id: id.to_string(),
                                            cli: "antigravity".to_string(),
                                            workspace_path: workspace_path.to_string(),
                                            file_path: p.to_string_lossy().to_string(),
                                            size_bytes: meta.map(|m| m.len()).unwrap_or(0),
                                            modified_at: iso(modified),
                                            message_count: count_lines(&p),
                                            title: None,
                                            preview: v.get("display").and_then(|d| d.as_str()).map(|s| s.to_string()),
                                        });
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // 3. Check last_conversations.json
    for last_path in [
        home.join(".gemini").join("antigravity-cli").join("cache").join("last_conversations.json"),
        home.join(".gemini").join("antigravity-ide").join("cache").join("last_conversations.json"),
    ] {
        if let Ok(content) = std::fs::read_to_string(&last_path) {
            if let Ok(map) = serde_json::from_str::<serde_json::Value>(&content) {
                if let Some(id) = map.get(workspace_path).and_then(|c| c.as_str()) {
                    if !seen_ids.contains(id) {
                        let candidates: Vec<PathBuf> = if crate::files::validate_slug(id).is_ok() {
                            [
                                crate::files::safe_join(home, &format!(".gemini/antigravity-cli/brain/{}/.system_generated/logs/transcript.jsonl", id)),
                                crate::files::safe_join(home, &format!(".gemini/antigravity-ide/brain/{}/.system_generated/logs/transcript.jsonl", id)),
                            ]
                            .into_iter()
                            .filter_map(Result::ok)
                            .collect()
                        } else {
                            Vec::new()
                        };
                        if let Some(p) = candidates.into_iter().find(|p| p.exists()) {
                            let meta = std::fs::metadata(&p).ok();
                            let modified = meta.as_ref().and_then(|m| m.modified().ok()).unwrap_or(SystemTime::UNIX_EPOCH);
                            seen_ids.insert(id.to_string());
                            out.push(CliSession {
                                id: id.to_string(),
                                cli: "antigravity".to_string(),
                                workspace_path: workspace_path.to_string(),
                                file_path: p.to_string_lossy().to_string(),
                                size_bytes: meta.map(|m| m.len()).unwrap_or(0),
                                modified_at: iso(modified),
                                message_count: count_lines(&p),
                                title: None,
                                preview: None,
                            });
                        }
                    }
                }
            }
        }
    }

    out.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
    Ok(out)
}

/// Grok Build sessions live under ~/.grok/sessions/<encoded_workspace_path>/<session_id>/chat_history.jsonl
fn list_grok_sessions(home: &Path, workspace_path: &str) -> Result<Vec<CliSession>, String> {
    let base = home.join(".grok").join("sessions");
    if !base.is_dir() {
        return Ok(Vec::new());
    }

    let encoded = grok_encode(workspace_path);
    let claude_enc = claude_encode(workspace_path);
    let mut target_dirs: Vec<PathBuf> = Vec::new();
    if let Ok(d) = crate::files::safe_join(&base, &encoded) {
        target_dirs.push(d);
    }
    if encoded != claude_enc {
        if let Ok(d) = crate::files::safe_join(&base, &claude_enc) {
            target_dirs.push(d);
        }
    }

    let mut out: Vec<CliSession> = Vec::new();
    let mut seen_ids = std::collections::HashSet::new();

    for dir in target_dirs {
        if !dir.is_dir() {
            continue;
        }
        if let Ok(rd) = std::fs::read_dir(&dir) {
            for entry in rd.flatten() {
                let p = entry.path();
                if !p.is_dir() {
                    continue;
                }
                let session_id = match p.file_name().and_then(|n| n.to_str()) {
                    Some(s) if !s.starts_with('.') => s.to_string(),
                    _ => continue,
                };
                if seen_ids.contains(&session_id) {
                    continue;
                }

                // Check summary.json for title / preview if available
                let mut title = None;
                let mut preview = None;
                let summary_path = p.join("summary.json");
                if summary_path.exists() {
                    if let Ok(content) = std::fs::read_to_string(&summary_path) {
                        if let Ok(v) = serde_json::from_str::<serde_json::Value>(&content) {
                            title = v.get("title").and_then(|t| t.as_str()).map(|s| s.to_string());
                            preview = v.get("preview").and_then(|pr| pr.as_str()).map(|s| s.to_string());
                        }
                    }
                }

                let history_file = p.join("chat_history.jsonl");
                let (file_path, size_bytes, modified_at, message_count) = if history_file.exists() {
                    let meta = std::fs::metadata(&history_file).ok();
                    let modified = meta.as_ref().and_then(|m| m.modified().ok()).unwrap_or(SystemTime::UNIX_EPOCH);
                    (
                        history_file.to_string_lossy().to_string(),
                        meta.map(|m| m.len()).unwrap_or(0),
                        iso(modified),
                        count_lines(&history_file),
                    )
                } else {
                    let meta = entry.metadata().ok();
                    let modified = meta.as_ref().and_then(|m| m.modified().ok()).unwrap_or(SystemTime::UNIX_EPOCH);
                    (
                        p.to_string_lossy().to_string(),
                        meta.map(|m| m.len()).unwrap_or(0),
                        iso(modified),
                        0,
                    )
                };
                seen_ids.insert(session_id.clone());
                out.push(CliSession {
                    id: session_id,
                    cli: "grok".to_string(),
                    workspace_path: workspace_path.to_string(),
                    file_path,
                    size_bytes,
                    modified_at,
                    message_count,
                    title,
                    preview,
                });
            }
        }
    }
    out.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
    Ok(out)
}

pub fn list_sessions(
    home: &Path,
    workspace_path: &str,
    cli: &str,
) -> Result<Vec<CliSession>, String> {
    if cli == "codex" {
        return list_codex_sessions(home, workspace_path);
    }
    if cli == "antigravity" {
        return list_antigravity_sessions(home, workspace_path);
    }
    if cli == "grok" || cli == "grok-build" || cli == "xai" || cli == "x-ai" {
        return list_grok_sessions(home, workspace_path);
    }
    let dir = match session_dir(home, workspace_path, cli) {
        Some(d) => d,
        None => return Ok(Vec::new()),
    };
    let mut out: Vec<CliSession> = std::fs::read_dir(&dir)
        .map_err(|e| e.to_string())?
        .flatten()
        .filter_map(|entry| {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("jsonl") {
                return None;
            }
            let meta = entry.metadata().ok()?;
            let modified = meta.modified().unwrap_or(SystemTime::UNIX_EPOCH);
            let id = path.file_stem()?.to_string_lossy().to_string();
            Some(CliSession {
                id,
                cli: cli.to_string(),
                workspace_path: workspace_path.to_string(),
                file_path: path.to_string_lossy().to_string(),
                size_bytes: meta.len(),
                modified_at: iso(modified),
                message_count: count_lines(&path),
                title: None,
                preview: None,
            })
        })
        .collect();
    out.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
    Ok(out)
}

fn value_to_text(v: &serde_json::Value) -> String {
    match v {
        serde_json::Value::String(s) => s.clone(),
        serde_json::Value::Array(arr) => {
            arr.iter().map(value_to_text).collect::<Vec<_>>().join("\n")
        }
        _ => v.to_string(),
    }
}

fn clean_xml_tag(s: &str, tag: &str) -> String {
    let open = format!("<{}>", tag);
    let close = format!("</{}>", tag);
    if let Some(start) = s.find(&open) {
        let after = &s[start + open.len()..];
        if let Some(end) = after.find(&close) {
            return after[..end].trim().to_string();
        }
    }
    s.trim().to_string()
}

/// Flatten an Antigravity transcript line into zero or more messages.
fn flatten_antigravity_line(v: &serde_json::Value, out: &mut Vec<CliSessionMessage>) {
    let typ = v.get("type").and_then(|t| t.as_str()).unwrap_or("");
    let source = v.get("source").and_then(|s| s.as_str()).unwrap_or("");
    let ts = v.get("created_at").and_then(|t| t.as_str()).map(|s| s.to_string());
    let raw_content = v.get("content").and_then(|c| c.as_str()).unwrap_or("");

    if typ == "USER_INPUT" || source == "USER_EXPLICIT" {
        let clean = clean_xml_tag(raw_content, "USER_REQUEST");
        if !clean.is_empty() {
            out.push(CliSessionMessage {
                role: "user".to_string(),
                content: clean,
                timestamp: ts,
                model: None,
            });
        }
    } else if typ == "PLANNER_RESPONSE" || source == "MODEL" {
        if !raw_content.trim().is_empty() {
            out.push(CliSessionMessage {
                role: "assistant".to_string(),
                content: raw_content.to_string(),
                timestamp: ts,
                model: None,
            });
        }
    }
}

/// Flatten a Grok Build chat_history line into zero or more messages.
fn flatten_grok_line(v: &serde_json::Value, out: &mut Vec<CliSessionMessage>) {
    let typ = v.get("type").and_then(|t| t.as_str()).unwrap_or("");
    let model = v.get("model_id").and_then(|m| m.as_str()).map(|s| s.to_string());

    if typ == "user" {
        let reason = v.get("synthetic_reason").and_then(|r| r.as_str()).unwrap_or("");
        if reason == "system_reminder" {
            return;
        }
        if let Some(blocks) = v.get("content").and_then(|c| c.as_array()) {
            for b in blocks {
                if let Some(text) = b.get("text").and_then(|t| t.as_str()) {
                    let clean = clean_xml_tag(text, "user_query");
                    if !clean.is_empty() {
                        out.push(CliSessionMessage {
                            role: "user".to_string(),
                            content: clean,
                            timestamp: None,
                            model: None,
                        });
                    }
                }
            }
        }
    } else if typ == "assistant" {
        if let Some(content_str) = v.get("content").and_then(|c| c.as_str()) {
            if !content_str.trim().is_empty() {
                out.push(CliSessionMessage {
                    role: "assistant".to_string(),
                    content: content_str.to_string(),
                    timestamp: None,
                    model,
                });
            }
        } else if let Some(blocks) = v.get("content").and_then(|c| c.as_array()) {
            for b in blocks {
                if let Some(text) = b.get("text").and_then(|t| t.as_str()) {
                    if !text.trim().is_empty() {
                        out.push(CliSessionMessage {
                            role: "assistant".to_string(),
                            content: text.to_string(),
                            timestamp: None,
                            model: model.clone(),
                        });
                    }
                }
            }
        }
    }
}

/// Flatten a Claude JSONL line into zero or more displayable messages.
fn flatten_claude_line(v: &serde_json::Value, out: &mut Vec<CliSessionMessage>) {
    let typ = v.get("type").and_then(|t| t.as_str()).unwrap_or("");
    if typ != "user" && typ != "assistant" {
        return;
    }
    let msg = match v.get("message") {
        Some(m) => m,
        None => return,
    };
    let role = msg.get("role").and_then(|r| r.as_str()).unwrap_or(typ);
    let model = msg
        .get("model")
        .and_then(|m| m.as_str())
        .map(|s| s.to_string());
    let ts = v
        .get("timestamp")
        .and_then(|t| t.as_str())
        .map(|s| s.to_string());

    match msg.get("content") {
        Some(serde_json::Value::String(s)) => {
            if !s.trim().is_empty() {
                out.push(CliSessionMessage {
                    role: role.to_string(),
                    content: s.clone(),
                    timestamp: ts,
                    model,
                });
            }
        }
        Some(serde_json::Value::Array(blocks)) => {
            for block in blocks {
                let btype = block.get("type").and_then(|t| t.as_str()).unwrap_or("");
                match btype {
                    "text" => {
                        let text = block.get("text").and_then(|t| t.as_str()).unwrap_or("");
                        if !text.trim().is_empty() {
                            out.push(CliSessionMessage {
                                role: role.to_string(),
                                content: text.to_string(),
                                timestamp: ts.clone(),
                                model: model.clone(),
                            });
                        }
                    }
                    "tool_use" => {
                        let name = block.get("name").and_then(|n| n.as_str()).unwrap_or("tool");
                        let input = block.get("input").map(value_to_text).unwrap_or_default();
                        out.push(CliSessionMessage {
                            role: "tool_use".to_string(),
                            content: format!("{}\n{}", name, input),
                            timestamp: ts.clone(),
                            model: None,
                        });
                    }
                    "tool_result" => {
                        let content = block.get("content").map(value_to_text).unwrap_or_default();
                        out.push(CliSessionMessage {
                            role: "tool_result".to_string(),
                            content,
                            timestamp: ts.clone(),
                            model: None,
                        });
                    }
                    _ => {}
                }
            }
        }
        _ => {}
    }
}

pub fn read_session(
    home: &Path,
    file_path: &str,
    cli: &str,
) -> Result<Vec<CliSessionMessage>, String> {
    let path = Path::new(file_path);
    if !is_allowed(home, path) {
        return Err("Path outside of allowed CLI session directories".into());
    }
    let file = File::open(path).map_err(|e| format!("Cannot read session: {}", e))?;
    let reader = BufReader::new(file);

    let mut out: Vec<CliSessionMessage> = Vec::new();
    let mut parsed_any = false;

    for line in reader.lines() {
        let line = match line {
            Ok(l) => l,
            Err(_) => continue,
        };
        if line.trim().is_empty() {
            continue;
        }
        if let Ok(v) = serde_json::from_str::<serde_json::Value>(&line) {
            parsed_any = true;
            if cli == "antigravity" || file_path.contains("transcript") {
                flatten_antigravity_line(&v, &mut out);
            } else if cli == "grok" || cli == "grok-build" || cli == "xai" || file_path.contains("chat_history") {
                flatten_grok_line(&v, &mut out);
            } else {
                flatten_claude_line(&v, &mut out);
            }
        }
    }

    if parsed_any && !out.is_empty() {
        return Ok(out);
    }

    // Fallback: return raw file content as a single message.
    let raw = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
    Ok(vec![CliSessionMessage {
        role: "raw".to_string(),
        content: raw,
        timestamp: None,
        model: None,
    }])
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CliModelItem {
    pub id: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub context_window: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub supports_reasoning: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub default_effort: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub supported_efforts: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CliConfigInfo {
    pub cli: String,
    pub model: Option<String>,
    pub effort: Option<String>,
    pub raw_model_string: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub models: Option<Vec<CliModelItem>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub supported_efforts: Option<Vec<String>>,
}

fn format_effort_display(raw: &str) -> String {
    match raw.to_lowercase().trim() {
        "low" => "Low".to_string(),
        "medium" | "med" => "Medium".to_string(),
        "high" => "High".to_string(),
        "xhigh" | "extra-high" | "extra high" => "Extra High".to_string(),
        "max" => "Max".to_string(),
        "ultra" => "Ultra".to_string(),
        "extra" => "Extra".to_string(),
        "none" | "off" => "Off".to_string(),
        other => {
            let mut c = other.chars();
            match c.next() {
                None => String::new(),
                Some(f) => f.to_uppercase().collect::<String>() + c.as_str(),
            }
        }
    }
}

fn normalize_effort_for_codex(eff: &str) -> String {
    match eff.to_lowercase().replace(' ', "").replace('-', "").as_str() {
        "low" => "low".to_string(),
        "medium" | "med" => "medium".to_string(),
        "high" => "high".to_string(),
        "xhigh" | "extrahigh" => "xhigh".to_string(),
        "max" => "max".to_string(),
        "ultra" => "ultra".to_string(),
        other => other.to_string(),
    }
}

pub fn get_cli_config(home: &Path, cli: &str) -> Result<CliConfigInfo, String> {
    let c = cli.to_lowercase();
    if c == "antigravity" || c == "agy" {
        let settings_path = home.join(".gemini").join("antigravity-cli").join("settings.json");
        if settings_path.exists() {
            if let Ok(content) = std::fs::read_to_string(&settings_path) {
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(&content) {
                    if let Some(m_str) = val.get("model").and_then(|v| v.as_str()) {
                        let m_lower = m_str.to_lowercase();
                        let effort = if m_lower.contains("low") {
                            Some("Low".to_string())
                        } else if m_lower.contains("high") {
                            Some("High".to_string())
                        } else if m_lower.contains("medium") || m_lower.contains("med") {
                            Some("Medium".to_string())
                        } else {
                            Some("Low".to_string())
                        };

                        let model_id = if m_lower.contains("3.8") {
                            Some("gemini-3.8-flash".to_string())
                        } else if m_lower.contains("3.7") {
                            Some("gemini-3.7-flash".to_string())
                        } else if m_lower.contains("3.6") {
                            Some("gemini-3.6-flash".to_string())
                        } else if m_lower.contains("3.1") {
                            Some("gemini-3.1-pro".to_string())
                        } else if m_lower.contains("sonnet") {
                            Some("claude-sonnet-4.6".to_string())
                        } else if m_lower.contains("opus") {
                            Some("claude-opus-4.6".to_string())
                        } else if m_lower.contains("gpt-oss") {
                            Some("gpt-oss-120b".to_string())
                        } else {
                            Some("gemini-3.8-flash".to_string())
                        };

                        return Ok(CliConfigInfo {
                            cli: cli.to_string(),
                            model: model_id,
                            effort,
                            raw_model_string: Some(m_str.to_string()),
                            models: None,
                            supported_efforts: Some(vec!["Low".into(), "Medium".into(), "High".into()]),
                        });
                    }
                }
            }
        }
        return Ok(CliConfigInfo {
            cli: cli.to_string(),
            model: Some("gemini-3.8-flash".to_string()),
            effort: Some("High".to_string()),
            raw_model_string: Some("Gemini 3.8 Flash (High)".to_string()),
            models: None,
            supported_efforts: Some(vec!["Low".into(), "Medium".into(), "High".into()]),
        });
    }

    if c == "codex" {
        let config_path = home.join(".codex").join("config.toml");
        let mut active_model = None;
        let mut active_effort = None;

        if config_path.exists() {
            if let Ok(content) = std::fs::read_to_string(&config_path) {
                for line in content.lines() {
                    let trimmed = line.trim();
                    if trimmed.starts_with("model ") || trimmed.starts_with("model=") {
                        let parts: Vec<&str> = trimmed.split('=').collect();
                        if parts.len() >= 2 {
                            let val = parts[1].trim().trim_matches('"').trim_matches('\'');
                            active_model = Some(val.to_string());
                        }
                    } else if trimmed.starts_with("model_reasoning_effort") {
                        let parts: Vec<&str> = trimmed.split('=').collect();
                        if parts.len() >= 2 {
                            let val = parts[1].trim().trim_matches('"').trim_matches('\'');
                            active_effort = Some(format_effort_display(val));
                        }
                    }
                }
            }
        }

        // Parse ~/.codex/models_cache.json for real-time models and reasoning efforts
        let cache_path = home.join(".codex").join("models_cache.json");
        let mut live_models: Vec<CliModelItem> = Vec::new();
        let mut selected_supported_efforts: Option<Vec<String>> = None;

        if cache_path.exists() {
            if let Ok(content) = std::fs::read_to_string(&cache_path) {
                if let Ok(json_val) = serde_json::from_str::<serde_json::Value>(&content) {
                    if let Some(models_arr) = json_val.get("models").and_then(|v| v.as_array()) {
                        for m_item in models_arr {
                            let slug = m_item.get("slug").and_then(|v| v.as_str()).unwrap_or("");
                            let display_name = m_item.get("display_name").and_then(|v| v.as_str()).unwrap_or(slug);
                            let ctx_win = m_item.get("context_window").and_then(|v| v.as_u64());
                            let def_effort = m_item.get("default_reasoning_level").and_then(|v| v.as_str()).map(format_effort_display);

                            let mut efforts_vec = Vec::new();
                            if let Some(levels) = m_item.get("supported_reasoning_levels").and_then(|v| v.as_array()) {
                                for lvl in levels {
                                    if let Some(eff_str) = lvl.get("effort").and_then(|v| v.as_str()) {
                                        efforts_vec.push(format_effort_display(eff_str));
                                    }
                                }
                            }

                            let visibility = m_item.get("visibility").and_then(|v| v.as_str()).unwrap_or("list");
                            let is_current = active_model.as_deref() == Some(slug);

                            if is_current && !efforts_vec.is_empty() {
                                selected_supported_efforts = Some(efforts_vec.clone());
                            }

                            if visibility == "list" || is_current {
                                live_models.push(CliModelItem {
                                    id: slug.to_string(),
                                    name: display_name.to_string(),
                                    context_window: ctx_win,
                                    supports_reasoning: Some(!efforts_vec.is_empty()),
                                    default_effort: def_effort,
                                    supported_efforts: if efforts_vec.is_empty() { None } else { Some(efforts_vec) },
                                });
                            }
                        }
                    }
                }
            }
        }

        let final_model = active_model.or_else(|| {
            live_models.first().map(|m| m.id.clone()).or_else(|| Some("gpt-5.6-luna".to_string()))
        });

        if selected_supported_efforts.is_none() {
            if let Some(fm) = &final_model {
                if let Some(found) = live_models.iter().find(|m| m.id == *fm) {
                    selected_supported_efforts = found.supported_efforts.clone();
                }
            }
        }

        if selected_supported_efforts.is_none() {
            selected_supported_efforts = Some(vec!["Low".into(), "Medium".into(), "High".into(), "Extra High".into(), "Max".into()]);
        }

        return Ok(CliConfigInfo {
            cli: cli.to_string(),
            model: final_model,
            effort: active_effort.or_else(|| Some("High".to_string())),
            raw_model_string: None,
            models: if live_models.is_empty() { None } else { Some(live_models) },
            supported_efforts: selected_supported_efforts,
        });
    }

    if c == "claude" {
        let settings_path = home.join(".claude").join("settings.json");
        let mut active_model: Option<String> = None;
        let mut active_effort: Option<String> = None;

        if settings_path.exists() {
            if let Ok(content) = std::fs::read_to_string(&settings_path) {
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(&content) {
                    if let Some(m) = val.get("model").and_then(|v| v.as_str()) {
                        let m_lower = m.to_lowercase();
                        let canonical = if m_lower.contains("haiku") {
                            if m_lower.contains("4.5") || m_lower.contains("4-5") {
                                "haiku-4.5"
                            } else {
                                "haiku-5.5"
                            }
                        } else if m_lower.contains("opus") {
                            "opus-5.5"
                        } else if m_lower.contains("sonnet") {
                            "sonnet-5.5"
                        } else if m_lower.contains("fable") {
                            "fable-5.1"
                        } else {
                            m
                        };
                        active_model = Some(canonical.to_string());
                    }
                    if let Some(eff) = val.get("effortLevel").and_then(|v| v.as_str()) {
                        active_effort = Some(format_effort_display(eff));
                    }
                }
            }
        }

        let mut claude_models = vec![
            CliModelItem {
                id: "haiku-5.5".to_string(),
                name: "Haiku 5.5".to_string(),
                context_window: Some(200000),
                supports_reasoning: Some(false),
                default_effort: None,
                supported_efforts: None,
            },
            CliModelItem {
                id: "sonnet-5.5".to_string(),
                name: "Sonnet 5.5".to_string(),
                context_window: Some(200000),
                supports_reasoning: Some(true),
                default_effort: Some("High".to_string()),
                supported_efforts: Some(vec!["Low".into(), "Medium".into(), "High".into(), "Extra".into(), "Max".into()]),
            },
            CliModelItem {
                id: "opus-5.5".to_string(),
                name: "Opus 5.5".to_string(),
                context_window: Some(200000),
                supports_reasoning: Some(true),
                default_effort: Some("High".to_string()),
                supported_efforts: Some(vec!["Low".into(), "Medium".into(), "High".into(), "Extra".into(), "Max".into()]),
            },
            CliModelItem {
                id: "fable-5.1".to_string(),
                name: "Fable 5.1".to_string(),
                context_window: Some(200000),
                supports_reasoning: Some(true),
                default_effort: Some("High".to_string()),
                supported_efforts: Some(vec!["Low".into(), "Medium".into(), "High".into(), "Extra".into(), "Max".into()]),
            },
            CliModelItem {
                id: "haiku-4.5".to_string(),
                name: "Haiku 4.5".to_string(),
                context_window: Some(200000),
                supports_reasoning: Some(false),
                default_effort: None,
                supported_efforts: None,
            },
        ];

        let claude_json_path = home.join(".claude.json");
        if claude_json_path.exists() {
            if let Ok(c_content) = std::fs::read_to_string(&claude_json_path) {
                if let Ok(c_val) = serde_json::from_str::<serde_json::Value>(&c_content) {
                    if let Some(add_opts) = c_val.get("additionalModelOptionsCache").and_then(|v| v.as_array()) {
                        for opt in add_opts {
                            if let Some(val_str) = opt.get("value").and_then(|v| v.as_str()) {
                                let label_str = opt.get("label").and_then(|v| v.as_str()).unwrap_or(val_str);
                                if !claude_models.iter().any(|m| m.id == val_str) {
                                    claude_models.push(CliModelItem {
                                        id: val_str.to_string(),
                                        name: label_str.to_string(),
                                        context_window: Some(200000),
                                        supports_reasoning: Some(true),
                                        default_effort: Some("High".to_string()),
                                        supported_efforts: Some(vec!["Low".into(), "Medium".into(), "High".into(), "Extra".into(), "Max".into()]),
                                    });
                                }
                            }
                        }
                    }
                }
            }
        }

        let final_model = active_model.unwrap_or_else(|| "haiku-5.5".to_string());
        let final_effort = active_effort.or_else(|| Some("Medium".to_string()));
        let supported_efforts = Some(vec!["Low".into(), "Medium".into(), "High".into(), "Extra".into(), "Max".into()]);

        return Ok(CliConfigInfo {
            cli: cli.to_string(),
            model: Some(final_model),
            effort: final_effort,
            raw_model_string: None,
            models: Some(claude_models),
            supported_efforts,
        });
    }

    if c == "droid" {
        let settings_path = home.join(".factory").join("settings.json");
        let mut active_model = None;
        let mut active_effort = None;

        if settings_path.exists() {
            if let Ok(content) = std::fs::read_to_string(&settings_path) {
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(&content) {
                    if let Some(m) = val.get("model").or_else(|| val.get("defaultModel")).and_then(|v| v.as_str()) {
                        active_model = Some(m.to_string());
                    }
                    if let Some(eff) = val.get("effort").and_then(|v| v.as_str()) {
                        active_effort = Some(format_effort_display(eff));
                    }
                }
            }
        }

        let final_model = active_model.unwrap_or_else(|| "gpt-5.6-sol".to_string());
        let is_haiku = final_model.to_lowercase().contains("haiku");

        return Ok(CliConfigInfo {
            cli: cli.to_string(),
            model: Some(final_model),
            effort: if is_haiku { None } else { active_effort.or_else(|| Some("High".to_string())) },
            raw_model_string: None,
            models: None,
            supported_efforts: if is_haiku { Some(Vec::new()) } else { Some(vec!["Low".into(), "Medium".into(), "High".into()]) },
        });
    }

    if c == "grok" || c == "grok-build" {
        return Ok(CliConfigInfo {
            cli: cli.to_string(),
            model: Some("grok-4.7".to_string()),
            effort: Some("High".to_string()),
            raw_model_string: None,
            models: None,
            supported_efforts: Some(vec!["Low".into(), "Medium".into(), "High".into(), "Extra High".into()]),
        });
    }

    Ok(CliConfigInfo {
        cli: cli.to_string(),
        model: None,
        effort: Some("Low".to_string()),
        raw_model_string: None,
        models: None,
        supported_efforts: None,
    })
}

pub fn is_model_valid_for_cli(cli: &str, model: &str) -> bool {
    let c = cli.to_lowercase();
    let m = model.to_lowercase();
    if c == "antigravity" || c == "agy" {
        return m.contains("gemini")
            || m.contains("deepmind")
            || m.contains("thinking")
            || m.contains("claude")
            || m.contains("gpt-oss");
    }
    if c == "claude" {
        return m.contains("haiku")
            || m.contains("sonnet")
            || m.contains("opus")
            || m.contains("fable")
            || m.contains("claude")
            || m == "default";
    }
    if c == "codex" {
        return m.contains("gpt")
            || m.contains("o1")
            || m.contains("o3")
            || m.contains("sol")
            || m.contains("astra")
            || m.contains("terra")
            || m.contains("luna")
            || m.contains("codex");
    }
    if c == "droid" {
        return m.contains("opus")
            || m.contains("gpt")
            || m.contains("glm")
            || m.contains("kimi")
            || m.contains("auto")
            || m.contains("droid")
            || m.contains("fable")
            || m.contains("sol")
            || m.contains("terra")
            || m.contains("luna")
            || m.contains("sonnet")
            || m.contains("haiku");
    }
    if c == "grok" || c == "grok-build" {
        return m.contains("grok") || m.contains("xai");
    }
    if c == "cursor" {
        return m.contains("claude") || m.contains("gpt") || m.contains("sonnet") || m.contains("gemini");
    }
    true
}

pub fn update_cli_config(home: &Path, cli: &str, model: &str, effort: Option<&str>) -> Result<(), String> {
    if !is_model_valid_for_cli(cli, model) {
        return Err(format!("Model '{}' is not valid for CLI '{}'", model, cli));
    }
    let c = cli.to_lowercase();
    if c == "antigravity" || c == "agy" {
        let dir = home.join(".gemini").join("antigravity-cli");
        let _ = std::fs::create_dir_all(&dir);
        let settings_path = dir.join("settings.json");
        let mut val = if settings_path.exists() {
            let content = std::fs::read_to_string(&settings_path).unwrap_or_else(|_| "{}".to_string());
            serde_json::from_str::<serde_json::Value>(&content).unwrap_or_else(|_| serde_json::json!({}))
        } else {
            serde_json::json!({})
        };

        let eff = effort.unwrap_or("High");
        let display_name = match model {
            "gemini-3.8-flash" => "Gemini 3.8 Flash",
            "gemini-3.7-flash" => "Gemini 3.7 Flash",
            "gemini-3.6-flash" => "Gemini 3.6 Flash",
            "gemini-3.1-pro" => "Gemini 3.1 Pro",
            "claude-sonnet-4.6" => "Claude Sonnet 4.6 (Thinking)",
            "claude-opus-4.6" => "Claude Opus 4.6 (Thinking)",
            "gpt-oss-120b" => "GPT-OSS 120B (Medium)",
            other => other,
        };
        let formatted = if display_name.contains('(') {
            display_name.to_string()
        } else {
            format!("{} ({})", display_name, eff)
        };
        val["model"] = serde_json::Value::String(formatted);

        let serialized = serde_json::to_string_pretty(&val).map_err(|e| e.to_string())?;
        std::fs::write(&settings_path, serialized).map_err(|e| e.to_string())?;
        return Ok(());
    }

    if c == "codex" {
        let dir = home.join(".codex");
        let _ = std::fs::create_dir_all(&dir);
        let config_path = dir.join("config.toml");
        let content = if config_path.exists() {
            std::fs::read_to_string(&config_path).unwrap_or_default()
        } else {
            String::new()
        };

        let mut lines: Vec<String> = content.lines().map(|s| s.to_string()).collect();
        let mut model_found = false;
        let mut effort_found = false;
        let eff = normalize_effort_for_codex(effort.unwrap_or("High"));

        for line in lines.iter_mut() {
            let trimmed = line.trim();
            if trimmed.starts_with("model ") || trimmed.starts_with("model=") {
                *line = format!("model = \"{}\"", model);
                model_found = true;
            } else if trimmed.starts_with("model_reasoning_effort") {
                *line = format!("model_reasoning_effort = \"{}\"", eff);
                effort_found = true;
            }
        }

        if !model_found {
            lines.insert(0, format!("model = \"{}\"", model));
        }
        if !effort_found {
            lines.insert(1, format!("model_reasoning_effort = \"{}\"", eff));
        }

        std::fs::write(&config_path, lines.join("\n")).map_err(|e| e.to_string())?;
        return Ok(());
    }

    if c == "claude" {
        let dir = home.join(".claude");
        let _ = std::fs::create_dir_all(&dir);
        let settings_path = dir.join("settings.json");
        let mut val = if settings_path.exists() {
            let content = std::fs::read_to_string(&settings_path).unwrap_or_else(|_| "{}".to_string());
            serde_json::from_str::<serde_json::Value>(&content).unwrap_or_else(|_| serde_json::json!({}))
        } else {
            serde_json::json!({})
        };

        let m_lower = model.to_lowercase();
        let claude_alias = if m_lower.contains("haiku") {
            if m_lower.contains("4.5") || m_lower.contains("4-5") {
                "haiku-4.5"
            } else {
                "haiku"
            }
        } else if m_lower.contains("opus") {
            "opus"
        } else if m_lower.contains("sonnet") {
            "sonnet"
        } else if m_lower.contains("fable") {
            "fable"
        } else {
            model
        };

        val["model"] = serde_json::Value::String(claude_alias.to_string());
        if let Some(eff) = effort {
            val["effortLevel"] = serde_json::Value::String(eff.to_lowercase());
        }

        let serialized = serde_json::to_string_pretty(&val).map_err(|e| e.to_string())?;
        std::fs::write(&settings_path, serialized).map_err(|e| e.to_string())?;
        return Ok(());
    }

    if c == "droid" {
        let dir = home.join(".factory");
        let _ = std::fs::create_dir_all(&dir);
        let settings_path = dir.join("settings.json");
        let mut val = if settings_path.exists() {
            let content = std::fs::read_to_string(&settings_path).unwrap_or_else(|_| "{}".to_string());
            serde_json::from_str::<serde_json::Value>(&content).unwrap_or_else(|_| serde_json::json!({}))
        } else {
            serde_json::json!({})
        };

        val["model"] = serde_json::Value::String(model.to_string());
        val["defaultModel"] = serde_json::Value::String(model.to_string());
        if let Some(eff) = effort {
            val["effort"] = serde_json::Value::String(eff.to_string());
        }

        let serialized = serde_json::to_string_pretty(&val).map_err(|e| e.to_string())?;
        std::fs::write(&settings_path, serialized).map_err(|e| e.to_string())?;
        return Ok(());
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn test_get_cli_config_real_paths() {
        if let Ok(home_str) = std::env::var("HOME") {
            let home = PathBuf::from(home_str);

            // Test Claude
            let claude_cfg = get_cli_config(&home, "claude").unwrap();
            println!("\n[Claude] model: {:?}, effort: {:?}, models count: {}", claude_cfg.model, claude_cfg.effort, claude_cfg.models.as_ref().map(|m| m.len()).unwrap_or(0));
            assert_eq!(claude_cfg.cli, "claude");
            assert!(claude_cfg.model.is_some());
            assert!(claude_cfg.models.is_some());

            // Test Codex
            let codex_cfg = get_cli_config(&home, "codex").unwrap();
            println!("[Codex] model: {:?}, effort: {:?}, supported efforts: {:?}", codex_cfg.model, codex_cfg.effort, codex_cfg.supported_efforts);
            assert_eq!(codex_cfg.cli, "codex");
            assert!(codex_cfg.model.is_some());
            assert!(codex_cfg.supported_efforts.is_some());

            // Test Antigravity
            let agy_cfg = get_cli_config(&home, "antigravity").unwrap();
            println!("[Antigravity] model: {:?}, effort: {:?}", agy_cfg.model, agy_cfg.effort);
            assert_eq!(agy_cfg.cli, "antigravity");
            assert!(agy_cfg.model.is_some());

            // Test Droid
            let droid_cfg = get_cli_config(&home, "droid").unwrap();
            println!("[Droid] model: {:?}, effort: {:?}", droid_cfg.model, droid_cfg.effort);
            assert_eq!(droid_cfg.cli, "droid");
            assert!(droid_cfg.model.is_some());
        }
    }
}



