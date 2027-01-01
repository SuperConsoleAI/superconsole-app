use super::*;
use rusqlite::OptionalExtension;

/// Extracts the base file name from a path (the last path segment after either `/` or `\`),
/// without relying on fixed prefix stripping.
pub fn extract_file_name(file_path: &str) -> &str {
    let s = file_path.trim();
    if s.is_empty() {
        return "";
    }
    match s.rfind(|c| c == '/' || c == '\\') {
        Some(idx) => &s[idx + 1..],
        None => s,
    }
}

impl Db {
    pub fn log_session(
        &self,
        workspace_id: i64,
        session_id: &str,
        cli: &str,
        job_id: Option<i64>,
        agent_id: Option<&str>,
    ) -> Result<(), String> {
        let user_id = self.current_user_id();
        let device_id = self.get_or_create_device_id();
        let conn = self.0.lock().unwrap();
        let exists: bool = conn
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM session_history WHERE session_id = ?1)",
                [session_id],
                |r| r.get(0),
            )
            .unwrap_or(false);

        if exists {
            conn.execute(
                "UPDATE session_history SET ended_at = NULL, job_id = COALESCE(?1, job_id), agent_id = COALESCE(?2, agent_id), device_id = COALESCE(device_id, ?3) WHERE session_id = ?4",
                rusqlite::params![job_id, agent_id, device_id, session_id],
            )
            .map_err(|e| e.to_string())?;
        } else {
            conn.execute(
                "INSERT INTO session_history (workspace_id, project_id, session_id, cli, job_id, agent_id, user_id, device_id)
                 VALUES (?1, (SELECT project_id FROM workspaces WHERE id = ?1 LIMIT 1), ?2, ?3, ?4, ?5, ?6, ?7)",
                rusqlite::params![workspace_id, session_id, cli, job_id, agent_id, user_id, device_id],
            )
            .map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    pub fn log_session_with_meta(
        &self,
        workspace_id: i64,
        session_id: &str,
        cli: &str,
        label: Option<&str>,
        model: Option<&str>,
    ) -> Result<(), String> {
        let user_id = self.current_user_id();
        let device_id = self.get_or_create_device_id();
        let conn = self.0.lock().unwrap();
        let exists: bool = conn
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM session_history WHERE session_id = ?1)",
                [session_id],
                |r| r.get(0),
            )
            .unwrap_or(false);

        let bot_agent_id = if let Some(idx) = session_id.find(":bot:") {
            let rest = &session_id[idx + 5..];
            rest.split(':').next().filter(|s| !s.is_empty())
        } else {
            None
        };

        if exists {
            conn.execute(
                "UPDATE session_history SET label = COALESCE(?1, label), model = COALESCE(?2, model), agent_id = COALESCE(?3, agent_id), device_id = COALESCE(device_id, ?4) WHERE session_id = ?5",
                rusqlite::params![label, model, bot_agent_id, device_id, session_id],
            )
            .map_err(|e| e.to_string())?;
        } else {
            conn.execute(
                "INSERT INTO session_history (workspace_id, project_id, session_id, cli, label, model, user_id, device_id, agent_id)
                 VALUES (?1, (SELECT project_id FROM workspaces WHERE id = ?1 LIMIT 1), ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                rusqlite::params![workspace_id, session_id, cli, label, model.unwrap_or(""), user_id, device_id, bot_agent_id],
            )
            .map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    pub fn close_session_log(&self, session_id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let affected = conn.execute(
            "UPDATE session_history SET ended_at = datetime('now') WHERE session_id = ?1 AND ended_at IS NULL",
            [session_id],
        ).unwrap_or(0);
        if affected == 0 {
            if let Some(clean) = crate::usage::extract_clean_session_id(Some(session_id)) {
                let _ = conn.execute(
                    "UPDATE session_history SET ended_at = datetime('now') WHERE (session_id = ?1 OR session_id LIKE ?2) AND ended_at IS NULL",
                    rusqlite::params![&clean, format!("%{}%", clean)],
                );
            }
        }
        Ok(())
    }

    pub fn list_session_history(&self, workspace_id: i64) -> Result<Vec<SessionLog>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare("SELECT id, workspace_id, cli, started_at, ended_at, label, session_id,
                             tokens_prompt, tokens_completion, tokens_reasoning, cost_usd,
                             model, provider, user_id, rate_prompt_per_1m, rate_cached_per_1m,
                             rate_completion_per_1m, rate_reasoning_per_1m, device_id, worktree_id,
                             agent_id, is_archived, archived_at
                      FROM session_history
                      WHERE (workspace_id = ?1 OR (project_id IS NOT NULL AND project_id != '' AND project_id = (SELECT project_id FROM workspaces WHERE id = ?1)))
                        AND cli != 'shell' AND cli != '' AND is_archived = 0
                      ORDER BY started_at DESC LIMIT 100")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([workspace_id], |r| {
                Ok(SessionLog {
                    id: r.get(0)?,
                    workspace_id: r.get(1)?,
                    cli: r.get(2)?,
                    started_at: r.get(3)?,
                    ended_at: r.get(4)?,
                    label: r.get(5)?,
                    session_id: r.get(6).unwrap_or_default(),
                    tokens_prompt: r.get(7).unwrap_or(0),
                    tokens_completion: r.get(8).unwrap_or(0),
                    tokens_reasoning: r.get(9).unwrap_or(0),
                    cost_usd: r.get(10).unwrap_or(0.0),
                    model: r.get(11).unwrap_or_default(),
                    provider: r.get(12).unwrap_or_default(),
                    user_id: r.get(13).ok(),
                    rate_prompt_per_1m: r.get(14).ok(),
                    rate_cached_per_1m: r.get(15).ok(),
                    rate_completion_per_1m: r.get(16).ok(),
                    rate_reasoning_per_1m: r.get(17).ok(),
                    device_id: r.get(18).ok(),
                    worktree_id: r.get(19).ok(),
                    agent_id: r.get(20).ok(),
                    is_archived: r.get::<_, Option<i64>>(21)?.map(|v| v != 0).unwrap_or(false),
                    archived_at: r.get(22).ok(),
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }

    pub fn list_archived_session_history(&self, workspace_id: i64) -> Result<Vec<SessionLog>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare("SELECT id, workspace_id, cli, started_at, ended_at, label, session_id,
                             tokens_prompt, tokens_completion, tokens_reasoning, cost_usd,
                             model, provider, user_id, rate_prompt_per_1m, rate_cached_per_1m,
                             rate_completion_per_1m, rate_reasoning_per_1m, device_id, worktree_id,
                             agent_id, is_archived, archived_at
                      FROM session_history WHERE workspace_id = ?1 AND cli != 'shell' AND cli != '' AND is_archived = 1 ORDER BY archived_at DESC, started_at DESC LIMIT 50")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([workspace_id], |r| {
                Ok(SessionLog {
                    id: r.get(0)?,
                    workspace_id: r.get(1)?,
                    cli: r.get(2)?,
                    started_at: r.get(3)?,
                    ended_at: r.get(4)?,
                    label: r.get(5)?,
                    session_id: r.get(6).unwrap_or_default(),
                    tokens_prompt: r.get(7).unwrap_or(0),
                    tokens_completion: r.get(8).unwrap_or(0),
                    tokens_reasoning: r.get(9).unwrap_or(0),
                    cost_usd: r.get(10).unwrap_or(0.0),
                    model: r.get(11).unwrap_or_default(),
                    provider: r.get(12).unwrap_or_default(),
                    user_id: r.get(13).ok(),
                    rate_prompt_per_1m: r.get(14).ok(),
                    rate_cached_per_1m: r.get(15).ok(),
                    rate_completion_per_1m: r.get(16).ok(),
                    rate_reasoning_per_1m: r.get(17).ok(),
                    device_id: r.get(18).ok(),
                    worktree_id: r.get(19).ok(),
                    agent_id: r.get(20).ok(),
                    is_archived: r.get::<_, Option<i64>>(21)?.map(|v| v != 0).unwrap_or(true),
                    archived_at: r.get(22).ok(),
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }

    pub fn rename_session_log(&self, id: i64, label: Option<&str>) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let trimmed = label.map(|s| s.trim()).filter(|s| !s.is_empty());
        conn.execute(
            "UPDATE session_history SET label = ?1 WHERE id = ?2",
            rusqlite::params![trimmed, id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_session_log(&self, id: i64) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let (cost, tokens): (f64, i64) = conn
            .query_row(
                "SELECT cost_usd, (tokens_prompt + tokens_completion + tokens_reasoning) FROM session_history WHERE id = ?1",
                [id],
                |r| Ok((r.get(0).unwrap_or(0.0), r.get(1).unwrap_or(0))),
            )
            .unwrap_or((0.0, 0));

        if cost <= 0.0 && tokens <= 0 {
            conn.execute("DELETE FROM session_history WHERE id = ?1", [id])
                .map_err(|e| e.to_string())?;
        } else {
            conn.execute("UPDATE session_history SET is_archived = 1 WHERE id = ?1", [id])
                .map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    pub fn get_session_id_by_log_id(&self, id: i64) -> Option<String> {
        let conn = self.0.lock().unwrap();
        conn.query_row("SELECT session_id FROM session_history WHERE id = ?1", [id], |r| r.get(0)).ok()
    }

    /// Aggregate usage_events for a CLI session → update session_history row.
    pub fn finalize_cli_session_cost(&self, session_id: &str) {
        let conn = self.0.lock().unwrap();
        // Resolve target session_id in session_history
        let mut target_id = session_id.to_string();
        let exists: bool = conn
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM session_history WHERE session_id = ?1)",
                [session_id],
                |r| r.get(0),
            )
            .unwrap_or(false);
        if !exists {
            if let Some(clean) = crate::usage::extract_clean_session_id(Some(session_id)) {
                let found: Option<String> = conn
                    .query_row(
                        "SELECT session_id FROM session_history WHERE session_id = ?1 OR session_id LIKE ?2 ORDER BY id DESC LIMIT 1",
                        rusqlite::params![&clean, format!("%{}%", clean)],
                        |r| r.get(0),
                    )
                    .ok();
                if let Some(f) = found {
                    target_id = f;
                }
            }
        }

        let result: rusqlite::Result<(i64, i64, i64, f64, String, String, String)> = conn
            .query_row(
                "SELECT
                COALESCE(SUM(tokens_prompt), 0),
                COALESCE(SUM(tokens_completion), 0),
                COALESCE(SUM(tokens_reasoning), 0),
                COALESCE(SUM(cost_usd), 0.0),
                COALESCE(MAX(model), ''),
                COALESCE(MAX(provider), ''),
                ''
             FROM usage_events WHERE session_id = ?1 OR session_id = ?2",
                rusqlite::params![&target_id, session_id],
                |r| {
                    Ok((
                        r.get(0)?,
                        r.get(1)?,
                        r.get(2)?,
                        r.get(3)?,
                        r.get(4)?,
                        r.get(5)?,
                        r.get(6)?,
                    ))
                },
            );
        if let Ok((tp, tc, tr, cost, model, provider, _)) = result {
            if tp > 0 || tc > 0 || cost > 0.0 {
                let (rate_p, rate_cached, rate_c, rate_reasoning) = crate::usage::pricing_for(&model, &provider);
                let _ = conn.execute(
                    "UPDATE session_history SET
                       tokens_prompt = ?1, tokens_completion = ?2, tokens_reasoning = ?3,
                       cost_usd = ?4, model = ?5, provider = ?6,
                       rate_prompt_per_1m = ?7, rate_cached_per_1m = ?8, rate_completion_per_1m = ?9, rate_reasoning_per_1m = ?10
                     WHERE session_id = ?11",
                    rusqlite::params![tp, tc, tr, cost, model, provider, rate_p, rate_cached, rate_c, rate_reasoning, &target_id],
                );
            }
        }
    }

    pub fn save_model_pricing(&self, list: &[(String, String, f64, f64, f64, f64, i64, String, String, String)]) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        for (id, provider, prompt, cached, comp, reasoning, supports_reasoning, date, effort, base_url) in list {
            let _ = conn.execute(
                "INSERT INTO model_pricing_cache (
                    model_id, provider, prompt_per_1m, cached_per_1m, completion_per_1m, reasoning_per_1m, supports_reasoning, date, effort, base_url, is_depricated, is_enabled, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 0, 1, datetime('now'))
                ON CONFLICT(model_id) DO UPDATE SET
                    provider = excluded.provider,
                    prompt_per_1m = excluded.prompt_per_1m,
                    cached_per_1m = excluded.cached_per_1m,
                    completion_per_1m = excluded.completion_per_1m,
                    reasoning_per_1m = excluded.reasoning_per_1m,
                    supports_reasoning = excluded.supports_reasoning,
                    date = excluded.date,
                    effort = excluded.effort,
                    base_url = excluded.base_url,
                    updated_at = datetime('now')",
                rusqlite::params![id, provider, prompt, cached, comp, reasoning, supports_reasoning, date, effort, base_url],
            );
        }
        Ok(())
    }

    pub fn get_cached_model_pricing(&self) -> Result<Vec<(String, String, f64, f64, f64, f64, i64, String, String, String)>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare("SELECT model_id, provider, prompt_per_1m, cached_per_1m, completion_per_1m, reasoning_per_1m, COALESCE(supports_reasoning, 0), COALESCE(date, ''), COALESCE(effort, '[]'), COALESCE(base_url, '') FROM model_pricing_cache")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok((
                    r.get(0)?,
                    r.get(1)?,
                    r.get(2)?,
                    r.get(3)?,
                    r.get(4)?,
                    r.get(5)?,
                    r.get(6)?,
                    r.get(7)?,
                    r.get(8)?,
                    r.get(9)?,
                ))
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    /// Queries the sum of usage previously recorded for an underlying conversation (by clean_sid or workspace/cli)
    /// excluding the current session_id, so resume sessions can record only the new delta.
    pub fn get_previous_session_usage(
        &self,
        clean_sid: &str,
        current_sid: &str,
        workspace_id: i64,
        cli: &str,
    ) -> (i64, i64, i64, f64) {
        let conn = match self.0.lock() {
            Ok(c) => c,
            Err(_) => return (0, 0, 0, 0.0),
        };

        // 1. Check usage_events already recorded for this canonical session_id (or clean_sid)
        let from_events: rusqlite::Result<(i64, i64, i64, f64)> = conn.query_row(
            "SELECT COALESCE(SUM(tokens_prompt), 0),
                    COALESCE(SUM(tokens_completion), 0),
                    COALESCE(SUM(tokens_reasoning), 0),
                    COALESCE(SUM(cost_usd), 0.0)
             FROM usage_events
             WHERE session_id = ?1 OR (length(?2) > 0 AND session_id = ?2)",
            rusqlite::params![current_sid, clean_sid],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        );
        if let Ok(t) = from_events {
            if t.0 > 0 || t.1 > 0 || t.3 > 0.0 {
                return t;
            }
        }

        // 2. Check session_history for this exact session_id
        let from_history: rusqlite::Result<(i64, i64, i64, f64)> = conn.query_row(
            "SELECT tokens_prompt,
                    tokens_completion,
                    tokens_reasoning,
                    cost_usd
             FROM session_history
             WHERE session_id = ?1",
            [current_sid],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        );
        if let Ok(t) = from_history {
            if t.0 > 0 || t.1 > 0 || t.3 > 0.0 {
                return t;
            }
        }

        // 3. Check session_history matching clean_sid
        if !clean_sid.is_empty() {
            let pattern = format!("%{}%", clean_sid);
            let res = conn.query_row(
                "SELECT COALESCE(SUM(tokens_prompt), 0),
                        COALESCE(SUM(tokens_completion), 0),
                        COALESCE(SUM(tokens_reasoning), 0),
                        COALESCE(SUM(cost_usd), 0.0)
                 FROM session_history
                 WHERE (session_id LIKE ?1 OR session_id = ?2) AND session_id != ?3 AND ended_at IS NOT NULL",
                rusqlite::params![&pattern, clean_sid, current_sid],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            );
            if let Ok(tuple) = res {
                if tuple.0 > 0 || tuple.1 > 0 || tuple.3 > 0.0 {
                    return tuple;
                }
            }
        }

        // 4. Fallback: get usage of the most recent ended session for this workspace and cli
        conn.query_row(
            "SELECT tokens_prompt,
                    tokens_completion,
                    tokens_reasoning,
                    cost_usd
             FROM session_history
             WHERE workspace_id = ?1 AND cli = ?2 AND session_id != ?3 AND ended_at IS NOT NULL
             ORDER BY id DESC LIMIT 1",
            rusqlite::params![workspace_id, cli, current_sid],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .unwrap_or((0, 0, 0, 0.0))
    }

    /// Accumulate cost for one chat turn → update chat_sessions row.
    pub fn update_chat_session_cost(
        &self,
        session_id: &str,
        tokens_prompt: i64,
        tokens_completion: i64,
        tokens_reasoning: i64,
        cost_usd: f64,
        model: &str,
        provider: &str,
    ) {
        let (rate_p, rate_cached, rate_c, rate_reasoning) = crate::usage::pricing_for(model, provider);
        let conn = self.0.lock().unwrap();
        let _ = conn.execute(
            "UPDATE chat_sessions SET
               tokens_prompt = tokens_prompt + ?1,
               tokens_completion = tokens_completion + ?2,
               tokens_reasoning = tokens_reasoning + ?3,
               cost_usd = cost_usd + ?4,
               model = ?5,
               provider = ?6,
               rate_prompt_per_1m = ?7,
               rate_cached_per_1m = ?8,
               rate_completion_per_1m = ?9,
               rate_reasoning_per_1m = ?10,
               updated_at = datetime('now')
             WHERE id = ?11",
            rusqlite::params![
                tokens_prompt,
                tokens_completion,
                tokens_reasoning,
                cost_usd,
                model,
                provider,
                rate_p,
                rate_cached,
                rate_c,
                rate_reasoning,
                session_id
            ],
        );
    }

    /// After a job run → store cost + session link on the job row.
    pub fn finalize_job_cost(&self, job_id: i64, session_id: &str) {
        let conn = self.0.lock().unwrap();
        let result: rusqlite::Result<(i64, f64)> = conn.query_row(
            "SELECT
                COALESCE(SUM(tokens_prompt + tokens_completion + tokens_reasoning), 0),
                COALESCE(SUM(cost_usd), 0.0)
             FROM usage_events WHERE session_id = ?",
            [session_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        );
        let (tokens, cost) = result.unwrap_or((0, 0.0));
        let _ = conn.execute(
            "UPDATE jobs SET last_run_cost_usd = ?1, last_run_tokens = ?2, last_run_session_id = ?3
             WHERE id = ?4",
            rusqlite::params![cost, tokens, session_id, job_id],
        );
    }

    /// List user-initiated CLI + chat sessions (job_id IS NULL) for the Sessions page.
    pub fn list_user_sessions(
        &self,
        workspace_id: Option<i64>,
    ) -> Result<Vec<SessionFeedItem>, String> {
        let conn = self.0.lock().unwrap();
        let mut items: Vec<SessionFeedItem> = Vec::new();

        // CLI sessions — exclude agent-triggered runs (agent_id IS NOT NULL goes to Activity tab)
        let cli_sql = if workspace_id.is_some() {
            "SELECT sh.session_id, sh.workspace_id, w.name, sh.cli, sh.provider, sh.model,
                    sh.last_output, sh.started_at, sh.started_at,
                    sh.tokens_prompt + sh.tokens_completion + sh.tokens_reasoning, sh.cost_usd, sh.agent_id,
                    sh.user_id, sh.rate_prompt_per_1m, sh.rate_cached_per_1m, sh.rate_completion_per_1m, sh.rate_reasoning_per_1m,
                    sh.tokens_prompt, sh.tokens_completion, sh.tokens_reasoning
             FROM session_history sh
             JOIN workspaces w ON w.id = sh.workspace_id
             WHERE sh.job_id IS NULL AND sh.agent_id IS NULL AND sh.workspace_id = ?1
               AND sh.cli != 'shell' AND sh.cli != '' AND sh.is_archived = 0
             ORDER BY sh.started_at DESC LIMIT 50"
        } else {
            "SELECT sh.session_id, sh.workspace_id, w.name, sh.cli, sh.provider, sh.model,
                    sh.last_output, sh.started_at, sh.started_at,
                    sh.tokens_prompt + sh.tokens_completion + sh.tokens_reasoning, sh.cost_usd, sh.agent_id,
                    sh.user_id, sh.rate_prompt_per_1m, sh.rate_cached_per_1m, sh.rate_completion_per_1m, sh.rate_reasoning_per_1m,
                    sh.tokens_prompt, sh.tokens_completion, sh.tokens_reasoning
             FROM session_history sh
             JOIN workspaces w ON w.id = sh.workspace_id
             WHERE sh.job_id IS NULL AND sh.agent_id IS NULL
               AND sh.cli != 'shell' AND sh.cli != '' AND sh.is_archived = 0
             ORDER BY sh.started_at DESC LIMIT 50"
        };
        {
            let mut stmt = conn.prepare(cli_sql).map_err(|e| e.to_string())?;
            let rows: Vec<SessionFeedItem> = if let Some(wid) = workspace_id {
                stmt.query_map([wid], Self::session_feed_cli_from_row)
            } else {
                stmt.query_map([], Self::session_feed_cli_from_row)
            }
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();
            items.extend(rows);
        }

        // Chat sessions — exclude agent-triggered runs
        let chat_sql = if workspace_id.is_some() {
            "SELECT cs.id, COALESCE(w.id, cs.workspace_id, 0), COALESCE(w.name, 'Workspace'), 'chat', cs.provider, cs.model,
                    (SELECT content FROM chat_messages m WHERE m.session_id = cs.id AND m.role = 'assistant'
                     ORDER BY m.id DESC LIMIT 1),
                    cs.created_at, cs.updated_at,
                    cs.tokens_prompt + cs.tokens_completion + cs.tokens_reasoning, cs.cost_usd, cs.job_id, cs.agent_id,
                    cs.user_id, cs.rate_prompt_per_1m, cs.rate_cached_per_1m, cs.rate_completion_per_1m, cs.rate_reasoning_per_1m,
                    cs.tokens_prompt, cs.tokens_completion, cs.tokens_reasoning
             FROM chat_sessions cs
             LEFT JOIN workspaces w ON (w.id = cs.workspace_id OR (w.project_id IS NOT NULL AND w.project_id = cs.project_id))
             WHERE cs.job_id IS NULL AND cs.agent_id IS NULL AND cs.is_archived = 0 AND (cs.workspace_id = ?1 OR w.id = ?1)
             ORDER BY cs.updated_at DESC LIMIT 50"
        } else {
            "SELECT cs.id, COALESCE(w.id, cs.workspace_id, 0), COALESCE(w.name, 'Workspace'), 'chat', cs.provider, cs.model,
                    (SELECT content FROM chat_messages m WHERE m.session_id = cs.id AND m.role = 'assistant'
                     ORDER BY m.id DESC LIMIT 1),
                    cs.created_at, cs.updated_at,
                    cs.tokens_prompt + cs.tokens_completion + cs.tokens_reasoning, cs.cost_usd, cs.job_id, cs.agent_id,
                    cs.user_id, cs.rate_prompt_per_1m, cs.rate_cached_per_1m, cs.rate_completion_per_1m, cs.rate_reasoning_per_1m,
                    cs.tokens_prompt, cs.tokens_completion, cs.tokens_reasoning
             FROM chat_sessions cs
             LEFT JOIN workspaces w ON (w.id = cs.workspace_id OR (w.project_id IS NOT NULL AND w.project_id = cs.project_id))
             WHERE cs.job_id IS NULL AND cs.agent_id IS NULL AND cs.is_archived = 0
             ORDER BY cs.updated_at DESC LIMIT 50"
        };
        {
            let mut stmt = conn.prepare(chat_sql).map_err(|e| e.to_string())?;
            let rows: Vec<SessionFeedItem> = if let Some(wid) = workspace_id {
                stmt.query_map([wid], Self::session_feed_chat_from_row)
            } else {
                stmt.query_map([], Self::session_feed_chat_from_row)
            }
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();
            items.extend(rows);
        }

        items.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
        Ok(items)
    }

    /// List job-triggered CLI sessions for the Tasks page expand.
    pub fn list_job_sessions(&self, job_id: i64) -> Result<Vec<SessionFeedItem>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare(
                "SELECT sh.session_id, sh.workspace_id, w.name, sh.cli, sh.provider, sh.model,
                        sh.last_output, sh.started_at, sh.started_at,
                        sh.tokens_prompt + sh.tokens_completion + sh.tokens_reasoning, sh.cost_usd, sh.agent_id,
                        sh.user_id, sh.rate_prompt_per_1m, sh.rate_cached_per_1m, sh.rate_completion_per_1m, sh.rate_reasoning_per_1m,
                        sh.tokens_prompt, sh.tokens_completion, sh.tokens_reasoning
                 FROM session_history sh
                 JOIN workspaces w ON w.id = sh.workspace_id
                 WHERE sh.job_id = ?1
                 ORDER BY sh.started_at DESC LIMIT 10",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([job_id], Self::session_feed_cli_from_row)
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();
        Ok(rows)
    }

    /// All job-triggered sessions across all workspaces (job_id IS NOT NULL AND agent_id IS NULL).
    /// Used by the Tasks page Activity tab.
    pub fn list_all_job_sessions(
        &self,
        workspace_id: Option<i64>,
    ) -> Result<Vec<SessionFeedItem>, String> {
        let conn = self.0.lock().unwrap();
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
                 WHERE sh.job_id IS NOT NULL AND sh.agent_id IS NULL
                   AND (?1 IS NULL OR sh.workspace_id = ?1)
                 ORDER BY sh.started_at DESC LIMIT 200",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([workspace_id], Self::session_feed_cli_from_row)
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();
        Ok(rows)
    }

    /// Get session linked to an inbox item via its job's last_run_session_id.
    pub fn get_inbox_session(&self, inbox_id: i64) -> Result<Option<SessionFeedItem>, String> {
        let conn = self.0.lock().unwrap();
        // Find job_id for inbox item, then look up job's last_run_session_id
        let job_id: Option<i64> = conn
            .query_row("SELECT job_id FROM inbox WHERE id = ?1", [inbox_id], |r| {
                r.get(0)
            })
            .unwrap_or(None);
        let Some(jid) = job_id else {
            return Ok(None);
        };
        let session_id: Option<String> = conn
            .query_row(
                "SELECT last_run_session_id FROM jobs WHERE id = ?1",
                [jid],
                |r| r.get(0),
            )
            .unwrap_or(None);
        let Some(sid) = session_id else {
            return Ok(None);
        };
        // Try CLI session first
        let cli_item = conn
            .query_row(
                "SELECT sh.session_id, sh.workspace_id, w.name, sh.cli, sh.provider, sh.model,
                    sh.last_output, sh.started_at, sh.started_at,
                    sh.tokens_prompt + sh.tokens_completion + sh.tokens_reasoning, sh.cost_usd, sh.agent_id,
                    sh.user_id, sh.rate_prompt_per_1m, sh.rate_cached_per_1m, sh.rate_completion_per_1m, sh.rate_reasoning_per_1m,
                    sh.tokens_prompt, sh.tokens_completion, sh.tokens_reasoning
             FROM session_history sh
             JOIN workspaces w ON w.id = sh.workspace_id
             WHERE sh.session_id = ?1",
                [&sid],
                Self::session_feed_cli_from_row,
            )
            .ok();
        if cli_item.is_some() {
            return Ok(cli_item);
        }

        // Fall back to chat session
        let chat_item = conn.query_row(
            "SELECT cs.id, COALESCE(w.id, cs.workspace_id, 0), COALESCE(w.name, 'Workspace'), 'chat', cs.provider, cs.model,
                    (SELECT content FROM chat_messages m WHERE m.session_id = cs.id AND m.role = 'assistant'
                     ORDER BY m.id DESC LIMIT 1),
                    cs.created_at, cs.updated_at,
                    cs.tokens_prompt + cs.tokens_completion + cs.tokens_reasoning, cs.cost_usd, cs.job_id, cs.agent_id,
                    cs.user_id, cs.rate_prompt_per_1m, cs.rate_cached_per_1m, cs.rate_completion_per_1m, cs.rate_reasoning_per_1m,
                    cs.tokens_prompt, cs.tokens_completion, cs.tokens_reasoning
             FROM chat_sessions cs
             LEFT JOIN workspaces w ON (w.id = cs.workspace_id OR (w.project_id IS NOT NULL AND w.project_id = cs.project_id))
             WHERE cs.id = ?1",
            [&sid],
            Self::session_feed_chat_from_row,
        )
        .ok();
        Ok(chat_item)
    }

    pub(crate) fn session_feed_cli_from_row(r: &rusqlite::Row) -> rusqlite::Result<SessionFeedItem> {
        let session_id: String = r.get(0)?;
        Ok(SessionFeedItem {
            id: session_id.clone(),
            session_type: "cli".into(),
            workspace_id: r.get(1)?,
            workspace_name: r.get(2)?,
            cli: r.get(3)?,
            provider: r.get::<_, String>(4).unwrap_or_default(),
            model: r.get::<_, String>(5).unwrap_or_default(),
            last_message_preview: r.get::<_, String>(6).unwrap_or_default(),
            started_at: r.get(7)?,
            updated_at: r.get(8)?,
            tokens_total: r.get::<_, i64>(9).unwrap_or(0),
            cost_usd: r.get::<_, f64>(10).unwrap_or(0.0),
            job_id: None,
            agent_id: r.get::<_, Option<String>>(11).unwrap_or(None),
            user_id: r.get::<_, Option<String>>(12).unwrap_or(None),
            resume_id: session_id,
            rate_prompt_per_1m: r.get(13).ok(),
            rate_cached_per_1m: r.get(14).ok(),
            rate_completion_per_1m: r.get(15).ok(),
            rate_reasoning_per_1m: r.get(16).ok(),
            tokens_prompt: r.get::<_, i64>(17).unwrap_or(0),
            tokens_completion: r.get::<_, i64>(18).unwrap_or(0),
            tokens_reasoning: r.get::<_, i64>(19).unwrap_or(0),
        })
    }

    pub(crate) fn session_feed_chat_from_row(r: &rusqlite::Row) -> rusqlite::Result<SessionFeedItem> {
        let id: String = r.get(0)?;
        Ok(SessionFeedItem {
            id: id.clone(),
            session_type: "chat".into(),
            workspace_id: r.get(1)?,
            workspace_name: r.get(2)?,
            cli: r.get(3)?,
            provider: r.get::<_, String>(4).unwrap_or_default(),
            model: r.get::<_, String>(5).unwrap_or_default(),
            last_message_preview: r.get::<_, String>(6).unwrap_or_default(),
            started_at: r.get(7)?,
            updated_at: r.get(8)?,
            tokens_total: r.get::<_, i64>(9).unwrap_or(0),
            cost_usd: r.get::<_, f64>(10).unwrap_or(0.0),
            job_id: r.get(11).unwrap_or(None),
            agent_id: r.get::<_, Option<String>>(12).unwrap_or(None),
            user_id: r.get::<_, Option<String>>(13).unwrap_or(None),
            resume_id: id,
            rate_prompt_per_1m: r.get(14).ok(),
            rate_cached_per_1m: r.get(15).ok(),
            rate_completion_per_1m: r.get(16).ok(),
            rate_reasoning_per_1m: r.get(17).ok(),
            tokens_prompt: r.get::<_, i64>(18).unwrap_or(0),
            tokens_completion: r.get::<_, i64>(19).unwrap_or(0),
            tokens_reasoning: r.get::<_, i64>(20).unwrap_or(0),
        })
    }

    fn chat_message_from_row(r: &rusqlite::Row) -> rusqlite::Result<ChatMessage> {
        Ok(ChatMessage {
            id: r.get(0)?,
            session_id: r.get(1)?,
            project_id: r.get(2)?,
            role: r.get(3)?,
            content: r.get(4)?,
            provider: r.get(5)?,
            model: r.get(6)?,
            user_id: r.get(7).ok(),
            created_at: r.get(8)?,
        })
    }

    pub(crate) fn chat_session_from_row(r: &rusqlite::Row) -> rusqlite::Result<ChatSession> {
        Ok(ChatSession {
            id: r.get(0)?,
            project_id: r.get(1)?,
            name: r.get(2)?,
            is_star: r.get::<_, i64>(3)? != 0,
            created_at: r.get(4)?,
            updated_at: r.get(5)?,
            message_count: r.get(6)?,
            last_at: r.get(7)?,
            preview: r.get(8)?,
            first_user: r.get(9)?,
            provider: r.get(10)?,
            model: r.get(11)?,
            user_id: r.get(12).ok(),
            workspace_id: r.get(13).ok(),
            tokens_prompt: r.get::<_, i64>(14).unwrap_or(0),
            tokens_completion: r.get::<_, i64>(15).unwrap_or(0),
            tokens_reasoning: r.get::<_, i64>(16).unwrap_or(0),
            cost_usd: r.get::<_, f64>(17).unwrap_or(0.0),
            rate_prompt_per_1m: r.get(18).ok(),
            rate_cached_per_1m: r.get(19).ok(),
            rate_completion_per_1m: r.get(20).ok(),
            rate_reasoning_per_1m: r.get(21).ok(),
            is_archived: r.get::<_, Option<i64>>(22)?.map(|v| v != 0).unwrap_or(false),
            worktree_id: r.get(23).ok(),
            agent_id: r.get(24).ok(),
            channel: r.get(25).ok(),
            archived_at: r.get(26).ok(),
            device_id: r.get(27).ok(),
        })
    }

    pub(crate) const CHAT_SESSION_SELECT: &'static str =
        "SELECT s.id, s.project_id, s.name, s.is_star, s.created_at, s.updated_at,
            (SELECT COUNT(*) FROM chat_messages m WHERE m.session_id = s.id),
            (SELECT created_at FROM chat_messages m WHERE m.session_id = s.id ORDER BY m.id DESC LIMIT 1),
            (SELECT content FROM chat_messages m WHERE m.session_id = s.id ORDER BY m.id DESC LIMIT 1),
            (SELECT content FROM chat_messages m WHERE m.session_id = s.id AND m.role = 'user' ORDER BY m.id ASC LIMIT 1),
            COALESCE((SELECT provider FROM chat_messages m WHERE m.session_id = s.id AND m.provider IS NOT NULL ORDER BY m.id DESC LIMIT 1), s.provider),
            COALESCE((SELECT model FROM chat_messages m WHERE m.session_id = s.id AND m.model IS NOT NULL ORDER BY m.id DESC LIMIT 1), s.model),
            s.user_id,
            s.workspace_id,
            s.tokens_prompt,
            s.tokens_completion,
            s.tokens_reasoning,
            s.cost_usd,
            s.rate_prompt_per_1m,
            s.rate_cached_per_1m,
            s.rate_completion_per_1m,
            s.rate_reasoning_per_1m,
            s.is_archived,
            s.worktree_id,
            s.agent_id,
            s.channel,
            s.archived_at,
            s.device_id
         FROM chat_sessions s";

    #[allow(dead_code)]
    pub fn create_chat_session(&self, project_id: &str) -> Result<ChatSession, String> {
        self.create_chat_session_with_worktree(project_id, None)
    }

    pub fn create_chat_session_with_worktree(&self, project_id: &str, worktree_id: Option<&str>) -> Result<ChatSession, String> {
        let user_id = self.current_user_id();
        let device_id = self.get_or_create_device_id();
        let conn = self.0.lock().unwrap();
        let id = ulid::Ulid::new().to_string();
        conn.execute(
            "INSERT INTO chat_sessions (id, workspace_id, project_id, user_id, worktree_id, device_id) 
             VALUES (?1, (SELECT id FROM workspaces WHERE project_id = ?2 LIMIT 1), ?2, ?3, ?4, ?5)",
            rusqlite::params![id, project_id, user_id, worktree_id, device_id],
        )
        .map_err(|e| e.to_string())?;
        conn.query_row(
            &format!("{} WHERE s.id = ?1", Self::CHAT_SESSION_SELECT),
            [&id],
            Self::chat_session_from_row,
        )
        .map_err(|e| e.to_string())
    }

    pub fn get_chat_session(&self, id: &str) -> Result<ChatSession, String> {
        let conn = self.0.lock().unwrap();
        conn.query_row(
            &format!("{} WHERE s.id = ?1", Self::CHAT_SESSION_SELECT),
            [id],
            Self::chat_session_from_row,
        )
        .map_err(|e| e.to_string())
    }

    pub fn list_chat_sessions(&self, project_id: &str) -> Result<Vec<ChatSession>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare(&format!(
                "{} WHERE s.project_id = ?1 AND s.is_archived = 0 ORDER BY s.is_star DESC, s.updated_at DESC",
                Self::CHAT_SESSION_SELECT
            ))
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([project_id], Self::chat_session_from_row)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }

    pub fn add_chat_message(
        &self,
        session_id: &str,
        role: &str,
        content: &str,
        provider: Option<&str>,
        model: Option<&str>,
    ) -> Result<ChatMessage, String> {
        let user_id = self.current_user_id();
        let conn = self.0.lock().unwrap();
        let project_id: String = conn
            .query_row(
                "SELECT project_id FROM chat_sessions WHERE id = ?1",
                [session_id],
                |r| r.get(0),
            )
            .map_err(|_| "chat session not found".to_string())?;
        conn.execute(
            "INSERT INTO chat_messages (session_id, project_id, role, content, provider, model, user_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            rusqlite::params![session_id, project_id, role, content, provider, model, user_id],
        )
        .map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE chat_sessions SET updated_at = datetime('now') WHERE id = ?1",
            [session_id],
        )
        .map_err(|e| e.to_string())?;
        let id = conn.last_insert_rowid();
        conn.query_row(
            "SELECT id, session_id, project_id, role, content, provider, model, user_id, created_at
             FROM chat_messages WHERE id = ?1",
            [id],
            Self::chat_message_from_row,
        )
        .map_err(|e| e.to_string())
    }

    pub fn delete_chat_message(&self, id: i64) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute("DELETE FROM chat_messages WHERE id = ?1", [id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_chat_messages(&self, session_id: &str) -> Result<Vec<ChatMessage>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare(
                "SELECT id, session_id, project_id, role, content, provider, model, user_id, created_at
                 FROM chat_messages WHERE session_id = ?1 ORDER BY id",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([session_id], Self::chat_message_from_row)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }

    pub fn rename_chat_session(&self, id: &str, name: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let trimmed = name.trim();
        let value: Option<&str> = if trimmed.is_empty() {
            None
        } else {
            Some(trimmed)
        };
        conn.execute(
            "UPDATE chat_sessions SET name = ?2 WHERE id = ?1",
            rusqlite::params![id, value],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn star_chat_session(&self, id: &str, is_star: bool) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE chat_sessions SET is_star = ?2 WHERE id = ?1",
            rusqlite::params![id, if is_star { 1 } else { 0 }],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_chat_session(&self, id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let (cost, tokens, msg_count): (f64, i64, i64) = conn
            .query_row(
                "SELECT cost_usd, (tokens_prompt + tokens_completion + tokens_reasoning),
                        (SELECT COUNT(*) FROM chat_messages WHERE session_id = ?1)
                 FROM chat_sessions WHERE id = ?1",
                [id],
                |r| Ok((r.get(0).unwrap_or(0.0), r.get(1).unwrap_or(0), r.get(2).unwrap_or(0))),
            )
            .unwrap_or((0.0, 0, 0));

        if cost <= 0.0 && tokens <= 0 && msg_count == 0 {
            // Completely empty session ($0, 0 tokens, 0 messages) -> hard delete fully
            conn.execute("DELETE FROM chat_messages WHERE session_id = ?1", [id])
                .map_err(|e| e.to_string())?;
            conn.execute("DELETE FROM chat_sessions WHERE id = ?1", [id])
                .map_err(|e| e.to_string())?;
        } else {
            // Has messages or analytics cost -> soft delete (is_archived = 1) so session calculations never break
            conn.execute("UPDATE chat_sessions SET is_archived = 1, archived_at = datetime('now') WHERE id = ?1", [id])
                .map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    /// Archive a session (bot or ordinary). Sets is_archived = 1 and archived_at = now.
    /// Preserves rows, messages, log files, and all usage_events.
    pub fn archive_session(&self, session_id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE chat_sessions SET is_archived = 1, archived_at = ?2 WHERE id = ?1",
            rusqlite::params![session_id, now],
        )
        .map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE session_history SET is_archived = 1, archived_at = ?2 WHERE session_id = ?1 OR CAST(id AS TEXT) = ?1",
            rusqlite::params![session_id, now],
        )
        .map_err(|e| e.to_string())?;
        let _ = conn.execute(
            "UPDATE project_sessions SET is_archived = 1, archived_at = ?2 WHERE session_id = ?1 OR file_path LIKE '%/' || ?1 || '.md' OR file_path LIKE '%' || ?1 || '%'",
            rusqlite::params![session_id, now],
        );
        let _ = conn.execute(
            "UPDATE sessions SET is_archived = 1, archived_at = ?2 WHERE session_id = ?1",
            rusqlite::params![session_id, now],
        );
        Ok(())
    }

    /// Restore an archived session back into active state.
    pub fn restore_session(&self, session_id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE chat_sessions SET is_archived = 0, archived_at = NULL WHERE id = ?1",
            [session_id],
        )
        .map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE session_history SET is_archived = 0, archived_at = NULL WHERE session_id = ?1 OR CAST(id AS TEXT) = ?1",
            [session_id],
        )
        .map_err(|e| e.to_string())?;
        let _ = conn.execute(
            "UPDATE project_sessions SET is_archived = 0, archived_at = NULL WHERE session_id = ?1 OR file_path LIKE '%/' || ?1 || '.md' OR file_path LIKE '%' || ?1 || '%'",
            [session_id],
        );
        let _ = conn.execute(
            "UPDATE sessions SET is_archived = 0, archived_at = NULL WHERE session_id = ?1",
            [session_id],
        );
        Ok(())
    }

    /// Permanent delete: removes the session and its messages, removes
    /// .superconsole/sessions/<id>.md and its file_bodies row, but NEVER touches
    /// usage_events or agent_usage.
    pub fn delete_session_permanently(&self, session_id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let safe_session_id = session_id.replace(':', "_");

        // 1. Collect workspace paths to remove markdown files (.superconsole/sessions/<id>.md).
        // A rejected id (e.g. containing path separators or traversal) skips only the file removal; DB delete still completes.
        let is_safe_filename = !session_id.is_empty()
            && !session_id.contains('/')
            && !session_id.contains('\\')
            && !session_id.contains("..")
            && session_id.chars().all(|c| c.is_alphanumeric() || c == '-' || c == '_' || c == ':');

        if is_safe_filename {
            let mut ws_ids: Vec<i64> = Vec::new();
            if let Ok(mut stmt) = conn.prepare("SELECT workspace_id FROM project_sessions WHERE session_id = ?1") {
                if let Ok(rows) = stmt.query_map([session_id], |r| r.get::<_, i64>(0)) {
                    for w in rows.flatten() { ws_ids.push(w); }
                }
            }
            if let Ok(mut stmt) = conn.prepare("SELECT workspace_id FROM sessions WHERE session_id = ?1") {
                if let Ok(rows) = stmt.query_map([session_id], |r| r.get::<_, i64>(0)) {
                    for w in rows.flatten() { ws_ids.push(w); }
                }
            }
            if let Ok(ws) = conn.query_row("SELECT workspace_id FROM chat_sessions WHERE id = ?1", [session_id], |r| r.get::<_, i64>(0)) {
                ws_ids.push(ws);
            }
            ws_ids.sort();
            ws_ids.dedup();

            for wid in ws_ids {
                if let Ok(path) = conn.query_row("SELECT path FROM workspaces WHERE id = ?1", [wid], |r| r.get::<_, String>(0)) {
                    // Delete safe name
                    let rel_safe = format!(".superconsole/sessions/{}.md", safe_session_id);
                    if let Ok(md_file) = crate::files::resolve(&path, &rel_safe) {
                        let _ = std::fs::remove_file(md_file);
                    }
                    // Also clean up legacy colon file if name differed
                    if safe_session_id != session_id {
                        let rel_raw = format!(".superconsole/sessions/{}.md", session_id);
                        if let Ok(md_file) = crate::files::resolve(&path, &rel_raw) {
                            let _ = std::fs::remove_file(md_file);
                        }
                    }
                }
            }
        }

        // 2. Delete file_bodies row(s) for the session (a tombstone for sync)
        let rel1_safe = format!("sessions/{}.md", safe_session_id);
        let rel2_safe = format!(".superconsole/sessions/{}.md", safe_session_id);
        let rel1_raw = format!("sessions/{}.md", session_id);
        let rel2_raw = format!(".superconsole/sessions/{}.md", session_id);
        let _ = conn.execute(
            "DELETE FROM file_bodies WHERE rel_path = ?1 OR rel_path = ?2 OR rel_path = ?3 OR rel_path = ?4 OR rel_path LIKE ?5 OR rel_path LIKE ?6",
            rusqlite::params![
                rel1_safe,
                rel2_safe,
                rel1_raw,
                rel2_raw,
                format!("%/{}.md", safe_session_id),
                format!("%/{}.md", session_id)
            ],
        );

        // 3. Remove from session tables, but NEVER touch usage_events or agent_usage
        conn.execute("DELETE FROM chat_messages WHERE session_id = ?1", [session_id])
            .map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM chat_sessions WHERE id = ?1", [session_id])
            .map_err(|e| e.to_string())?;
        conn.execute(
            "DELETE FROM session_history WHERE session_id = ?1 OR CAST(id AS TEXT) = ?1",
            [session_id],
        )
        .map_err(|e| e.to_string())?;
        let _ = conn.execute("DELETE FROM project_sessions WHERE session_id = ?1", [session_id]);
        let _ = conn.execute("DELETE FROM sessions WHERE session_id = ?1", [session_id]);
        Ok(())
    }

    /// List archived chat sessions for a project.
    pub fn list_archived_chat_sessions(&self, project_id: &str) -> Result<Vec<ChatSession>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare(&format!(
                "{} WHERE s.project_id = ?1 AND s.is_archived = 1 ORDER BY s.archived_at DESC, s.updated_at DESC",
                Self::CHAT_SESSION_SELECT
            ))
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([project_id], Self::chat_session_from_row)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }

    /// Atomically replace all chat_messages for a session with the compacted set.
    /// Runs inside a transaction: deletes all old messages, inserts the compacted list
    /// (preserving role/content), then bumps the session's updated_at.
    pub fn replace_chat_messages_with_compacted(
        &self,
        session_id: &str,
        messages: &[crate::chat::ChatMsg],
    ) -> Result<(), String> {
        let user_id = self.current_user_id();
        let conn = self.0.lock().unwrap();
        let project_id: String = conn
            .query_row(
                "SELECT project_id FROM chat_sessions WHERE id = ?1",
                [session_id],
                |r| r.get(0),
            )
            .map_err(|_| "chat session not found".to_string())?;

        conn.execute(
            "DELETE FROM chat_messages WHERE session_id = ?1",
            [session_id],
        )
        .map_err(|e| e.to_string())?;

        for msg in messages {
            conn.execute(
                "INSERT INTO chat_messages (session_id, project_id, role, content, user_id) VALUES (?1, ?2, ?3, ?4, ?5)",
                rusqlite::params![session_id, project_id, msg.role, msg.content, user_id],
            )
            .map_err(|e| e.to_string())?;
        }

        conn.execute(
            "UPDATE chat_sessions SET updated_at = datetime('now') WHERE id = ?1",
            [session_id],
        )
        .map_err(|e| e.to_string())?;

        Ok(())
    }

    pub fn move_chat_session(&self, id: &str, to_project: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE chat_sessions SET project_id = ?2 WHERE id = ?1",
            rusqlite::params![id, to_project],
        )
        .map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE chat_messages SET project_id = ?2 WHERE session_id = ?1",
            rusqlite::params![id, to_project],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn extract_file_name(file_path: &str) -> &str {
        extract_file_name(file_path)
    }

    // ── Session log files (Phase B / 3-Tier Hierarchy) ────────────────────────

    pub fn insert_session_log(
        &self,
        workspace_id: i64,
        id: &str,
        file_path: &str,
        agent_id: Option<&str>,
        session_id: Option<&str>,
        date: &str,
        agent_name: &str,
        model: &str,
        cost_usd: f64,
        tokens: i64,
        summary: &str,
    ) -> Result<SessionLogFile, String> {
        let user_id = self.current_user_id();
        let conn = self.0.lock().unwrap();
        let file_name = extract_file_name(file_path);

        // Insert into project_sessions
        conn.execute(
            "INSERT INTO project_sessions
               (id, workspace_id, file_path, file_name, agent_id, session_id, date,
                agent_name, model, cost_usd, tokens, summary, user_id)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13)
             ON CONFLICT(workspace_id, file_name) DO UPDATE SET
               summary = excluded.summary,
               file_path = excluded.file_path,
               agent_name = excluded.agent_name,
               agent_id = COALESCE(excluded.agent_id, project_sessions.agent_id),
               model = excluded.model,
               cost_usd = excluded.cost_usd,
               tokens = excluded.tokens,
               date = excluded.date",
            rusqlite::params![
                id,
                workspace_id,
                file_path,
                file_name,
                agent_id,
                session_id,
                date,
                agent_name,
                model,
                cost_usd,
                tokens,
                summary,
                user_id
            ],
        )
        .map_err(|e| e.to_string())?;

        // Also dual-write to legacy sessions table for backward compatibility
        let _ = conn.execute(
            "INSERT INTO sessions
               (id, workspace_id, file_path, file_name, agent_id, session_id, date,
                agent_name, model, cost_usd, tokens, summary, user_id)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13)
             ON CONFLICT(workspace_id, file_name) DO UPDATE SET
               summary = excluded.summary,
               file_path = excluded.file_path,
               agent_name = excluded.agent_name,
               agent_id = COALESCE(excluded.agent_id, sessions.agent_id),
               model = excluded.model,
               cost_usd = excluded.cost_usd,
               tokens = excluded.tokens,
               date = excluded.date",
            rusqlite::params![
                id,
                workspace_id,
                file_path,
                file_name,
                agent_id,
                session_id,
                date,
                agent_name,
                model,
                cost_usd,
                tokens,
                summary,
                user_id
            ],
        );

        let created_at: String = conn
            .query_row(
                "SELECT created_at FROM project_sessions WHERE workspace_id = ?1 AND file_name = ?2",
                rusqlite::params![workspace_id, file_name],
                |r| r.get(0),
            )
            .or_else(|_| {
                conn.query_row(
                    "SELECT created_at FROM project_sessions WHERE id = ?1",
                    [id],
                    |r| r.get(0),
                )
            })
            .map_err(|e| e.to_string())?;
        let actual_id: String = conn
            .query_row(
                "SELECT id FROM project_sessions WHERE workspace_id = ?1 AND file_name = ?2",
                rusqlite::params![workspace_id, file_name],
                |r| r.get(0),
            )
            .unwrap_or_else(|_| id.to_string());
        Ok(SessionLogFile {
            id: actual_id,
            workspace_id,
            file_path: file_path.to_string(),
            file_name: file_name.to_string(),
            agent_id: agent_id.map(|s| s.to_string()),
            session_id: session_id.map(|s| s.to_string()),
            date: date.to_string(),
            agent_name: agent_name.to_string(),
            model: model.to_string(),
            cost_usd,
            tokens,
            summary: summary.to_string(),
            cloud_id: None,
            user_id,
            created_at,
        })
    }


    pub fn save_compaction_summary(
        &self,
        session_id: &str,
        workspace_id: i64,
        summary: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let _ = conn.execute(
            "UPDATE chat_sessions SET compaction_summary = ?1 WHERE id = ?2",
            rusqlite::params![summary, session_id],
        );
        let _ = conn.execute(
            "INSERT OR IGNORE INTO chat_sessions (id, workspace_id, project_id, compaction_summary) \
             VALUES (?1, ?2, 'local', ?3)",
            rusqlite::params![session_id, workspace_id, summary],
        );
        Ok(())
    }

    pub fn upsert_session_log(
        &self,
        session_id: &str,
        workspace_id: i64,
        file_path: &str,
        summary: &str,
    ) -> Result<(), String> {
        // If file_path is empty, this is an internal compaction summary -> store ONLY in local-only chat_sessions!
        // project_sessions and sessions rows are strictly created only for saved logs (when file_path is non-empty).
        if file_path.trim().is_empty() {
            return self.save_compaction_summary(session_id, workspace_id, summary);
        }

        let user_id = self.current_user_id();
        let conn = self.0.lock().unwrap();
        let date = chrono::Utc::now().format("%Y-%m-%d").to_string();

        let agent_name: String = conn
            .query_row(
                "SELECT COALESCE(agent_id, 'chat') FROM chat_sessions WHERE id = ?1",
                rusqlite::params![session_id],
                |r| r.get(0),
            )
            .unwrap_or_else(|_| "chat".to_string());
        let agent_id = if agent_name == "chat" { None } else { Some(agent_name.clone()) };

        let file_name = extract_file_name(file_path);

        conn.execute(
            "INSERT INTO project_sessions \
             (id, workspace_id, file_path, file_name, session_id, date, agent_name, agent_id, model, cost_usd, tokens, summary, user_id) \
             VALUES (?1, ?2, ?3, ?4, ?1, ?5, ?6, ?7, '', 0.0, 0, ?8, ?9) \
             ON CONFLICT(workspace_id, file_name) DO UPDATE SET \
             summary = excluded.summary, file_path = excluded.file_path, agent_name = excluded.agent_name, agent_id = excluded.agent_id",
            rusqlite::params![session_id, workspace_id, file_path, file_name, date, agent_name, agent_id, summary, user_id],
        )
        .map_err(|e| e.to_string())?;

        // Dual-write to sessions for legacy compatibility
        let _ = conn.execute(
            "INSERT INTO sessions \
             (id, workspace_id, file_path, file_name, session_id, date, agent_name, agent_id, model, cost_usd, tokens, summary, user_id) \
             VALUES (?1, ?2, ?3, ?4, ?1, ?5, ?6, ?7, '', 0.0, 0, ?8, ?9) \
             ON CONFLICT(workspace_id, file_name) DO UPDATE SET \
             summary = excluded.summary, file_path = excluded.file_path, agent_name = excluded.agent_name, agent_id = excluded.agent_id",
            rusqlite::params![session_id, workspace_id, file_path, file_name, date, agent_name, agent_id, summary, user_id],
        );

        Ok(())
    }

    /// Retrieve the most recent session compaction summary for a bot.
    /// Archived sessions are skipped, so they do not seed new sessions.
    pub fn get_latest_bot_compaction_summary(
        &self,
        workspace_id: i64,
        agent_name: &str,
    ) -> Option<String> {
        let conn = self.0.lock().unwrap();
        // 1. Check local-only chat_sessions.compaction_summary first
        let local_summary: Option<String> = conn
            .query_row(
                "SELECT compaction_summary FROM chat_sessions \
                 WHERE workspace_id = ?1 AND (agent_id = ?2 OR name = ?2) AND compaction_summary != '' \
                   AND is_archived = 0 \
                 ORDER BY updated_at DESC, created_at DESC LIMIT 1",
                rusqlite::params![workspace_id, agent_name],
                |r| r.get(0),
            )
            .optional()
            .unwrap_or(None)
            .filter(|s: &String| !s.trim().is_empty());

        if local_summary.is_some() {
            return local_summary;
        }

        // 2. Fall back to saved session logs in project_sessions (only if on-demand log was saved)
        conn.query_row(
            "SELECT summary FROM project_sessions
             WHERE workspace_id = ?1 AND (agent_name = ?2 OR agent_id = ?2) AND summary != ''
               AND is_archived = 0
               AND (session_id IS NULL OR session_id NOT IN (
                   SELECT id FROM chat_sessions WHERE is_archived = 1
                   UNION
                   SELECT session_id FROM session_history WHERE is_archived = 1
               ))
             ORDER BY date DESC, created_at DESC LIMIT 1",
            rusqlite::params![workspace_id, agent_name],
            |r| r.get(0),
        )
        .ok()
        .filter(|s: &String| !s.trim().is_empty())
    }

    pub fn list_session_logs(&self, workspace_id: i64) -> Vec<SessionLogFile> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT id, workspace_id, file_path, agent_id, session_id, date,
                    agent_name, model, cost_usd, tokens, summary, cloud_id, created_at, user_id
             FROM project_sessions
             WHERE workspace_id = ?1
             ORDER BY date DESC, created_at DESC",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map([workspace_id], |r| {
            let fp: String = r.get(2)?;
            let fn_str = extract_file_name(&fp).to_string();
            Ok(SessionLogFile {
                id: r.get(0)?,
                workspace_id: r.get(1)?,
                file_path: fp,
                file_name: fn_str,
                agent_id: r.get(3)?,
                session_id: r.get(4)?,
                date: r.get(5)?,
                agent_name: r.get(6)?,
                model: r.get(7)?,
                cost_usd: r.get(8)?,
                tokens: r.get(9)?,
                summary: r.get(10)?,
                cloud_id: r.get(11)?,
                created_at: r.get(12)?,
                user_id: r.get(13).ok(),
            })
        });
        match rows {
            Ok(iter) => {
                let items: Vec<SessionLogFile> = iter.flatten().collect();
                if !items.is_empty() {
                    return items;
                }
                // Fallback to legacy sessions if project_sessions has nothing yet
                if let Ok(mut legacy_stmt) = conn.prepare(
                    "SELECT id, workspace_id, file_path, agent_id, session_id, date,
                            agent_name, model, cost_usd, tokens, summary, cloud_id, created_at, user_id
                     FROM sessions
                     WHERE workspace_id = ?1
                     ORDER BY date DESC, created_at DESC",
                ) {
                    let leg_rows = legacy_stmt.query_map([workspace_id], |r| {
                        let fp: String = r.get(2)?;
                        let fn_str = extract_file_name(&fp).to_string();
                        Ok(SessionLogFile {
                            id: r.get(0)?,
                            workspace_id: r.get(1)?,
                            file_path: fp,
                            file_name: fn_str,
                            agent_id: r.get(3)?,
                            session_id: r.get(4)?,
                            date: r.get(5)?,
                            agent_name: r.get(6)?,
                            model: r.get(7)?,
                            cost_usd: r.get(8)?,
                            tokens: r.get(9)?,
                            summary: r.get(10)?,
                            cloud_id: r.get(11)?,
                            created_at: r.get(12)?,
                            user_id: r.get(13).ok(),
                        })
                    });
                    if let Ok(leg_iter) = leg_rows {
                        return leg_iter.flatten().collect();
                    }
                }
                Vec::new()
            }
            Err(_) => Vec::new(),
        }
    }

    pub fn delete_session_log_file(&self, id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let _ = conn.execute("DELETE FROM project_sessions WHERE id = ?1", [id]);
        let _ = conn.execute("DELETE FROM sessions WHERE id = ?1", [id]);
        Ok(())
    }

    #[allow(dead_code)]
    pub fn get_session_log_by_session_id(&self, session_id: &str) -> Option<SessionLogFile> {
        let conn = self.0.lock().unwrap();
        if let Ok(res) = conn.query_row(
            "SELECT id, workspace_id, file_path, agent_id, session_id, date,
                    agent_name, model, cost_usd, tokens, summary, cloud_id, created_at, user_id
             FROM project_sessions WHERE session_id = ?1 LIMIT 1",
            [session_id],
            |r| {
                let fp: String = r.get(2)?;
                let fn_str = extract_file_name(&fp).to_string();
                Ok(SessionLogFile {
                    id: r.get(0)?,
                    workspace_id: r.get(1)?,
                    file_path: fp,
                    file_name: fn_str,
                    agent_id: r.get(3)?,
                    session_id: r.get(4)?,
                    date: r.get(5)?,
                    agent_name: r.get(6)?,
                    model: r.get(7)?,
                    cost_usd: r.get(8)?,
                    tokens: r.get(9)?,
                    summary: r.get(10)?,
                    cloud_id: r.get(11)?,
                    created_at: r.get(12)?,
                    user_id: r.get(13).ok(),
                })
            },
        ) {
            return Some(res);
        }

        conn.query_row(
            "SELECT id, workspace_id, file_path, agent_id, session_id, date,
                    agent_name, model, cost_usd, tokens, summary, cloud_id, created_at, user_id
             FROM sessions WHERE session_id = ?1 LIMIT 1",
            [session_id],
            |r| {
                let fp: String = r.get(2)?;
                let fn_str = extract_file_name(&fp).to_string();
                Ok(SessionLogFile {
                    id: r.get(0)?,
                    workspace_id: r.get(1)?,
                    file_path: fp,
                    file_name: fn_str,
                    agent_id: r.get(3)?,
                    session_id: r.get(4)?,
                    date: r.get(5)?,
                    agent_name: r.get(6)?,
                    model: r.get(7)?,
                    cost_usd: r.get(8)?,
                    tokens: r.get(9)?,
                    summary: r.get(10)?,
                    cloud_id: r.get(11)?,
                    created_at: r.get(12)?,
                    user_id: r.get(13).ok(),
                })
            },
        )
        .ok()
    }

    // ── Org Sessions (Org Scope) ─────────────────────────────────────────────

    #[allow(dead_code)]
    pub fn list_org_session_logs(&self, org_id: &str) -> Vec<OrgSessionLogRow> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT id, org_id, project_id, session_id, date,
                    agent_name, model, cost_usd, tokens, summary, user_id, created_at, file_name
             FROM org_sessions
             WHERE org_id = ?1
             ORDER BY date DESC, created_at DESC",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map([org_id], |r| {
            let fn_str: String = r.get::<_, Option<String>>(12)?.unwrap_or_else(|| {
                let d: String = r.get(4).unwrap_or_default();
                let s: Option<String> = r.get(3).ok();
                let id: String = r.get(0).unwrap_or_default();
                format!("{}-{}.md", d, s.unwrap_or(id))
            });
            Ok(OrgSessionLogRow {
                id: r.get(0)?,
                org_id: r.get(1)?,
                file_name: fn_str,
                project_id: r.get(2)?,
                session_id: r.get(3)?,
                date: r.get(4)?,
                agent_name: r.get(5)?,
                model: r.get(6)?,
                cost_usd: r.get(7)?,
                tokens: r.get(8)?,
                summary: r.get(9)?,
                user_id: r.get(10).ok(),
                created_at: r.get(11)?,
            })
        });
        match rows {
            Ok(iter) => iter.flatten().collect(),
            Err(_) => Vec::new(),
        }
    }

    #[allow(dead_code)]
    pub fn insert_org_session_log(
        &self,
        id: &str,
        org_id: &str,
        file_path: &str,
        project_id: Option<&str>,
        session_id: Option<&str>,
        date: &str,
        agent_name: &str,
        model: &str,
        cost_usd: f64,
        tokens: i64,
        summary: &str,
    ) -> Result<OrgSessionLogRow, String> {
        let base_name = extract_file_name(file_path);
        let file_name = if base_name.is_empty() {
            format!("{}-{}.md", date, session_id.unwrap_or(id))
        } else {
            base_name.to_string()
        };
        self.insert_org_session_log_with_file_name(
            id,
            org_id,
            &file_name,
            project_id,
            session_id,
            date,
            agent_name,
            model,
            cost_usd,
            tokens,
            summary,
        )
    }

    #[allow(dead_code)]
    pub fn insert_org_session_log_with_file_name(
        &self,
        id: &str,
        org_id: &str,
        file_name: &str,
        project_id: Option<&str>,
        session_id: Option<&str>,
        date: &str,
        agent_name: &str,
        model: &str,
        cost_usd: f64,
        tokens: i64,
        summary: &str,
    ) -> Result<OrgSessionLogRow, String> {
        let user_id = self.current_user_id();
        let conn = self.0.lock().unwrap();
        let file_name = extract_file_name(file_name);
        conn.execute(
            "INSERT INTO org_sessions
                (id, org_id, file_name, project_id, session_id, date, agent_name, model, cost_usd, tokens, summary, user_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
             ON CONFLICT(org_id, file_name) DO UPDATE SET
               summary = excluded.summary,
               agent_name = excluded.agent_name,
               model = excluded.model,
               cost_usd = excluded.cost_usd,
               tokens = excluded.tokens,
               date = excluded.date",
            rusqlite::params![id, org_id, file_name, project_id, session_id, date, agent_name, model, cost_usd, tokens, summary, user_id],
        )
        .map_err(|e| e.to_string())?;
        let actual_id: String = conn
            .query_row(
                "SELECT id FROM org_sessions WHERE org_id = ?1 AND file_name = ?2",
                rusqlite::params![org_id, file_name],
                |r| r.get(0),
            )
            .unwrap_or_else(|_| id.to_string());
        let created_at: String = conn
            .query_row(
                "SELECT created_at FROM org_sessions WHERE org_id = ?1 AND file_name = ?2",
                rusqlite::params![org_id, file_name],
                |r| r.get(0),
            )
            .or_else(|_| {
                conn.query_row(
                    "SELECT created_at FROM org_sessions WHERE id = ?1",
                    [id],
                    |r| r.get(0),
                )
            })
            .map_err(|e| e.to_string())?;
        Ok(OrgSessionLogRow {
            id: actual_id,
            org_id: org_id.to_string(),
            file_name: file_name.to_string(),
            project_id: project_id.map(|s| s.to_string()),
            session_id: session_id.map(|s| s.to_string()),
            date: date.to_string(),
            agent_name: agent_name.to_string(),
            model: model.to_string(),
            cost_usd,
            tokens,
            summary: summary.to_string(),
            user_id,
            created_at,
        })
    }

    #[allow(dead_code)]
    pub fn delete_org_session_log(&self, id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute("DELETE FROM org_sessions WHERE id = ?1", [id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    // ── Account Sessions (Account Scope) ──────────────────────────────────────

    #[allow(dead_code)]
    pub fn list_account_session_logs(&self, user_id: &str) -> Vec<AccountSessionLogRow> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT id, user_id, file_path, agent_id, session_id, date,
                    agent_name, model, cost_usd, tokens, summary, created_at, file_name
             FROM sessions
             WHERE user_id = ?1
             ORDER BY date DESC, created_at DESC",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map([user_id], |r| {
            let fp: String = r.get(2)?;
            let fn_str: String = r.get::<_, Option<String>>(12)?.unwrap_or_else(|| {
                extract_file_name(&fp).to_string()
            });
            Ok(AccountSessionLogRow {
                id: r.get(0)?,
                user_id: r.get(1)?,
                file_path: fp,
                file_name: fn_str,
                agent_id: r.get(3)?,
                session_id: r.get(4)?,
                date: r.get(5)?,
                agent_name: r.get(6)?,
                model: r.get(7)?,
                cost_usd: r.get(8)?,
                tokens: r.get(9)?,
                summary: r.get(10)?,
                created_at: r.get(11)?,
            })
        });
        match rows {
            Ok(iter) => iter.flatten().collect(),
            Err(_) => Vec::new(),
        }
    }

    #[allow(dead_code)]
    pub fn insert_account_session_log(
        &self,
        id: &str,
        user_id: &str,
        file_path: &str,
        agent_id: Option<&str>,
        session_id: Option<&str>,
        date: &str,
        agent_name: &str,
        model: &str,
        cost_usd: f64,
        tokens: i64,
        summary: &str,
    ) -> Result<AccountSessionLogRow, String> {
        let conn = self.0.lock().unwrap();
        let file_name = extract_file_name(file_path);
        conn.execute(
            "INSERT INTO sessions
                (id, user_id, file_path, file_name, agent_id, session_id, date, agent_name, model, cost_usd, tokens, summary)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
             ON CONFLICT(workspace_id, file_name) DO UPDATE SET
               summary = excluded.summary,
               file_path = excluded.file_path,
               agent_name = excluded.agent_name,
               model = excluded.model,
               cost_usd = excluded.cost_usd,
               tokens = excluded.tokens,
               date = excluded.date",
            rusqlite::params![id, user_id, file_path, file_name, agent_id, session_id, date, agent_name, model, cost_usd, tokens, summary],
        )
        .map_err(|e| e.to_string())?;
        let actual_id: String = conn
            .query_row(
                "SELECT id FROM sessions WHERE user_id = ?1 AND file_name = ?2",
                rusqlite::params![user_id, file_name],
                |r| r.get(0),
            )
            .unwrap_or_else(|_| id.to_string());
        let created_at: String = conn
            .query_row(
                "SELECT created_at FROM sessions WHERE id = ?1",
                [id],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        Ok(AccountSessionLogRow {
            id: actual_id,
            user_id: user_id.to_string(),
            file_path: file_path.to_string(),
            file_name: file_name.to_string(),
            agent_id: agent_id.map(|s| s.to_string()),
            session_id: session_id.map(|s| s.to_string()),
            date: date.to_string(),
            agent_name: agent_name.to_string(),
            model: model.to_string(),
            cost_usd,
            tokens,
            summary: summary.to_string(),
            created_at,
        })
    }

    #[allow(dead_code)]
    pub fn delete_account_session_log(&self, id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute("DELETE FROM sessions WHERE id = ?1", [id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_session_for_userdb(&self, session_id: &str) -> Option<UserDbSessionRow> {
        let device_id = self.get_or_create_device_id();
        let conn = self.0.lock().unwrap();
        conn.query_row(
            "SELECT
                sh.session_id,
                COALESCE(sh.project_id, w.project_id, 'proj_default'),
                sh.cli,
                sh.label,
                CAST(sh.job_id AS TEXT),
                sh.tokens_prompt,
                sh.tokens_completion,
                sh.tokens_reasoning,
                sh.cost_usd,
                sh.model,
                sh.provider,
                sh.last_output,
                sh.agent_id,
                sh.user_id,
                sh.rate_prompt_per_1m,
                sh.rate_cached_per_1m,
                sh.rate_completion_per_1m,
                sh.rate_reasoning_per_1m,
                sh.started_at,
                sh.ended_at,
                CAST(sh.workspace_id AS TEXT)
             FROM session_history sh
             LEFT JOIN workspaces w ON sh.workspace_id = w.id
             WHERE sh.session_id = ?1",
            [session_id],
            |r| {
                Ok(UserDbSessionRow {
                    id: r.get(0)?,
                    workspace_id: r.get(20).ok(),
                    project_id: r.get(1)?,
                    session_id: r.get(0)?,
                    cli: r.get(2)?,
                    label: r.get(3)?,
                    job_id: r.get(4)?,
                    tokens_prompt: r.get(5)?,
                    tokens_completion: r.get(6)?,
                    tokens_reasoning: r.get(7)?,
                    cost_usd: r.get(8)?,
                    model: r.get(9)?,
                    provider: r.get(10)?,
                    last_output: r.get(11)?,
                    agent_id: r.get(12)?,
                    user_id: r.get(13)?,
                    rate_prompt_per_1m: r.get(14)?,
                    rate_cached_per_1m: r.get(15)?,
                    rate_completion_per_1m: r.get(16)?,
                    rate_reasoning_per_1m: r.get(17)?,
                    device_id: Some(device_id),
                    started_at: r.get(18)?,
                    ended_at: r.get(19)?,
                })
            },
        ).ok()
    }

    pub fn list_all_sessions_for_userdb(&self) -> Vec<UserDbSessionRow> {
        let device_id = self.get_or_create_device_id();
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT
                sh.session_id,
                COALESCE(sh.project_id, w.project_id, 'proj_default'),
                sh.cli,
                sh.label,
                CAST(sh.job_id AS TEXT),
                sh.tokens_prompt,
                sh.tokens_completion,
                sh.tokens_reasoning,
                sh.cost_usd,
                sh.model,
                sh.provider,
                sh.last_output,
                sh.agent_id,
                sh.user_id,
                sh.rate_prompt_per_1m,
                sh.rate_cached_per_1m,
                sh.rate_completion_per_1m,
                sh.rate_reasoning_per_1m,
                sh.started_at,
                sh.ended_at,
                CAST(sh.workspace_id AS TEXT)
             FROM session_history sh
             LEFT JOIN workspaces w ON sh.workspace_id = w.id
             ORDER BY sh.started_at DESC",
        ) else {
            return Vec::new();
        };
        let dev_id = device_id.clone();
        let rows = stmt.query_map([], move |r| {
            Ok(UserDbSessionRow {
                id: r.get(0)?,
                workspace_id: r.get(20).ok(),
                project_id: r.get(1)?,
                session_id: r.get(0)?,
                cli: r.get(2)?,
                label: r.get(3)?,
                job_id: r.get(4)?,
                tokens_prompt: r.get(5)?,
                tokens_completion: r.get(6)?,
                tokens_reasoning: r.get(7)?,
                cost_usd: r.get(8)?,
                model: r.get(9)?,
                provider: r.get(10)?,
                last_output: r.get(11)?,
                agent_id: r.get(12)?,
                user_id: r.get(13)?,
                rate_prompt_per_1m: r.get(14)?,
                rate_cached_per_1m: r.get(15)?,
                rate_completion_per_1m: r.get(16)?,
                rate_reasoning_per_1m: r.get(17)?,
                device_id: Some(dev_id.clone()),
                started_at: r.get(18)?,
                ended_at: r.get(19)?,
            })
        });
        match rows {
            Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
            Err(_) => Vec::new(),
        }
    }

    pub fn delete_local_session_history(&self, session_id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let (cost, tokens): (f64, i64) = conn
            .query_row(
                "SELECT cost_usd, (tokens_prompt + tokens_completion + tokens_reasoning) FROM session_history WHERE session_id = ?1",
                [session_id],
                |r| Ok((r.get(0).unwrap_or(0.0), r.get(1).unwrap_or(0))),
            )
            .unwrap_or((0.0, 0));

        if cost <= 0.0 && tokens <= 0 {
            conn.execute("DELETE FROM session_history WHERE session_id = ?1", [session_id])
                .map_err(|e| e.to_string())?;
        } else {
            conn.execute("UPDATE session_history SET is_archived = 1 WHERE session_id = ?1", [session_id])
                .map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    pub fn get_chat_session_for_userdb(&self, session_id: &str) -> Option<UserDbChatSessionRow> {
        let conn = self.0.lock().unwrap();
        conn.query_row(
            "SELECT
                id, project_id, name, is_star,
                tokens_prompt, tokens_completion, tokens_reasoning, cost_usd,
                model, provider, agent_id, user_id,
                rate_prompt_per_1m, rate_cached_per_1m, rate_completion_per_1m, rate_reasoning_per_1m,
                created_at, updated_at,
                CAST(workspace_id AS TEXT),
                device_id
             FROM chat_sessions
             WHERE id = ?1",
            [session_id],
            |r| {
                Ok(UserDbChatSessionRow {
                    id: r.get(0)?,
                    workspace_id: r.get(18).ok(),
                    project_id: r.get(1)?,
                    name: r.get(2)?,
                    is_star: r.get(3)?,
                    tokens_prompt: r.get(4)?,
                    tokens_completion: r.get(5)?,
                    tokens_reasoning: r.get(6)?,
                    cost_usd: r.get(7)?,
                    model: r.get(8)?,
                    provider: r.get(9)?,
                    agent_id: r.get(10)?,
                    user_id: r.get(11)?,
                    rate_prompt_per_1m: r.get(12)?,
                    rate_cached_per_1m: r.get(13)?,
                    rate_completion_per_1m: r.get(14)?,
                    rate_reasoning_per_1m: r.get(15)?,
                    device_id: r.get(19).ok(),
                    created_at: r.get(16)?,
                    updated_at: r.get(17)?,
                })
            },
        ).ok()
    }

    pub fn list_all_chat_sessions_for_userdb(&self) -> Vec<UserDbChatSessionRow> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT
                id, project_id, name, is_star,
                tokens_prompt, tokens_completion, tokens_reasoning, cost_usd,
                model, provider, agent_id, user_id,
                rate_prompt_per_1m, rate_cached_per_1m, rate_completion_per_1m, rate_reasoning_per_1m,
                created_at, updated_at,
                CAST(workspace_id AS TEXT),
                device_id
             FROM chat_sessions
             ORDER BY updated_at DESC",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map([], |r| {
            Ok(UserDbChatSessionRow {
                id: r.get(0)?,
                workspace_id: r.get(18).ok(),
                project_id: r.get(1)?,
                name: r.get(2)?,
                is_star: r.get(3)?,
                tokens_prompt: r.get(4)?,
                tokens_completion: r.get(5)?,
                tokens_reasoning: r.get(6)?,
                cost_usd: r.get(7)?,
                model: r.get(8)?,
                provider: r.get(9)?,
                agent_id: r.get(10)?,
                user_id: r.get(11)?,
                rate_prompt_per_1m: r.get(12)?,
                rate_cached_per_1m: r.get(13)?,
                rate_completion_per_1m: r.get(14)?,
                rate_reasoning_per_1m: r.get(15)?,
                device_id: r.get(19).ok(),
                created_at: r.get(16)?,
                updated_at: r.get(17)?,
            })
        });
        match rows {
            Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
            Err(_) => Vec::new(),
        }
    }

    pub fn delete_local_chat_session(&self, session_id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let (cost, tokens, msg_count): (f64, i64, i64) = conn
            .query_row(
                "SELECT cost_usd, (tokens_prompt + tokens_completion + tokens_reasoning),
                        (SELECT COUNT(*) FROM chat_messages WHERE session_id = ?1)
                 FROM chat_sessions WHERE id = ?1",
                [session_id],
                |r| Ok((r.get(0).unwrap_or(0.0), r.get(1).unwrap_or(0), r.get(2).unwrap_or(0))),
            )
            .unwrap_or((0.0, 0, 0));

        if cost <= 0.0 && tokens <= 0 && msg_count == 0 {
            conn.execute("DELETE FROM chat_messages WHERE session_id = ?1", [session_id])
                .map_err(|e| e.to_string())?;
            conn.execute("DELETE FROM chat_sessions WHERE id = ?1", [session_id])
                .map_err(|e| e.to_string())?;
        } else {
            conn.execute("UPDATE chat_sessions SET is_archived = 1, archived_at = datetime('now') WHERE id = ?1", [session_id])
                .map_err(|e| e.to_string())?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup_test_db() -> Db {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        Db(std::sync::Mutex::new(conn))
    }

    #[test]
    fn test_session_history_and_chat_sessions_record_and_retrieve_device_id() {
        let db = setup_test_db();
        let device_id = db.get_or_create_device_id();
        assert!(!device_id.is_empty(), "device_id must not be empty");

        // 1. Create a workspace
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'Test WS', '/tmp/test', 'proj-dev-test')",
                [],
            )
            .unwrap();
        }

        // 2. Log session to session_history
        db.log_session(1, "sess-history-dev-1", "claude", None, None).unwrap();
        let history = db.list_session_history(1).unwrap();
        assert_eq!(history.len(), 1);
        assert_eq!(history[0].device_id, Some(device_id.clone()));

        // 3. Create chat session in chat_sessions
        let chat = db.create_chat_session("proj-dev-test").unwrap();
        assert_eq!(chat.device_id, Some(device_id.clone()));

        let fetched = db.get_chat_session(&chat.id).unwrap();
        assert_eq!(fetched.device_id, Some(device_id.clone()));

        // 4. Verify UserDB sync row representations include device_id
        let userdb_sess = db.get_session_for_userdb("sess-history-dev-1").unwrap();
        assert_eq!(userdb_sess.device_id, Some(device_id.clone()));

        let userdb_chat = db.get_chat_session_for_userdb(&chat.id).unwrap();
        assert_eq!(userdb_chat.device_id, Some(device_id));
    }

    #[test]
    fn test_ordinary_compaction_does_not_write_project_sessions() {
        let db = setup_test_db();
        // 1. Create a workspace and chat session
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'Test WS', '/tmp/test', 'proj-1')",
                [],
            )
            .unwrap();
            conn.execute(
                "INSERT INTO chat_sessions (id, project_id, workspace_id, agent_id, name, created_at, updated_at) \
                 VALUES ('chat-1', 'proj-1', 1, 'researcher', 'researcher', datetime('now'), datetime('now'))",
                [],
            )
            .unwrap();
        }

        // 2. Compaction saves summary locally into chat_sessions
        db.save_compaction_summary("chat-1", 1, "Summary of last research conversation").unwrap();

        // Verify project_sessions has ZERO rows
        let conn = db.0.lock().unwrap();
        let proj_count: i64 = conn
            .query_row("SELECT count(*) FROM project_sessions", [], |r| r.get(0))
            .unwrap();
        assert_eq!(proj_count, 0, "Ordinary compaction summary must NEVER write to syncable project_sessions");

        // Verify chat_sessions.compaction_summary has the summary
        let chat_summary: String = conn
            .query_row("SELECT compaction_summary FROM chat_sessions WHERE id = 'chat-1'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(chat_summary, "Summary of last research conversation");
        drop(conn);

        // Verify get_latest_bot_compaction_summary returns it
        let bot_summary = db.get_latest_bot_compaction_summary(1, "researcher");
        assert_eq!(bot_summary.as_deref(), Some("Summary of last research conversation"));

        // Calling upsert_session_log with empty file_path also does NOT write to project_sessions
        db.upsert_session_log("chat-empty", 1, "", "Empty summary").unwrap();
        let conn = db.0.lock().unwrap();
        let proj_count_after_empty: i64 = conn
            .query_row("SELECT count(*) FROM project_sessions", [], |r| r.get(0))
            .unwrap();
        assert_eq!(proj_count_after_empty, 0);
        drop(conn);

        // Only on-demand log save with non-empty file_path writes to project_sessions
        db.upsert_session_log(
            "chat-1",
            1,
            ".superconsole/sessions/2026-10-18-log.md",
            "Saved markdown log summary",
        )
        .unwrap();

        let conn = db.0.lock().unwrap();
        let proj_count_after_saved: i64 = conn
            .query_row("SELECT count(*) FROM project_sessions", [], |r| r.get(0))
            .unwrap();
        assert_eq!(proj_count_after_saved, 1, "On-demand saved log must write to project_sessions");
    }

    #[test]
    fn test_extract_file_name_windows_and_unix_paths() {
        // Absolute Windows path with backslashes
        assert_eq!(
            extract_file_name(r"C:\Users\Alice\Projects\superconsole\.superconsole\sessions\2026-10-19-win.md"),
            "2026-10-19-win.md"
        );
        // Absolute Unix path with forward slashes
        assert_eq!(
            extract_file_name("/home/alice/projects/superconsole/.superconsole/sessions/2026-10-19-unix.md"),
            "2026-10-19-unix.md"
        );
        // Mixed slashes
        assert_eq!(
            extract_file_name(r"C:/Users/Alice/repo\.superconsole\sessions/2026-10-19-mixed.md"),
            "2026-10-19-mixed.md"
        );
        // Relative paths
        assert_eq!(
            extract_file_name(".superconsole/sessions/2026-10-19-rel.md"),
            "2026-10-19-rel.md"
        );
        assert_eq!(
            extract_file_name(r".superconsole\sessions\2026-10-19-relwin.md"),
            "2026-10-19-relwin.md"
        );
        // Bare filename
        assert_eq!(extract_file_name("2026-10-19-bare.md"), "2026-10-19-bare.md");
        // Whitespace & empty
        assert_eq!(extract_file_name(""), "");
        assert_eq!(extract_file_name("   "), "");
    }

    #[test]
    fn test_insert_session_log_windows_and_unix_paths() {
        let db = setup_test_db();
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'Test WS', '/tmp/test', 'proj-1')",
                [],
            )
            .unwrap();
        }

        let win_path = r"C:\Users\Alice\workspace\.superconsole\sessions\2026-10-19-win.md";
        let unix_path = "/home/alice/workspace/.superconsole/sessions/2026-10-19-unix.md";

        // 1. Insert session log with Windows path
        let win_log = db.insert_session_log(
            1,
            "sess-win-1",
            win_path,
            Some("agent-1"),
            Some("uuid-win-1"),
            "2026-10-19",
            "claude",
            "claude-3-7-sonnet",
            0.05,
            1000,
            "Windows session summary",
        ).unwrap();

        assert_eq!(win_log.file_name, "2026-10-19-win.md");
        assert_eq!(win_log.file_path, win_path);

        // 2. Insert session log with Unix path
        let unix_log = db.insert_session_log(
            1,
            "sess-unix-1",
            unix_path,
            Some("agent-1"),
            Some("uuid-unix-1"),
            "2026-10-19",
            "claude",
            "claude-3-7-sonnet",
            0.08,
            1500,
            "Unix session summary",
        ).unwrap();

        assert_eq!(unix_log.file_name, "2026-10-19-unix.md");
        assert_eq!(unix_log.file_path, unix_path);

        // Verify stored file_name values in SQLite project_sessions and sessions
        let conn = db.0.lock().unwrap();
        let ps_win_fn: String = conn
            .query_row("SELECT file_name FROM project_sessions WHERE id = 'sess-win-1'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(ps_win_fn, "2026-10-19-win.md");

        let s_win_fn: String = conn
            .query_row("SELECT file_name FROM sessions WHERE id = 'sess-win-1'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(s_win_fn, "2026-10-19-win.md");

        let ps_unix_fn: String = conn
            .query_row("SELECT file_name FROM project_sessions WHERE id = 'sess-unix-1'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(ps_unix_fn, "2026-10-19-unix.md");

        let s_unix_fn: String = conn
            .query_row("SELECT file_name FROM sessions WHERE id = 'sess-unix-1'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(s_unix_fn, "2026-10-19-unix.md");
    }

    #[test]
    fn test_insert_org_session_log_windows_and_unix_paths() {
        let db = setup_test_db();
        let win_path = r"C:\Users\Alice\workspace\.superconsole\sessions\2026-10-19-org-win.md";
        let unix_path = "/home/alice/workspace/.superconsole/sessions/2026-10-19-org-unix.md";

        // 1. Insert org session log with Windows path
        let win_org = db.insert_org_session_log(
            "org-sess-win",
            "org-1",
            win_path,
            Some("proj-1"),
            Some("uuid-org-win"),
            "2026-10-19",
            "claude",
            "claude-3-7-sonnet",
            0.15,
            2500,
            "Org Windows session summary",
        ).unwrap();

        assert_eq!(win_org.file_name, "2026-10-19-org-win.md");

        // 2. Insert org session log with Unix path
        let unix_org = db.insert_org_session_log(
            "org-sess-unix",
            "org-1",
            unix_path,
            Some("proj-1"),
            Some("uuid-org-unix"),
            "2026-10-19",
            "claude",
            "claude-3-7-sonnet",
            0.20,
            3500,
            "Org Unix session summary",
        ).unwrap();

        assert_eq!(unix_org.file_name, "2026-10-19-org-unix.md");

        // Verify stored file_name values in SQLite org_sessions
        let conn = db.0.lock().unwrap();
        let os_win_fn: String = conn
            .query_row("SELECT file_name FROM org_sessions WHERE id = 'org-sess-win'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(os_win_fn, "2026-10-19-org-win.md");

        let os_unix_fn: String = conn
            .query_row("SELECT file_name FROM org_sessions WHERE id = 'org-sess-unix'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(os_unix_fn, "2026-10-19-org-unix.md");
    }
}
