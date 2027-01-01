use super::*;

impl Db {
    fn agent_from_row(r: &rusqlite::Row) -> rusqlite::Result<AgentRow> {
        Ok(AgentRow {
            id: r.get(0)?,
            workspace_id: r.get(1)?,
            name: r.get(2)?,
            description: r.get(3)?,
            schedule: r.get(4)?,
            default_run_mode: r.get(5)?,
            default_cli: r.get(6)?,
            default_provider: r.get(7)?,
            default_model: r.get(8)?,
            skills: r.get::<_, String>(9).unwrap_or_default(),
            connectors: r.get::<_, String>(10).unwrap_or_default(),
            is_active: r.get::<_, i64>(11)? != 0,
            cloud_id: r.get(12)?,
            agent_catalog_id: r.get(13)?,
            author: r.get(14)?,
            last_run: r.get(15)?,
            next_run: r.get(16)?,
            created_at: r.get(17)?,
            updated_at: r.get(18)?,
            // SuperBots columns (added via migration; default if column missing)
            is_bot: r.get::<_, i64>(19).unwrap_or(0) != 0,
            display_name: r.get(20).unwrap_or(None),
            label: r.get(21).unwrap_or(None),
            paused: r.get::<_, i64>(22).unwrap_or(0) != 0,
            approval_mode: r.get::<_, String>(23).unwrap_or_else(|_| "sensitive".into()),
            memory_scope: r.get::<_, String>(24).unwrap_or_else(|_| "all".into()),
            budget_usd_weekly: r.get(25).unwrap_or(None),
            avatar_color: r.get(26).unwrap_or(None),
            avatar_style: r.get(27).unwrap_or(None),
            allowlist: {
                let raw: String = r.get::<_, String>(28).unwrap_or_else(|_| "[]".into());
                serde_json::from_str(&raw).unwrap_or_default()
            },
            worktree_id: r.get(29).unwrap_or(None),
            effort: r.get::<_, String>(30).unwrap_or_default(),
            project_id: r.get(31).ok(),
            device_id: r.get(32).ok(),
            user_id: r.get(33).ok(),
        })
    }

    const AGENT_SELECT: &'static str =
        "SELECT id, workspace_id, name, description, schedule, default_run_mode,
                default_cli, default_provider, default_model, skills, connectors,
                is_active, cloud_id, agent_catalog_id, author, last_run, next_run, created_at, updated_at,
                COALESCE(is_bot, 0), display_name, label, COALESCE(paused, 0),
                COALESCE(approval_mode, 'sensitive'), COALESCE(memory_scope, 'all'),
                budget_usd_weekly, avatar_color, avatar_style, COALESCE(allowlist, '[]'), worktree_id,
                COALESCE(effort, ''), project_id, device_id, user_id
         FROM agents";

    /// Upsert a local agent metadata row. `id` must be a pre-generated ULID.
    #[allow(clippy::too_many_arguments)]
    pub fn upsert_agent_row(
        &self,
        id: &str,
        workspace_id: i64,
        name: &str,
        description: &str,
        schedule: &str,
        default_run_mode: &str,
        default_cli: &str,
        default_provider: &str,
        default_model: &str,
        skills: &str,
        connectors: &str,
        is_active: bool,
        agent_id: Option<&str>,
        agent_catalog_id: Option<&str>,
        author: &str,
    ) -> Result<AgentRow, String> {
        self.upsert_agent_row_full(
            id, workspace_id, name, description, schedule, default_run_mode,
            default_cli, default_provider, default_model, skills, connectors,
            is_active, agent_id, agent_catalog_id, author,
            false, None, None, false, "sensitive", "all", None, None, None, None, None,
        )
    }

    /// Full upsert including SuperBots fields and worktree_id.
    #[allow(clippy::too_many_arguments)]
    pub fn upsert_agent_row_full(
        &self,
        id: &str,
        workspace_id: i64,
        name: &str,
        description: &str,
        schedule: &str,
        default_run_mode: &str,
        default_cli: &str,
        default_provider: &str,
        default_model: &str,
        skills: &str,
        connectors: &str,
        is_active: bool,
        agent_id: Option<&str>,
        agent_catalog_id: Option<&str>,
        author: &str,
        // SuperBots fields
        is_bot: bool,
        display_name: Option<&str>,
        label: Option<&str>,
        paused: bool,
        approval_mode: &str,
        memory_scope: &str,
        budget_usd_weekly: Option<f64>,
        avatar_color: Option<&str>,
        avatar_style: Option<&str>,
        worktree_id: Option<&str>,
        effort: Option<&str>,
    ) -> Result<AgentRow, String> {
        let conn = self.0.lock().unwrap();
        let project_id: Option<String> = conn.query_row(
            "SELECT project_id FROM workspaces WHERE id = ?1",
            [workspace_id],
            |r| r.get(0),
        ).ok();
        let device_id: Option<String> = conn
            .query_row(
                "SELECT id FROM devices WHERE is_current_machine = 1 LIMIT 1",
                [],
                |r| r.get(0),
            )
            .ok();
        let user_id = Self::current_user_id_from_conn(&conn);
        conn.execute(
            "INSERT INTO agents
                (id, workspace_id, name, description, schedule, default_run_mode,
                 default_cli, default_provider, default_model, skills, connectors,
                 is_active, agent_id, cloud_id, agent_catalog_id, author, updated_at,
                 is_bot, display_name, label, paused, approval_mode, memory_scope,
                 budget_usd_weekly, avatar_color, avatar_style, worktree_id, effort,
                 project_id, device_id, user_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?13, ?14, ?15, datetime('now'),
                     ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, COALESCE(?26, ''),
                     ?27, ?28, ?29)
             ON CONFLICT(workspace_id, name) DO UPDATE SET
                description      = excluded.description,
                schedule         = excluded.schedule,
                default_run_mode = excluded.default_run_mode,
                default_cli      = excluded.default_cli,
                default_provider = excluded.default_provider,
                default_model    = excluded.default_model,
                skills           = excluded.skills,
                connectors       = excluded.connectors,
                is_active        = excluded.is_active,
                agent_id         = COALESCE(excluded.agent_id, agents.agent_id),
                cloud_id         = COALESCE(excluded.cloud_id, agents.cloud_id),
                agent_catalog_id = COALESCE(excluded.agent_catalog_id, agents.agent_catalog_id),
                author           = CASE WHEN excluded.author = '' THEN agents.author ELSE excluded.author END,
                updated_at       = excluded.updated_at,
                is_bot           = excluded.is_bot,
                display_name     = COALESCE(excluded.display_name, agents.display_name),
                label            = COALESCE(excluded.label, agents.label),
                paused           = excluded.paused,
                approval_mode    = excluded.approval_mode,
                memory_scope     = excluded.memory_scope,
                budget_usd_weekly = COALESCE(excluded.budget_usd_weekly, agents.budget_usd_weekly),
                avatar_color     = COALESCE(excluded.avatar_color, agents.avatar_color),
                avatar_style     = COALESCE(excluded.avatar_style, agents.avatar_style),
                worktree_id      = excluded.worktree_id,
                effort           = CASE WHEN excluded.effort != '' THEN excluded.effort ELSE agents.effort END,
                project_id       = COALESCE(excluded.project_id, agents.project_id),
                device_id        = COALESCE(excluded.device_id, agents.device_id),
                user_id          = COALESCE(excluded.user_id, agents.user_id)",
            rusqlite::params![
                id, workspace_id, name, description, schedule,
                default_run_mode, default_cli, default_provider, default_model,
                skills, connectors, is_active as i64, agent_id,
                agent_catalog_id, author,
                is_bot as i64, display_name, label, paused as i64,
                approval_mode, memory_scope, budget_usd_weekly,
                avatar_color, avatar_style, worktree_id, effort,
                project_id, device_id, user_id,
            ],
        )
        .map_err(|e| e.to_string())?;
        conn.query_row(
            &format!(
                "{} WHERE workspace_id = ?1 AND name = ?2",
                Self::AGENT_SELECT
            ),
            rusqlite::params![workspace_id, name],
            Self::agent_from_row,
        )
        .map_err(|e| e.to_string())
    }

    /// List all bots (is_bot = 1) for a workspace.
    pub fn list_bots(&self, workspace_id: i64) -> Result<Vec<AgentRow>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare(&format!(
                "{} WHERE workspace_id = ?1 AND COALESCE(is_bot, 0) = 1 ORDER BY name",
                Self::AGENT_SELECT
            ))
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([workspace_id], Self::agent_from_row)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    /// Set paused flag for a bot.
    pub fn set_bot_paused(&self, workspace_id: i64, name: &str, paused: bool) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE agents SET paused = ?1, updated_at = datetime('now') WHERE workspace_id = ?2 AND name = ?3",
            rusqlite::params![paused as i64, workspace_id, name],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Set approval mode for a bot ('sensitive', 'always', 'never').
    pub fn set_bot_approval_mode(&self, workspace_id: i64, name: &str, mode: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE agents SET approval_mode = ?1, updated_at = datetime('now') WHERE workspace_id = ?2 AND name = ?3",
            rusqlite::params![mode, workspace_id, name],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Set target worktree for a bot.
    pub fn set_bot_worktree(&self, workspace_id: i64, name: &str, worktree_id: Option<&str>) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE agents SET worktree_id = ?1, updated_at = datetime('now') WHERE workspace_id = ?2 AND name = ?3",
            rusqlite::params![worktree_id, workspace_id, name],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Set default runner (chat vs cli), default cli, provider, model, and effort for a bot.
    pub fn set_bot_runner(
        &self,
        workspace_id: i64,
        name: &str,
        default_run_mode: &str,
        default_cli: &str,
        default_provider: &str,
        default_model: &str,
        effort: Option<&str>,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE agents SET default_run_mode = ?1, default_cli = ?2, default_provider = ?3, default_model = ?4, effort = COALESCE(?5, effort), updated_at = datetime('now') WHERE workspace_id = ?6 AND name = ?7",
            rusqlite::params![default_run_mode, default_cli, default_provider, default_model, effort, workspace_id, name],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Create a chat session scoped to a bot (stamps agent_id = bot slug, and worktree_id if configured).
    pub fn create_bot_chat_session(
        &self,
        project_id: &str,
        workspace_id: i64,
        agent_name: &str,
    ) -> Result<crate::db::ChatSession, String> {
        let user_id = self.current_user_id();
        let id = ulid::Ulid::new().to_string();
        let conn = self.0.lock().unwrap();
        let worktree_id: Option<String> = conn
            .query_row(
                "SELECT worktree_id FROM agents WHERE workspace_id = ?1 AND name = ?2",
                rusqlite::params![workspace_id, agent_name],
                |r| r.get(0),
            )
            .unwrap_or(None);
        conn.execute(
            "INSERT INTO chat_sessions (id, workspace_id, project_id, agent_id, channel, user_id, worktree_id)
             VALUES (?1, ?2, ?3, ?4, 'app', ?5, ?6)",
            rusqlite::params![id, workspace_id, project_id, agent_name, user_id, worktree_id],
        )
        .map_err(|e| e.to_string())?;
        conn.query_row(
            &format!("{} WHERE s.id = ?1", Self::CHAT_SESSION_SELECT),
            rusqlite::params![id],
            Self::chat_session_from_row,
        )
        .map_err(|e| e.to_string())
    }

    /// Create a chat session scoped to a bot with an explicit channel ('app', 'routine', 'handoff', etc.).
    pub fn create_bot_chat_session_with_channel(
        &self,
        workspace_id: i64,
        project_id: &str,
        agent_name: &str,
        channel: &str,
    ) -> Result<crate::db::ChatSession, String> {
        let user_id = self.current_user_id();
        let id = ulid::Ulid::new().to_string();
        let conn = self.0.lock().unwrap();
        let worktree_id: Option<String> = conn
            .query_row(
                "SELECT worktree_id FROM agents WHERE workspace_id = ?1 AND name = ?2",
                rusqlite::params![workspace_id, agent_name],
                |r| r.get(0),
            )
            .unwrap_or(None);
        conn.execute(
            "INSERT INTO chat_sessions (id, workspace_id, project_id, agent_id, channel, user_id, worktree_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            rusqlite::params![id, workspace_id, project_id, agent_name, channel, user_id, worktree_id],
        )
        .map_err(|e| e.to_string())?;
        conn.query_row(
            &format!("{} WHERE s.id = ?1", Self::CHAT_SESSION_SELECT),
            rusqlite::params![id],
            Self::chat_session_from_row,
        )
        .map_err(|e| e.to_string())
    }

    /// List chat sessions for a specific bot in a workspace.
    pub fn list_chat_sessions_for_agent(
        &self,
        workspace_id: i64,
        agent_name: &str,
    ) -> Result<Vec<ChatSession>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare(&format!(
                "{} WHERE s.workspace_id = ?1 AND s.agent_id = ?2 AND s.is_archived = 0 ORDER BY s.updated_at DESC",
                Self::CHAT_SESSION_SELECT
            ))
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(rusqlite::params![workspace_id, agent_name], Self::chat_session_from_row)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }

    /// Single cost source for all per-bot metrics across the app:
    /// reads directly from usage_events with agent_id.
    pub fn bot_usage(
        &self,
        project_id: &str,
        agent_id: &str,
        from: Option<&str>,
        to: Option<&str>,
    ) -> Result<BotUsageSummary, String> {
        let conn = self.0.lock().unwrap();

        let from_expr = match from {
            Some("weekly") | Some("week") => Some("date('now', 'weekday 1', '-7 days')".to_string()),
            Some(custom) => Some(format!("'{}'", custom.replace('\'', "''"))),
            None => None,
        };
        let to_expr = to.map(|t| format!("'{}'", t.replace('\'', "''")));

        let mut sql = String::from(
            "SELECT COALESCE(SUM(cost_usd), 0.0),
                    COALESCE(SUM(tokens_prompt + tokens_prompt_cached + tokens_completion + tokens_reasoning), 0),
                    COALESCE(SUM(tokens_prompt), 0),
                    COALESCE(SUM(tokens_prompt_cached), 0),
                    COALESCE(SUM(tokens_completion), 0),
                    COALESCE(SUM(tokens_reasoning), 0),
                    COUNT(*),
                    COALESCE(MAX(estimated), 0)
             FROM usage_events
             WHERE (agent_id = ?1 OR agent_id = lower(?1))"
        );
        if !project_id.is_empty() {
            sql.push_str(" AND (project_id = ?2 OR project_id = '' OR project_id IN (SELECT project_id FROM workspaces WHERE id = CAST(?2 AS INTEGER)))");
        }
        if let Some(ref f) = from_expr {
            sql.push_str(&format!(" AND created_at >= {}", f));
        }
        if let Some(ref t) = to_expr {
            sql.push_str(&format!(" AND created_at <= {}", t));
        }

        let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
        let summary = if !project_id.is_empty() {
            stmt.query_row(rusqlite::params![agent_id, project_id], |r| {
                Ok(BotUsageSummary {
                    cost_usd: r.get(0)?,
                    tokens_total: r.get(1)?,
                    tokens_prompt: r.get(2)?,
                    tokens_prompt_cached: r.get(3)?,
                    tokens_completion: r.get(4)?,
                    tokens_reasoning: r.get(5)?,
                    events_count: r.get(6)?,
                    estimated: r.get::<_, i64>(7)? > 0,
                })
            })
        } else {
            stmt.query_row(rusqlite::params![agent_id], |r| {
                Ok(BotUsageSummary {
                    cost_usd: r.get(0)?,
                    tokens_total: r.get(1)?,
                    tokens_prompt: r.get(2)?,
                    tokens_prompt_cached: r.get(3)?,
                    tokens_completion: r.get(4)?,
                    tokens_reasoning: r.get(5)?,
                    events_count: r.get(6)?,
                    estimated: r.get::<_, i64>(7)? > 0,
                })
            })
        }.unwrap_or_default();

        Ok(summary)
    }

    /// Sum of cost_usd charged to a bot in the current ISO week.
    /// One-line wrapper around bot_usage() reading usage_events.
    pub fn bot_weekly_cost_usd(&self, workspace_id: i64, agent_id: &str) -> Result<f64, String> {
        let project_id = self.get_workspace_project_id(workspace_id).unwrap_or_default();
        let summary = self.bot_usage(&project_id, agent_id, Some("weekly"), None)?;
        Ok(summary.cost_usd)
    }

    /// Read lifetime agent usage for a bot.
    #[allow(dead_code)]
    pub fn agent_usage(&self, agent_id: &str) -> Result<(f64, i64), String> {
        let summary = self.bot_usage("", agent_id, None, None)?;
        Ok((summary.cost_usd, summary.tokens_total))
    }

    /// Recomputes lifetime and window totals in agent_usage from all raw usage_events
    /// for all bots (or a specific project) in a project.
    ///
    /// NOTE: If usage_events is ever pruned, rebuilding agent_usage from usage_events
    /// would shrink lifetime totals. usage_events should not be pruned.
    pub fn rebuild_agent_usage(&self, project_id: &str) -> Result<Vec<serde_json::Value>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare(
                "SELECT DISTINCT agent_id FROM usage_events
                 WHERE (project_id = ?1 OR ?1 = '' OR project_id IN (SELECT project_id FROM workspaces WHERE id = CAST(?1 AS INTEGER)))
                   AND agent_id IS NOT NULL AND agent_id != ''"
            )
            .map_err(|e| e.to_string())?;
        let agents: Vec<String> = stmt
            .query_map([project_id], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();
        drop(stmt);
        drop(conn);

        let mut rebuilt_rows = Vec::new();
        for agent in agents {
            let key = if !project_id.is_empty() {
                format!("{}:{}", project_id, agent)
            } else {
                agent.clone()
            };
            let mut row = crate::usage::zero_row(&key);
            row["id"] = serde_json::json!(&key);
            row["project_id"] = serde_json::json!(project_id);
            row["agent_id"] = serde_json::json!(&agent);

            let events = self.list_usage_events_for_agent(project_id, &agent);
            let mut first_ev: Option<String> = None;
            let mut last_ev: Option<String> = None;
            let mut session_ids = std::collections::HashSet::new();

            for ev in &events {
                if let Some(ref sid) = ev.session_id {
                    session_ids.insert(sid.clone());
                }
                if first_ev.is_none() && ev.started_at.is_some() {
                    first_ev = ev.started_at.clone();
                }
                if ev.ended_at.is_some() {
                    last_ev = ev.ended_at.clone();
                }
                crate::usage::apply_event(&mut row, ev, "agent", None);
            }
            row["session_count"] = serde_json::json!(session_ids.len() as i64);
            row["first_event_at"] = serde_json::json!(first_ev);
            row["last_event_at"] = serde_json::json!(last_ev);
            row["updated_at"] = serde_json::json!(crate::usage::now_rfc3339());

            self.put_usage_row("agent_usage", &row)?;
            rebuilt_rows.push(row);
        }
        Ok(rebuilt_rows)
    }

    pub fn list_usage_events_for_agent(&self, project_id: &str, agent_id: &str) -> Vec<UsageEvent> {
        let conn = match self.0.lock() {
            Ok(c) => c,
            Err(_) => return Vec::new(),
        };
        let sql = "SELECT id, project_id, org_id, user_id, session_id, model, provider, cli,
                          tokens_prompt, tokens_prompt_cached, tokens_completion, tokens_reasoning,
                          cost_usd, cache_hit_rate, estimated, started_at, ended_at,
                          rate_prompt_per_1m, rate_cached_per_1m, rate_completion_per_1m, rate_reasoning_per_1m,
                          agent_id
                   FROM usage_events
                   WHERE (agent_id = ?1 OR agent_id = lower(?1))
                     AND (project_id = ?2 OR ?2 = '' OR project_id IN (SELECT project_id FROM workspaces WHERE id = CAST(?2 AS INTEGER)))
                   ORDER BY created_at ASC";
        let mut stmt = match conn.prepare(sql) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let row_mapper = |r: &rusqlite::Row| -> rusqlite::Result<UsageEvent> {
            Ok(UsageEvent {
                id: r.get(0)?,
                project_id: r.get(1)?,
                org_id: r.get(2)?,
                user_id: r.get(3)?,
                session_id: r.get(4)?,
                model: r.get(5)?,
                provider: r.get(6)?,
                cli: r.get(7)?,
                tokens_prompt: r.get(8)?,
                tokens_prompt_cached: r.get(9)?,
                tokens_completion: r.get(10)?,
                tokens_reasoning: r.get(11)?,
                cost_usd: r.get(12)?,
                cache_hit_rate: r.get(13)?,
                estimated: r.get::<_, i64>(14)? != 0,
                started_at: r.get(15)?,
                ended_at: r.get(16)?,
                rate_prompt_per_1m: r.get(17)?,
                rate_cached_per_1m: r.get(18)?,
                rate_completion_per_1m: r.get(19)?,
                rate_reasoning_per_1m: r.get(20)?,
                agent_id: r.get(21)?,
            })
        };
        let rows = stmt.query_map(rusqlite::params![agent_id, project_id], row_mapper);
        match rows {
            Ok(iter) => iter.flatten().collect(),
            Err(_) => Vec::new(),
        }
    }

    /// Session list for the bot's Usage tab:
    /// - Includes active sessions
    /// - Includes archived sessions, marked "archived"
    /// - Aggregates orphaned usage_events into one row: "Deleted sessions" with its summed cost
    pub fn list_bot_usage_sessions(
        &self,
        workspace_id: i64,
        agent_id: &str,
    ) -> Result<Vec<BotUsageSessionItem>, String> {
        let conn = self.0.lock().unwrap();
        let mut items = Vec::new();

        // 1. Chat sessions (active and archived)
        let mut chat_stmt = conn
            .prepare(
                "SELECT cs.id, COALESCE(cs.name, 'Chat session'), cs.cost_usd,
                        (cs.tokens_prompt + cs.tokens_completion + cs.tokens_reasoning),
                        cs.created_at, cs.is_archived,
                        COALESCE((SELECT MAX(ue.estimated) FROM usage_events ue WHERE ue.session_id = cs.id), 0)
                 FROM chat_sessions cs
                 WHERE cs.workspace_id = ?1 AND (cs.agent_id = ?2 OR cs.agent_id = lower(?2))
                 ORDER BY cs.created_at DESC",
            )
            .map_err(|e| e.to_string())?;

        let chat_rows = chat_stmt
            .query_map(rusqlite::params![workspace_id, agent_id], |r| {
                Ok(BotUsageSessionItem {
                    session_id: r.get(0)?,
                    name: r.get(1)?,
                    session_type: "chat".to_string(),
                    cost_usd: r.get(2)?,
                    tokens: r.get(3)?,
                    created_at: r.get(4)?,
                    is_archived: r.get::<_, i64>(5)? != 0,
                    is_deleted: false,
                    estimated: r.get::<_, i64>(6)? != 0,
                })
            })
            .map_err(|e| e.to_string())?;

        for r in chat_rows.flatten() {
            items.push(r);
        }

        // 2. CLI sessions (active and archived)
        let mut cli_stmt = conn
            .prepare(
                "SELECT sh.session_id, COALESCE(sh.label, sh.cli), sh.cost_usd,
                        (sh.tokens_prompt + sh.tokens_completion + sh.tokens_reasoning),
                        sh.started_at, sh.is_archived,
                        COALESCE((SELECT MAX(ue.estimated) FROM usage_events ue WHERE (ue.session_id = sh.session_id OR ue.session_id = CAST(sh.id AS TEXT))), 0)
                 FROM session_history sh
                 WHERE sh.workspace_id = ?1 AND (sh.agent_id = ?2 OR sh.agent_id = lower(?2))
                 ORDER BY sh.started_at DESC",
            )
            .map_err(|e| e.to_string())?;

        let cli_rows = cli_stmt
            .query_map(rusqlite::params![workspace_id, agent_id], |r| {
                Ok(BotUsageSessionItem {
                    session_id: r.get(0)?,
                    name: r.get(1)?,
                    session_type: "cli".to_string(),
                    cost_usd: r.get(2)?,
                    tokens: r.get(3)?,
                    created_at: r.get(4)?,
                    is_archived: r.get::<_, i64>(5)? != 0,
                    is_deleted: false,
                    estimated: r.get::<_, i64>(6)? != 0,
                })
            })
            .map_err(|e| e.to_string())?;

        for r in cli_rows.flatten() {
            items.push(r);
        }

        // 3. Orphaned usage_events whose session_id no longer exists
        let (del_cost, del_tokens, del_count, del_est): (f64, i64, i64, i64) = conn
            .query_row(
                "SELECT COALESCE(SUM(cost_usd), 0.0),
                        COALESCE(SUM(tokens_prompt + tokens_completion + tokens_reasoning), 0),
                        COUNT(*),
                        COALESCE(MAX(estimated), 0)
                 FROM usage_events
                 WHERE (agent_id = ?1 OR agent_id = lower(?1))
                   AND (session_id IS NULL OR session_id NOT IN (
                       SELECT id FROM chat_sessions
                       UNION
                       SELECT session_id FROM session_history
                   ))",
                [agent_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .unwrap_or((0.0, 0, 0, 0));

        if del_count > 0 || del_cost > 0.0 {
            items.push(BotUsageSessionItem {
                session_id: "deleted_sessions".to_string(),
                name: "Deleted sessions".to_string(),
                session_type: "deleted".to_string(),
                cost_usd: del_cost,
                tokens: del_tokens,
                created_at: String::new(),
                is_archived: false,
                is_deleted: true,
                estimated: del_est != 0,
            });
        }

        Ok(items)
    }

    // ── Phase 4: bot templates & background runs (unified with session_history) ───

    /// Export a bot as a template record (snapshots the current agent config).
    pub fn export_bot_as_template(
        &self,
        workspace_id: i64,
        agent_name: &str,
        version: &str,
        tags: &str,
    ) -> Result<BotTemplateRow, String> {
        let bot = {
            let bots = self.list_bots(workspace_id)?;
            bots.into_iter().find(|b| b.name == agent_name)
                .ok_or_else(|| format!("Bot '{}' not found", agent_name))?
        };
        crate::files::validate_slug(agent_name)?;
        let ws = self.get_workspace(workspace_id)?;
        let soul_path = crate::files::safe_join(
            std::path::Path::new(&ws.path),
            &format!(".superconsole/agents/{}/SOUL.md", agent_name),
        )?;
        let soul_md = std::fs::read_to_string(&soul_path).unwrap_or_default();
        Ok(BotTemplateRow {
            id: ulid::Ulid::new().to_string(),
            workspace_id: Some(workspace_id),
            org_id: None,
            name: bot.name,
            display_name: bot.display_name,
            description: bot.description,
            soul_md,
            approval_mode: if bot.approval_mode.is_empty() { "sensitive".into() } else { bot.approval_mode },
            memory_scope: if bot.memory_scope.is_empty() { "all".into() } else { bot.memory_scope },
            budget_usd_weekly: bot.budget_usd_weekly,
            avatar_color: bot.avatar_color,
            avatar_style: bot.avatar_style,
            tags: tags.to_string(),
            version: version.to_string(),
            created_by: self.current_user_id().map(String::from),
            created_at: chrono::Utc::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        })
    }

    /// List all saved bot templates for a workspace (derived from existing agents).
    pub fn list_bot_templates(&self, workspace_id: i64) -> Result<Vec<BotTemplateRow>, String> {
        let bots = self.list_bots(workspace_id)?;
        let ws = self.get_workspace(workspace_id).ok();
        let rows = bots.into_iter().map(|b| {
            let soul_md = ws
                .as_ref()
                .and_then(|w| {
                    crate::files::validate_slug(&b.name).ok()?;
                    let path = crate::files::safe_join(
                        std::path::Path::new(&w.path),
                        &format!(".superconsole/agents/{}/SOUL.md", b.name),
                    )
                    .ok()?;
                    std::fs::read_to_string(path).ok()
                })
                .unwrap_or_default();
            BotTemplateRow {
                id: b.id.clone(),
                workspace_id: Some(workspace_id),
                org_id: None,
                name: b.name.clone(),
                display_name: b.display_name.clone(),
                description: b.description.clone(),
                soul_md,
                approval_mode: b.approval_mode.clone(),
                memory_scope: b.memory_scope.clone(),
                budget_usd_weekly: b.budget_usd_weekly,
                avatar_color: b.avatar_color.clone(),
                avatar_style: b.avatar_style.clone(),
                tags: "[]".into(),
                version: "1.0.0".into(),
                created_by: None,
                created_at: b.created_at.clone(),
            }
        }).collect();
        Ok(rows)
    }

    /// Record the start of a headless bot run in standard session_history. Returns the session id.
    pub fn start_headless_run(
        &self,
        workspace_id: i64,
        agent_id: &str,
        host_id: Option<&str>,
        trigger: &str,
    ) -> Result<String, String> {
        let channel = match trigger {
            "cron" | "schedule" | "routine" => "routine",
            _ => "manual",
        };
        let sid = format!("{}-{}", channel, ulid::Ulid::new());
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO session_history (session_id, workspace_id, agent_id, device_id, channel, started_at)
             VALUES (?1, ?2, ?3, ?4, ?5, datetime('now'))",
            rusqlite::params![sid, workspace_id, agent_id, host_id, channel],
        ).map_err(|e| e.to_string())?;
        Ok(sid)
    }

    /// Mark a headless run as done or failed in session_history.
    pub fn finish_headless_run(
        &self,
        run_id: &str,
        _status: &str,
        session_id: Option<&str>,
        cost_usd: Option<f64>,
        tokens: Option<i64>,
        exit_reason: Option<&str>,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let target_id = session_id.unwrap_or(run_id);
        conn.execute(
            "UPDATE session_history
             SET ended_at = datetime('now'),
                 cost_usd = coalesce(?1, cost_usd),
                 tokens_completion = coalesce(?2, tokens_completion),
                 last_output = coalesce(?3, last_output)
             WHERE session_id = ?4",
            rusqlite::params![cost_usd, tokens, exit_reason, target_id],
        ).map_err(|e| e.to_string())?;
        Ok(())
    }

    /// List headless runs for a bot from session_history (newest first, limit 20).
    pub fn list_headless_runs(&self, workspace_id: i64, agent_id: &str) -> Result<Vec<HeadlessRunRow>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT session_id, workspace_id, agent_id, device_id, channel, session_id,
                    CASE WHEN ended_at IS NOT NULL THEN 'done' ELSE 'running' END,
                    started_at, ended_at, cost_usd,
                    tokens_prompt + tokens_completion + tokens_reasoning, last_output
             FROM session_history
             WHERE workspace_id = ?1 AND agent_id = ?2 AND (channel IN ('routine', 'manual') OR job_id IS NOT NULL)
             ORDER BY started_at DESC LIMIT 20",
        ).map_err(|e| e.to_string())?;
        let rows = stmt.query_map(rusqlite::params![workspace_id, agent_id], |r| {
            Ok(HeadlessRunRow {
                id: r.get::<_, Option<String>>(0)?.unwrap_or_default(),
                workspace_id: r.get(1)?,
                agent_id: r.get::<_, Option<String>>(2)?.unwrap_or_default(),
                host_id: r.get(3)?,
                trigger: r.get::<_, Option<String>>(4)?.unwrap_or_else(|| "routine".into()),
                session_id: r.get(5)?,
                status: r.get(6)?,
                started_at: r.get::<_, Option<String>>(7)?.unwrap_or_default(),
                finished_at: r.get(8)?,
                cost_usd: r.get(9)?,
                tokens: r.get(10)?,
                exit_reason: r.get(11)?,
            })
        }).map_err(|e| e.to_string())?
          .collect::<Result<Vec<_>, _>>()
          .map_err(|e| e.to_string())?;
        Ok(rows)
    }

    /// Record the start of a background run in standard session_history.
    pub fn start_background_run(
        &self,
        workspace_id: i64,
        agent_id: &str,
        host_id: Option<&str>,
        trigger: &str,
    ) -> Result<String, String> {
        self.start_headless_run(workspace_id, agent_id, host_id, trigger)
    }

    /// Mark a background run as done or failed in session_history.
    pub fn finish_background_run(
        &self,
        run_id: &str,
        status: &str,
        session_id: Option<&str>,
        cost_usd: Option<f64>,
        tokens: Option<i64>,
        exit_reason: Option<&str>,
    ) -> Result<(), String> {
        self.finish_headless_run(run_id, status, session_id, cost_usd, tokens, exit_reason)
    }

    /// List background runs for a bot from session_history (newest first, limit 20).
    pub fn list_background_runs(&self, workspace_id: i64, agent_id: &str) -> Result<Vec<BackgroundRunRow>, String> {
        self.list_headless_runs(workspace_id, agent_id)
    }

    /// Toggle the active flag for an agent (pauses/resumes scheduled runs).
    pub fn set_agent_active(
        &self,
        workspace_id: i64,
        name: &str,
        is_active: bool,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE agents SET is_active = ?1, updated_at = datetime('now')
             WHERE workspace_id = ?2 AND name = ?3",
            rusqlite::params![is_active as i64, workspace_id, name],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_agent_rows(&self, workspace_id: i64) -> Result<Vec<AgentRow>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare(&format!(
                "{} WHERE workspace_id = ?1 ORDER BY name",
                Self::AGENT_SELECT
            ))
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([workspace_id], Self::agent_from_row)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }

    pub fn get_agent_row_by_name(&self, workspace_id: i64, name: &str) -> Result<AgentRow, String> {
        let conn = self.0.lock().unwrap();
        conn.query_row(
            &format!(
                "{} WHERE workspace_id = ?1 AND name = ?2",
                Self::AGENT_SELECT
            ),
            rusqlite::params![workspace_id, name],
            Self::agent_from_row,
        )
        .map_err(|e| e.to_string())
    }

    pub fn delete_agent_row(&self, workspace_id: i64, name: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "DELETE FROM agents WHERE workspace_id = ?1 AND name = ?2",
            rusqlite::params![workspace_id, name],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Called after a successful agent run: updates `last_run` and `next_run`.
    pub fn mark_agent_ran(
        &self,
        workspace_id: i64,
        name: &str,
        last_run: &str,
        next_run: Option<&str>,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE agents SET last_run = ?1, next_run = ?2, updated_at = datetime('now')
             WHERE workspace_id = ?3 AND name = ?4",
            rusqlite::params![last_run, next_run, workspace_id, name],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Store the Turso cloud ULID back onto a local agent row after first sync.
    #[allow(dead_code)]
    pub fn set_agent_cloud_ulid(
        &self,
        workspace_id: i64,
        name: &str,
        cloud_id: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE agents SET cloud_id = ?1, agent_id = ?1, updated_at = datetime('now')
             WHERE workspace_id = ?2 AND name = ?3",
            rusqlite::params![cloud_id, workspace_id, name],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Deprecated alias kept for backward compat during transition.
    #[allow(dead_code)]
    pub fn set_agent_cloud_id(
        &self,
        workspace_id: i64,
        name: &str,
        agent_id: &str,
    ) -> Result<(), String> {
        self.set_agent_cloud_ulid(workspace_id, name, agent_id)
    }

    /// List sessions (CLI + chat) triggered by a specific agent, for the Activity tab.
    pub fn list_agent_sessions(
        &self,
        workspace_id: i64,
        agent_name: &str,
    ) -> Result<Vec<SessionFeedItem>, String> {
        let conn = self.0.lock().unwrap();
        let mut items: Vec<SessionFeedItem> = Vec::new();

        // CLI sessions
        {
            let mut stmt = conn
                .prepare(
                    "SELECT sh.session_id, sh.workspace_id, w.name, sh.cli, sh.provider, sh.model,
                            sh.last_output, sh.started_at, sh.started_at,
                            sh.tokens_prompt + sh.tokens_completion + sh.tokens_reasoning,
                            sh.cost_usd, sh.agent_id,
                            sh.user_id, sh.rate_prompt_per_1m, sh.rate_cached_per_1m, sh.rate_completion_per_1m, sh.rate_reasoning_per_1m,
                            sh.tokens_prompt, sh.tokens_completion, sh.tokens_reasoning
                     FROM session_history sh
                     JOIN workspaces w ON w.id = sh.workspace_id
                     WHERE sh.workspace_id = ?1 AND sh.agent_id = ?2
                     ORDER BY sh.started_at DESC LIMIT 100",
                )
                .map_err(|e| e.to_string())?;
            let rows: Vec<SessionFeedItem> = stmt
                .query_map(
                    rusqlite::params![workspace_id, agent_name],
                    Self::session_feed_cli_from_row,
                )
                .map_err(|e| e.to_string())?
                .filter_map(|r| r.ok())
                .collect();
            items.extend(rows);
        }

        // Chat sessions
        {
            let mut stmt = conn
                .prepare(
                    "SELECT cs.id, COALESCE(w.id, cs.workspace_id, 0), COALESCE(w.name, 'Workspace'), 'chat', cs.provider, cs.model,
                            (SELECT content FROM chat_messages m WHERE m.session_id = cs.id
                             AND m.role = 'assistant' ORDER BY m.id DESC LIMIT 1),
                            cs.created_at, cs.updated_at,
                            cs.tokens_prompt + cs.tokens_completion + cs.tokens_reasoning, cs.cost_usd,
                            cs.job_id, cs.agent_id,
                            cs.user_id, cs.rate_prompt_per_1m, cs.rate_cached_per_1m, cs.rate_completion_per_1m, cs.rate_reasoning_per_1m,
                            cs.tokens_prompt, cs.tokens_completion, cs.tokens_reasoning
                     FROM chat_sessions cs
                     LEFT JOIN workspaces w ON (w.id = cs.workspace_id OR (w.project_id IS NOT NULL AND w.project_id = cs.project_id))
                     WHERE (cs.workspace_id = ?1 OR w.id = ?1) AND cs.agent_id = ?2
                     ORDER BY cs.updated_at DESC LIMIT 100",
                )
                .map_err(|e| e.to_string())?;
            let rows: Vec<SessionFeedItem> = stmt
                .query_map(
                    rusqlite::params![workspace_id, agent_name],
                    Self::session_feed_chat_from_row,
                )
                .map_err(|e| e.to_string())?
                .filter_map(|r| r.ok())
                .collect();
            items.extend(rows);
        }

        items.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
        Ok(items)
    }
}
