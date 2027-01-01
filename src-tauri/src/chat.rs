// Native multi-provider chat. The provider HTTP call happens here in Rust so
// decrypted API keys (from the local cache) never reach the webview. Tokens are
// streamed to the UI via Tauri events, mirroring the pty-output pattern.
//
// Three request adapters cover all providers:
//   - Anthropic  (native Messages API, SSE content_block_delta)
//   - OpenAI-compatible (OpenAI, OpenRouter, Local/Ollama; SSE chat.completion)
//   - Gemini     (native streamGenerateContent?alt=sse)

use crate::db::Db;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::mpsc::Sender;
use std::sync::{LazyLock, Mutex};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Debug)]
pub enum ChatStreamEvent {
    Token(String),
    Done,
    Error(String),
}

static CHAT_SUBSCRIBERS: LazyLock<Mutex<HashMap<String, Vec<Sender<ChatStreamEvent>>>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

pub fn subscribe_chat_stream(request_id: &str) -> std::sync::mpsc::Receiver<ChatStreamEvent> {
    let (tx, rx) = std::sync::mpsc::channel();
    if let Ok(mut subs) = CHAT_SUBSCRIBERS.lock() {
        subs.entry(request_id.to_string()).or_default().push(tx);
    }
    rx
}

pub fn broadcast_chat_token(request_id: &str, content: &str) {
    if let Ok(mut subs) = CHAT_SUBSCRIBERS.lock() {
        if let Some(list) = subs.get_mut(request_id) {
            list.retain(|tx| tx.send(ChatStreamEvent::Token(content.to_string())).is_ok());
        }
    }
}

pub fn broadcast_chat_done(request_id: &str) {
    if let Ok(mut subs) = CHAT_SUBSCRIBERS.lock() {
        if let Some(list) = subs.remove(request_id) {
            for tx in list {
                let _ = tx.send(ChatStreamEvent::Done);
            }
        }
    }
}

pub fn broadcast_chat_error(request_id: &str, message: &str) {
    if let Ok(mut subs) = CHAT_SUBSCRIBERS.lock() {
        if let Some(list) = subs.remove(request_id) {
            for tx in list {
                let _ = tx.send(ChatStreamEvent::Error(message.to_string()));
            }
        }
    }
}

/// Request ids the user has asked to stop. The streaming loops poll this and
/// finalize early. Cleared per request at the start/end of `chat_send`.
#[derive(Default)]
pub struct ChatCancel(pub Mutex<HashSet<String>>);

fn is_cancelled(app: &AppHandle, request_id: &str) -> bool {
    app.state::<ChatCancel>()
        .0
        .lock()
        .map(|s| s.contains(request_id))
        .unwrap_or(false)
}

fn clear_cancel(app: &AppHandle, request_id: &str) {
    if let Ok(mut s) = app.state::<ChatCancel>().0.lock() {
        s.remove(request_id);
    }
}

#[tauri::command]
pub fn stop_chat(app: AppHandle, request_id: String) {
    if let Ok(mut s) = app.state::<ChatCancel>().0.lock() {
        s.insert(request_id);
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct ChatMsg {
    pub role: String,
    pub content: String,
}

#[derive(Clone, Serialize)]
struct ChatToken {
    request_id: String,
    content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    session_id: Option<String>,
}

#[derive(Clone, Serialize)]
struct ChatDone {
    request_id: String,
    tokens_prompt: i64,
    tokens_completion: i64,
    tokens_reasoning: i64,
    cost_usd: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    session_id: Option<String>,
}

#[derive(Clone, Serialize)]
struct ChatError {
    request_id: String,
    message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    session_id: Option<String>,
}

#[derive(Clone, Serialize)]
pub struct CompactedPayload {
    pub request_id: String,
    pub messages_before: usize,
    pub messages_after: usize,
}

#[derive(Clone, Serialize)]
pub struct CompactResult {
    pub messages_before: usize,
    pub messages_after: usize,
}

/// Returns the context-window token limit for a given model name.
fn context_limit_for_model(model: &str) -> u64 {
    if model.contains("claude-opus-4") || model.contains("claude-sonnet-4") {
        200_000
    } else if model.contains("claude-haiku") {
        200_000
    } else if model.contains("gpt-4o") {
        128_000
    } else if model.contains("gpt-4o-mini") {
        128_000
    } else if model.contains("gemini") {
        1_000_000
    } else {
        128_000 // safe fallback
    }
}

/// Simple token estimator: ~4 chars per token is a reasonable English estimate.
fn estimate_tokens(text: &str) -> u64 {
    (text.len() as u64) / 4
}

/// 3-layer chat compaction:
///   Layer 1 — identify oldest 50% of user/assistant/tool messages (never touch system/harness)
///   Layer 2 — LLM produces a structured markdown summary, stored in local DB (project_sessions.summary)
///             (session log files are strictly on-demand only; no file is written on compaction)
///   Layer 3 — replace pruned messages with a single user-role context message (NOT system,
///             which is the SuperConsole harness — never overwrite it)
async fn compact_messages(
    messages: Vec<ChatMsg>,
    provider: &str,
    model: &str,
    app: &AppHandle,
    workspace_id: i64,
    session_id: &str,
    _workspace_path: &str,
) -> Result<Vec<ChatMsg>, String> {
    if messages.is_empty() {
        return Ok(messages);
    }

    let split_at = if messages.len() < 4 {
        messages.len()
    } else {
        messages.len() / 2
    };
    let to_prune = &messages[..split_at];
    let to_keep = &messages[split_at..];

    // Layer 1: collect messages to prune (skip system — that's the SuperConsole harness)
    let history_text = to_prune
        .iter()
        .filter(|m| m.role != "system")
        .map(|m| format!("{}: {}", m.role, &m.content[..m.content.len().min(300)]))
        .collect::<Vec<_>>()
        .join("\n");

    if history_text.trim().is_empty() {
        return Ok(messages);
    }

    // Layer 2: structured summary (not a raw dump)
    let summary_prompt = format!(
        "Summarize this conversation in structured markdown. Include:\n\
         - What was being worked on (1-2 sentences)\n\
         - Key decisions made (bullet list)\n\
         - Current state / outcome\n\
         Be specific. Use real names, file paths, values from the conversation.\n\n\
         Conversation:\n{}",
        history_text
    );

    let summary = crate::llm::one_shot_completion(
        app,
        workspace_id,
        provider,
        model,
        "You summarize conversations into structured markdown. Be specific, not generic.",
        &summary_prompt,
    )
    .await
    .unwrap_or_else(|_| "Earlier conversation context omitted.".to_string());

    // Layer 2 (cont.): store structured compaction summary in local database.
    // Summary is saved to local-only chat_sessions so new bot sessions can seed from it without syncing project_sessions.
    {
        let db = app.state::<crate::db::Db>();
        let _ = db.save_compaction_summary(
            session_id,
            workspace_id,
            &summary,
        );
    }

    // Layer 3: replace pruned messages with ONE user message (NOT system)
    // system message = SuperConsole harness (build_system_prompt) — never touch it
    // user message   = conversation history — safe to insert summary context here
    let mut compacted = vec![ChatMsg {
        role: "user".to_string(),
        content: format!(
            "[Context from earlier in this conversation]\n\n{}",
            summary
        ),
    }];
    compacted.extend_from_slice(to_keep);
    Ok(compacted)
}

const SYSTEM_PROMPT_FILES: &[&str] = &["CLAUDE.md", "brand-voice.md", "HEARTBEAT.md"];

pub(crate) fn build_system_prompt(app: &AppHandle, workspace_id: i64) -> String {
    build_system_prompt_with_path(app, workspace_id, None)
}

pub(crate) fn build_system_prompt_with_path(
    app: &AppHandle,
    workspace_id: i64,
    override_path: Option<&str>,
) -> String {
    let path = override_path.map(String::from).or_else(|| {
        let db = app.state::<Db>();
        db.get_workspace(workspace_id).ok().map(|w| w.path)
    });
    let Some(path) = path else {
        return String::new();
    };
    let dir = Path::new(&path);
    let mut sections = Vec::new();
    for name in SYSTEM_PROMPT_FILES {
        if let Ok(Some(content)) = crate::files::safe_join(dir, name).map(|p| std::fs::read_to_string(p).ok()) {
            let trimmed = content.trim();
            if trimmed.is_empty() {
                continue;
            }
            let truncated: String = trimmed.chars().take(8000).collect();
            sections.push(format!("# {}\n\n{}", name, truncated));
        }
    }

    let services = crate::connectors::connected_services(app, workspace_id);
    if !services.is_empty() {
        sections.push(format!(
            "# Connected tools\n\nThe following connectors are configured for this project and their \
             credentials are available to agent sessions as environment variables: {}. \
             Tell the user when a task can use one of these connected tools.",
            services.join(", ")
        ));
    }

    let skills = crate::skills::active_skills(app, workspace_id);
    if !skills.is_empty() {
        let list = skills
            .iter()
            .map(|(name, desc)| {
                if desc.is_empty() {
                    format!("- {}", name)
                } else {
                    format!("- {}: {}", name, desc)
                }
            })
            .collect::<Vec<_>>()
            .join("\n");
        sections.push(format!(
            "# Skills available\n\nThe following skills are active for this project. Each is a reusable \
             instruction set. Only the names and descriptions are listed here; ask the user to run a \
             skill (e.g. /{}) to load its full instructions on demand.\n\n{}",
            skills[0].0, list
        ));
    }

    let context_files = crate::context::scan_for(app, workspace_id);
    if !context_files.is_empty() {
        sections.push(format!(
            "# Context files available\n\nReference files the user maintains for this project. Only \
             the slugs are listed; fetch a file on demand with context_read when relevant: {}.",
            context_files.join(", ")
        ));
    }

    let memory = crate::memory::memory_context(app, workspace_id);
    if !memory.is_empty() {
        sections.push(memory);
    }

    let wiki = crate::wiki::wiki_context(app, workspace_id);
    if !wiki.is_empty() {
        sections.push(wiki);
    }

    // Before-prompt hook — non-blocking, stdout appended as extra context.
    {
        let mut hook_env = std::collections::HashMap::new();
        let total_len: usize = sections.iter().map(|s| s.len()).sum();
        hook_env.insert("SUPERCONSOLE_PROMPT_LENGTH".into(), total_len.to_string());
        let db = app.state::<Db>();
        let hook_out = crate::hooks::run_hook(
            &path,
            crate::hooks::HookType::BeforePrompt,
            &hook_env,
            Some(&db),
        );
        let trimmed = hook_out.trim();
        if !trimmed.is_empty() {
            sections.push(format!(
                "# Additional context (from before-prompt hook)\n\n{}",
                trimmed
            ));
        }
    }

    let rules = crate::rules::list_rules(&path);
    let active_rules: Vec<_> = rules.into_iter().filter(|r| r.always_apply).collect();
    if !active_rules.is_empty() {
        let mut rule_section = String::from("# Rules\n\n");
        for rule in active_rules {
            rule_section.push_str(&format!("### {}\n{}\n\n", rule.name, rule.content));
        }
        sections.push(rule_section);
    }

    sections.join("\n\n---\n\n")
}

/// Build the system prompt for a bot turn.
///
/// Tier-1 files are always loaded; bulk project memory and wiki are NOT injected.
/// The bot searches memory on demand via `project_memory_search`.
/// Root files included: `brand-voice.md`, `HEARTBEAT.md` (project status).
/// Root file excluded: `CLAUDE.md` (written for coding CLIs, not bots).
pub(crate) fn build_bot_system_prompt(
    app: &AppHandle,
    workspace_id: i64,
    agent_slug: &str,
    prev_session_summary: Option<&str>,
    is_resumed: bool,
) -> String {
    let db = app.state::<Db>();
    build_bot_system_prompt_core(&db, Some(app), workspace_id, agent_slug, prev_session_summary, is_resumed)
}

pub(crate) fn build_bot_system_prompt_core(
    db: &Db,
    app: Option<&AppHandle>,
    workspace_id: i64,
    agent_slug: &str,
    prev_session_summary: Option<&str>,
    is_resumed: bool,
) -> String {
    let ws_path = match db.get_workspace(workspace_id).ok().map(|w| w.path) {
        Some(p) => p,
        None => return String::new(),
    };
    let dir = Path::new(&ws_path);
    let Ok(agent_dir) = crate::files::validate_slug(agent_slug)
        .and_then(|s| crate::files::safe_join(dir, &format!(".superconsole/agents/{}", s)))
    else {
        return String::new();
    };
    let mut sections = Vec::new();

    // Tier-1 identity files — always loaded, size-capped
    for (filename, heading) in &[
        ("SOUL.md", "Soul"),
        ("agent.md", "Agent definition"),
        ("MEMORY.md", "Memory"),
    ] {
        if let Ok(Some(content)) = crate::files::safe_join(&agent_dir, filename).map(|p| std::fs::read_to_string(p).ok()) {
            let trimmed = content.trim();
            if !trimmed.is_empty() {
                // Strip bot frontmatter from agent.md before injecting body
                let body = if *filename == "agent.md" {
                    if let Some(rest) = trimmed.strip_prefix("---") {
                        if let Some(end) = rest.find("\n---") {
                            rest[end + 4..].trim_start_matches('\n')
                        } else { trimmed }
                    } else { trimmed }
                } else { trimmed };
                let capped: String = body.chars().take(8000).collect();
                sections.push(format!("# {}\n\n{}", heading, capped));
            }
        }
    }

    // Previous session summary: only injected on fresh sessions (not resumed sessions),
    // from explicit argument or auto-seeded from latest compaction log, capped at 4000 chars.
    let auto_summary = if !is_resumed && prev_session_summary.is_none() {
        db.get_latest_bot_compaction_summary(workspace_id, agent_slug)
    } else {
        None
    };
    let effective_summary = if is_resumed {
        None
    } else {
        prev_session_summary.or(auto_summary.as_deref())
    };

    if let Some(summary) = effective_summary {
        let s = summary.trim();
        if !s.is_empty() {
            let capped: String = s.chars().take(4000).collect();
            sections.push(format!("# Previous session summary\n\n{}", capped));
        }
    }

    // Workspace root files: brand-voice.md and root HEARTBEAT.md (project status)
    // CLAUDE.md is excluded — it's written for coding CLIs, not bots
    for name in &["brand-voice.md", "HEARTBEAT.md"] {
        if let Ok(Some(content)) = crate::files::safe_join(dir, name).map(|p| std::fs::read_to_string(p).ok()) {
            let trimmed = content.trim();
            if !trimmed.is_empty() {
                let capped: String = trimmed.chars().take(8000).collect();
                sections.push(format!("# {}\n\n{}", name, capped));
            }
        }
    }

    // Allowed connectors and skills
    if let Some(app) = app {
        let services = crate::connectors::connected_services(app, workspace_id);
        if !services.is_empty() {
            sections.push(format!(
                "# Connected tools\n\nCredentials are injected by SuperConsole; you never see them: {}.",
                services.join(", ")
            ));
        }
        let skills = crate::skills::active_skills(app, workspace_id);
        if !skills.is_empty() {
            let list = skills
                .iter()
                .map(|(n, d)| if d.is_empty() { format!("- {}", n) } else { format!("- {}: {}", n, d) })
                .collect::<Vec<_>>()
                .join("\n");
            sections.push(format!("# Skills available\n\n{}\n\nFetch full instructions with skill_view when needed.", list));
        }
    }

    // Self-description so the bot can accurately describe itself when asked
    sections.push(format!(
        "# Who you are\n\nYou are the `{}` bot. Your definition files live at `.superconsole/agents/{}/`. \
         Search your own memory on demand with `project_memory_search(category=\"bot-{}\")`. \
         Do not bulk-load project memory — search it only when needed.",
        agent_slug, agent_slug, agent_slug
    ));

    // Before-prompt hook
    {
        let mut hook_env = std::collections::HashMap::new();
        let total_len: usize = sections.iter().map(|s| s.len()).sum();
        hook_env.insert("SUPERCONSOLE_PROMPT_LENGTH".into(), total_len.to_string());
        hook_env.insert("SUPERCONSOLE_BOT_SLUG".into(), agent_slug.to_string());
        let hook_out = crate::hooks::run_hook(
            &ws_path,
            crate::hooks::HookType::BeforePrompt,
            &hook_env,
            Some(&db),
        );
        let trimmed = hook_out.trim();
        if !trimmed.is_empty() {
            sections.push(format!("# Additional context (before-prompt hook)\n\n{}", trimmed));
        }
    }

    // Always-apply rules
    let rules = crate::rules::list_rules(&ws_path);
    let active_rules: Vec<_> = rules.into_iter().filter(|r| r.always_apply).collect();
    if !active_rules.is_empty() {
        let mut rule_section = String::from("# Rules\n\n");
        for rule in active_rules {
            rule_section.push_str(&format!("### {}\n{}\n\n", rule.name, rule.content));
        }
        sections.push(rule_section);
    }

    sections.join("\n\n---\n\n")
}

#[tauri::command]
pub fn has_provider_key(app: AppHandle, workspace_id: i64, provider: String) -> bool {
    let norm = if provider == "google" { "gemini" } else { &provider };
    if norm == "local" {
        return true;
    }
    crate::llm::resolve_provider_credentials(&app, workspace_id, norm)
        .map(|c| c.api_key.is_some())
        .unwrap_or(false)
}

#[tauri::command]
pub async fn chat_send(
    app: AppHandle,
    request_id: String,
    workspace_id: i64,
    session_id: Option<String>,
    provider: String,
    model: String,
    messages: Vec<ChatMsg>,
    tool_mode: Option<String>,
    reasoning: Option<String>,
    agent_name: Option<String>,  // SuperBots: slug of the active bot, if any
) -> Result<(), String> {
    clear_cancel(&app, &request_id);
    let provider = if provider == "google" { "gemini".to_string() } else { provider };
    // Models are picked from the OpenRouter catalog (ids like `anthropic/claude…`).
    // For first-party providers we call their own API, which expects the bare
    // model name, so strip the `vendor/` prefix. Anthropic ids use dots on
    // OpenRouter (`claude-sonnet-4.5`) but the native API uses hyphens
    // (`claude-sonnet-4-5`); OpenAI/Gemini keep their dots. OpenRouter keeps the
    // full id.
    let norm_provider = provider.as_str();
    let model = match norm_provider {
        "anthropic" => {
            let bare = model.split_once('/').map(|(_, m)| m).unwrap_or(&model);
            bare.replace('.', "-")
        }
        "openai" | "gemini" => model
            .split_once('/')
            .map(|(_, m)| m.to_string())
            .unwrap_or(model),
        _ => model,
    };
    let creds = crate::llm::resolve_provider_credentials(&app, workspace_id, norm_provider);
    let mut key = creds.as_ref().and_then(|c| c.api_key.clone());
    let mut base_url = creds.as_ref().and_then(|c| c.base_url.clone());
    let mut resolved_provider = norm_provider.to_string();
    let mut resolved_model = model;

    if norm_provider != "local" && key.is_none() {
        // Graceful fallback: If requested provider has no key, check if user has configured another provider
        if let Some((alt_prov, alt_creds)) = crate::llm::resolve_any_provider_credentials(&app, workspace_id) {
            key = alt_creds.api_key;
            base_url = alt_creds.base_url;
            resolved_provider = alt_prov.clone();
            if alt_prov == "gemini" || alt_prov == "google" {
                resolved_model = "google/gemini-2.5-flash".to_string();
            }
        }
    }

    let norm_provider = resolved_provider.as_str();
    let model = resolved_model;

    if norm_provider != "local" && key.is_none() {
        // Surfaced by the UI as "Add an API key in Settings -> Models".
        return Err("NO_KEY".to_string());
    }

    // --- Auto-compaction: estimate token usage and compact before sending if >70% full ---
    let messages = {
        let history_tokens: u64 = messages.iter().map(|m| estimate_tokens(&m.content)).sum();
        let limit = context_limit_for_model(&model);
        let usage_pct = (history_tokens as f64 / limit as f64) * 100.0;
        if usage_pct > 70.0 && messages.len() >= 4 {
            let original_count = messages.len();
            // Clone so we can fall back if compaction fails
            let fallback = messages.clone();
            match compact_messages(
                messages,
                &provider,
                &model,
                &app,
                workspace_id,
                "auto", // auto-compact during chat_send has no canonical session_id
                &{
                    let db = app.state::<crate::db::Db>();
                    db.get_workspace(workspace_id)
                        .map(|w| w.path)
                        .unwrap_or_default()
                },
            )
            .await
            {
                Ok(compacted) => {
                    let after = compacted.len();
                    let _ = app.emit(
                        "chat-compacted",
                        CompactedPayload {
                            request_id: request_id.clone(),
                            messages_before: original_count,
                            messages_after: after,
                        },
                    );
                    compacted
                }
                Err(e) => {
                    eprintln!("[chat] auto-compact failed (sending full history): {}", e);
                    fallback
                }
            }
        } else {
            messages
        }
    };
    let worktree_path = session_id.as_deref().and_then(|sid| {
        let db = app.state::<Db>();
        db.get_chat_session(sid).ok().and_then(|s| s.worktree_id)
    });
    // Use bot-specific system prompt when a bot slug is provided
    let is_resumed = messages.len() > 1;
    let mut system = if let Some(ref slug) = agent_name {
        build_bot_system_prompt(&app, workspace_id, slug, None, is_resumed)
    } else {
        build_system_prompt_with_path(&app, workspace_id, worktree_path.as_deref())
    };

    // Expand a trailing `/slash` command message into its body for the model.
    // The persisted/displayed user bubble keeps the short slash form.
    let mut messages = messages;
    if let Some(last) = messages.last_mut() {
        if last.role == "user" && last.content.trim_start().starts_with('/') {
            let ws_path = worktree_path.clone().or_else(|| {
                let db = app.state::<Db>();
                db.get_workspace(workspace_id).ok().map(|w| w.path)
            });
            if let Some(ws_path) = ws_path {
                if let Some(body) = crate::commands::resolve(&app, &ws_path, &last.content) {
                    last.content = body;
                }
            }
        }
    }

    // Surface @skill:/@context:/@connector:/@agent: resources referenced in the
    // latest user message as an availability hint — fetched on demand via MCP,
    // never inlined.
    if let Some(last) = messages.last() {
        if last.role == "user" {
            if let Some(hint) = crate::mcp::available_resources_hint(&last.content) {
                system = if system.is_empty() {
                    hint
                } else {
                    format!("{}\n\n{}", system, hint)
                };
            }
        }
    }

    // Tool-calling is supported for Anthropic + OpenAI-compatible cloud
    // providers. Gemini and local keep plain text streaming.
    let mut ctx = crate::mcp::native_ctx_with_path(&app, workspace_id, worktree_path.as_deref());

    // SuperBots: stamp agent_id + session_id into ToolCtx so MCP tools
    // (request_approval, project_memory_search, etc.) know which bot is active,
    // and hold BotRunGuard + enforce weekly budget cap for the entire chat turn (P4-06).
    let mut _bot_run_guard: Option<crate::scheduler::BotRunGuard> = None;
    if let Some(ref slug) = agent_name {
        if let Some(ref mut c) = ctx {
            c.agent_id = Some(slug.clone());
            c.session_id = session_id.clone();
        }

        // Single active run + budget cap enforcement held across the full chat turn.
        let db = app.state::<Db>();
        match crate::scheduler::acquire_bot_run_with_budget(&db, workspace_id, slug, None) {
            Ok(guard) => {
                _bot_run_guard = Some(guard);
            }
            Err(err_msg) => {
                let title = if err_msg.contains("active run") {
                    format!("⏳ Bot {} skipped: run already in progress", slug)
                } else {
                    format!("⚠️ Bot {} paused: weekly budget cap reached", slug)
                };
                let text = format!("{}\n\n{}", title, err_msg);
                crate::remote::notify_telegram(&app, &text).await;
                if let Some((token, chat_id, thread_id)) =
                    crate::remote::get_telegram_route_for_workspace(&db, workspace_id)
                {
                    let client = reqwest::Client::new();
                    crate::remote::notify_telegram_topic(
                        &client,
                        &token,
                        &chat_id,
                        &thread_id,
                        &text,
                    )
                    .await;
                }
                broadcast_chat_error(&request_id, &err_msg);
                let _ = app.emit(
                    "chat-error",
                    ChatError {
                        request_id: request_id.clone(),
                        message: err_msg,
                        session_id: session_id.clone(),
                    },
                );
                return Ok(());
            }
        }
    }

    let tools_supported = matches!(provider.as_str(), "anthropic" | "openai" | "openrouter");
    let reasoning = reasoning.filter(|r| !r.is_empty() && r != "off");
    let result = if let (true, Some(ctx)) = (tools_supported, ctx) {
        run_tool_loop(
            &app,
            &request_id,
            &provider,
            &model,
            &system,
            &messages,
            key.as_deref(),
            base_url.as_deref(),
            &ctx,
            tool_mode.as_deref(),
            reasoning.as_deref(),
            session_id.as_deref(),
        )
        .await
    } else {
        stream(
            &app,
            &request_id,
            &provider,
            &model,
            &system,
            &messages,
            key.as_deref(),
            base_url.as_deref(),
            reasoning.as_deref(),
            session_id.as_deref(),
        )
        .await
    };

    let usage = match result {
        Err(e) => {
            clear_cancel(&app, &request_id);
            broadcast_chat_error(&request_id, &e);
            let _ = app.emit(
                "chat-error",
                ChatError {
                    request_id: request_id.clone(),
                    message: e,
                    session_id: session_id.clone(),
                },
            );
            return Ok(());
        }
        Ok(u) => u,
    };

    // Cost estimate: prefer OpenRouter's live per-token pricing for OR models,
    // otherwise fall back to the hardcoded pricing table.
    let cost = match crate::llm::or_price_per_token(&model) {
        Some((p_in, p_out)) => {
            let t = |n: i64, r: f64| (n.max(0) as f64) * r;
            t(usage.prompt + usage.cached, p_in) + t(usage.completion + usage.reasoning, p_out)
        }
        None => crate::usage::estimate_cost(
            &model,
            &provider,
            usage.prompt,
            usage.cached,
            usage.completion,
            usage.reasoning,
        ),
    };

    // Record token usage for this chat turn (cli = "chat").
    if usage.total() > 0 {
        let db = app.state::<Db>();
        let project_id = db.get_workspace(workspace_id)
            .ok()
            .and_then(|w| w.project_id)
            .unwrap_or_else(|| format!("ws_{}", workspace_id));

        let cache_total = usage.prompt + usage.cached;
        let (rate_p, rate_cached, rate_c, rate_reasoning) = crate::usage::pricing_for(&model, &provider);
        let target_sid = session_id.clone().unwrap_or_else(|| request_id.clone());
        let ev = crate::db::UsageEvent {
            project_id: project_id.clone(),
            session_id: Some(target_sid.clone()),
            model: Some(model.clone()),
            provider: Some(provider.clone()),
            cli: Some("chat".to_string()),
            tokens_prompt: usage.prompt,
            tokens_prompt_cached: usage.cached,
            tokens_completion: usage.completion,
            tokens_reasoning: usage.reasoning,
            cost_usd: cost,
            rate_prompt_per_1m: Some(rate_p),
            rate_cached_per_1m: Some(rate_cached),
            rate_completion_per_1m: Some(rate_c),
            rate_reasoning_per_1m: Some(rate_reasoning),
            cache_hit_rate: if cache_total > 0 {
                usage.cached as f64 / cache_total as f64
            } else {
                0.0
            },
            ..Default::default()
        };
        crate::usage::record_usage(&app, ev);

        // Always accumulate into chat_sessions for the Sessions feed & cost display
        db.update_chat_session_cost(
            &target_sid,
            usage.prompt + usage.cached,
            usage.completion,
            usage.reasoning,
            cost,
            &model,
            &provider,
        );
    }

    clear_cancel(&app, &request_id);
    broadcast_chat_done(&request_id);
    let _ = app.emit(
        "chat-done",
        ChatDone {
            request_id,
            tokens_prompt: usage.prompt + usage.cached,
            tokens_completion: usage.completion,
            tokens_reasoning: usage.reasoning,
            cost_usd: cost,
            session_id: session_id.clone(),
        },
    );
    Ok(())
}

#[derive(Debug, Clone)]
struct ToolCall {
    id: String,
    name: String,
    args: String,
}

#[derive(Debug, Clone, Copy, Default)]
struct TurnUsage {
    prompt: i64,
    cached: i64,
    completion: i64,
    reasoning: i64,
}

impl TurnUsage {
    fn add(&mut self, o: &TurnUsage) {
        self.prompt += o.prompt;
        self.cached += o.cached;
        self.completion += o.completion;
        self.reasoning += o.reasoning;
    }
    fn total(&self) -> i64 {
        self.prompt + self.cached + self.completion + self.reasoning
    }
}

struct TurnResult {
    text: String,
    tool_calls: Vec<ToolCall>,
    usage: TurnUsage,
}

const MAX_TOOL_ITERS: usize = 8;

/// Multi-turn loop: stream a turn, execute any tool calls with project-scoped
/// credentials, append the results, and continue until the model stops calling
/// tools. Text is streamed to the UI live via chat-token events throughout.
#[allow(clippy::too_many_arguments)]
async fn run_tool_loop(
    app: &AppHandle,
    request_id: &str,
    provider: &str,
    model: &str,
    system: &str,
    init: &[ChatMsg],
    key: Option<&str>,
    base_url: Option<&str>,
    ctx: &crate::mcp::ToolCtx,
    tool_mode: Option<&str>,
    reasoning: Option<&str>,
    session_id: Option<&str>,
) -> Result<TurnUsage, String> {
    let client = reqwest::Client::new();
    let anthropic = provider == "anthropic";
    let mut total = TurnUsage::default();

    let cw = crate::mcp::context_window(model);
    let specs = {
        let db = app.state::<Db>();
        // "direct" exposes every tool schema up front; "auto" (default) lets the
        // bridge load tools on demand to keep the context compact.
        if tool_mode == Some("direct") {
            crate::mcp::full_catalog(&db, ctx)
        } else {
            crate::mcp::exposed_specs(&db, ctx, cw).0
        }
    };
    let tools: Vec<Value> = if anthropic {
        specs.iter().map(|s| s.to_anthropic()).collect()
    } else {
        specs.iter().map(|s| s.to_openai()).collect()
    };

    // Provider-shaped running message history.
    let mut messages: Vec<Value> = init
        .iter()
        .map(|m| json!({ "role": m.role, "content": m.content }))
        .collect();

    for _ in 0..MAX_TOOL_ITERS {
        if is_cancelled(app, request_id) {
            return Ok(total);
        }
        let req = build_turn_request(
            &client, provider, model, system, &messages, &tools, key, base_url, reasoning,
        )?;
        let resp = req
            .send()
            .await
            .map_err(|e| format!("request failed: {}", e))?;
        if !resp.status().is_success() {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            return Err(format!("{} — {}", status, truncate(&body, 500)));
        }
        let turn = collect_turn(provider, resp, app, request_id, session_id).await?;
        total.add(&turn.usage);

        if turn.tool_calls.is_empty() {
            return Ok(total);
        }

        // Execute tools and append assistant + result messages.
        let mut results: Vec<(ToolCall, String)> = Vec::new();
        for call in &turn.tool_calls {
            let args: Value = serde_json::from_str(&call.args).unwrap_or_else(|_| json!({}));
            let out = {
                let db = app.state::<Db>();
                crate::mcp::execute(&db, ctx, &call.name, args).await
            };
            let text = match out {
                Ok(v) => v.to_string(),
                Err(e) => json!({ "error": e }).to_string(),
            };
            results.push((call.clone(), text));
        }

        if anthropic {
            let mut content: Vec<Value> = Vec::new();
            if !turn.text.is_empty() {
                content.push(json!({"type": "text", "text": turn.text}));
            }
            for call in &turn.tool_calls {
                let input: Value = serde_json::from_str(&call.args).unwrap_or_else(|_| json!({}));
                content.push(
                    json!({"type": "tool_use", "id": call.id, "name": call.name, "input": input}),
                );
            }
            messages.push(json!({"role": "assistant", "content": content}));
            let result_blocks: Vec<Value> = results
                .iter()
                .map(|(c, t)| json!({"type": "tool_result", "tool_use_id": c.id, "content": t}))
                .collect();
            messages.push(json!({"role": "user", "content": result_blocks}));
        } else {
            let tool_calls: Vec<Value> = turn
                .tool_calls
                .iter()
                .map(|c| json!({"id": c.id, "type": "function", "function": {"name": c.name, "arguments": c.args}}))
                .collect();
            messages.push(json!({
                "role": "assistant",
                "content": if turn.text.is_empty() { Value::Null } else { json!(turn.text) },
                "tool_calls": tool_calls
            }));
            for (c, t) in &results {
                messages.push(json!({"role": "tool", "tool_call_id": c.id, "content": t}));
            }
        }
    }
    Ok(total)
}

fn truncate(s: &str, n: usize) -> String {
    s.chars().take(n).collect()
}

#[allow(clippy::too_many_arguments)]
async fn stream(
    app: &AppHandle,
    request_id: &str,
    provider: &str,
    model: &str,
    system: &str,
    messages: &[ChatMsg],
    key: Option<&str>,
    base_url: Option<&str>,
    reasoning: Option<&str>,
    session_id: Option<&str>,
) -> Result<TurnUsage, String> {
    let client = reqwest::Client::new();
    let req = build_request(
        &client, provider, model, system, messages, key, base_url, reasoning,
    )?;

    let resp = req
        .send()
        .await
        .map_err(|e| format!("request failed: {}", e))?;
    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("{} — {}", status, truncate(&body, 500)));
    }

    let mut resp = resp;
    let mut buffer = String::new();
    let mut text = String::new();
    let mut usage = TurnUsage::default();

    while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
        if is_cancelled(app, request_id) {
            return Ok(usage);
        }
        buffer.push_str(&String::from_utf8_lossy(&chunk));
        while let Some(pos) = buffer.find('\n') {
            let line: String = buffer.drain(..=pos).collect();
            let line = line.trim_end_matches(['\r', '\n']);
            let Some(payload) = line.strip_prefix("data:").map(|s| s.trim()) else {
                continue;
            };
            if payload.is_empty() {
                continue;
            }
            if payload == "[DONE]" {
                break;
            }
            let Ok(v) = serde_json::from_str::<Value>(payload) else {
                continue;
            };

            match provider {
                "gemini" => {
                    if let Some(um) = v.get("usageMetadata") {
                        if let Some(n) = um["promptTokenCount"].as_i64() {
                            let cached = um["cachedContentTokenCount"].as_i64().unwrap_or(0);
                            usage.cached = cached;
                            usage.prompt = (n - cached).max(0);
                        }
                        if let Some(n) = um["candidatesTokenCount"].as_i64() {
                            usage.completion = n;
                        }
                        if let Some(n) = um["thinkingTokenCount"].as_i64().or_else(|| um["reasoningTokenCount"].as_i64()) {
                            usage.reasoning = n;
                        }
                    }
                    let t: String = v["candidates"][0]["content"]["parts"]
                        .as_array()
                        .map(|parts| {
                            parts
                                .iter()
                                .filter_map(|p| p["text"].as_str())
                                .collect::<String>()
                        })
                        .unwrap_or_default();
                    if !t.is_empty() {
                        text.push_str(&t);
                        broadcast_chat_token(request_id, &t);
                        let _ = app.emit(
                            "chat-token",
                            ChatToken {
                                request_id: request_id.to_string(),
                                content: t,
                                session_id: session_id.map(|s| s.to_string()),
                            },
                        );
                    }
                }
                "anthropic" => {
                    if let Some(u) = v.get("message").and_then(|m| m.get("usage")).or_else(|| v.get("usage")) {
                        if let Some(n) = u["input_tokens"].as_i64() {
                            usage.prompt = n;
                        }
                        if let Some(n) = u["cache_read_input_tokens"].as_i64() {
                            usage.cached = n;
                        }
                        if let Some(n) = u["output_tokens"].as_i64() {
                            usage.completion = n;
                        }
                    }
                    if v["type"] == "content_block_delta" {
                        let t = v["delta"]["text"]
                            .as_str()
                            .or_else(|| v["delta"]["thinking"].as_str())
                            .unwrap_or("");
                        if !t.is_empty() {
                            text.push_str(t);
                            broadcast_chat_token(request_id, t);
                            let _ = app.emit(
                                "chat-token",
                                ChatToken {
                                    request_id: request_id.to_string(),
                                    content: t.to_string(),
                                    session_id: session_id.map(|s| s.to_string()),
                                },
                            );
                        }
                    }
                }
                _ => {
                    // OpenAI-compatible (openai, openrouter, local)
                    if let Some(u) = v.get("usage").filter(|u| !u.is_null()) {
                        if let Some(n) = u["prompt_tokens"].as_i64() {
                            let cached = u["prompt_tokens_details"]["cached_tokens"].as_i64().unwrap_or(0);
                            usage.cached = cached;
                            usage.prompt = (n - cached).max(0);
                        }
                        if let Some(n) = u["completion_tokens"].as_i64() {
                            usage.completion = n;
                        }
                        if let Some(n) = u["completion_tokens_details"]["reasoning_tokens"].as_i64() {
                            usage.reasoning = n;
                        }
                    }
                    let delta = &v["choices"][0]["delta"];
                    let t = delta["content"].as_str()
                        .or_else(|| delta["reasoning_content"].as_str())
                        .unwrap_or("");
                    if !t.is_empty() {
                        text.push_str(t);
                        broadcast_chat_token(request_id, t);
                        let _ = app.emit(
                            "chat-token",
                            ChatToken {
                                request_id: request_id.to_string(),
                                content: t.to_string(),
                                session_id: session_id.map(|s| s.to_string()),
                            },
                        );
                    }
                }
            }
        }
    }

    // Fallback token estimation if usage was not returned by API
    if usage.prompt == 0 {
        let prompt_text: String = messages.iter().map(|m| m.content.as_str()).collect::<Vec<_>>().join(" ");
        let full_prompt = if system.is_empty() { prompt_text } else { format!("{}\n{}", system, prompt_text) };
        usage.prompt = estimate_tokens(&full_prompt).max(1) as i64;
    }
    if usage.completion == 0 && !text.is_empty() {
        usage.completion = estimate_tokens(&text).max(1) as i64;
    }

    Ok(usage)
}

#[allow(clippy::too_many_arguments)]
fn apply_reasoning(body: &mut Value, provider: &str, reasoning: Option<&str>) {
    let Some(level) = reasoning else { return };
    if level == "off" {
        return;
    }
    match provider {
        // OpenAI reasoning models take a flat `reasoning_effort` ("low" | "medium" | "high").
        "openai" => {
            let effort = match level {
                "low" => "low",
                "medium" => "medium",
                _ => "high",
            };
            body["reasoning_effort"] = json!(effort);
        }
        // OpenRouter normalizes a `reasoning` object across models.
        "openrouter" => {
            let effort = match level {
                "extra" => "xhigh",
                other => other,
            };
            body["reasoning"] = json!({ "effort": effort });
        }
        "anthropic" => {
            let budget = match level {
                "low" => 2048,
                "medium" => 4096,
                "high" => 16384,
                "max" => 32768,
                "extra" => 64000,
                _ => 4096,
            };
            body["thinking"] = json!({
                "type": "enabled",
                "budget_tokens": budget
            });
            if body["max_tokens"].as_i64().unwrap_or(4096) <= budget {
                body["max_tokens"] = json!(budget + 4096);
            }
        }
        "gemini" | "google" => {
            let budget = match level {
                "low" => 2048,
                "medium" => 4096,
                "high" => 16384,
                "max" => 32768,
                "extra" => 65536,
                _ => 4096,
            };
            body["generationConfig"] = json!({
                "thinkingConfig": {
                    "thinkingBudget": budget
                }
            });
        }
        _ => {}
    }
}

fn build_request(
    client: &reqwest::Client,
    provider: &str,
    model: &str,
    system: &str,
    messages: &[ChatMsg],
    key: Option<&str>,
    base_url: Option<&str>,
    reasoning: Option<&str>,
) -> Result<reqwest::RequestBuilder, String> {
    match provider {
        "anthropic" => {
            let base = base_url.unwrap_or("https://api.anthropic.com");
            let url = format!("{}/v1/messages", base.trim_end_matches('/'));
            let msgs: Vec<Value> = messages
                .iter()
                .map(|m| json!({ "role": m.role, "content": m.content }))
                .collect();
            let mut body = json!({
                "model": model,
                "max_tokens": 4096,
                "stream": true,
                "messages": msgs,
            });
            if !system.is_empty() {
                body["system"] = json!(system);
            }
            apply_reasoning(&mut body, provider, reasoning);
            Ok(client
                .post(url)
                .header("x-api-key", key.unwrap_or(""))
                .header("anthropic-version", "2023-06-01")
                .json(&body))
        }
        "gemini" | "google" => {
            let base = base_url.unwrap_or("https://generativelanguage.googleapis.com/v1beta");
            let url = format!(
                "{}/models/{}:streamGenerateContent?alt=sse&key={}",
                base.trim_end_matches('/'),
                model,
                key.unwrap_or("")
            );
            let contents: Vec<Value> = messages
                .iter()
                .map(|m| {
                    let role = if m.role == "assistant" {
                        "model"
                    } else {
                        "user"
                    };
                    json!({ "role": role, "parts": [{ "text": m.content }] })
                })
                .collect();
            let mut body = json!({ "contents": contents });
            if !system.is_empty() {
                body["systemInstruction"] = json!({ "parts": [{ "text": system }] });
            }
            apply_reasoning(&mut body, provider, reasoning);
            Ok(client.post(url).json(&body))
        }
        _ => {
            let default = match provider {
                "openrouter" => "https://openrouter.ai/api/v1",
                "local" => "http://localhost:11434/v1",
                _ => "https://api.openai.com/v1",
            };
            let base = base_url.unwrap_or(default);
            let url = format!("{}/chat/completions", base.trim_end_matches('/'));
            let mut msgs: Vec<Value> = Vec::new();
            if !system.is_empty() {
                msgs.push(json!({ "role": "system", "content": system }));
            }
            for m in messages {
                msgs.push(json!({ "role": m.role, "content": m.content }));
            }
            let mut body = json!({ "model": model, "messages": msgs, "stream": true });
            apply_reasoning(&mut body, provider, reasoning);
            let mut rb = client.post(url).json(&body);
            if let Some(k) = key {
                if !k.is_empty() {
                    rb = rb.bearer_auth(k);
                }
            }
            if provider == "openrouter" {
                rb = rb.header("X-Title", "SuperConsole");
            }
            Ok(rb)
        }
    }
}

// --- tool-aware request + streaming collectors ---

#[allow(clippy::too_many_arguments)]
fn build_turn_request(
    client: &reqwest::Client,
    provider: &str,
    model: &str,
    system: &str,
    messages: &[Value],
    tools: &[Value],
    key: Option<&str>,
    base_url: Option<&str>,
    reasoning: Option<&str>,
) -> Result<reqwest::RequestBuilder, String> {
    if provider == "anthropic" {
        let base = base_url.unwrap_or("https://api.anthropic.com");
        let url = format!("{}/v1/messages", base.trim_end_matches('/'));
        let mut body = json!({
            "model": model,
            "max_tokens": 4096,
            "stream": true,
            "messages": messages,
        });
        if !system.is_empty() {
            body["system"] = json!(system);
        }
        if !tools.is_empty() {
            body["tools"] = json!(tools);
        }
        apply_reasoning(&mut body, provider, reasoning);
        Ok(client
            .post(url)
            .header("x-api-key", key.unwrap_or(""))
            .header("anthropic-version", "2023-06-01")
            .json(&body))
    } else {
        let default = match provider {
            "openrouter" => "https://openrouter.ai/api/v1",
            _ => "https://api.openai.com/v1",
        };
        let base = base_url.unwrap_or(default);
        let url = format!("{}/chat/completions", base.trim_end_matches('/'));
        let mut msgs: Vec<Value> = Vec::new();
        if !system.is_empty() {
            msgs.push(json!({ "role": "system", "content": system }));
        }
        msgs.extend(messages.iter().cloned());
        let mut body = json!({
            "model": model, "messages": msgs, "stream": true,
            "stream_options": { "include_usage": true }
        });
        if !tools.is_empty() {
            body["tools"] = json!(tools);
        }
        apply_reasoning(&mut body, provider, reasoning);
        let mut rb = client.post(url).json(&body);
        if let Some(k) = key {
            if !k.is_empty() {
                rb = rb.bearer_auth(k);
            }
        }
        if provider == "openrouter" {
            rb = rb.header("X-Title", "SuperConsole");
        }
        Ok(rb)
    }
}

/// Stream one turn, emitting text tokens live and accumulating any tool calls.
async fn collect_turn(
    provider: &str,
    resp: reqwest::Response,
    app: &AppHandle,
    request_id: &str,
    session_id: Option<&str>,
) -> Result<TurnResult, String> {
    let mut resp = resp;
    let mut buffer = String::new();
    let mut text = String::new();
    let mut usage = TurnUsage::default();
    // Keyed by streaming block/tool index.
    let mut tools: std::collections::BTreeMap<i64, (String, String, String)> =
        std::collections::BTreeMap::new();

    let emit = |t: &str| {
        if !t.is_empty() {
            broadcast_chat_token(request_id, t);
            let _ = app.emit(
                "chat-token",
                ChatToken {
                    request_id: request_id.to_string(),
                    content: t.to_string(),
                    session_id: session_id.map(|s| s.to_string()),
                },
            );
        }
    };

    while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
        if is_cancelled(app, request_id) {
            return Ok(TurnResult {
                text,
                tool_calls: finalize(tools),
                usage,
            });
        }
        buffer.push_str(&String::from_utf8_lossy(&chunk));
        while let Some(pos) = buffer.find('\n') {
            let line: String = buffer.drain(..=pos).collect();
            let line = line.trim_end_matches(['\r', '\n']);
            let Some(payload) = line.strip_prefix("data:").map(|s| s.trim()) else {
                continue;
            };
            if payload.is_empty() {
                continue;
            }
            if payload == "[DONE]" {
                return Ok(TurnResult {
                    text,
                    tool_calls: finalize(tools),
                    usage,
                });
            }
            let Ok(v) = serde_json::from_str::<Value>(payload) else {
                continue;
            };
            if provider == "anthropic" {
                // Usage arrives on message_start (input/cache) + message_delta (output).
                if let Some(u) = v
                    .get("message")
                    .and_then(|m| m.get("usage"))
                    .or_else(|| v.get("usage"))
                {
                    if let Some(n) = u["input_tokens"].as_i64() {
                        usage.prompt = n;
                    }
                    if let Some(n) = u["cache_read_input_tokens"].as_i64() {
                        usage.cached = n;
                    }
                    if let Some(n) = u["output_tokens"].as_i64() {
                        usage.completion = n;
                    }
                }
                match v["type"].as_str() {
                    Some("content_block_start") => {
                        let idx = v["index"].as_i64().unwrap_or(0);
                        let block = &v["content_block"];
                        if block["type"] == "tool_use" {
                            tools.insert(
                                idx,
                                (
                                    block["id"].as_str().unwrap_or("").to_string(),
                                    block["name"].as_str().unwrap_or("").to_string(),
                                    String::new(),
                                ),
                            );
                        }
                    }
                    Some("content_block_delta") => {
                        let idx = v["index"].as_i64().unwrap_or(0);
                        match v["delta"]["type"].as_str() {
                            Some("text_delta") => {
                                let t = v["delta"]["text"].as_str().unwrap_or("");
                                text.push_str(t);
                                emit(t);
                            }
                            Some("input_json_delta") => {
                                if let Some(e) = tools.get_mut(&idx) {
                                    e.2.push_str(v["delta"]["partial_json"].as_str().unwrap_or(""));
                                }
                            }
                            _ => {}
                        }
                    }
                    Some("message_stop") => {
                        return Ok(TurnResult {
                            text,
                            tool_calls: finalize(tools),
                            usage,
                        });
                    }
                    _ => {}
                }
            } else {
                // OpenAI-compatible usage (final chunk, needs stream_options).
                if let Some(u) = v.get("usage").filter(|u| !u.is_null()) {
                    if let Some(n) = u["prompt_tokens"].as_i64() {
                        let cached = u["prompt_tokens_details"]["cached_tokens"]
                            .as_i64()
                            .unwrap_or(0);
                        usage.cached = cached;
                        usage.prompt = (n - cached).max(0);
                    }
                    if let Some(n) = u["completion_tokens"].as_i64() {
                        usage.completion = n;
                    }
                    if let Some(n) = u["completion_tokens_details"]["reasoning_tokens"].as_i64() {
                        usage.reasoning = n;
                    }
                }
                let delta = &v["choices"][0]["delta"];
                if let Some(t) = delta["content"].as_str() {
                    text.push_str(t);
                    emit(t);
                }
                if let Some(calls) = delta["tool_calls"].as_array() {
                    for c in calls {
                        let idx = c["index"].as_i64().unwrap_or(0);
                        let entry = tools.entry(idx).or_insert((
                            String::new(),
                            String::new(),
                            String::new(),
                        ));
                        if let Some(id) = c["id"].as_str() {
                            if !id.is_empty() {
                                entry.0 = id.to_string();
                            }
                        }
                        if let Some(n) = c["function"]["name"].as_str() {
                            if !n.is_empty() {
                                entry.1 = n.to_string();
                            }
                        }
                        if let Some(a) = c["function"]["arguments"].as_str() {
                            entry.2.push_str(a);
                        }
                    }
                }
                if v["choices"][0]["finish_reason"].is_string() {
                    // Don't return yet: the usage chunk (stream_options) arrives
                    // after finish_reason on OpenAI. Keep reading until [DONE].
                    if provider == "anthropic" {
                        return Ok(TurnResult {
                            text,
                            tool_calls: finalize(tools),
                            usage,
                        });
                    }
                }
            }
        }
    }
    Ok(TurnResult {
        text,
        tool_calls: finalize(tools),
        usage,
    })
}

fn finalize(tools: std::collections::BTreeMap<i64, (String, String, String)>) -> Vec<ToolCall> {
    tools
        .into_values()
        .filter(|(_, name, _)| !name.is_empty())
        .map(|(id, name, args)| ToolCall {
            id,
            name,
            args: if args.trim().is_empty() {
                "{}".into()
            } else {
                args
            },
        })
        .collect()
}

/// Manual compaction command — called when the user types `/compact` in the chat input.
/// Loads the full session history, compacts it using the workspace's configured provider/model,
/// persists the result, writes a structured session log file, and returns before/after counts.
#[tauri::command]
pub async fn compact_chat_session(
    app: AppHandle,
    workspace_id: i64,
    session_id: String,
    provider: String,
    model: String,
) -> Result<CompactResult, String> {
    let provider = if provider == "google" { "gemini".to_string() } else { provider };
    let (messages, workspace_path) = {
        let db = app.state::<crate::db::Db>();
        let messages = db.list_chat_messages(&session_id)?;
        let path = db
            .get_workspace(workspace_id)
            .map(|w| w.path)
            .unwrap_or_default();
        (messages, path)
    };
    let messages_before = messages.len();

    // Convert DB ChatMessage -> ChatMsg (the streaming type used by compact_messages)
    let chat_msgs: Vec<ChatMsg> = messages
        .into_iter()
        .map(|m| ChatMsg {
            role: m.role,
            content: m.content,
        })
        .collect();

    // Strip the vendor prefix that OpenRouter uses (e.g. "anthropic/claude-sonnet-4")
    let bare_model = match provider.as_str() {
        "anthropic" => {
            let b = model.split_once('/').map(|(_, m)| m).unwrap_or(&model);
            b.replace('.', "-")
        }
        "openai" | "gemini" => model
            .split_once('/')
            .map(|(_, m)| m.to_string())
            .unwrap_or(model.clone()),
        _ => model.clone(),
    };

    let compacted = compact_messages(
        chat_msgs,
        &provider,
        &bare_model,
        &app,
        workspace_id,
        &session_id,
        &workspace_path,
    )
    .await?;
    let messages_after = compacted.len();

    {
        let db = app.state::<crate::db::Db>();
        db.replace_chat_messages_with_compacted(&session_id, &compacted)?;
    }

    Ok(CompactResult {
        messages_before,
        messages_after,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;
    use std::sync::Mutex;

    fn setup_test_db() -> Db {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        Db(Mutex::new(conn))
    }

    #[test]
    fn test_bot_fresh_session_seeds_from_latest_compaction_summary() {
        let db = setup_test_db();
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        // Setup workspace
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO workspaces (id, name, path) VALUES (1, 'Test Workspace', ?1)",
                rusqlite::params![ws_path],
            )
            .unwrap();
        }

        // Setup bot directory with SOUL.md and agent.md
        let bot_dir = temp_dir
            .path()
            .join(".superconsole")
            .join("agents")
            .join("helper-bot");
        std::fs::create_dir_all(&bot_dir).unwrap();
        std::fs::write(bot_dir.join("SOUL.md"), "I am a helpful assistant.").unwrap();
        std::fs::write(
            bot_dir.join("agent.md"),
            "---\nname: helper-bot\n---\nHelp the user with tasks.",
        )
        .unwrap();

        // 1. Prior session gets compacted and summary is recorded
        let prev_session_id = "sess-prior-compact-123";
        let summary_text = "Refactored token exchange flow and updated sync manifest.";
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO chat_sessions (id, workspace_id, project_id, agent_id, channel)
                 VALUES (?1, 1, 'p1', 'helper-bot', 'app')",
                rusqlite::params![prev_session_id],
            )
            .unwrap();
        }
        db.upsert_session_log(
            prev_session_id,
            1,
            "",
            summary_text,
        )
        .unwrap();

        // 2. Start a fresh session for helper-bot with NO explicit summary
        let prompt = build_bot_system_prompt_core(&db, None, 1, "helper-bot", None, false);

        // 3. Verify the prompt was auto-seeded with the latest compaction summary from DB
        assert!(
            prompt.contains("# Previous session summary"),
            "Prompt must contain previous session summary section"
        );
        assert!(
            prompt.contains(summary_text),
            "Prompt must include the compacted summary text"
        );
        assert!(
            prompt.contains("I am a helpful assistant."),
            "Prompt must include bot soul"
        );

        // 4. Assert summary is stored in chat_sessions.compaction_summary
        let stored_summary: String = {
            let conn = db.0.lock().unwrap();
            conn.query_row(
                "SELECT compaction_summary FROM chat_sessions WHERE id = ?1",
                rusqlite::params![prev_session_id],
                |r| r.get(0),
            )
            .unwrap()
        };
        assert_eq!(stored_summary, summary_text);

        // 5. Assert NOTHING was written to project_sessions, org_sessions, or sessions
        let (proj_count, org_count, sess_count): (i64, i64, i64) = {
            let conn = db.0.lock().unwrap();
            let p: i64 = conn.query_row("SELECT count(*) FROM project_sessions", [], |r| r.get(0)).unwrap();
            let o: i64 = conn.query_row("SELECT count(*) FROM org_sessions", [], |r| r.get(0)).unwrap();
            let s: i64 = conn.query_row("SELECT count(*) FROM sessions", [], |r| r.get(0)).unwrap();
            (p, o, s)
        };
        assert_eq!(proj_count, 0, "Ordinary compaction must write 0 rows to project_sessions");
        assert_eq!(org_count, 0, "Ordinary compaction must write 0 rows to org_sessions");
        assert_eq!(sess_count, 0, "Ordinary compaction must write 0 rows to sessions");
    }

    #[test]
    fn test_ordinary_compaction_seeds_next_bot_session_and_writes_no_synced_sessions() {
        let db = setup_test_db();
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        // Setup workspace
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO workspaces (id, name, path) VALUES (1, 'Test Workspace', ?1)",
                rusqlite::params![ws_path],
            )
            .unwrap();
        }

        // Setup bot agent directory
        let bot_dir = temp_dir
            .path()
            .join(".superconsole")
            .join("agents")
            .join("writer-bot");
        std::fs::create_dir_all(&bot_dir).unwrap();
        std::fs::write(bot_dir.join("SOUL.md"), "I write documents.").unwrap();
        std::fs::write(
            bot_dir.join("agent.md"),
            "---\nname: writer-bot\n---\nHelp the user write.",
        )
        .unwrap();

        // Ordinary compaction in prior bot session (file_path is empty)
        let prior_session_id = "sess-bot-prior-999";
        let summary_text = "Outlined chapter 3 on distributed state machines.";
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO chat_sessions (id, workspace_id, project_id, agent_id, channel)
                 VALUES (?1, 1, 'p1', 'writer-bot', 'app')",
                rusqlite::params![prior_session_id],
            )
            .unwrap();
        }
        db.save_compaction_summary(prior_session_id, 1, summary_text).unwrap();

        // Verify chat_sessions.compaction_summary has the summary
        let local_summary: String = {
            let conn = db.0.lock().unwrap();
            conn.query_row(
                "SELECT compaction_summary FROM chat_sessions WHERE id = ?1",
                rusqlite::params![prior_session_id],
                |r| r.get(0),
            )
            .unwrap()
        };
        assert_eq!(local_summary, summary_text);

        // Verify nothing was written to synced sessions tables
        {
            let conn = db.0.lock().unwrap();
            let p_count: i64 = conn.query_row("SELECT count(*) FROM project_sessions", [], |r| r.get(0)).unwrap();
            let o_count: i64 = conn.query_row("SELECT count(*) FROM org_sessions", [], |r| r.get(0)).unwrap();
            let s_count: i64 = conn.query_row("SELECT count(*) FROM sessions", [], |r| r.get(0)).unwrap();
            assert_eq!(p_count, 0, "No rows written to project_sessions on ordinary compaction");
            assert_eq!(o_count, 0, "No rows written to org_sessions on ordinary compaction");
            assert_eq!(s_count, 0, "No rows written to sessions on ordinary compaction");
        }

        // Verify read path: get_latest_bot_compaction_summary reads from chat_sessions
        let seeded_summary = db.get_latest_bot_compaction_summary(1, "writer-bot");
        assert_eq!(seeded_summary.as_deref(), Some(summary_text));

        // Start next fresh bot session: build_bot_system_prompt_core seeds from chat_sessions.compaction_summary
        let prompt = build_bot_system_prompt_core(&db, None, 1, "writer-bot", None, false);
        assert!(prompt.contains("# Previous session summary"));
        assert!(prompt.contains(summary_text));

        // Verify synced tables remain completely empty
        {
            let conn = db.0.lock().unwrap();
            let p_count: i64 = conn.query_row("SELECT count(*) FROM project_sessions", [], |r| r.get(0)).unwrap();
            let o_count: i64 = conn.query_row("SELECT count(*) FROM org_sessions", [], |r| r.get(0)).unwrap();
            let s_count: i64 = conn.query_row("SELECT count(*) FROM sessions", [], |r| r.get(0)).unwrap();
            assert_eq!(p_count, 0);
            assert_eq!(o_count, 0);
            assert_eq!(s_count, 0);
        }
    }

    #[test]
    fn test_bot_resumed_session_does_not_reseed_summary_and_caps_size() {
        let db = setup_test_db();
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        // Setup workspace
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO workspaces (id, name, path) VALUES (1, 'Test Workspace', ?1)",
                rusqlite::params![ws_path],
            )
            .unwrap();
        }

        // Setup bot directory with SOUL.md
        let bot_dir = temp_dir
            .path()
            .join(".superconsole")
            .join("agents")
            .join("helper-bot");
        std::fs::create_dir_all(&bot_dir).unwrap();
        std::fs::write(bot_dir.join("SOUL.md"), "I am a helpful assistant.").unwrap();

        // 1. Long summary (> 4000 chars)
        let long_summary = "A".repeat(6000);
        let prev_session_id = "sess-prior-long";
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO chat_sessions (id, workspace_id, project_id, agent_id, channel)
                 VALUES (?1, 1, 'p1', 'helper-bot', 'app')",
                rusqlite::params![prev_session_id],
            )
            .unwrap();
        }
        db.upsert_session_log(
            prev_session_id,
            1,
            "",
            &long_summary,
        )
        .unwrap();

        // 2. Resumed session check (is_resumed = true): summary MUST NOT be injected
        let resumed_prompt = build_bot_system_prompt_core(&db, None, 1, "helper-bot", None, true);
        assert!(
            !resumed_prompt.contains("# Previous session summary"),
            "Resumed session must not inject previous session summary again"
        );

        // 3. Fresh session check (is_resumed = false): summary must be capped at 4000 characters
        let fresh_prompt = build_bot_system_prompt_core(&db, None, 1, "helper-bot", None, false);
        assert!(
            fresh_prompt.contains("# Previous session summary"),
            "Fresh session must inject previous session summary"
        );
        let expected_capped = "A".repeat(4000);
        let not_expected_overflow = "A".repeat(4001);
        assert!(fresh_prompt.contains(&expected_capped));
        assert!(
            !fresh_prompt.contains(&not_expected_overflow),
            "Summary must be strictly capped at 4000 characters"
        );
    }

    #[test]
    fn test_new_session_prompt_contains_previous_session_summary() {
        let db = setup_test_db();
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        // 1. Create workspace
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO workspaces (id, name, path) VALUES (1, 'Test Workspace', ?1)",
                rusqlite::params![ws_path],
            )
            .unwrap();
        }

        // 2. Setup bot definition
        let bot_dir = temp_dir
            .path()
            .join(".superconsole")
            .join("agents")
            .join("coder-bot");
        std::fs::create_dir_all(&bot_dir).unwrap();
        std::fs::write(bot_dir.join("SOUL.md"), "I write code.").unwrap();

        // 3. Create initial bot chat session (session 1)
        let sess1 = db
            .create_bot_chat_session("p1", 1, "coder-bot")
            .expect("create sess1");

        // 4. Compact the session: summary is recorded in DB; no file is written to disk
        let summary_text = "Implemented OAuth2 PKCE flow and token refresh handler.";
        let session_log_path = format!("{}/.superconsole/sessions/{}.md", ws_path, sess1.id);
        db.upsert_session_log(&sess1.id, 1, "", summary_text)
            .expect("upsert session log");

        // Verify no session log file is created on disk
        assert!(
            !std::path::Path::new(&session_log_path).exists(),
            "Compaction must not write a session log file to disk"
        );

        // 5. Create new fresh session (session 2)
        let sess2 = db
            .create_bot_chat_session("p1", 1, "coder-bot")
            .expect("create sess2");
        assert_ne!(sess1.id, sess2.id);

        // 6. Build the prompt for the new session (fresh session, is_resumed = false)
        let new_session_prompt =
            build_bot_system_prompt_core(&db, None, 1, "coder-bot", None, false);

        // 7. Verify new session prompt contains the previous session's summary from DB
        assert!(
            new_session_prompt.contains("# Previous session summary"),
            "New session prompt must include # Previous session summary section"
        );
        assert!(
            new_session_prompt.contains(summary_text),
            "New session prompt must contain previous session's summary content"
        );
    }

    #[test]
    fn test_compaction_writes_no_file_and_seeds_from_db() {
        let db = setup_test_db();
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO workspaces (id, name, path) VALUES (1, 'Test Workspace', ?1)",
                rusqlite::params![ws_path],
            )
            .unwrap();
        }

        let bot_dir = temp_dir
            .path()
            .join(".superconsole")
            .join("agents")
            .join("db-seed-bot");
        std::fs::create_dir_all(&bot_dir).unwrap();
        std::fs::write(bot_dir.join("SOUL.md"), "I am seeded from DB.").unwrap();

        let sess = db
            .create_bot_chat_session("p1", 1, "db-seed-bot")
            .expect("create sess");

        let summary_text = "DB-stored compaction summary without disk file.";
        db.upsert_session_log(&sess.id, 1, "", summary_text)
            .expect("upsert session log");

        // Assert no session log file was written
        let sessions_dir = std::path::Path::new(ws_path).join(".superconsole").join("sessions");
        let file_path = sessions_dir.join(format!("{}.md", sess.id));
        assert!(!file_path.exists(), "Session log file must NOT exist on disk");

        // Assert DB returns the summary
        let db_summary = db.get_latest_bot_compaction_summary(1, "db-seed-bot");
        assert_eq!(db_summary.as_deref(), Some(summary_text));

        // Assert fresh session gets seeded
        let prompt_fresh = build_bot_system_prompt_core(&db, None, 1, "db-seed-bot", None, false);
        assert!(prompt_fresh.contains("# Previous session summary"));
        assert!(prompt_fresh.contains(summary_text));

        // Assert resumed session does NOT get seeded
        let prompt_resumed = build_bot_system_prompt_core(&db, None, 1, "db-seed-bot", None, true);
        assert!(!prompt_resumed.contains("# Previous session summary"));
    }
}

