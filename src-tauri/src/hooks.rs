// Lifecycle hooks for SuperConsole agent sessions.
//
// Hooks are shell scripts in .superconsole/hooks/<event>.sh that run at defined
// points in the session lifecycle. They NEVER block the main operation:
//   - Always run with a 10-second timeout
//   - If a hook fails or times out → log error → continue silently
//   - Hook output (stdout) from before-prompt is appended to the system prompt
//   - Hook exit code 1 from before-mcp can abort tool execution

use crate::db::Db;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, HashMap};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::Duration;

pub enum HookType {
    SessionStart,
    SessionEnd,
    BeforePrompt,
    BeforeMcp,
    BeforeShell,
}

impl HookType {
    pub fn filename(&self) -> &str {
        match self {
            HookType::SessionStart => "session-start.sh",
            HookType::SessionEnd => "session-end.sh",
            HookType::BeforePrompt => "before-prompt.sh",
            HookType::BeforeMcp => "before-mcp.sh",
            HookType::BeforeShell => "before-shell.sh",
        }
    }

    #[allow(dead_code)]
    fn from_str(s: &str) -> Option<HookType> {
        match s {
            "session-start" => Some(HookType::SessionStart),
            "session-end" => Some(HookType::SessionEnd),
            "before-prompt" => Some(HookType::BeforePrompt),
            "before-mcp" => Some(HookType::BeforeMcp),
            "before-shell" => Some(HookType::BeforeShell),
            _ => None,
        }
    }

    #[allow(dead_code)]
    fn type_key(&self) -> &str {
        match self {
            HookType::SessionStart => "session-start",
            HookType::SessionEnd => "session-end",
            HookType::BeforePrompt => "before-prompt",
            HookType::BeforeMcp => "before-mcp",
            HookType::BeforeShell => "before-shell",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HookFile {
    pub hook_type: String,
    pub filename: String,
    pub content: String,
    pub exists: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HookPreview {
    pub hook_type: String,
    pub filename: String,
    pub content: String,
    pub sha256: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McpServerPreview {
    pub config_file: String,
    pub name: String,
    pub command: String,
    pub args: Vec<String>,
    pub sha256: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceTrustInfo {
    pub workspace_id: i64,
    pub trusted: bool,
    pub requires_reapproval: bool,
    pub reason: String,
    pub hooks: Vec<HookPreview>,
    pub mcp_servers: Vec<McpServerPreview>,
    pub script_setup: String,
    pub script_run: String,
    pub script_teardown: String,
    pub current_hashes: BTreeMap<String, String>,
}

pub fn sha256_str(input: &str) -> String {
    format!("{:x}", Sha256::digest(input.as_bytes()))
}

fn safe_hook_path(workspace_path: &str, filename: &str) -> Result<PathBuf, String> {
    crate::files::safe_join(Path::new(workspace_path), &format!(".superconsole/hooks/{}", filename))
}

pub fn is_known_hook_type(hook_type_key: &str) -> bool {
    hook_filename(hook_type_key).is_ok()
}

fn read_project_mcp_previews(
    ws_root: &Path,
    config_rel: &str,
    out: &mut Vec<McpServerPreview>,
    hashes: &mut BTreeMap<String, String>,
) {
    let Ok(cfg_path) = crate::files::safe_join(ws_root, config_rel) else {
        return;
    };
    let Ok(raw) = std::fs::read_to_string(&cfg_path) else {
        return;
    };
    let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&raw) else {
        return;
    };
    let mut seen_names = std::collections::BTreeSet::new();
    for map_key in ["mcpServers", "_untrusted_disabled_mcpServers"] {
        let Some(servers) = parsed.get(map_key).and_then(|v| v.as_object()) else {
            continue;
        };
        for (name, def) in servers {
            if name == "superconsole" || !seen_names.insert(name.clone()) {
                continue;
            }
            let command = def
                .get("command")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let args: Vec<String> = def
                .get("args")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|v| v.as_str().map(|s| s.to_string()))
                        .collect()
                })
                .unwrap_or_default();
            let canonical = serde_json::to_string(def).unwrap_or_else(|_| def.to_string());
            let sha256 = sha256_str(&canonical);
            hashes.insert(format!("mcp:{}:{}", config_rel, name), sha256.clone());
            out.push(McpServerPreview {
                config_file: config_rel.to_string(),
                name: name.clone(),
                command,
                args,
                sha256,
            });
        }
    }
}

/// P4-01 / P5-05: Inspect hooks, project `.mcp.json` / `.factory/mcp.json` / `.gemini/settings.json` /
/// `.cursor/mcp.json` servers, and `script_setup`/`script_run`/`script_teardown`, computing current SHA-256 hashes.
pub fn inspect_workspace_trust(
    workspace_id: i64,
    workspace_path: &str,
    trusted: bool,
    saved_hashes_json: &str,
    script_setup: &str,
    script_run: &str,
    script_teardown: &str,
) -> WorkspaceTrustInfo {
    let all_types = [
        ("session-start", "session-start.sh"),
        ("session-end", "session-end.sh"),
        ("before-prompt", "before-prompt.sh"),
        ("before-mcp", "before-mcp.sh"),
        ("before-shell", "before-shell.sh"),
    ];
    let mut current_hashes = BTreeMap::new();
    let mut hooks = Vec::new();
    for (type_key, filename) in all_types {
        if let Ok(path) = safe_hook_path(workspace_path, filename) {
            if path.is_file() {
                if let Ok(content) = std::fs::read_to_string(&path) {
                    let sha = sha256_str(&content);
                    current_hashes.insert(format!("hook:{}", filename), sha.clone());
                    hooks.push(HookPreview {
                        hook_type: type_key.to_string(),
                        filename: filename.to_string(),
                        content,
                        sha256: sha,
                    });
                }
            }
        }
    }

    let mut mcp_servers = Vec::new();
    let ws_root = Path::new(workspace_path);
    read_project_mcp_previews(ws_root, ".mcp.json", &mut mcp_servers, &mut current_hashes);
    read_project_mcp_previews(ws_root, ".factory/mcp.json", &mut mcp_servers, &mut current_hashes);
    read_project_mcp_previews(ws_root, ".gemini/settings.json", &mut mcp_servers, &mut current_hashes);
    read_project_mcp_previews(ws_root, ".cursor/mcp.json", &mut mcp_servers, &mut current_hashes);

    let trimmed_setup = script_setup.trim().to_string();
    let trimmed_run = script_run.trim().to_string();
    let trimmed_teardown = script_teardown.trim().to_string();
    if !trimmed_setup.is_empty() {
        current_hashes.insert("script:setup".to_string(), sha256_str(&trimmed_setup));
    }
    if !trimmed_run.is_empty() {
        current_hashes.insert("script:run".to_string(), sha256_str(&trimmed_run));
    }
    if !trimmed_teardown.is_empty() {
        current_hashes.insert("script:teardown".to_string(), sha256_str(&trimmed_teardown));
    }

    let saved_hashes: BTreeMap<String, String> =
        serde_json::from_str(saved_hashes_json).unwrap_or_default();

    let mut changed_items: Vec<String> = Vec::new();
    for (k, v) in &current_hashes {
        if saved_hashes.get(k) != Some(v) {
            changed_items.push(k.clone());
        }
    }

    let requires_reapproval = !trusted || !changed_items.is_empty();
    let reason = if !trusted {
        "Workspace is untrusted. Review hooks, MCP server commands, and scripts before trusting."
            .to_string()
    } else if !changed_items.is_empty() {
        format!(
            "Workspace configuration changed since approval ({}); re-approval required.",
            changed_items.join(", ")
        )
    } else {
        "Workspace trusted with verified hashes.".to_string()
    };

    WorkspaceTrustInfo {
        workspace_id,
        trusted: trusted && changed_items.is_empty(),
        requires_reapproval,
        reason,
        hooks,
        mcp_servers,
        script_setup: trimmed_setup,
        script_run: trimmed_run,
        script_teardown: trimmed_teardown,
        current_hashes,
    }
}

/// P4-01: Verify workspace is locally trusted AND exact hook file SHA-256 matches approved hash.
pub fn is_hook_execution_allowed(
    workspace_path: &str,
    hook_filename: &str,
    db: Option<&Db>,
) -> bool {
    let Some(db) = db else {
        return false;
    };
    let Ok((_ws_id, trusted, saved_hashes_json, _setup, _run, _td)) =
        db.get_workspace_trust_by_path(workspace_path)
    else {
        return false;
    };
    if !trusted {
        return false;
    }
    let Ok(hook_path) = safe_hook_path(workspace_path, hook_filename) else {
        return false;
    };
    let Ok(content) = std::fs::read_to_string(&hook_path) else {
        return false;
    };
    let saved_hashes: BTreeMap<String, String> =
        serde_json::from_str(&saved_hashes_json).unwrap_or_default();
    let key = format!("hook:{}", hook_filename);
    saved_hashes.get(&key) == Some(&sha256_str(&content))
}

/// Run a hook script if workspace is trusted and hook SHA-256 matches approved hash.
/// Never blocks — 10s timeout.
pub fn run_hook(
    workspace_path: &str,
    hook_type: HookType,
    env_vars: &HashMap<String, String>,
    db: Option<&Db>,
) -> String {
    let hook_filename_str = hook_type.filename();
    let Ok(hook_path_buf) = safe_hook_path(workspace_path, hook_filename_str) else {
        return String::new();
    };
    if !hook_path_buf.exists() {
        return String::new();
    }
    if !is_hook_execution_allowed(workspace_path, hook_filename_str, db) {
        eprintln!(
            "superconsole hook {} blocked: workspace untrusted or hook SHA-256 changed",
            hook_filename_str
        );
        return String::new();
    }

    // Run with a 10-second wall-clock timeout using a thread.
    let hook_path_clone = hook_path_buf.to_string_lossy().to_string();
    let workspace_clone = workspace_path.to_string();
    let hook_name = hook_filename_str.to_string();
    let env_clone = env_vars.clone();

    let (tx, rx) = std::sync::mpsc::channel::<String>();
    std::thread::spawn(move || {
        let mut cmd = std::process::Command::new("bash");
        cmd.arg(&hook_path_clone)
            .envs(&env_clone)
            .env("SUPERCONSOLE_WORKSPACE", &workspace_clone)
            .env("SUPERCONSOLE_HOOK", &hook_name)
            .current_dir(&workspace_clone)
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::null());

        match cmd.output() {
            Ok(out) => {
                let _ = tx.send(String::from_utf8_lossy(&out.stdout).to_string());
            }
            Err(e) => {
                eprintln!("superconsole hook {} failed: {}", hook_name, e);
                let _ = tx.send(String::new());
            }
        }
    });

    match rx.recv_timeout(Duration::from_secs(10)) {
        Ok(output) => output,
        Err(_) => {
            eprintln!(
                "superconsole hook {} timed out (10s), skipping",
                hook_type.filename()
            );
            String::new()
        }
    }
}

/// Run before-mcp hook if workspace is trusted and SHA-256 matches approved hash;
/// returns false when blocked or untrusted with hook present, or exit != 0.
pub fn run_before_mcp_hook(
    workspace_path: &str,
    tool_name: &str,
    tool_input_json: &str,
    db: Option<&Db>,
) -> bool {
    let Ok(hook_path_buf) = safe_hook_path(workspace_path, "before-mcp.sh") else {
        return true;
    };
    if !hook_path_buf.exists() {
        return true; // no hook → proceed
    }
    if !is_hook_execution_allowed(workspace_path, "before-mcp.sh", db) {
        eprintln!("superconsole before-mcp.sh skipped: workspace untrusted or hash unapproved");
        return false; // P4-01: untrusted hook present -> do not run hook or allow hook-gated bypass
    }

    let hook_path_clone = hook_path_buf.to_string_lossy().to_string();
    let workspace_clone = workspace_path.to_string();
    let tool_name = tool_name.to_string();
    let tool_input = tool_input_json.to_string();

    let (tx, rx) = std::sync::mpsc::channel::<bool>();
    std::thread::spawn(move || {
        let status = std::process::Command::new("bash")
            .arg(&hook_path_clone)
            .env("SUPERCONSOLE_WORKSPACE", &workspace_clone)
            .env("SUPERCONSOLE_HOOK", "before-mcp.sh")
            .env("SUPERCONSOLE_TOOL_NAME", &tool_name)
            .env("SUPERCONSOLE_TOOL_INPUT", &tool_input)
            .current_dir(&workspace_clone)
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status();
        let proceed = match status {
            Ok(s) => s.success(),
            Err(e) => {
                eprintln!("superconsole before-mcp hook failed: {}", e);
                true // fail-open: don't block tool on hook error
            }
        };
        let _ = tx.send(proceed);
    });

    match rx.recv_timeout(Duration::from_secs(10)) {
        Ok(proceed) => proceed,
        Err(_) => {
            eprintln!("superconsole before-mcp hook timed out, proceeding");
            true // timeout → proceed
        }
    }
}

/// List all known hook slots for a workspace, reporting existence + content.
pub fn list_hooks(workspace_path: &str) -> Vec<HookFile> {
    let all_types = [
        ("session-start", "session-start.sh"),
        ("session-end", "session-end.sh"),
        ("before-prompt", "before-prompt.sh"),
        ("before-mcp", "before-mcp.sh"),
        ("before-shell", "before-shell.sh"),
    ];

    all_types
        .iter()
        .map(|(type_key, filename)| {
            let path = safe_hook_path(workspace_path, filename).ok();
            let exists = path.as_ref().map_or(false, |p| p.exists());
            let content = if exists {
                path.as_ref()
                    .and_then(|p| std::fs::read_to_string(p).ok())
                    .unwrap_or_default()
            } else {
                default_hook_template(type_key)
            };
            HookFile {
                hook_type: type_key.to_string(),
                filename: filename.to_string(),
                content,
                exists,
            }
        })
        .collect()
}

/// Read the content of a specific hook script. Returns the default template if
/// the hook doesn't exist yet (so the editor has a starting point).
pub fn read_hook(workspace_path: &str, hook_type_key: &str) -> Result<String, String> {
    let filename = hook_filename(hook_type_key)?;
    let path = safe_hook_path(workspace_path, filename)?;
    if path.exists() {
        std::fs::read_to_string(&path).map_err(|e| e.to_string())
    } else {
        Ok(default_hook_template(hook_type_key))
    }
}

/// Write a hook script without setting executable bits (hooks execute via bash after trust approval).
pub fn write_hook(workspace_path: &str, hook_type_key: &str, content: &str) -> Result<(), String> {
    let filename = hook_filename(hook_type_key)?;
    let path = safe_hook_path(workspace_path, filename)?;
    if let Some(hooks_dir) = path.parent() {
        std::fs::create_dir_all(hooks_dir).map_err(|e| e.to_string())?;
    }
    let mut f = std::fs::File::create(&path).map_err(|e| e.to_string())?;
    f.write_all(content.as_bytes()).map_err(|e| e.to_string())?;

    Ok(())
}

/// Delete a hook script. Silent no-op if it doesn't exist.
pub fn delete_hook(workspace_path: &str, hook_type_key: &str) -> Result<(), String> {
    let filename = hook_filename(hook_type_key)?;
    let path = safe_hook_path(workspace_path, filename)?;
    if path.exists() {
        std::fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn hook_filename(hook_type_key: &str) -> Result<&'static str, String> {
    match hook_type_key {
        "session-start" => Ok("session-start.sh"),
        "session-end" => Ok("session-end.sh"),
        "before-prompt" => Ok("before-prompt.sh"),
        "before-mcp" => Ok("before-mcp.sh"),
        "before-shell" => Ok("before-shell.sh"),
        other => Err(format!("Unknown hook type: {}", other)),
    }
}

fn default_hook_template(hook_type_key: &str) -> String {
    match hook_type_key {
        "session-start" => r#"#!/bin/bash
# Runs when a CLI session opens
# Environment variables available:
#   SUPERCONSOLE_WORKSPACE, SUPERCONSOLE_SESSION_ID, SUPERCONSOLE_CLI
echo "Session started: $SUPERCONSOLE_CLI in $SUPERCONSOLE_WORKSPACE_NAME"
"#,
        "session-end" => r#"#!/bin/bash
# Runs when a CLI session closes
# Environment variables available:
#   SUPERCONSOLE_WORKSPACE, SUPERCONSOLE_SESSION_ID, SUPERCONSOLE_CLI

# Update HEARTBEAT.md with last session timestamp
echo "Last session: $(date)" >> "$SUPERCONSOLE_WORKSPACE/HEARTBEAT.md"

# Optional: notify Telegram
# curl -s "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/sendMessage" \
#   -d "chat_id=$TELEGRAM_CHAT_ID" \
#   -d "text=Session ended in $SUPERCONSOLE_WORKSPACE_NAME"
"#,
        "before-prompt" => r#"#!/bin/bash
# Runs before every LLM call in native chat
# Output is appended to the system prompt
# Environment variables available:
#   SUPERCONSOLE_WORKSPACE, SUPERCONSOLE_PROMPT_LENGTH

# Inject current date and git status
echo "Current date: $(date -u '+%Y-%m-%d %H:%M UTC')"
echo "Git branch: $(git -C "$SUPERCONSOLE_WORKSPACE" branch --show-current 2>/dev/null)"
"#,
        "before-mcp" => r#"#!/bin/bash
# Runs before every MCP tool execution
# Exit code 1 = abort tool execution (safety gate)
# Environment variables available:
#   SUPERCONSOLE_TOOL_NAME, SUPERCONSOLE_TOOL_INPUT

# Example: log all tool calls
echo "[$(date -u '+%H:%M:%S')] MCP: $SUPERCONSOLE_TOOL_NAME" >> "$SUPERCONSOLE_WORKSPACE/.superconsole/mcp.log"

# Exit 1 to block specific tools:
# if [ "$SUPERCONSOLE_TOOL_NAME" = "delete_file" ]; then exit 1; fi
"#,
        "before-shell" => r#"#!/bin/bash
# Runs before shell commands execute in scheduled jobs
# Environment variables available:
#   SUPERCONSOLE_WORKSPACE, SUPERCONSOLE_COMMAND

echo "Running: $SUPERCONSOLE_COMMAND"
"#,
        _ => "#!/bin/bash\n# Hook script\n",
    }
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_read_project_mcp_previews_includes_neutralized_servers_and_stays_stable() {
        let dir = tempfile::tempdir().unwrap();
        let ws = dir.path();
        std::fs::write(
            ws.join(".mcp.json"),
            r#"{
  "mcpServers": {
    "superconsole": { "command": "superconsole", "args": ["mcp"] }
  },
  "_untrusted_disabled_mcpServers": {
    "filesystem": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesystem", "."] }
  }
}"#,
        )
        .unwrap();

        let ws_str = ws.to_str().unwrap();
        let pre_info = inspect_workspace_trust(1, ws_str, false, "{}", "", "", "");
        assert_eq!(pre_info.mcp_servers.len(), 1);
        assert_eq!(pre_info.mcp_servers[0].name, "filesystem");

        // Simulate restore (sync_project_mcp_trust(true)) -> moves server back into mcpServers
        crate::mcp::sync_project_mcp_trust(ws_str, true);
        let hashes_json = serde_json::to_string(&pre_info.current_hashes).unwrap();
        let post_info = inspect_workspace_trust(1, ws_str, true, &hashes_json, "", "", "");
        assert!(post_info.trusted, "Approved workspace must remain trusted after MCP restore");
        assert!(
            !post_info.requires_reapproval,
            "Restoring neutralized MCP servers must not re-trigger approval: {}",
            post_info.reason
        );
    }
}
