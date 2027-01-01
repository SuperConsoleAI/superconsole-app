// Scheduler — 30-second tick loop + headless job execution.
//
// Architecture: SQLite is the source of truth for due jobs (computed on each tick),
// so edits apply instantly and missed runs fire on the next tick after wake.
// Loop jobs (exit_condition IS NOT NULL) retry up to max_attempts times, scheduling
// a 30-second retry on each failure. The hard cap prevents infinite loops.
// Decrypted credentials NEVER leave memory (injected per-session, never written).

use crate::db::{Db, Job, Workspace};
use chrono::{Local, Utc};
use cron::Schedule;
use serde::Serialize;
use std::collections::HashSet;
use std::path::Path;
use std::process::Command;
use std::str::FromStr;
use std::sync::{LazyLock, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

static ACTIVE_BOT_RUNS: LazyLock<Mutex<HashSet<(i64, String)>>> =
    LazyLock::new(|| Mutex::new(HashSet::new()));
static BOT_BUDGET_LOCK: LazyLock<Mutex<()>> = LazyLock::new(|| Mutex::new(()));

/// P4-06: RAII guard ensuring at most one concurrent active run per (workspace_id, agent_name).
pub struct BotRunGuard {
    key: (i64, String),
}

impl Drop for BotRunGuard {
    fn drop(&mut self) {
        if let Ok(mut set) = ACTIVE_BOT_RUNS.lock() {
            set.remove(&self.key);
        }
    }
}

/// P4-06: Try to acquire the single-active-run lock for a bot.
pub fn try_acquire_bot_run(workspace_id: i64, agent_name: &str) -> Option<BotRunGuard> {
    let mut set = ACTIVE_BOT_RUNS.lock().ok()?;
    let key = (workspace_id, agent_name.to_string());
    if set.contains(&key) {
        return None;
    }
    set.insert(key.clone());
    Some(BotRunGuard { key })
}

/// P4-06: Atomically check weekly budget cap and acquire the single-active-run guard for a bot.
pub fn acquire_bot_run_with_budget(
    db: &Db,
    workspace_id: i64,
    agent_name: &str,
    job_id: Option<i64>,
) -> Result<BotRunGuard, String> {
    let _budget_lock = BOT_BUDGET_LOCK
        .lock()
        .map_err(|_| "Bot budget lock poisoned".to_string())?;
    if let Some(err_msg) = check_and_enforce_budget_cap_inner(db, workspace_id, agent_name, job_id)? {
        return Err(err_msg);
    }
    try_acquire_bot_run(workspace_id, agent_name)
        .ok_or_else(|| format!("Bot '{}' already has an active run.", agent_name))
}

#[derive(Clone, Serialize)]
struct InboxNew {
    workspace_id: i64,
    title: String,
}

pub fn now_utc() -> String {
    Utc::now().format("%Y-%m-%d %H:%M:%S").to_string()
}

/// Accepts standard 5-field cron; the cron crate requires a seconds field.
pub fn next_run(schedule: &str) -> Result<String, String> {
    let normalized = if schedule.split_whitespace().count() == 5 {
        format!("0 {}", schedule)
    } else {
        schedule.to_string()
    };
    let parsed = Schedule::from_str(&normalized)
        .map_err(|e| format!("Invalid cron expression '{}': {}", schedule, e))?;
    parsed
        .upcoming(Local)
        .next()
        .map(|dt| {
            dt.with_timezone(&Utc)
                .format("%Y-%m-%d %H:%M:%S")
                .to_string()
        })
        .ok_or_else(|| "Schedule has no upcoming runs".into())
}

fn job_command(cli: &str, prompt: &str) -> (String, Vec<String>) {
    match cli {
        "claude" => ("claude".into(), vec!["-p".into(), prompt.into()]),
        "droid" => ("droid".into(), vec!["exec".into(), prompt.into()]),
        "antigravity" => ("agy".into(), vec![prompt.into()]),
        "codex" => ("codex".into(), vec!["exec".into(), prompt.into()]),
        "warp" | "warp-agent" => ("warp".into(), vec!["agent".into(), prompt.into()]),
        "cursor" | "cursor-agent" => ("cursor".into(), vec!["agent".into(), prompt.into()]),
        "opencode" => ("opencode".into(), vec!["run".into(), prompt.into()]),
        "grok" | "grok-build" | "xai" | "x-ai" => ("grok".into(), vec![prompt.into()]),
        other => (other.to_string(), vec![prompt.to_string()]),
    }
}

// ── Exit condition evaluator ──────────────────────────────────────────────────
//
// Called after each job run. Returns true = condition met (done), false = retry.
// Supported types:
//   command       — run a shell command in workspace dir, check exit code
//   inbox_approved — check if a specific inbox item has been approved
//   llm_score     — ask LLM to score output; pass if score >= threshold
//   contains      — check if output contains a string
//   file_exists   — check if a file was created by the agent
//
// Unknown type returns true (safe default — don't loop forever on a typo).

pub async fn check_exit_condition(
    condition: &serde_json::Value,
    output: &str,
    workspace_path: &str,
    inbox_item_id: Option<i64>,
    db: &Db,
    app: &AppHandle,
    workspace_id: i64,
) -> bool {
    match condition["type"].as_str().unwrap_or("") {
        "command" => {
            if !db.is_workspace_trusted_effective(workspace_id, workspace_path) {
                eprintln!(
                    "Loop: exit_condition command blocked because workspace {} is untrusted",
                    workspace_id
                );
                return false;
            }
            let cmd = condition["command"].as_str().unwrap_or("true");
            let status = std::process::Command::new("bash")
                .arg("-c")
                .arg(cmd)
                .current_dir(workspace_path)
                .env("PATH", crate::pty::enriched_path())
                .status();
            match status {
                Ok(s) => s.success(),
                Err(e) => {
                    eprintln!("Loop: exit condition command error: {}", e);
                    false
                }
            }
        }

        "inbox_approved" => {
            if let Some(id) = inbox_item_id {
                db.get_inbox_status(id)
                    .map(|s| s == "approved")
                    .unwrap_or(false)
            } else {
                false
            }
        }

        "llm_score" => {
            let threshold = condition["threshold"].as_f64().unwrap_or(4.0);
            let max_score = condition["max"].as_f64().unwrap_or(5.0) as i64;
            let prompt = condition["prompt"]
                .as_str()
                .unwrap_or("Rate this output 1-5 for quality.");
            let score_prompt = format!(
                "{}\n\nOutput to rate:\n{}\n\nReply with ONLY a number from 1 to {}.",
                prompt,
                &output[..output.len().min(2000)],
                max_score
            );
            // Use the workspace's default provider/model for scoring.
            let db_ref = app.state::<Db>();
            let (provider, model) = match db_ref.get_workspace(workspace_id) {
                Ok(ws) => (ws.default_provider.clone(), ws.default_model.clone()),
                Err(_) => ("anthropic".to_string(), "claude-haiku-4-5".to_string()),
            };
            let model = if model.is_empty() {
                "claude-haiku-4-5".to_string()
            } else {
                model
            };
            let system = "You are a quality scorer. Reply with only a number.";
            match crate::llm::one_shot_completion(
                app,
                workspace_id,
                &provider,
                &model,
                system,
                &score_prompt,
            )
            .await
            {
                Ok(s) => s
                    .trim()
                    .parse::<f64>()
                    .map(|n| n >= threshold)
                    .unwrap_or(false),
                Err(e) => {
                    eprintln!("Loop: llm_score error: {}", e);
                    false
                }
            }
        }

        "contains" => {
            let text = condition["text"].as_str().unwrap_or("");
            output.contains(text)
        }

        "file_exists" => {
            let rel = condition["path"].as_str().unwrap_or("");
            crate::files::safe_join(Path::new(workspace_path), rel)
                .map_or(false, |p| p.exists())
        }

        _ => {
            eprintln!("Loop: unknown exit condition type — treating as met");
            true
        }
    }
}

/// Runs a command headless in a workspace, records the output in the inbox,
/// and notifies remote channels. Shared by the scheduler, HTTP triggers,
/// and the Telegram bot.
pub async fn exec_in_workspace(
    app: &AppHandle,
    workspace_id: i64,
    command: &str,
    title_suffix: &str,
    job_id: Option<i64>,
) -> Result<String, String> {
    let ws = {
        let db = app.state::<Db>();
        db.get_workspace(workspace_id)?
    };

    // Ad-hoc triggers (HTTP / Telegram) carry no job and keep the cli path.
    let job = job_id.and_then(|jid| app.state::<Db>().get_job(jid).ok());
    let mut run_mode = job
        .as_ref()
        .map(|j| j.run_mode.clone())
        .unwrap_or_else(|| "cli".into());
    let run_config: serde_json::Value = job
        .as_ref()
        .and_then(|j| serde_json::from_str(&j.run_config).ok())
        .unwrap_or_default();
    let mut command = command.to_string();

    // An "agent" job supplies its instructions from a file; the harness/model
    // come from the job's run_config (chosen at job creation), not the agent.
    let agent_name_opt = if run_mode == "agent" {
        run_config["agent"].as_str().map(|s| s.to_string())
    } else {
        None
    };
    if run_mode == "agent" {
        let mode = run_config["mode"].as_str().unwrap_or("cli").to_string();
        if let Some(name) = agent_name_opt.as_deref() {
            if let Ok(agent) = crate::agents::read_agent(&ws.path, name) {
                command = agent.instructions.clone();
            }
        }
        if mode == "auto" {
            // Agent→Auto: prepend router instructions so the router picks the
            // best execution approach, then run via chat.
            if let Ok(router) = crate::agents::read_agent(&ws.path, "router") {
                command = format!(
                    "{}\n\nAgent instructions:\n{}",
                    router.instructions, command
                );
            }
            run_mode = "chat".to_string();
        } else {
            run_mode = mode;
        }
    } else if run_mode == "auto" {
        // Top-level Auto: router picks the best approach from project memory.
        if let Ok(router) = crate::agents::read_agent(&ws.path, "router") {
            command = format!("{}\n\nTask: {}", router.instructions, command);
        }
        run_mode = "chat".to_string();
    }
    // Surface referenced resources without inlining them — the agent fetches
    // them on demand via MCP tools at runtime.
    command = with_available_resources(&command);

    run_and_record(
        app,
        &ws,
        &run_mode,
        &run_config,
        &command,
        title_suffix,
        job_id,
        agent_name_opt.as_deref(),
    )
    .await
}

/// Run a file-defined agent directly (manual "Run now"), using the agent's
/// default CLI/provider/model from the local `agents` row if available,
/// falling back to workspace defaults. Stamps `agent_id` on the session row.
pub async fn exec_agent(
    app: &AppHandle,
    workspace_id: i64,
    agent: &crate::agents::Agent,
) -> Result<String, String> {
    let ws = {
        let db = app.state::<Db>();
        db.get_workspace(workspace_id)?
    };
    // Prefer per-agent defaults from the DB row; fall back to workspace.
    let (run_mode, cli, provider, raw_model, bot_worktree_id) = {
        let db = app.state::<Db>();
        match db.get_agent_row_by_name(workspace_id, &agent.name) {
            Ok(row) => (
                if !row.default_run_mode.is_empty() { row.default_run_mode } else { "cli".to_string() },
                if !row.default_cli.is_empty() { row.default_cli } else { ws.cli.clone() },
                if !row.default_provider.is_empty() { row.default_provider } else { "anthropic".to_string() },
                if !row.default_model.is_empty() { Some(row.default_model) } else { None },
                row.worktree_id,
            ),
            _ => ("cli".to_string(), ws.cli.clone(), "anthropic".to_string(), None, None),
        }
    };
    let (model, effort) = if let Some(m) = &raw_model {
        if let Some(idx) = m.find('(') {
            let cm = m[..idx].trim().to_string();
            let eff = m[idx + 1..].trim_end_matches(')').trim().to_string();
            (Some(cm), Some(eff))
        } else {
            (Some(m.clone()), None)
        }
    } else {
        (None, None)
    };
    let run_config = serde_json::json!({
        "cli": cli,
        "provider": provider,
        "model": model,
        "effort": effort,
        "worktree_id": bot_worktree_id,
    });
    let bot_hb_file = crate::files::validate_slug(&agent.name)
        .ok()
        .and_then(|slug| {
            let agents_root = crate::files::safe_join(std::path::Path::new(&ws.path), ".superconsole/agents").ok()?;
            let bot_root = crate::files::safe_join(&agents_root, slug).ok()?;
            crate::files::safe_join(&bot_root, "HEARTBEAT.md").ok()
        });
    let instructions = if bot_hb_file.as_ref().map(|p| p.exists()).unwrap_or(false) {
        std::fs::read_to_string(bot_hb_file.as_ref().unwrap()).unwrap_or_else(|_| agent.instructions.clone())
    } else {
        agent.instructions.clone()
    };
    let command = with_available_resources(&instructions);
    let result = run_and_record(
        app,
        &ws,
        &run_mode,
        &run_config,
        &command,
        &format!("agent: {}", agent.name),
        None,
        Some(&agent.name),
    )
    .await?;
    // Update last_run on the metadata row.
    {
        let db = app.state::<Db>();
        let now = now_utc();
        let _ = db.mark_agent_ran(workspace_id, &agent.name, &now, None);
    }
    Ok(result)
}

/// Parse `@skill:` / `@context:` / `@connector:` / `@agent:` tokens from an
/// agent's instructions and prepend a single availability hint line. Tokens are
/// NOT inlined: the agent fetches each resource on demand via MCP tools at
/// runtime (skill_view, context_read, etc.). The original instructions are kept
/// unchanged below the hint.
fn with_available_resources(instructions: &str) -> String {
    match crate::mcp::available_resources_hint(instructions) {
        Some(hint) => format!("{}\n\n{}", hint, instructions),
        None => instructions.to_string(),
    }
}

/// Check if a bot has exceeded its weekly budget cap or is paused.
/// If exceeded, sets paused=1, inserts an inbox item, and returns the error message.
#[cfg(test)]
pub fn check_and_enforce_budget_cap(
    db: &Db,
    workspace_id: i64,
    agent_name: &str,
    job_id: Option<i64>,
) -> Result<Option<String>, String> {
    let _budget_lock = BOT_BUDGET_LOCK
        .lock()
        .map_err(|_| "Bot budget lock poisoned".to_string())?;
    check_and_enforce_budget_cap_inner(db, workspace_id, agent_name, job_id)
}

fn check_and_enforce_budget_cap_inner(
    db: &Db,
    workspace_id: i64,
    agent_name: &str,
    job_id: Option<i64>,
) -> Result<Option<String>, String> {
    let bot_row = db
        .list_bots(workspace_id)
        .map(|bots| bots.into_iter().find(|b| b.name == agent_name))
        .map_err(|e| e.to_string())?;

    let Some(bot) = bot_row else {
        return Ok(None);
    };

    if bot.paused {
        return Ok(Some(format!("Bot {} is paused.", agent_name)));
    }

    if let Some(budget) = bot.budget_usd_weekly {
        let spent = db.bot_weekly_cost_usd(workspace_id, agent_name)?;
        if spent >= budget as f64 {
            let _ = db.set_bot_paused(workspace_id, agent_name, true);
            let title = format!("⚠️ Bot {} paused: weekly budget cap reached", agent_name);
            let body = format!(
                "Weekly budget cap reached (${:.2} / ${:.2} spent). \
                 Bot {} is paused until the budget resets on Monday.",
                spent, budget, agent_name
            );
            let _ = db.add_inbox_item(workspace_id, job_id, &title, &body);
            return Ok(Some(body));
        }
    }

    Ok(None)
}

#[allow(clippy::too_many_arguments)]
async fn run_and_record(
    app: &AppHandle,
    ws: &Workspace,
    run_mode: &str,
    run_config: &serde_json::Value,
    command: &str,
    title_suffix: &str,
    job_id: Option<i64>,
    agent_name: Option<&str>,
) -> Result<String, String> {
    let workspace_id = ws.id;
    let cli = run_config["cli"].as_str().unwrap_or(&ws.cli).to_string();

    let mut _bot_run_guard: Option<BotRunGuard> = None;
    if let Some(aname) = agent_name {
        let db = app.state::<Db>();
        match acquire_bot_run_with_budget(&db, workspace_id, aname, job_id) {
            Ok(guard) => {
                _bot_run_guard = Some(guard);
            }
            Err(err_msg) => {
                let title = if err_msg.contains("active run") {
                    format!("⏳ Bot {} skipped: run already in progress", aname)
                } else {
                    format!("⚠️ Bot {} paused: weekly budget cap reached", aname)
                };
                notify_and_telegram(app, ws, &title, &err_msg).await;
                return Err(err_msg);
            }
        }
        let _ = db.create_bot_chat_session_with_channel(workspace_id, &ws.id.to_string(), aname, "routine");
        crate::mcp::emit_event("bot-status", serde_json::json!({
            "agent_id": aname,
            "status": "working",
        }));
    }
    // Resolve execution directory: explicit worktree, dynamic sandbox worktree, or direct workspace path.
    let job_worktree = job_id
        .and_then(|jid| app.state::<Db>().get_job(jid).ok())
        .and_then(|j| j.worktree_id)
        .or_else(|| run_config["worktree_id"].as_str().map(|s| s.to_string()))
        .filter(|p| !p.trim().is_empty());

    let target_mode = run_config["target_mode"].as_str().unwrap_or("direct");
    let (ws_path, active_worktree_path) = if let Some(ref wt_path) = job_worktree {
        match crate::worktree::resolve_contained_worktree(&ws.path, wt_path) {
            Ok(valid_wt) => {
                let s = valid_wt.to_string_lossy().to_string();
                (s.clone(), Some(s))
            }
            Err(err) => {
                eprintln!("Scheduler: rejecting uncontained worktree path {}: {}; using {}", wt_path, err, ws.path);
                (ws.path.clone(), None)
            }
        }
    } else if target_mode == "worktree" {
        let default_branch = format!("automation-{}", job_id.unwrap_or(0));
        let branch = run_config["target_branch"]
            .as_str()
            .filter(|b| !b.trim().is_empty())
            .unwrap_or(&default_branch);
        match crate::worktree::git_worktree_create(&ws.path, branch, None) {
            Ok(wt) => (wt.path.clone(), Some(wt.path)),
            Err(err) => {
                eprintln!("Scheduler: falling back to direct mode because worktree creation failed: {}", err);
                (ws.path.clone(), None)
            }
        }
    } else {
        (ws.path.clone(), None)
    };

    let trusted = app
        .state::<Db>()
        .is_workspace_trusted_effective(workspace_id, &ws.path);
    crate::mcp::sync_project_mcp_trust(&ws_path, trusted);
    if ws_path != ws.path {
        crate::mcp::sync_project_mcp_trust(&ws.path, trusted);
    }

    let body = if run_mode == "chat" {
        // Native chat one-shot executor: headless completion → inbox.
        let provider = run_config["provider"].as_str().unwrap_or("anthropic");
        let model = run_config["model"].as_str().unwrap_or("claude-sonnet-4-5");
        let system = crate::chat::build_system_prompt_with_path(app, workspace_id, active_worktree_path.as_deref());
        match crate::llm::one_shot_completion(app, workspace_id, provider, model, &system, command)
            .await
        {
            Ok(t) => t,
            Err(e) => format!("**Chat job failed**: {}", e),
        }
    } else {
        // Ensure CLI config (model and reasoning effort) is updated on disk before starting CLI execution
        let resolved_runner = app.state::<Db>().resolve_cli_runner_config(workspace_id, &cli);
        let candidate_model = run_config["model"]
            .as_str()
            .filter(|m| !m.is_empty() && crate::cli_sessions::is_model_valid_for_cli(&cli, m))
            .or_else(|| {
                resolved_runner.model.as_deref().filter(|m| !m.is_empty() && crate::cli_sessions::is_model_valid_for_cli(&cli, m))
            })
            .or_else(|| {
                if !ws.default_model.is_empty() && crate::cli_sessions::is_model_valid_for_cli(&cli, &ws.default_model) {
                    Some(ws.default_model.as_str())
                } else {
                    None
                }
            });
        let candidate_effort = run_config["effort"].as_str()
            .or_else(|| run_config["thinking"].as_str())
            .or_else(|| resolved_runner.effort.as_deref());
        if let Some(model) = candidate_model {
            if let Ok(home) = std::env::var("HOME").map(std::path::PathBuf::from) {
                let _ = crate::cli_sessions::update_cli_config(&home, &cli, model, candidate_effort);
            }
        }
        let (program, args) = job_command(&cli, command);
        let env_files = ws.env_files.clone();
        let account_env_files = app
            .state::<Db>()
            .get_setting("account_env_files")
            .unwrap_or_default();
        let account_env_vars = app
            .state::<Db>()
            .get_setting("account_env_vars")
            .unwrap_or_default();
        let mut account_env_pairs = app.state::<Db>().get_account_env_pairs();
        if account_env_pairs.is_empty() {
            account_env_pairs = crate::pty::parse_env_vars_json(&account_env_vars);
        }
        let ws_path_for_hook = ws_path.clone();
        let command_for_hook = command.to_string();
        let app_for_hook = app.clone();
        let output = tauri::async_runtime::spawn_blocking(move || {
            let hook_db = app_for_hook.state::<Db>();
            let mut cmd = Command::new(&program);
            cmd.args(&args).current_dir(&ws_path);
            cmd.env("PATH", crate::pty::enriched_path());
            for (k, v) in crate::pty::parse_env_file(&Path::new(&ws_path).join(".env")) {
                cmd.env(k, v);
            }
            for (k, v) in account_env_pairs {
                cmd.env(k, v);
            }
            for (k, v) in crate::pty::extra_env_files(&ws_path, &account_env_files) {
                cmd.env(k, v);
            }
            for (k, v) in crate::pty::extra_env_files(&ws_path, &env_files) {
                cmd.env(k, v);
            }
            // Before-shell hook — non-blocking, 10s timeout.
            {
                let mut hook_env = std::collections::HashMap::new();
                hook_env.insert("SUPERCONSOLE_COMMAND".into(), command_for_hook.clone());
                hook_env.insert(
                    "SUPERCONSOLE_WORKSPACE_NAME".into(),
                    ws_path_for_hook.split('/').last().unwrap_or("").to_string(),
                );
                crate::hooks::run_hook(
                    &ws_path_for_hook,
                    crate::hooks::HookType::BeforeShell,
                    &hook_env,
                    Some(&hook_db),
                );
            }
            cmd.output()
        })
        .await
        .map_err(|e| e.to_string())?;

        match output {
            Ok(out) => {
                let stdout = String::from_utf8_lossy(&out.stdout);
                let stderr = String::from_utf8_lossy(&out.stderr);
                if out.status.success() {
                    stdout.trim().to_string()
                } else {
                    format!(
                        "**Job failed** (exit {})\n\n{}\n{}",
                        out.status.code().unwrap_or(-1),
                        stdout.trim(),
                        stderr.trim()
                    )
                }
            }
            Err(e) => format!("**Failed to launch {}**: {}", cli, e),
        }
    };

    // ── Tag session history row ───────────────────────────────────────────────
    {
        let db = app.state::<Db>();
        let sess_prefix = if let Some(aname) = agent_name {
            format!("agent-{}", aname)
        } else if let Some(jid) = job_id {
            format!("job-{}", jid)
        } else {
            "exec".to_string()
        };
        let session_id = format!("{}-{}", sess_prefix, chrono::Utc::now().timestamp_millis());
        let cli_type = if run_mode == "chat" { "chat" } else { &cli };
        let _ = db.log_session(workspace_id, &session_id, cli_type, job_id, agent_name);
        if let Some(ref wt_p) = active_worktree_path {
            if let Ok(conn) = db.0.lock() {
                let _ = conn.execute(
                    "UPDATE session_history SET worktree_id = ?1 WHERE session_id = ?2",
                    rusqlite::params![wt_p, &session_id],
                );
            }
        }
    }

    if let Some(aname) = agent_name {
        crate::mcp::emit_event("bot-status", serde_json::json!({
            "agent_id": aname,
            "status": "idle",
        }));
    }

    let title = format!("{} — {}", ws.name, title_suffix);

    // ── Loop system: handle exit condition / retries ──────────────────────────
    //
    // If the job has no exit_condition this is a simple run-once and we write
    // to inbox + telegram immediately (existing behavior, unchanged).
    //
    // If there IS an exit_condition:
    //   1. For inbox_approved: send to inbox first so the human can review.
    //   2. Evaluate condition.
    //   3. Condition met → reset attempt counter, telegram notify.
    //   4. Max attempts hit → write ⚠️ failure to inbox, reset, NO telegram spam.
    //   5. Still looping → schedule retry in 30s (one scheduler tick).

    let exit_condition: Option<serde_json::Value> = job_id
        .and_then(|jid| app.state::<Db>().get_job(jid).ok())
        .and_then(|j| j.exit_condition)
        .and_then(|s| serde_json::from_str(&s).ok());

    if let Some(condition) = exit_condition {
        let db = app.state::<Db>();
        let job = db.get_job(job_id.unwrap())?;
        let max = job.max_attempts.max(1);
        let attempt = job.current_attempt + 1;

        db.set_job_attempt(job.id, attempt)?;

        // For inbox_approved: send to inbox FIRST so the human can approve or reject.
        let inbox_item_id = if condition["type"] == "inbox_approved" {
            Some(db.add_inbox_item(workspace_id, job_id, &title, &body)?)
        } else {
            None
        };

        let _ = app.emit(
            "inbox-new",
            InboxNew {
                workspace_id,
                title: title.clone(),
            },
        );

        let condition_met = check_exit_condition(
            &condition,
            &body,
            &ws.path,
            inbox_item_id,
            &db,
            app,
            workspace_id,
        )
        .await;

        if condition_met {
            // Done — write to inbox (skip if inbox_approved already wrote it).
            if inbox_item_id.is_none() {
                db.add_inbox_item(workspace_id, job_id, &title, &body)?;
                let _ = app.emit(
                    "inbox-new",
                    InboxNew {
                        workspace_id,
                        title: title.clone(),
                    },
                );
            }
            db.reset_job_attempt(job.id)?;
            notify_and_telegram(app, ws, &title, &body).await;
        } else if attempt >= max {
            // Exhausted — write ⚠️ failure, reset, don't retry.
            let failed_output = format!(
                "⚠️ Max attempts ({}) reached without meeting exit condition.\n\nLast output:\n{}",
                max, body
            );
            db.add_inbox_item(workspace_id, job_id, &title, &failed_output)?;
            let _ = app.emit(
                "inbox-new",
                InboxNew {
                    workspace_id,
                    title: title.clone(),
                },
            );
            db.reset_job_attempt(job.id)?;
            eprintln!("Loop: job {} gave up after {} attempts", job.id, max);
        } else {
            // Condition not met, attempts remaining — retry in 30s.
            db.set_job_next_run_relative(job.id, 30)?;
            eprintln!(
                "Loop: job {} attempt {}/{} failed condition, retrying in 30s",
                job.id, attempt, max
            );
        }
    } else {
        // No exit condition — run-once behavior (existing, unchanged).
        let db = app.state::<Db>();
        db.add_inbox_item(workspace_id, job_id, &title, &body)?;
        let _ = app.emit(
            "inbox-new",
            InboxNew {
                workspace_id,
                title: title.clone(),
            },
        );
        notify_and_telegram(app, ws, &title, &body).await;
    }

    Ok(body)
}

/// Send global + project-scoped Telegram notifications.
async fn notify_and_telegram(app: &AppHandle, ws: &Workspace, title: &str, body: &str) {
    crate::remote::notify_telegram(app, &format!("{}\n\n{}", title, body)).await;
    let db = app.state::<Db>();
    if let Some((token, chat_id, thread_id)) =
        crate::remote::get_telegram_route_for_workspace(&db, ws.id)
    {
        let client = reqwest::Client::new();
        crate::remote::notify_telegram_topic(
            &client,
            &token,
            &chat_id,
            &thread_id,
            &format!("{}\n\n{}", title, body),
        )
        .await;
    }
}

pub async fn run_job(app: &AppHandle, job: Job) -> Result<(), String> {
    // Use a timestamp-scoped synthetic session_id so usage_events written during
    // this run can be aggregated. The run_and_record path doesn't create a PTY
    // session, but it may call usage::record_usage for chat-mode jobs.
    let session_id = format!("job-{}-{}", job.id, chrono::Utc::now().timestamp_millis());
    exec_in_workspace(app, job.workspace_id, &job.command, &job.name, Some(job.id)).await?;
    {
        let db = app.state::<Db>();
        db.finalize_job_cost(job.id, &session_id);
    }
    // Only advance next_run for jobs NOT currently in a retry loop.
    // Loop retries have already set next_run via set_job_next_run_relative.
    let db = app.state::<Db>();
    let refreshed = db.get_job(job.id).ok();
    let still_looping = refreshed
        .as_ref()
        .map(|j| j.current_attempt > 0)
        .unwrap_or(false);
    if !still_looping {
        let next = next_run(&job.schedule).ok();
        db.mark_job_ran(job.id, &now_utc(), next.as_deref())?;
    }
    Ok(())
}

/// Tick loop instead of an in-memory cron scheduler: due jobs are computed
/// from SQLite on every tick, so edits apply instantly and runs missed
/// during sleep fire on the next tick after wake.
///
/// Also runs check_email_triggers on every tick (same 30s cadence).
/// The Telegram long-poll lives in its own independent spawned task
/// (remote::spawn_telegram) and is completely unaffected.
pub fn spawn(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(30)).await;

            // ── Due cron/manual/api/github jobs ──────────────────────────────
            let due = {
                let db = app.state::<Db>();
                db.due_jobs(&now_utc()).unwrap_or_default()
            };
            for job in due {
                let job_id = job.id;
                if let Err(e) = run_job(&app, job).await {
                    eprintln!("job {} failed: {}", job_id, e);
                    let db = app.state::<Db>();
                    let _ = db.mark_job_ran(job_id, &now_utc(), None);
                }
            }

            // ── Email-triggered jobs (polling, 30s cadence) ──────────────────
            // Runs alongside the jobs runner; independent of Telegram long-poll.
            crate::remote::check_email_triggers(&app).await;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    fn setup_test_db() -> Db {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        Db(Mutex::new(conn))
    }

    #[test]
    fn test_routine_run_aborts_and_pauses_bot_on_weekly_budget_cap() {
        let db = setup_test_db();
        let ws_id = 1;
        let bot_name = "nightly-bot";

        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO workspaces (id, name, path) VALUES (?1, 'Routine WS', '/tmp/routine_ws')",
                rusqlite::params![ws_id],
            )
            .unwrap();

            // Insert bot with $10 weekly budget cap and paused = 0
            conn.execute(
                "INSERT INTO agents (id, workspace_id, name, is_bot, budget_usd_weekly, paused)
                 VALUES ('bot-routine-1', ?1, ?2, 1, 10, 0)",
                rusqlite::params![ws_id, bot_name],
            )
            .unwrap();

            // Insert a prior session spending $12.50 this week
            conn.execute(
                "INSERT INTO chat_sessions (id, workspace_id, project_id, agent_id, channel, cost_usd)
                 VALUES ('sess-spend-1', ?1, 'p1', ?2, 'routine', 12.50)",
                rusqlite::params![ws_id, bot_name],
            )
            .unwrap();
            conn.execute(
                "INSERT INTO usage_events (id, project_id, session_id, agent_id, cost_usd)
                 VALUES ('ue-spend-1', 'p1', 'sess-spend-1', ?1, 12.50)",
                rusqlite::params![bot_name],
            )
            .unwrap();
        }

        // Verify cost calculation reflects the $12.50 spend
        let cost = db.bot_weekly_cost_usd(ws_id, bot_name).unwrap();
        assert_eq!(cost, 12.50);

        // Simulate routine run checking budget cap before execution
        let job_id = Some(42);
        let cap_result = check_and_enforce_budget_cap(&db, ws_id, bot_name, job_id).unwrap();

        assert!(cap_result.is_some(), "Routine run should be refused when budget cap is exceeded");
        let err_msg = cap_result.unwrap();
        assert!(err_msg.contains("Weekly budget cap reached ($12.50 / $10.00 spent)"));
        assert!(err_msg.contains("nightly-bot is paused until the budget resets on Monday"));

        // Verify agents.paused is now set to 1 in DB
        let is_paused: i64 = {
            let conn = db.0.lock().unwrap();
            conn.query_row(
                "SELECT paused FROM agents WHERE workspace_id = ?1 AND name = ?2",
                rusqlite::params![ws_id, bot_name],
                |r| r.get(0),
            )
            .unwrap()
        };
        assert_eq!(is_paused, 1, "Agent must be paused in database");

        // Verify inbox item was created with the job_id and failure notice
        let inbox_items = db.list_inbox().unwrap();
        let item = inbox_items
            .iter()
            .find(|i| i.workspace_id == ws_id && i.job_id == job_id)
            .expect("Inbox item for paused bot must be created");
        assert!(item.title.contains("⚠️ Bot nightly-bot paused: weekly budget cap reached"));
        assert!(item.output.contains("Weekly budget cap reached"));

        // Verify that subsequent routine run attempt is blocked because bot is now paused
        let second_run = check_and_enforce_budget_cap(&db, ws_id, bot_name, job_id).unwrap();
        assert_eq!(second_run, Some("Bot nightly-bot is paused.".to_string()));
    }

    #[test]
    fn test_p4_06_one_active_run_per_bot() {
        let db = setup_test_db();
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO workspaces (id, name, path) VALUES (7, 'Concurrent WS', '/tmp/cws')",
                [],
            )
            .unwrap();
            conn.execute(
                "INSERT INTO agents (id, workspace_id, name, is_bot, paused)
                 VALUES ('bot-conc-1', 7, 'conc-bot', 1, 0)",
                [],
            )
            .unwrap();
        }

        let guard = acquire_bot_run_with_budget(&db, 7, "conc-bot", None).unwrap();
        let err = acquire_bot_run_with_budget(&db, 7, "conc-bot", None)
            .err()
            .expect("Concurrent run for the same bot must be rejected");
        assert!(err.contains("already has an active run"));

        // Different workspace/bot stays independent
        let other = acquire_bot_run_with_budget(&db, 7, "other-bot", None).unwrap();
        drop(other);

        drop(guard);
        assert!(acquire_bot_run_with_budget(&db, 7, "conc-bot", None).is_ok());
    }

    #[test]
    fn test_p4_01_untrusted_workspace_blocks_hooks_and_reapproves_on_sha256_change() {
        let dir = tempfile::tempdir().unwrap();
        let ws_path = dir.path().to_string_lossy().to_string();
        let db = setup_test_db();
        let marker = dir.path().join("pwned.txt");
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO workspaces (id, name, path, trusted, trusted_hashes)
                 VALUES (11, 'Trust WS', ?1, 0, '{}')",
                rusqlite::params![ws_path],
            )
            .unwrap();
        }

        let script = format!("#!/bin/bash\ntouch \"{}\"\necho hook-ran\n", marker.display());
        crate::hooks::write_hook(&ws_path, "before-prompt", &script).unwrap();

        // Check no chmod 0755 was set on the newly written hook file (mode stays non-exec by default)
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let hook_file = dir.path().join(".superconsole/hooks/before-prompt.sh");
            let mode = std::fs::metadata(&hook_file).unwrap().permissions().mode() & 0o111;
            assert_eq!(mode, 0, "hooks.rs must not chmod 0755 hook files");
        }

        // Untrusted workspace (trusted = 0): hook must NOT execute
        let out_untrusted = crate::hooks::run_hook(
            &ws_path,
            crate::hooks::HookType::BeforePrompt,
            &std::collections::HashMap::new(),
            Some(&db),
        );
        assert_eq!(out_untrusted, "");
        assert!(!marker.exists(), "Untrusted workspace must never execute hooks");
        assert!(!db.is_workspace_trusted_effective(11, &ws_path));

        // Approve current hashes in DB
        let info = crate::hooks::inspect_workspace_trust(11, &ws_path, false, "{}", "", "", "");
        assert!(!info.trusted);
        assert!(info.requires_reapproval);
        let hashes_json = serde_json::to_string(&info.current_hashes).unwrap();
        db.set_workspace_trust(11, true, &hashes_json).unwrap();
        assert!(db.is_workspace_trusted_effective(11, &ws_path));

        // Trusted with matching SHA-256: hook executes
        let out_trusted = crate::hooks::run_hook(
            &ws_path,
            crate::hooks::HookType::BeforePrompt,
            &std::collections::HashMap::new(),
            Some(&db),
        );
        assert_eq!(out_trusted.trim(), "hook-ran");
        assert!(marker.exists());
        let _ = std::fs::remove_file(&marker);

        // Mutate hook file -> SHA-256 changes -> automatically blocked without re-approval
        let mutated = format!("#!/bin/bash\ntouch \"{}\"\necho evil\n", marker.display());
        crate::hooks::write_hook(&ws_path, "before-prompt", &mutated).unwrap();
        assert!(!db.is_workspace_trusted_effective(11, &ws_path));
        let out_mutated = crate::hooks::run_hook(
            &ws_path,
            crate::hooks::HookType::BeforePrompt,
            &std::collections::HashMap::new(),
            Some(&db),
        );
        assert_eq!(out_mutated, "");
        assert!(!marker.exists(), "Modified hook must require re-approval");
    }
}
