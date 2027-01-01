use portable_pty::{native_pty_system, ChildKiller, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

pub struct Session {
    pub workspace_id: i64,
    pub cli: String,
    pub workspace_path: String,
    pub resume_session_id: Option<String>,
    pub writer: Box<dyn Write + Send>,
    pub master: Box<dyn MasterPty + Send>,
    pub killer: Box<dyn ChildKiller + Send + Sync>,
}

#[derive(Default)]
pub struct SessionManager(pub Mutex<HashMap<String, Session>>);

pub static OUTPUT_BUFFERS: std::sync::LazyLock<Mutex<HashMap<String, Vec<String>>>> =
    std::sync::LazyLock::new(|| Mutex::new(HashMap::new()));
pub static OUTPUT_SUBSCRIBERS: std::sync::LazyLock<Mutex<HashMap<String, Vec<std::sync::mpsc::Sender<String>>>>> =
    std::sync::LazyLock::new(|| Mutex::new(HashMap::new()));

pub fn get_session_buffer(session_id: &str) -> Vec<String> {
    OUTPUT_BUFFERS.lock().ok().and_then(|b| b.get(session_id).cloned()).unwrap_or_default()
}

pub fn get_session_tail(session_id: &str) -> String {
    if let Ok(bufs) = OUTPUT_BUFFERS.lock() {
        if let Some(buf) = bufs.get(session_id) {
            let mut s = String::new();
            let start = buf.len().saturating_sub(50);
            for chunk in &buf[start..] {
                s.push_str(chunk);
            }
            if s.len() > 6000 {
                return s.chars().skip(s.chars().count().saturating_sub(4000)).collect();
            }
            return s;
        }
    }
    String::new()
}

pub fn subscribe_session_output(session_id: &str) -> std::sync::mpsc::Receiver<String> {
    let (tx, rx) = std::sync::mpsc::channel();
    if let Ok(mut subs) = OUTPUT_SUBSCRIBERS.lock() {
        subs.entry(session_id.to_string()).or_insert_with(Vec::new).push(tx);
    }
    rx
}

pub fn append_session_output(session_id: &str, data: &str) {
    if let Ok(mut bufs) = OUTPUT_BUFFERS.lock() {
        let buf = bufs.entry(session_id.to_string()).or_insert_with(Vec::new);
        buf.push(data.to_string());
        if buf.len() > 1000 {
            let excess = buf.len() - 1000;
            buf.drain(..excess);
        }
    }
    if let Ok(mut subs) = OUTPUT_SUBSCRIBERS.lock() {
        if let Some(senders) = subs.get_mut(session_id) {
            senders.retain(|tx| tx.send(data.to_string()).is_ok());
        }
    }
}

#[derive(Clone, Serialize)]
struct PtyOutput {
    session_id: String,
    data: String,
}

#[derive(Clone, Serialize)]
struct PtyExit {
    session_id: String,
}

#[derive(Clone, Serialize)]
pub struct SessionUsage {
    pub session_id: String,
    pub tokens: i64,
    pub cost_usd: f64,
}

#[derive(Clone, Serialize)]
struct LlmKeyError {
    session_id: String,
    providers: Vec<String>,
}

// Best-effort signatures of provider auth failures in CLI output.
const AUTH_ERROR_SIGNATURES: &[&str] = &[
    "invalid api key",
    "invalid x-api-key",
    "incorrect api key",
    "invalid_api_key",
    "authentication_error",
    "authentication error",
    "401 unauthorized",
    "error 401",
    "status 401",
    "http 401",
    "403 forbidden",
];

fn looks_like_auth_error(text: &str) -> bool {
    let lower = text.to_lowercase();
    AUTH_ERROR_SIGNATURES.iter().any(|s| lower.contains(s))
}

#[derive(Clone, Serialize)]
pub struct SessionInfo {
    pub session_id: String,
    pub context_files: Vec<String>,
    pub env_loaded: bool,
}

pub fn parse_env_file(path: &Path) -> Vec<(String, String)> {
    let Ok(content) = std::fs::read_to_string(path) else {
        return vec![];
    };
    content
        .lines()
        .filter_map(|line| {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                return None;
            }
            let line = line.strip_prefix("export ").unwrap_or(line);
            let (key, value) = line.split_once('=')?;
            let value = value.trim().trim_matches('"').trim_matches('\'');
            Some((key.trim().to_string(), value.to_string()))
        })
        .collect()
}

/// Parse a JSON array of `{ "key", "value" }` env var objects (account-scope
/// variables stored in settings) into ordered key/value pairs.
pub fn parse_env_vars_json(json: &str) -> Vec<(String, String)> {
    let parsed: Vec<serde_json::Value> = serde_json::from_str(json).unwrap_or_default();
    parsed
        .into_iter()
        .filter_map(|v| {
            let key = v.get("key")?.as_str()?.trim().to_string();
            if key.is_empty() {
                return None;
            }
            let value = v
                .get("value")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string();
            Some((key, value))
        })
        .collect()
}

/// Parse the user-registered extra env files (a JSON array of paths stored on
/// the workspace) into ordered key/value pairs. Relative paths resolve against
/// the workspace root; later files override earlier ones.
pub fn extra_env_files(workspace_path: &str, env_files_json: &str) -> Vec<(String, String)> {
    let paths: Vec<String> = serde_json::from_str(env_files_json).unwrap_or_default();
    let mut out = Vec::new();
    for p in paths {
        let Some(path) = (if Path::new(&p).is_absolute() {
            Some(PathBuf::from(&p))
        } else {
            crate::files::safe_join(Path::new(workspace_path), &p).ok()
        }) else {
            continue;
        };
        out.extend(parse_env_file(&path));
    }
    out
}

// macOS GUI apps launched from Finder/Launchpad inherit a minimal PATH
// (`/usr/bin:/bin:/usr/sbin:/sbin`), so CLIs installed via Homebrew, npm, bun,
// cargo, etc. are not found. Resolve the user's real login-shell PATH once and
// merge it with the current PATH plus well-known install dirs.
static USER_PATH: std::sync::OnceLock<String> = std::sync::OnceLock::new();

fn login_shell_path() -> Option<String> {
    let shell = std::env::var("SHELL").ok()?;
    // Run a login+interactive shell so profile/rc files (where PATH is usually
    // exported) are sourced; bracket the value to ignore any rc-file noise.
    let out = std::process::Command::new(&shell)
        .args(["-ilc", "printf '__SC__%s__SC__' \"$PATH\""])
        .output()
        .ok()?;
    let s = String::from_utf8_lossy(&out.stdout);
    let start = s.find("__SC__")? + "__SC__".len();
    let rest = &s[start..];
    let end = rest.find("__SC__")?;
    let path = &rest[..end];
    if path.trim().is_empty() {
        None
    } else {
        Some(path.to_string())
    }
}

/// PATH suitable for spawning user-installed CLIs from a bundled GUI app.
pub fn enriched_path() -> String {
    USER_PATH
        .get_or_init(|| {
            let mut seen = std::collections::HashSet::new();
            let mut dirs: Vec<String> = Vec::new();
            let mut push = |p: &str| {
                if !p.is_empty() && seen.insert(p.to_string()) {
                    dirs.push(p.to_string());
                }
            };
            if let Some(lp) = login_shell_path() {
                for p in lp.split(':') {
                    push(p);
                }
            }
            if let Ok(cur) = std::env::var("PATH") {
                for p in cur.split(':') {
                    push(p);
                }
            }
            let home = std::env::var("HOME").unwrap_or_default();
            for d in [
                "/opt/homebrew/bin",
                "/opt/homebrew/sbin",
                "/usr/local/bin",
                "/usr/bin",
                "/bin",
                "/usr/sbin",
                "/sbin",
            ] {
                push(d);
            }
            if !home.is_empty() {
                for sub in [
                    ".local/bin",
                    ".bun/bin",
                    ".cargo/bin",
                    ".npm-global/bin",
                    ".volta/bin",
                    ".deno/bin",
                ] {
                    push(&format!("{}/{}", home, sub));
                }
            }
            dirs.join(":")
        })
        .clone()
}

const CONTEXT_FILE_CANDIDATES: &[&str] = &["CLAUDE.md", "README.md", "AGENTS.md", "HEARTBEAT.md"];

fn is_native_resume_id(id: &str) -> bool {
    let s = id.trim();
    if s.is_empty()
        || s.contains(':')
        || s.starts_with("tab-")
        || s.starts_with("cli-")
        || s.starts_with("term-")
        || s.starts_with("sess-")
        || s.starts_with("session-")
        || s.starts_with("resume-")
        || s.starts_with("mobile-")
        || s.starts_with("antigravity-")
        || s.starts_with("claude-")
        || s.starts_with("codex-")
        || s.starts_with("droid-")
        || s.starts_with("grok-")
        || s.starts_with("cursor-")
        || s.starts_with("warp-")
        || s.starts_with("chat-")
    {
        return false;
    }
    let non_separators: String = s.chars().filter(|c| *c != '-' && *c != '_').collect();
    if non_separators.len() < 24 || non_separators.len() > 40 {
        return false;
    }
    if non_separators.chars().all(|c| c.is_ascii_digit()) {
        return false;
    }
    s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn is_antigravity_conversation_valid(cid: &str) -> bool {
    if !is_native_resume_id(cid) || crate::files::validate_slug(cid).is_err() {
        return false;
    }
    if let Ok(home) = std::env::var("HOME") {
        if let Ok(p) = crate::files::safe_join(
            Path::new(&home),
            &format!(".gemini/antigravity-ide/brain/{}", cid),
        ) {
            if p.exists() {
                return true;
            }
        }
    }
    false
}

pub fn cli_command(
    cli: &str,
    workspace: &Path,
    resume_id: Option<&str>,
    initial_input: Option<&str>,
) -> CommandBuilder {
    let mut cmd = match cli {
        "claude" => {
            let mut c = CommandBuilder::new("claude");
            // claude auto-loads CLAUDE.md; inject README.md as extra system context
            let readme = workspace.join("README.md");
            if readme.exists() {
                if let Ok(content) = std::fs::read_to_string(&readme) {
                    let truncated: String = content.chars().take(8000).collect();
                    c.arg("--append-system-prompt");
                    c.arg(format!("Project README.md context:\n\n{}", truncated));
                }
            }
            if let Some(id) = resume_id {
                let clean = crate::usage::extract_clean_session_id(Some(id));
                if let Some(ref cid) = clean {
                    if is_native_resume_id(cid) {
                        c.arg("--resume");
                        c.arg(cid);
                    } else if id == "latest" || id == "continue" {
                        if let Some(latest_id) =
                            crate::usage::find_latest_claude_session_id(&workspace.to_string_lossy())
                        {
                            c.arg("--resume");
                            c.arg(latest_id);
                        }
                    }
                }
            } else if let Some(init) = initial_input {
                let trimmed = init.trim();
                if !trimmed.is_empty() {
                    c.arg(trimmed);
                }
            }
            c
        }
        "droid" => {
            let mut c = CommandBuilder::new("droid");
            if let Some(id) = resume_id {
                let clean = crate::usage::extract_clean_session_id(Some(id));
                if let Some(ref cid) = clean {
                    if is_native_resume_id(cid) {
                        c.arg("--resume");
                        c.arg(cid);
                    } else if id == "latest" || id == "continue" {
                        c.arg("--resume");
                    }
                }
            } else if let Some(init) = initial_input {
                let trimmed = init.trim();
                if !trimmed.is_empty() {
                    c.arg(trimmed);
                }
            }
            c
        }
        "antigravity" => {
            let mut c = CommandBuilder::new("agy");
            if let Some(id) = resume_id {
                let clean = crate::usage::extract_clean_session_id(Some(id));
                if let Some(ref cid) = clean {
                    if is_antigravity_conversation_valid(cid) {
                        c.arg(format!("--conversation={}", cid));
                    } else if id == "latest" || id == "continue" || id == "-c" {
                        c.arg("-c");
                    }
                } else if id == "latest" || id == "continue" || id == "-c" {
                    c.arg("-c");
                }
            } else if let Some(init) = initial_input {
                let trimmed = init.trim();
                if !trimmed.is_empty() {
                    c.arg("-i");
                    c.arg(trimmed);
                }
            }
            c
        }
        "codex" => {
            let mut c = CommandBuilder::new("codex");
            if let Some(id) = resume_id {
                let clean = crate::usage::extract_clean_session_id(Some(id));
                if let Some(ref cid) = clean {
                    if is_native_resume_id(cid) {
                        c.arg("resume");
                        c.arg(cid);
                    } else {
                        c.arg("resume");
                        c.arg("--last");
                    }
                } else {
                    c.arg("resume");
                    c.arg("--last");
                }
            } else if let Some(init) = initial_input {
                let trimmed = init.trim();
                if !trimmed.is_empty() {
                    c.arg(trimmed);
                }
            }
            c
        }
        "warp" | "warp-agent" => {
            let mut c = CommandBuilder::new("warp");
            if let Some(id) = resume_id {
                let clean = crate::usage::extract_clean_session_id(Some(id));
                c.arg("--resume");
                if let Some(ref cid) = clean {
                    if is_native_resume_id(cid) {
                        c.arg(cid);
                    }
                }
            }
            c
        }
        "cursor" | "cursor-agent" => {
            let mut c = CommandBuilder::new("cursor");
            if let Some(id) = resume_id {
                let clean = crate::usage::extract_clean_session_id(Some(id));
                c.arg("--resume");
                if let Some(ref cid) = clean {
                    if is_native_resume_id(cid) {
                        c.arg(cid);
                    }
                }
            }
            c
        }
        "opencode" => {
            let mut c = CommandBuilder::new("opencode");
            if let Some(id) = resume_id {
                let clean = crate::usage::extract_clean_session_id(Some(id));
                if let Some(ref cid) = clean {
                    if is_native_resume_id(cid) {
                        c.arg("--session");
                        c.arg(cid);
                    }
                }
            }
            c
        }
        "grok" | "grok-build" | "xai" | "x-ai" => {
            let mut c = CommandBuilder::new("grok");
            if let Some(id) = resume_id {
                let clean = crate::usage::extract_clean_session_id(Some(id));
                if let Some(ref cid) = clean {
                    if is_native_resume_id(cid) {
                        c.arg("--resume");
                        c.arg(cid);
                    } else {
                        c.arg("-c");
                    }
                } else {
                    c.arg("-c");
                }
            }
            c
        }
        "shell" => {
            let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".into());
            let mut c = CommandBuilder::new(shell);
            c.arg("-l");
            c
        }
        other => CommandBuilder::new(other),
    };
    cmd.cwd(workspace);
    cmd
}

#[allow(clippy::too_many_arguments)]
pub fn start_session(
    app: &AppHandle,
    manager: &SessionManager,
    session_id: &str,
    workspace_id: i64,
    workspace_path: &str,
    cli: &str,
    rows: u16,
    cols: u16,
    llm_env: &[(String, String)],
    key_providers: &[String],
    resume_id: Option<&str>,
    is_dark: Option<bool>,
    initial_input: Option<&str>,
) -> Result<SessionInfo, String> {
    let workspace = Path::new(workspace_path);
    let info = SessionInfo {
        session_id: session_id.to_string(),
        context_files: detect_context_files(workspace),
        env_loaded: workspace.join(".env").exists(),
    };

    let mut sessions = manager.0.lock().unwrap();
    if sessions.contains_key(session_id) {
        return Ok(info);
    }

    if !workspace.is_dir() {
        return Err(format!("Workspace folder not found: {}", workspace_path));
    }

    let pty_system = native_pty_system();
    let pair = pty_system
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| e.to_string())?;

    let mut cmd = cli_command(cli, workspace, resume_id, initial_input);
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");
    cmd.env("LANG", "en_US.UTF-8");
    cmd.env("LC_ALL", "en_US.UTF-8");
    let dark = is_dark.unwrap_or(true);
    cmd.env("COLORFGBG", if dark { "15;0" } else { "0;15" });
    cmd.env("PATH", enriched_path());

    // Precedence: project > org > account > .env. Apply .env first, then the
    // resolved LLM env (account->org->project order) so LLM keys override .env.
    for (k, v) in parse_env_file(&workspace.join(".env")) {
        cmd.env(k, v);
    }
    for (k, v) in llm_env {
        cmd.env(k, v);
    }

    let child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| format!("Failed to start '{}': {}", cli, e))?;
    let killer = child.clone_killer();
    drop(pair.slave);

    let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;

    // SessionStart hook — best-effort, non-blocking in background thread.
    {
        let ws_path = workspace_path.to_string();
        let sid = session_id.to_string();
        let cli_name = cli.to_string();
        let app_for_hook = app.clone();
        std::thread::spawn(move || {
            let db = app_for_hook.state::<crate::db::Db>();
            let mut hook_env = std::collections::HashMap::new();
            hook_env.insert("SUPERCONSOLE_SESSION_ID".into(), sid);
            hook_env.insert("SUPERCONSOLE_CLI".into(), cli_name);
            hook_env.insert(
                "SUPERCONSOLE_WORKSPACE_NAME".into(),
                ws_path.split('/').last().unwrap_or("").to_string(),
            );
            crate::hooks::run_hook(
                &ws_path,
                crate::hooks::HookType::SessionStart,
                &hook_env,
                Some(&db),
            );
        });
    }

    let app_handle = app.clone();
    let sid = session_id.to_string();
    let providers: Vec<String> = key_providers.to_vec();
    let cli_name = cli.to_string();
    let ws_id = workspace_id;
    let ws_path_for_hook = workspace_path.to_string();
    let thread_resume_session_id = resume_id.map(String::from);
    std::thread::spawn(move || {
        let mut buf = [0u8; 8192];
        let mut carry = Vec::with_capacity(8192);
        let mut auth_error_reported = false;
        // Rolling tail of recent output for end-of-session usage parsing.
        let mut tail = String::new();
        let mut last_sync = std::time::Instant::now();
        let mut bytes_since_sync = 0usize;
        loop {
            match reader.read(&mut buf) {
                Ok(0) | Err(_) => {
                    if !carry.is_empty() {
                        let data = String::from_utf8_lossy(&carry).to_string();
                        append_session_output(&sid, &data);
                        let _ = app_handle.emit(
                            "pty-output",
                            PtyOutput {
                                session_id: sid.clone(),
                                data,
                            },
                        );
                    }
                    break;
                }
                Ok(n) => {
                    carry.extend_from_slice(&buf[..n]);
                    let mut start = 0;
                    let mut data = String::new();
                    while start < carry.len() {
                        match std::str::from_utf8(&carry[start..]) {
                            Ok(s) => {
                                data.push_str(s);
                                start = carry.len();
                                break;
                            }
                            Err(e) => {
                                let valid_len = e.valid_up_to();
                                if valid_len > 0 {
                                    data.push_str(
                                        std::str::from_utf8(&carry[start..start + valid_len])
                                            .unwrap(),
                                    );
                                    start += valid_len;
                                }
                                if let Some(err_len) = e.error_len() {
                                    data.push('\u{FFFD}');
                                    start += err_len;
                                } else {
                                    // Incomplete multi-byte sequence at buffer end; leave for next read
                                    break;
                                }
                            }
                        }
                    }
                    carry.drain(..start);
                    if data.is_empty() {
                        continue;
                    }

                    append_session_output(&sid, &data);
                    tail.push_str(&data);
                    if tail.len() > 6000 {
                        tail = tail
                            .chars()
                            .skip(tail.chars().count().saturating_sub(4000))
                            .collect();
                    }
                    bytes_since_sync += data.len();
                    if bytes_since_sync >= 256 && last_sync.elapsed() >= std::time::Duration::from_secs(3) {
                        sync_live_session_usage(
                            &app_handle,
                            &sid,
                            ws_id,
                            &cli_name,
                            &ws_path_for_hook,
                            thread_resume_session_id.as_deref(),
                            &tail,
                        );
                        last_sync = std::time::Instant::now();
                        bytes_since_sync = 0;
                    }
                    if !auth_error_reported && !providers.is_empty() && looks_like_auth_error(&data)
                    {
                        auth_error_reported = true;
                        let _ = app_handle.emit(
                            "llm-key-error",
                            LlmKeyError {
                                session_id: sid.clone(),
                                providers: providers.clone(),
                            },
                        );
                    }
                    let _ = app_handle.emit(
                        "pty-output",
                        PtyOutput {
                            session_id: sid.clone(),
                            data,
                        },
                    );
                }
            }
        }

        let canonical_id = thread_resume_session_id.as_deref().unwrap_or(&sid);

        // Capture remaining delta (if any) and finalize session cost.
        // sync_live_session_usage subtracts all previously recorded usage_events, guaranteeing NO double counting.
        sync_live_session_usage(
            &app_handle,
            &sid,
            ws_id,
            &cli_name,
            &ws_path_for_hook,
            thread_resume_session_id.as_deref(),
            &tail,
        );

        // Finalize session cost in session_history
        {
            let db = app_handle.state::<crate::db::Db>();
            db.finalize_cli_session_cost(canonical_id);
            if canonical_id != &sid {
                db.finalize_cli_session_cost(&sid);
            }
            let _ = db.close_session_log(canonical_id);
            if canonical_id != &sid {
                let _ = db.close_session_log(&sid);
            }
        }
        // SessionEnd hook — best-effort, non-blocking.
        {
            let db = app_handle.state::<crate::db::Db>();
            let mut hook_env = std::collections::HashMap::new();
            hook_env.insert("SUPERCONSOLE_SESSION_ID".into(), sid.clone());
            hook_env.insert("SUPERCONSOLE_CLI".into(), cli_name.clone());
            hook_env.insert(
                "SUPERCONSOLE_WORKSPACE_NAME".into(),
                ws_path_for_hook.split('/').last().unwrap_or("").to_string(),
            );
            crate::hooks::run_hook(
                &ws_path_for_hook,
                crate::hooks::HookType::SessionEnd,
                &hook_env,
                Some(&db),
            );
        }
        let _ = app_handle.emit("pty-exit", PtyExit { session_id: sid });
    });

    sessions.insert(
        session_id.to_string(),
        Session {
            workspace_id,
            cli: cli.to_string(),
            workspace_path: workspace_path.to_string(),
            resume_session_id: resume_id.map(String::from),
            writer,
            master: pair.master,
            killer,
        },
    );

    Ok(info)
}

pub fn detect_context_files(workspace: &Path) -> Vec<String> {
    CONTEXT_FILE_CANDIDATES
        .iter()
        .filter(|f| crate::files::safe_join(workspace, f).map(|p| p.exists()).unwrap_or(false))
        .map(|f| f.to_string())
        .collect()
}

pub fn write_session(manager: &SessionManager, session_id: &str, data: &str) -> Result<(), String> {
    let mut sessions = manager.0.lock().unwrap();
    let session = sessions.get_mut(session_id).ok_or("No active session")?;
    session
        .writer
        .write_all(data.as_bytes())
        .map_err(|e| e.to_string())?;
    session.writer.flush().map_err(|e| e.to_string())
}

pub fn resize_session(
    manager: &SessionManager,
    session_id: &str,
    rows: u16,
    cols: u16,
) -> Result<(), String> {
    let sessions = manager.0.lock().unwrap();
    let session = sessions.get(session_id).ok_or("No active session")?;
    session
        .master
        .resize(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| e.to_string())
}

pub fn stop_session(manager: &SessionManager, session_id: &str) -> Result<(), String> {
    let mut sessions = manager.0.lock().unwrap();
    if let Some(mut session) = sessions.remove(session_id) {
        let _ = session.killer.kill();
    }
    if let Ok(mut bufs) = OUTPUT_BUFFERS.lock() {
        bufs.remove(session_id);
    }
    if let Ok(mut subs) = OUTPUT_SUBSCRIBERS.lock() {
        subs.remove(session_id);
    }
    Ok(())
}

pub fn stop_workspace_sessions(manager: &SessionManager, workspace_id: i64) {
    let mut sessions = manager.0.lock().unwrap();
    let ids: Vec<String> = sessions
        .iter()
        .filter(|(_, s)| s.workspace_id == workspace_id)
        .map(|(id, _)| id.clone())
        .collect();
    for id in ids {
        if let Some(mut session) = sessions.remove(&id) {
            let _ = session.killer.kill();
        }
    }
}

pub fn session_active(manager: &SessionManager, session_id: &str) -> bool {
    manager.0.lock().unwrap().contains_key(session_id)
}

pub fn sync_live_session_usage(
    app: &AppHandle,
    session_id: &str,
    workspace_id: i64,
    cli: &str,
    workspace_path: &str,
    resume_id: Option<&str>,
    tail: &str,
) -> Option<SessionUsage> {
    let canonical_id = resume_id.unwrap_or(session_id);
    let clean_sid = crate::usage::extract_clean_session_id(Some(canonical_id))
        .unwrap_or_else(|| canonical_id.to_string());

    // 1. Extract current cumulative usage from CLI transcripts or screen scrape fallback
    let current_usage = crate::usage::extract_cli_usage(
        cli,
        workspace_path,
        Some(canonical_id),
        tail,
    );

    let current_total_tokens = current_usage.tokens_prompt
        + current_usage.tokens_completion
        + current_usage.tokens_reasoning;

    if current_total_tokens == 0 && current_usage.cost_usd <= 0.0 {
        return None;
    }

    let db = app.state::<crate::db::Db>();

    // 2. Fetch all previously recorded usage for this canonical / clean / session ID
    let (mut prev_prompt, mut prev_completion, mut prev_reasoning, mut prev_cost) =
        db.get_previous_session_usage(&clean_sid, canonical_id, workspace_id, cli);

    if canonical_id != session_id {
        let (s_prompt, s_comp, s_re, s_cost) =
            db.get_previous_session_usage(&clean_sid, session_id, workspace_id, cli);
        prev_prompt = prev_prompt.max(s_prompt);
        prev_completion = prev_completion.max(s_comp);
        prev_reasoning = prev_reasoning.max(s_re);
        prev_cost = prev_cost.max(s_cost);
    }

    // 3. Compute delta since previous recordings
    let delta_prompt = (current_usage.tokens_prompt - prev_prompt).max(0);
    let delta_completion = (current_usage.tokens_completion - prev_completion).max(0);
    let delta_reasoning = (current_usage.tokens_reasoning - prev_reasoning).max(0);
    let delta_cost = (current_usage.cost_usd - prev_cost).max(0.0);
    let delta_tokens = delta_prompt + delta_completion + delta_reasoning;

    // 4. CRITICAL: ZERO DOUBLE COUNTING.
    // If delta is 0, do NOT insert any usage_event. All usage up to now was already counted!
    if delta_tokens > 0 || delta_cost > 0.000001 {
        let project_id = db
            .get_workspace_project_id(workspace_id)
            .unwrap_or_else(|| workspace_path.to_string());
        let agent_id = db
            .get_session_agent_id(canonical_id)
            .or_else(|| db.get_session_agent_id(session_id));

        let event = crate::db::UsageEvent {
            session_id: Some(canonical_id.to_string()),
            project_id,
            agent_id,
            cli: if cli.is_empty() { None } else { Some(cli.to_string()) },
            model: if current_usage.model.is_empty() {
                None
            } else {
                Some(current_usage.model.clone())
            },
            provider: if current_usage.provider.is_empty() {
                None
            } else {
                Some(current_usage.provider.clone())
            },
            tokens_prompt: delta_prompt,
            tokens_completion: delta_completion,
            tokens_reasoning: delta_reasoning,
            tokens_prompt_cached: 0,
            cost_usd: delta_cost,
            estimated: current_usage.estimated,
            ..Default::default()
        };

        crate::usage::record_usage(app, event);
        db.finalize_cli_session_cost(canonical_id);
        if canonical_id != session_id {
            db.finalize_cli_session_cost(session_id);
        }
    }

    // Cumulative stats
    let total_cost = current_usage.cost_usd.max(prev_cost + delta_cost);
    let total_tokens = current_total_tokens.max(prev_prompt + prev_completion + prev_reasoning + delta_tokens);

    let info = SessionUsage {
        session_id: session_id.to_string(),
        tokens: total_tokens,
        cost_usd: total_cost,
    };
    let _ = app.emit("session-usage", &info);
    if canonical_id != session_id {
        let _ = app.emit(
            "session-usage",
            SessionUsage {
                session_id: canonical_id.to_string(),
                tokens: total_tokens,
                cost_usd: total_cost,
            },
        );
    }

    Some(info)
}

pub fn sync_all_active_sessions(app: &AppHandle, sessions: &SessionManager) {
    let active: Vec<(String, i64, String, String, Option<String>)> = {
        let lock = match sessions.0.lock() {
            Ok(l) => l,
            Err(_) => return,
        };
        lock.iter()
            .map(|(sid, s)| {
                (
                    sid.clone(),
                    s.workspace_id,
                    s.cli.clone(),
                    s.workspace_path.clone(),
                    s.resume_session_id.clone(),
                )
            })
            .collect()
    };

    for (sid, ws_id, cli, ws_path, resume_id) in active {
        let tail = get_session_tail(&sid);
        sync_live_session_usage(
            app,
            &sid,
            ws_id,
            &cli,
            &ws_path,
            resume_id.as_deref(),
            &tail,
        );
    }
}

pub fn spawn_usage_watcher(app: AppHandle) {
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(std::time::Duration::from_secs(4));
            let sessions = app.state::<SessionManager>();
            sync_all_active_sessions(&app, &sessions);
        }
    });
}

