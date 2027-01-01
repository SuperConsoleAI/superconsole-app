use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Workspace {
    pub id: i64,
    pub name: String,
    pub path: String,
    pub cli: String,
    pub organization_id: i64,
    pub org_id: Option<String>,
    pub created_at: String,
    pub project_id: Option<String>,
    pub default_run_mode: String,
    pub default_cli: String,
    pub default_provider: String,
    pub default_model: String,
    pub script_setup: String,
    pub script_run: String,
    pub script_teardown: String,
    pub script_auto_run: bool,
    pub repo_url: String,
    pub description: String,
    pub env_files: String,
    #[serde(default = "default_true")]
    pub is_active: bool,
    #[serde(default)]
    pub is_archived: bool,
    #[serde(default)]
    pub is_public: bool,
    #[serde(default = "default_true")]
    pub show_usage: bool,
    #[serde(default)]
    pub show_team: bool,
    #[serde(default)]
    pub tagline: Option<String>,
    #[serde(default)]
    pub details: Option<String>,
    #[serde(default)]
    pub logo_url: Option<String>,
    #[serde(default)]
    pub image_url: Option<String>,
    #[serde(default = "default_json_arr")]
    pub slider: String,
    #[serde(default = "default_linked")]
    pub root_kind: String,
    #[serde(default)]
    pub local_path_hint: Option<String>,
    #[serde(default)]
    pub trusted: bool,
    #[serde(default)]
    pub trusted_hashes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorktreeRecord {
    pub id: i64,
    pub workspace_id: i64,
    pub project_id: Option<String>,
    pub org_id: Option<String>,
    pub branch: String,
    pub base_branch: String,
    pub path: String,
    pub is_locked: bool,
    pub lock_reason: Option<String>,
    pub is_active: bool,
    pub is_archived: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Organization {
    pub id: i64,
    pub org_id: Option<String>,
    pub name: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Job {
    pub id: i64,
    pub workspace_id: i64,
    pub name: String,
    pub command: String,
    pub schedule: String,
    pub enabled: bool,
    pub last_run: Option<String>,
    pub next_run: Option<String>,
    #[serde(default = "default_run_mode")]
    pub run_mode: String,
    #[serde(default = "default_json_obj")]
    pub run_config: String,
    #[serde(default = "default_trigger_type")]
    pub trigger_type: String,
    #[serde(default = "default_json_obj")]
    pub trigger_config: String,
    #[serde(default = "default_json_arr")]
    pub allowed_connectors: String,
    #[serde(default)]
    pub last_run_cost_usd: f64,
    #[serde(default)]
    pub last_run_tokens: i64,
    pub last_run_session_id: Option<String>,
    pub agent_id: Option<String>,
    pub user_id: Option<String>,
    // ── Loop system (Phase 25) ──
    /// JSON-encoded exit condition or NULL (run-once, existing behavior).
    pub exit_condition: Option<String>,
    /// Hard cap on retry attempts. 1 = run-once (default, no retries).
    #[serde(default = "default_max_attempts")]
    pub max_attempts: i64,
    /// Current retry count; reset to 0 after completion or max_attempts reached.
    #[serde(default)]
    pub current_attempt: i64,
    /// Owner device ID (Item 4: job ownership)
    pub device_id: Option<String>,
    pub worktree_id: Option<String>,
    #[serde(default)]
    pub effort: String,
}

fn default_run_mode() -> String {
    "cli".into()
}
fn default_trigger_type() -> String {
    "cron".into()
}
fn default_json_obj() -> String {
    "{}".into()
}
fn default_json_arr() -> String {
    "[]".into()
}
fn default_max_attempts() -> i64 {
    1
}
fn default_true() -> bool {
    true
}
fn default_linked() -> String {
    "linked".into()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Task {
    pub id: i64,
    pub workspace_id: i64,
    pub title: String,
    pub description: String,
    pub status: String,
    pub priority: String,
    pub assignee: String,
    pub labels: String,
    pub source: String,
    pub external_id: Option<String>,
    pub target_mode: String,
    pub target_branch: Option<String>,
    pub session_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub worktree_id: Option<String>,
    pub run_mode: String,
    pub default_cli: String,
    pub default_provider: String,
    pub default_model: String,
    pub effort: String,
    pub project_id: Option<String>,
    pub device_id: Option<String>,
    pub user_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionLog {
    pub id: i64,
    pub workspace_id: i64,
    pub cli: String,
    pub started_at: String,
    pub ended_at: Option<String>,
    pub label: Option<String>,
    pub session_id: String,
    pub tokens_prompt: i64,
    pub tokens_completion: i64,
    pub tokens_reasoning: i64,
    pub cost_usd: f64,
    pub model: String,
    pub provider: String,
    pub user_id: Option<String>,
    pub rate_prompt_per_1m: Option<f64>,
    pub rate_cached_per_1m: Option<f64>,
    pub rate_completion_per_1m: Option<f64>,
    pub rate_reasoning_per_1m: Option<f64>,
    pub device_id: Option<String>,
    pub worktree_id: Option<String>,
    pub agent_id: Option<String>,
    #[serde(default)]
    pub is_archived: bool,
    pub archived_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[allow(dead_code)]
pub struct Device {
    pub id: String,
    pub org_id: String,
    pub user_id: String,
    pub name: String,
    pub os: String,
    pub arch: String,
    pub ip_address: Option<String>,
    pub port: i64,
    pub is_online: bool,
    #[serde(default)]
    pub is_current_machine: bool,
    pub last_seen_at: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiTokenRecord {
    pub id: i64,
    pub name: String,
    pub token_masked: String,
    pub description: String,
    #[serde(default)]
    pub device_id: Option<String>,
    #[serde(default)]
    pub device_name: Option<String>,
    #[serde(default)]
    pub expires_at: Option<String>,
    #[serde(default)]
    pub revoked_at: Option<String>,
    pub created_at: String,
    pub last_used_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiTokenCreated {
    pub id: i64,
    pub name: String,
    pub token: String,
    pub description: String,
    #[serde(default)]
    pub device_id: Option<String>,
    #[serde(default)]
    pub device_name: Option<String>,
    #[serde(default)]
    pub expires_at: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionFeedItem {
    pub id: String,
    pub session_type: String,
    pub workspace_id: i64,
    pub workspace_name: String,
    pub cli: String,
    pub provider: String,
    pub model: String,
    pub last_message_preview: String,
    pub started_at: String,
    pub updated_at: String,
    pub tokens_total: i64,
    pub cost_usd: f64,
    pub job_id: Option<i64>,
    pub agent_id: Option<String>,
    pub user_id: Option<String>,
    pub resume_id: String,
    pub rate_prompt_per_1m: Option<f64>,
    pub rate_cached_per_1m: Option<f64>,
    pub rate_completion_per_1m: Option<f64>,
    pub rate_reasoning_per_1m: Option<f64>,
    pub tokens_prompt: i64,
    pub tokens_completion: i64,
    pub tokens_reasoning: i64,
}

/// Local metadata index for agents living in `.superconsole/agents/<name>/agent.md`.
/// One row per agent per workspace. `cloud_id` is the Turso cloud ULID, NULL until
/// the workspace is connected to WorkOS and a sync has run. `agent_id` is kept as a
/// legacy alias for `cloud_id` in the DB; new code uses `cloud_id`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentRow {
    pub id: String, // local ULID
    pub workspace_id: i64,
    pub name: String,
    pub description: String,
    pub schedule: String,
    pub default_run_mode: String,
    pub default_cli: String,
    pub default_provider: String,
    pub default_model: String,
    pub skills: String,     // comma-separated skill names
    pub connectors: String, // comma-separated connector service ids
    pub is_active: bool,
    pub cloud_id: Option<String>,  // Turso cloud ULID (was agent_id)
    pub last_run: Option<String>,
    pub next_run: Option<String>,
    pub agent_catalog_id: Option<String>,
    pub author: String,
    pub created_at: String,
    pub updated_at: String,
    // SuperBots fields
    pub is_bot: bool,
    pub display_name: Option<String>,
    pub label: Option<String>,
    pub paused: bool,
    pub approval_mode: String,
    pub memory_scope: String,
    pub budget_usd_weekly: Option<f64>,
    pub avatar_color: Option<String>,
    pub avatar_style: Option<String>,
    pub allowlist: Vec<String>,
    pub worktree_id: Option<String>,
    #[serde(default)]
    pub effort: String,
    pub project_id: Option<String>,
    pub device_id: Option<String>,
    pub user_id: Option<String>,
}

/// A pending or resolved bot approval gate (Phase 2).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BotApprovalRow {
    pub id: String,
    pub workspace_id: i64,
    pub agent_id: String,
    pub session_id: String,
    pub tool_name: String,
    pub tool_args: String,
    pub summary: String,
    /// "pending" | "approved" | "denied"
    pub status: String,
    pub decided_via: Option<String>,
    pub resolved_reason: Option<String>,
    pub resolved_at: Option<String>,
    pub device_id: String,
    pub project_id: Option<String>,
    pub user_id: Option<String>,
    pub created_at: String,
}

/// An exportable bot template (Phase 4).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BotTemplateRow {
    pub id: String,
    pub workspace_id: Option<i64>,
    pub org_id: Option<String>,
    pub name: String,
    pub display_name: Option<String>,
    pub description: String,
    pub soul_md: String,
    pub approval_mode: String,
    pub memory_scope: String,
    pub budget_usd_weekly: Option<f64>,
    pub avatar_color: Option<String>,
    pub avatar_style: Option<String>,
    pub tags: String,
    pub version: String,
    pub created_by: Option<String>,
    pub created_at: String,
}

/// One headless bot run record (Phase 4).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HeadlessRunRow {
    pub id: String,
    pub workspace_id: i64,
    pub agent_id: String,
    pub host_id: Option<String>,
    /// "manual" | "cron" | "delegate"
    pub trigger: String,
    pub session_id: Option<String>,
    /// "running" | "done" | "failed"
    pub status: String,
    pub started_at: String,
    pub finished_at: Option<String>,
    pub cost_usd: Option<f64>,
    pub tokens: Option<i64>,
    pub exit_reason: Option<String>,
}

pub type BackgroundRunRow = HeadlessRunRow;

/// A saved session log file at `.superconsole/sessions/YYYY-MM-DD-<slug>.md`.
/// The table is an index only — content lives on disk; Turso mirror holds
/// metadata (no file path, no full body).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionLogFile {
    pub id: String, // ULID
    pub workspace_id: i64,
    pub file_path: String, // relative: .superconsole/sessions/...
    #[serde(default)]
    pub file_name: String,
    pub agent_id: Option<String>,
    pub session_id: Option<String>,
    pub date: String,
    pub agent_name: String,
    pub model: String,
    pub cost_usd: f64,
    pub tokens: i64,
    pub summary: String,
    pub cloud_id: Option<String>, // Turso row id once synced
    pub user_id: Option<String>,
    pub created_at: String,
}

/// A row in the org-scope shared session logs.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[allow(dead_code)]
pub struct OrgSessionLogRow {
    pub id: String,
    pub org_id: String,
    #[serde(default)]
    pub file_name: String,
    pub project_id: Option<String>,
    pub session_id: Option<String>,
    pub date: String,
    pub agent_name: String,
    pub model: String,
    pub cost_usd: f64,
    pub tokens: i64,
    pub summary: String,
    pub user_id: Option<String>,
    pub created_at: String,
}

/// A row in the account/user-scope session logs.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[allow(dead_code)]
pub struct AccountSessionLogRow {
    pub id: String,
    pub user_id: String,
    pub file_path: String,
    #[serde(default)]
    pub file_name: String,
    pub agent_id: Option<String>,
    pub session_id: Option<String>,
    pub date: String,
    pub agent_name: String,
    pub model: String,
    pub cost_usd: f64,
    pub tokens: i64,
    pub summary: String,
    pub created_at: String,
}

/// A skill entry mirrored from the Turso `skill_catalog` (community library).
/// Local cache only — content (SKILL.md) is fetched on install from the GitHub URL.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogSkillEntry {
    pub id: String,
    pub name: String,
    pub description: String,
    pub category: String,
    pub tags: String, // comma-separated
    pub github_url: String,
    pub readme: String,
    pub author: String,
    pub stars: i64,
    pub synced_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InboxItem {
    pub id: i64,
    pub workspace_id: i64,
    pub job_id: Option<i64>,
    pub title: String,
    pub output: String,
    pub status: String,
    pub created_at: String,
    pub approval_id: Option<String>,
    pub project_id: Option<String>,
    pub worktree_id: Option<String>,
    pub device_id: Option<String>,
    pub user_id: Option<String>,
}

#[derive(Debug, Clone)]
pub struct CachedLlmKey {
    pub provider: String,
    pub credentials_encrypted: Option<String>,
    pub base_url: Option<String>,
    pub model: Option<String>,
    pub effort: Option<String>,
    pub extra_env: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct CliRunnerConfig {
    pub cli: String,
    pub user_id: Option<String>,
    pub label: Option<String>,
    pub model: Option<String>,
    pub effort: Option<String>,
    pub command: Option<String>,
    pub prompt_args: Option<String>,
    pub resume_args: Option<String>,
    pub fork_args: Option<String>,
    pub prompt_transport: Option<String>,
    pub hooks_enabled: Option<bool>,
    pub extra_env: Option<String>,
    pub custom_args: Option<String>,
    pub order_index: Option<i32>,
    pub is_enabled: Option<bool>,
    pub updated_by: Option<String>,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct UsageEvent {
    pub id: String,
    pub project_id: String,
    pub org_id: Option<String>,
    pub user_id: Option<String>,
    pub session_id: Option<String>,
    pub model: Option<String>,
    pub provider: Option<String>,
    pub cli: Option<String>,
    pub tokens_prompt: i64,
    pub tokens_prompt_cached: i64,
    pub tokens_completion: i64,
    pub tokens_reasoning: i64,
    pub cost_usd: f64,
    pub cache_hit_rate: f64,
    pub estimated: bool,
    pub started_at: Option<String>,
    pub ended_at: Option<String>,
    pub rate_prompt_per_1m: Option<f64>,
    pub rate_cached_per_1m: Option<f64>,
    pub rate_completion_per_1m: Option<f64>,
    pub rate_reasoning_per_1m: Option<f64>,
    pub agent_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub id: i64,
    pub session_id: String,
    pub project_id: String,
    pub role: String,
    pub content: String,
    pub provider: Option<String>,
    pub model: Option<String>,
    pub user_id: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ChatSession {
    pub id: String,
    pub workspace_id: Option<i64>,
    pub project_id: String,
    pub name: Option<String>,
    pub is_star: bool,
    pub created_at: String,
    pub updated_at: String,
    pub message_count: i64,
    pub last_at: Option<String>,
    pub preview: Option<String>,
    pub first_user: Option<String>,
    pub provider: Option<String>,
    pub model: Option<String>,
    pub user_id: Option<String>,
    pub tokens_prompt: i64,
    pub tokens_completion: i64,
    pub tokens_reasoning: i64,
    pub cost_usd: f64,
    pub rate_prompt_per_1m: Option<f64>,
    pub rate_cached_per_1m: Option<f64>,
    pub rate_completion_per_1m: Option<f64>,
    pub rate_reasoning_per_1m: Option<f64>,
    #[serde(default)]
    pub is_archived: bool,
    pub worktree_id: Option<String>,
    pub agent_id: Option<String>,
    pub channel: Option<String>,
    pub device_id: Option<String>,
    pub archived_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct BotUsageSessionItem {
    pub session_id: String,
    pub name: String,
    pub session_type: String,
    pub cost_usd: f64,
    pub tokens: i64,
    pub created_at: String,
    pub is_archived: bool,
    pub is_deleted: bool,
    pub estimated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct BotUsageSummary {
    pub cost_usd: f64,
    pub tokens_total: i64,
    pub tokens_prompt: i64,
    pub tokens_prompt_cached: i64,
    pub tokens_completion: i64,
    pub tokens_reasoning: i64,
    pub events_count: i64,
    pub estimated: bool,
}

#[derive(Debug, Clone)]
pub struct CachedConnector {
    pub service: String,
    pub status: Option<String>,
    pub credentials_encrypted: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct CachedMember {
    pub user_id: Option<String>,
    pub email: String,
    pub name: Option<String>,
    pub role: String,
    pub status: String,
}

/// A row in the local working index of on-disk skills, keyed by workspace.
#[derive(Debug, Clone)]
pub struct SkillIndexRow {
    pub name: String,
    pub description: String,
    pub tags: String,
    pub scope: String,
    pub active: bool,
    pub author: String,
}

/// A row mirrored from the Turso `project_skill_index` (metadata only).
#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct CachedSkill {
    pub skill_name: String,
    pub tags: String,
    pub scope: String,
    pub active: bool,
}

/// A reference mirrored from the Turso `org_skill_index`. Org skills are
/// references (by name) to machine-global library skills; content is not stored.
#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct CachedOrgSkill {
    pub skill_name: String,
    pub tags: String,
    pub skill_catalog_id: Option<String>,
    pub author: String,
}

/// A row in the local memory index (metadata only; content lives in the
/// `.superconsole/memory/*.md` files), keyed by workspace. Mirrors the table
/// columns; only `category`/`slug` are read during reconciliation.
#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct MemoryEntryRow {
    pub category: String,
    pub slug: String,
    pub title: String,
    pub summary: String,
    pub tags: String,
    pub file_path: String,
    pub updated_at: String,
}

/// A memory index row mirrored from the Turso `project_memory_index`
/// (metadata + one-line summary only; full content stays in workspace files).
#[derive(Debug, Clone)]
pub struct CachedMemory {
    pub category: String,
    pub slug: String,
    pub title: String,
    pub summary: String,
    pub tags: String,
}

/// An org-memory entry mirrored from the Turso `org_memory_index`. Org memory
/// is small shared facts with no workspace file, so full content is stored.
#[derive(Debug, Clone)]
pub struct CachedOrgMemory {
    pub slug: String,
    pub title: String,
    pub body: String,
    pub tags: String,
}

/// A row in the local wiki index (metadata only; content lives in the
/// `.superconsole/wiki/<slug>.md` files), keyed by workspace.
#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct WikiPageRow {
    pub slug: String,
    pub title: String,
    pub summary: String,
    pub tags: String,
    pub file_path: String,
    pub updated_at: String,
}

/// A wiki page mirrored from the Turso `wiki_index`. Wiki is structured and
/// predictable in size, so full content is synced (team sharing + restore).
#[derive(Debug, Clone)]
pub struct CachedWiki {
    pub slug: String,
    pub title: String,
    pub summary: String,
    pub tags: String,
    pub content: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct EnvVarRecord {
    pub id: i64,
    pub scope: String,
    pub scope_id: String,
    pub key: String,
    pub value: String,
    pub is_secret: bool,
    pub user_id: Option<String>,
    pub updated_by: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}


#[derive(serde::Deserialize, serde::Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct UserDbConfigRow {
    pub user_id: String,
    pub url: String,
    pub token_encrypted: String,
    pub off_platform: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(serde::Deserialize, serde::Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct UserDbSessionRow {
    pub id: String,
    pub workspace_id: Option<String>,
    pub project_id: String,
    pub session_id: String,
    pub cli: String,
    pub label: Option<String>,
    pub job_id: Option<String>,
    pub tokens_prompt: i64,
    pub tokens_completion: i64,
    pub tokens_reasoning: i64,
    pub cost_usd: f64,
    pub model: String,
    pub provider: String,
    pub last_output: String,
    pub agent_id: Option<String>,
    pub user_id: Option<String>,
    pub rate_prompt_per_1m: f64,
    pub rate_cached_per_1m: f64,
    pub rate_completion_per_1m: f64,
    pub rate_reasoning_per_1m: f64,
    pub device_id: Option<String>,
    pub started_at: String,
    pub ended_at: Option<String>,
}

#[derive(serde::Deserialize, serde::Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct UserDbChatSessionRow {
    pub id: String,
    pub workspace_id: Option<String>,
    pub project_id: String,
    pub name: Option<String>,
    pub is_star: i64,
    pub tokens_prompt: i64,
    pub tokens_completion: i64,
    pub tokens_reasoning: i64,
    pub cost_usd: f64,
    pub model: String,
    pub provider: String,
    pub agent_id: Option<String>,
    pub user_id: Option<String>,
    pub rate_prompt_per_1m: f64,
    pub rate_cached_per_1m: f64,
    pub rate_completion_per_1m: f64,
    pub rate_reasoning_per_1m: f64,
    pub device_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(serde::Deserialize, serde::Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct UserDbInstalledPluginRow {
    pub id: String,
    pub plugin_id: String,
    pub scope: String,
    pub scope_id: String,
    pub installed_at: String,
    pub installed_by: String,
    pub version: String,
    pub skills_url: String,
    pub commands_url: String,
    pub agents_url: String,
    pub hooks_url: String,
    pub rules_url: String,
    pub mcp_url: String,
    pub skill_ids: String,
    pub agent_ids: String,
    pub mcp_ids: String,
    pub command_ids: String,
    pub hook_ids: String,
    pub rule_ids: String,
    pub connector_ids: String,
}

#[derive(serde::Deserialize, serde::Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PluginCacheEntry {
    pub id: String,
    pub name: String,
    pub description: String,
    pub author: String,
    pub version: String,
    pub icon_url: Option<String>,
    pub docs_url: Option<String>,
    pub github_url: Option<String>,
    pub category: String,
    pub scope: String,
    pub skill_ids: String,
    pub agent_ids: String,
    pub agents_url: Option<String>,
    pub mcp_ids: String,
    pub command_ids: String,
    pub hook_ids: String,
    pub connector_ids: String,
    pub skills_url: Option<String>,
    pub commands_url: Option<String>,
    pub hooks_url: Option<String>,
    pub mcp_url: Option<String>,
    pub rules_url: Option<String>,
    pub rule_ids: String,
    pub connector_auth: String,
    pub featured: bool,
    pub synced_at: String,
}

#[derive(serde::Deserialize, serde::Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ConnectorCatalogEntry {
    pub id: String,
    pub name: String,
    pub description: String,
    pub category: String,
    pub auth_type: String,
    pub oauth_url: Option<String>,
    pub api_key_fields: String,
    pub docs_url: Option<String>,
    pub icon_url: Option<String>,
    pub scope: String,
    pub install_count: i64,
    pub synced_at: Option<String>,
    pub created_at: Option<String>,
}

#[derive(serde::Deserialize, serde::Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct McpCatalogEntry {
    pub id: String,
    pub name: String,
    pub description: String,
    pub author: String,
    pub category: String,
    pub r#type: String,
    pub url: Option<String>,
    pub command: Option<String>,
    pub args: String,
    pub env: String,
    pub required_env_vars: String,
    pub github_url: Option<String>,
    pub icon_url: Option<String>,
    pub docs_url: Option<String>,
    pub install_count: i64,
    pub synced_at: Option<String>,
    pub created_at: Option<String>,
}

#[derive(serde::Deserialize, serde::Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CommandsCatalogEntry {
    pub id: String,
    pub name: String,
    pub slash: String,
    pub description: String,
    pub author: String,
    pub category: String,
    pub github_url: String,
    pub content: Option<String>,
    pub icon_url: Option<String>,
    pub install_count: i64,
    pub synced_at: Option<String>,
    pub created_at: Option<String>,
}

#[derive(serde::Deserialize, serde::Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct HooksCatalogEntry {
    pub id: String,
    pub name: String,
    pub description: String,
    pub author: String,
    pub hook_type: String,
    pub github_url: String,
    pub content: Option<String>,
    pub icon_url: Option<String>,
    pub install_count: i64,
    pub synced_at: Option<String>,
    pub created_at: Option<String>,
}

#[derive(serde::Deserialize, serde::Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct WorkspacePlugin {
    pub id: String,
    pub scope: String,
    pub scope_id: String,
    pub plugin_id: String,
    pub installed_at: String,
    pub version: String,
    pub skill_ids: String,
    pub agent_ids: String,
    pub mcp_ids: String,
    pub command_ids: String,
    pub hook_ids: String,
    pub rule_ids: String,
    pub connector_ids: String,
}

