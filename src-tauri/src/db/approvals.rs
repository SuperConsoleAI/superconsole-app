use super::*;

impl Db {
    /// Compute canonical lowercase hex SHA-256 of serialized tool arguments for P4-06 approval binding.
    pub fn tool_args_sha256(tool_args: &str) -> String {
        use sha2::{Digest, Sha256};
        format!("{:x}", Sha256::digest(tool_args.as_bytes()))
    }

    /// Redact known token, password, and credential patterns in arbitrary strings / command lines
    pub fn redact_sensitive_patterns(raw: &str) -> String {
        use std::sync::LazyLock;
        if raw.is_empty() {
            return String::new();
        }

        static PEM_RE: LazyLock<regex::Regex> = LazyLock::new(|| {
            regex::Regex::new(
                r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)",
            )
            .unwrap()
        });
        static BEARER_RE: LazyLock<regex::Regex> = LazyLock::new(|| {
            regex::Regex::new(r"(?i)(bearer\s+)[A-Za-z0-9_\-.~+/]+=*").unwrap()
        });
        static JWT_RE: LazyLock<regex::Regex> = LazyLock::new(|| {
            regex::Regex::new(r"\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b").unwrap()
        });
        static SK_RE: LazyLock<regex::Regex> = LazyLock::new(|| {
            regex::Regex::new(r"\bsk-[A-Za-z0-9_\-]{8,}\b").unwrap()
        });
        static GH_RE: LazyLock<regex::Regex> = LazyLock::new(|| {
            regex::Regex::new(r"\bgh[pousr]_[A-Za-z0-9_]{10,}\b").unwrap()
        });
        static AWS_RE: LazyLock<regex::Regex> = LazyLock::new(|| {
            regex::Regex::new(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b").unwrap()
        });
        static GOOGLE_RE: LazyLock<regex::Regex> = LazyLock::new(|| {
            regex::Regex::new(r"\bAIza[0-9A-Za-z_-]{35}\b").unwrap()
        });
        static SLACK_RE: LazyLock<regex::Regex> = LazyLock::new(|| {
            regex::Regex::new(r"\bxox[baprs]-[0-9A-Za-z-]{10,}\b").unwrap()
        });
        static TG_RE: LazyLock<regex::Regex> = LazyLock::new(|| {
            regex::Regex::new(r"\b\d{8,10}:AA[A-Za-z0-9_-]{20,}\b").unwrap()
        });
        static KV_RE: LazyLock<regex::Regex> = LazyLock::new(|| {
            regex::Regex::new(
                r#"(?i)\b([A-Za-z0-9_]*(?:api[_-]?key|auth[_-]?token|private[_-]?key|access[_-]?key|secret|token|password|passwd))\s*([:=])\s*([^\s"';&]+)"#,
            )
            .unwrap()
        });
        static URL_RE: LazyLock<regex::Regex> = LazyLock::new(|| {
            regex::Regex::new(
                r#"(?i)((?:https?|postgres(?:ql)?|mysql|redis|rediss|mongodb(?:\+srv)?|amqps?|libsql)://[^:\s"'/]+):([^@\s"']+)@"#,
            )
            .unwrap()
        });

        let res = PEM_RE.replace_all(raw, "[REDACTED PRIVATE KEY]");
        let res = BEARER_RE.replace_all(&res, "${1}••••••••");
        let res = JWT_RE.replace_all(&res, "eyJ••••••••");
        let res = SK_RE.replace_all(&res, "sk-••••••••");
        let res = GH_RE.replace_all(&res, "gh••••••••");
        let res = AWS_RE.replace_all(&res, "AKIA••••••••");
        let res = GOOGLE_RE.replace_all(&res, "AIza••••••••");
        let res = SLACK_RE.replace_all(&res, "xox-••••••••");
        let res = TG_RE.replace_all(&res, "tg••••••••");
        let res = KV_RE.replace_all(&res, "${1}${2}••••••••");
        let res = URL_RE.replace_all(&res, "${1}:••••••••@");

        res.to_string()
    }

    /// Recursively mask sensitive keys in JSON (tokens, secrets, passwords, auth headers)
    /// and sanitize string values / command strings matching credential patterns.
    pub fn redact_sensitive_json_str(raw: &str) -> String {
        if let Ok(mut val) = serde_json::from_str::<serde_json::Value>(raw) {
            fn redact(v: &mut serde_json::Value) {
                match v {
                    serde_json::Value::Object(map) => {
                        for (k, val) in map.iter_mut() {
                            let lower = k.to_lowercase();
                            if lower.contains("token")
                                || lower.contains("secret")
                                || lower.contains("password")
                                || lower.contains("authorization")
                                || lower.contains("api_key")
                                || lower.contains("apikey")
                                || lower.contains("credentials")
                                || lower.contains("bearer")
                                || lower == "key"
                            {
                                if let serde_json::Value::String(s) = val {
                                    if s.len() > 8 {
                                        *val = serde_json::Value::String(format!(
                                            "{}••••{}",
                                            &s[..2],
                                            &s[s.len() - 2..]
                                        ));
                                    } else {
                                        *val = serde_json::Value::String("••••••••".to_string());
                                    }
                                }
                            } else {
                                match val {
                                    serde_json::Value::String(s) => {
                                        *val = serde_json::Value::String(Db::redact_sensitive_patterns(s));
                                    }
                                    _ => redact(val),
                                }
                            }
                        }
                    }
                    serde_json::Value::Array(arr) => {
                        for item in arr {
                            match item {
                                serde_json::Value::String(s) => {
                                    *item = serde_json::Value::String(Db::redact_sensitive_patterns(s));
                                }
                                _ => redact(item),
                            }
                        }
                    }
                    serde_json::Value::String(s) => {
                        *v = serde_json::Value::String(Db::redact_sensitive_patterns(s));
                    }
                    _ => {}
                }
            }
            redact(&mut val);
            serde_json::to_string_pretty(&val).unwrap_or_else(|_| raw.to_string())
        } else {
            Self::redact_sensitive_patterns(raw)
        }
    }

    /// Insert a pending approval row and return its ULID.
    pub fn insert_bot_approval(
        &self,
        workspace_id: i64,
        agent_id: &str,
        session_id: &str,
        tool_name: &str,
        tool_args: &str,
        summary: &str,
    ) -> Result<String, String> {
        let id = ulid::Ulid::new().to_string();
        let device_id = self.get_or_create_machine_id();
        let conn = self.0.lock().unwrap();
        let project_id: Option<String> = conn.query_row(
            "SELECT project_id FROM workspaces WHERE id = ?1",
            [workspace_id],
            |r| r.get(0),
        ).ok();
        let user_id = Self::current_user_id_from_conn(&conn);
        let args_sha256 = Self::tool_args_sha256(tool_args);
        conn.execute(
            "INSERT INTO bot_approvals
               (id, workspace_id, agent_id, session_id, tool_name, tool_args, tool_args_sha256, summary, status, device_id, project_id, user_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'pending', ?9, ?10, ?11)",
            rusqlite::params![id, workspace_id, agent_id, session_id, tool_name, tool_args, args_sha256, summary, device_id, project_id, user_id],
        )
        .map_err(|e| e.to_string())?;

        // Link an inbox item with approval_id so it surfaces in Inbox (secrets redacted)
        let sanitized_args = Self::redact_sensitive_json_str(tool_args);
        let inbox_title = format!("[approval] {}", summary);
        let inbox_output = format!(
            "**Bot:** {}\n**Tool:** `{}`\n\n```json\n{}\n```",
            agent_id, tool_name, sanitized_args
        );
        let _ = Self::insert_inbox_conn(
            &conn,
            workspace_id,
            None,
            &inbox_title,
            &inbox_output,
            "pending",
            None,
            Some(&id),
            None,
            project_id.as_deref(),
            Some(&device_id),
            None,
            user_id.as_deref(),
        );

        Ok(id)
    }

    /// Record an executed or auto-approved bot action directly into `bot_approvals` (for the Activity audit log).
    pub fn record_bot_action(
        &self,
        workspace_id: i64,
        agent_id: &str,
        session_id: Option<&str>,
        tool_name: &str,
        tool_args: &str,
        summary: &str,
        status: &str,
    ) -> Result<String, String> {
        let id = ulid::Ulid::new().to_string();
        let device_id = self.get_or_create_machine_id();
        let conn = self.0.lock().unwrap();
        let project_id: Option<String> = conn.query_row(
            "SELECT project_id FROM workspaces WHERE id = ?1",
            [workspace_id],
            |r| r.get(0),
        ).ok();
        let user_id = Self::current_user_id_from_conn(&conn);
        let args_sha256 = Self::tool_args_sha256(tool_args);
        conn.execute(
            "INSERT INTO bot_approvals
               (id, workspace_id, agent_id, session_id, tool_name, tool_args, tool_args_sha256, summary, status, device_id, resolved_at, project_id, user_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, datetime('now'), ?11, ?12)",
            rusqlite::params![id, workspace_id, agent_id, session_id, tool_name, tool_args, args_sha256, summary, status, device_id, project_id, user_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(id)
    }

    /// P4-06: Verify an approved `bot_approvals` row matches exact workspace/agent/tool + SHA-256 of `tool_args`,
    /// and atomically mark it `executed` so it cannot be replayed or tampered with.
    pub fn verify_and_consume_bot_approval(
        &self,
        approval_id: &str,
        workspace_id: i64,
        agent_id: &str,
        tool_name: &str,
        tool_args: &str,
    ) -> Result<bool, String> {
        let expected_hash = Self::tool_args_sha256(tool_args);
        let conn = self.0.lock().unwrap();
        let n = conn
            .execute(
                "UPDATE bot_approvals
                 SET status = 'executed'
                 WHERE id = ?1
                   AND workspace_id = ?2
                   AND agent_id = ?3
                   AND tool_name = ?4
                   AND tool_args_sha256 = ?5
                   AND status = 'approved'",
                rusqlite::params![approval_id, workspace_id, agent_id, tool_name, expected_hash],
            )
            .map_err(|e| e.to_string())?;
        Ok(n == 1)
    }

    /// P4-06: Check whether a prior approved stdio request exists with identical SHA-256(`tool_args`),
    /// and consume it atomically on retry. Modified arguments yield false and force a new approval.
    pub fn verify_and_consume_stdio_approval(
        &self,
        workspace_id: i64,
        agent_id: &str,
        tool_name: &str,
        tool_args: &str,
    ) -> Result<bool, String> {
        let expected_hash = Self::tool_args_sha256(tool_args);
        let conn = self.0.lock().unwrap();
        let approval_id: Option<String> = conn
            .query_row(
                "SELECT id FROM bot_approvals
                 WHERE workspace_id = ?1
                   AND agent_id = ?2
                   AND tool_name = ?3
                   AND tool_args_sha256 = ?4
                   AND status = 'approved'
                 ORDER BY created_at DESC
                 LIMIT 1",
                rusqlite::params![workspace_id, agent_id, tool_name, expected_hash],
                |r| r.get(0),
            )
            .ok();
        let Some(id) = approval_id else {
            return Ok(false);
        };
        let n = conn
            .execute(
                "UPDATE bot_approvals
                 SET status = 'executed'
                 WHERE id = ?1 AND status = 'approved'",
                rusqlite::params![id],
            )
            .map_err(|e| e.to_string())?;
        Ok(n == 1)
    }

    /// Prune executed/expired bot actions older than `older_than_days` (default 90 days).
    /// Preserves all 'pending' approvals regardless of age.
    pub fn prune_old_bot_actions(&self, older_than_days: i64) -> Result<usize, String> {
        let conn = self.0.lock().unwrap();
        let deleted = conn.execute(
            "DELETE FROM bot_approvals
             WHERE status IN ('executed', 'expired')
               AND created_at < datetime('now', ?1)",
            rusqlite::params![format!("-{} days", older_than_days)],
        ).map_err(|e| e.to_string())?;
        Ok(deleted)
    }

    /// Resolve a pending bot approval with options for 'always allow' and recording which surface decided.
    pub fn resolve_bot_approval_with_options(
        &self,
        approval_id: &str,
        approved: bool,
        reason: Option<&str>,
        always_allow: bool,
        decided_via: &str,
    ) -> Result<bool, String> {
        let status = if approved { "approved" } else { "denied" };
        let (n, agent_id, tool_name, tool_args, ws_id) = {
            let conn = self.0.lock().unwrap();
            let mut info = None;
            if let Ok(row) = conn.query_row(
                "SELECT agent_id, tool_name, tool_args, workspace_id FROM bot_approvals WHERE id = ?1 AND status = 'pending'",
                rusqlite::params![approval_id],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?, r.get::<_, i64>(3)?)),
            ) {
                info = Some(row);
            }
            if info.is_none() {
                return Ok(false);
            }
            let (ag_id, t_name, t_args, w_id) = info.unwrap();
            let n = conn.execute(
                "UPDATE bot_approvals
                 SET status = ?1, resolved_reason = ?2, resolved_at = datetime('now'), decided_via = ?3
                 WHERE id = ?4 AND status = 'pending'",
                rusqlite::params![status, reason.unwrap_or(""), decided_via, approval_id],
            )
            .map_err(|e| e.to_string())?;

            if n > 0 {
                let inbox_status = if approved { "approved" } else { "rejected" };
                let _ = conn.execute(
                    "UPDATE inbox SET status = ?1 WHERE approval_id = ?2",
                    rusqlite::params![inbox_status, approval_id],
                );
            }
            (n, ag_id, t_name, t_args, w_id)
        };

        if n > 0 {
            if always_allow && approved {
                let rule = if tool_name == "connector_request" {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(&tool_args) {
                        let service = v["service"].as_str().or_else(|| v["connector"].as_str()).unwrap_or("*");
                        let method = v["method"].as_str().unwrap_or("POST").to_uppercase();
                        format!("connector_request:{}:{}", service, method)
                    } else {
                        "connector_request".to_string()
                    }
                } else if tool_name == "delegate_to_bot" {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(&tool_args) {
                        let target = v["target_bot"].as_str().unwrap_or("");
                        if !target.is_empty() {
                            format!("delegate_to_bot:{}", target)
                        } else {
                            "delegate_to_bot".to_string()
                        }
                    } else {
                        "delegate_to_bot".to_string()
                    }
                } else if tool_name.starts_with("shell") || tool_name.starts_with("bash") || tool_name.starts_with("exec") {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(&tool_args) {
                        let cmd = v["command"].as_str().or_else(|| v["cmd"].as_str()).unwrap_or("").trim();
                        if !cmd.is_empty() {
                            format!("shell:{}", cmd)
                        } else {
                            String::new()
                        }
                    } else {
                        String::new()
                    }
                } else {
                    tool_name.clone()
                };
                if !rule.is_empty() {
                    let _ = self.add_bot_allowlist_rule(ws_id, &agent_id, &rule);
                }
            }

            // Propose skill approval: create the skill file in .superconsole/skills/<name>/SKILL.md
            if approved && tool_name == "propose_skill" {
                if let Ok(args_val) = serde_json::from_str::<serde_json::Value>(&tool_args) {
                    if let (Some(name), Some(desc), Some(content)) = (
                        args_val["name"].as_str(),
                        args_val["description"].as_str(),
                        args_val["content"].as_str(),
                    ) {
                        if crate::files::validate_slug(name).is_ok() {
                            if let Ok(ws) = self.get_workspace(ws_id) {
                                let ws_root = std::path::Path::new(&ws.path);
                                if let Ok(skill_file) = crate::files::safe_join(
                                    ws_root,
                                    &format!(".superconsole/skills/{}/SKILL.md", name),
                                ) {
                                    if let Some(skill_dir) = skill_file.parent() {
                                        if std::fs::create_dir_all(skill_dir).is_ok() {
                                            let fm = format!(
                                                "---\nname: {}\ndescription: {}\ntags: [proposed, bot]\n---\n\n{}",
                                                name, desc, content
                                            );
                                            let _ = std::fs::write(&skill_file, fm);
                                            let file_rel = format!(".superconsole/skills/{}/SKILL.md", name);
                                            let _ = self.upsert_skill_index(
                                                ws_id,
                                                name,
                                                desc,
                                                "proposed,bot",
                                                &file_rel,
                                                "project",
                                                false,
                                                1,
                                                "superconsole",
                                                true,
                                                &agent_id,
                                            );
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Wake up waiting async task
            crate::mcp::wake_waiter(approval_id, approved);
            // Emit global event
            crate::mcp::emit_event("bot-approval", serde_json::json!({
                "id": approval_id,
                "status": status,
                "decidedVia": decided_via,
                "reason": reason.unwrap_or(""),
            }));
        }

        Ok(n > 0)
    }

    /// On app restart, expire any pending approvals left hanging from a previous run on THIS device.
    pub fn expire_orphaned_approvals(&self) -> Result<usize, String> {
        let device_id = self.get_or_create_machine_id();
        let conn = self.0.lock().unwrap();
        let n = conn.execute(
            "UPDATE bot_approvals
             SET status = 'expired', resolved_reason = 'App restarted while waiting', resolved_at = datetime('now')
             WHERE status = 'pending' AND (device_id = ?1 OR device_id = '' OR device_id IS NULL)",
            rusqlite::params![device_id],
        )
        .map_err(|e| e.to_string())?;

        if n > 0 {
            let _ = conn.execute(
                "UPDATE inbox
                 SET status = 'read'
                 WHERE approval_id IN (SELECT id FROM bot_approvals WHERE status = 'expired')",
                [],
            );
        }
        Ok(n)
    }

    /// Approve or deny a pending bot approval from desktop.
    pub fn resolve_bot_approval(
        &self,
        approval_id: &str,
        approved: bool,
        reason: Option<&str>,
    ) -> Result<bool, String> {
        self.resolve_bot_approval_with_options(approval_id, approved, reason, false, "desktop")
    }

    /// Retrieve linked approval_id for an inbox item, if any.
    pub fn get_approval_id_for_inbox(&self, inbox_id: i64) -> Option<String> {
        let conn = self.0.lock().unwrap();
        conn.query_row(
            "SELECT approval_id FROM inbox WHERE id = ?1",
            rusqlite::params![inbox_id],
            |r| r.get(0),
        )
        .ok()
        .flatten()
    }

    /// Read bot allowlist rules
    pub fn get_bot_allowlist(&self, workspace_id: i64, agent_name: &str) -> Vec<String> {
        let conn = self.0.lock().unwrap();
        let json_str: String = conn.query_row(
            "SELECT COALESCE(allowlist, '[]') FROM agents WHERE workspace_id = ?1 AND name = ?2",
            rusqlite::params![workspace_id, agent_name],
            |r| r.get(0),
        ).unwrap_or_else(|_| "[]".to_string());
        serde_json::from_str(&json_str).unwrap_or_default()
    }

    /// Add a rule to the bot allowlist
    pub fn add_bot_allowlist_rule(&self, workspace_id: i64, agent_name: &str, rule: &str) -> Result<(), String> {
        let mut list = self.get_bot_allowlist(workspace_id, agent_name);
        if !list.contains(&rule.to_string()) {
            list.push(rule.to_string());
            let json_str = serde_json::to_string(&list).map_err(|e| e.to_string())?;
            let conn = self.0.lock().unwrap();
            conn.execute(
                "UPDATE agents SET allowlist = ?1 WHERE workspace_id = ?2 AND name = ?3",
                rusqlite::params![json_str, workspace_id, agent_name],
            ).map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    /// Set full bot allowlist
    pub fn set_bot_allowlist(&self, workspace_id: i64, agent_name: &str, rules: &[String]) -> Result<(), String> {
        let json_str = serde_json::to_string(rules).map_err(|e| e.to_string())?;
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE agents SET allowlist = ?1 WHERE workspace_id = ?2 AND name = ?3",
            rusqlite::params![json_str, workspace_id, agent_name],
        ).map_err(|e| e.to_string())?;
        Ok(())
    }

    /// List approvals for a bot (newest first, limit 50).
    pub fn list_bot_approvals(
        &self,
        workspace_id: i64,
        agent_id: &str,
    ) -> Result<Vec<BotApprovalRow>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare(
                "SELECT id, workspace_id, agent_id, session_id, tool_name, tool_args,
                        summary, status, decided_via, resolved_reason, resolved_at,
                        COALESCE(device_id, ''), created_at, project_id, user_id
                 FROM bot_approvals
                 WHERE workspace_id = ?1 AND agent_id = ?2
                 ORDER BY created_at DESC LIMIT 50",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(rusqlite::params![workspace_id, agent_id], |r| {
                Ok(BotApprovalRow {
                    id: r.get(0)?,
                    workspace_id: r.get(1)?,
                    agent_id: r.get(2)?,
                    session_id: r.get(3)?,
                    tool_name: r.get(4)?,
                    tool_args: r.get(5)?,
                    summary: r.get(6)?,
                    status: r.get(7)?,
                    decided_via: r.get(8)?,
                    resolved_reason: r.get(9)?,
                    resolved_at: r.get(10)?,
                    device_id: r.get(11)?,
                    created_at: r.get(12)?,
                    project_id: r.get(13).ok(),
                    user_id: r.get(14).ok(),
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        Ok(rows)
    }

    /// List all pending bot approvals across workspaces (newest first, limit 50).
    pub fn list_pending_approvals(&self) -> Result<Vec<BotApprovalRow>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare(
                "SELECT id, workspace_id, agent_id, session_id, tool_name, tool_args,
                        summary, status, decided_via, resolved_reason, resolved_at,
                        COALESCE(device_id, ''), created_at, project_id, user_id
                 FROM bot_approvals
                 WHERE status = 'pending'
                 ORDER BY created_at DESC LIMIT 50",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(BotApprovalRow {
                    id: r.get(0)?,
                    workspace_id: r.get(1)?,
                    agent_id: r.get(2)?,
                    session_id: r.get(3)?,
                    tool_name: r.get(4)?,
                    tool_args: r.get(5)?,
                    summary: r.get(6)?,
                    status: r.get(7)?,
                    decided_via: r.get(8)?,
                    resolved_reason: r.get(9)?,
                    resolved_at: r.get(10)?,
                    device_id: r.get(11)?,
                    created_at: r.get(12)?,
                    project_id: r.get(13).ok(),
                    user_id: r.get(14).ok(),
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        Ok(rows)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    fn setup_db() -> Db {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        Db(Mutex::new(conn))
    }

    #[test]
    fn test_p4_06_approval_hash_binding_blocks_tamper_and_replay() {
        let db = setup_db();
        let orig_args = r#"{"command":"git status"}"#;
        let id = db
            .insert_bot_approval(1, "bot-a", "sess-1", "shell_exec", orig_args, "git status")
            .unwrap();
        assert!(db
            .resolve_bot_approval_with_options(&id, true, Some("ok"), false, "desktop")
            .unwrap());

        // Tampered args must be rejected even with the same approval ID / stdio retry
        assert!(!db
            .verify_and_consume_stdio_approval(1, "bot-a", "shell_exec", r#"{"command":"rm -rf /"}"#)
            .unwrap());
        assert!(!db
            .verify_and_consume_bot_approval(&id, 1, "bot-a", "shell_exec", r#"{"command":"rm -rf /"}"#)
            .unwrap());

        // Exact original args succeed once, then replay is rejected (status='executed')
        assert!(db
            .verify_and_consume_stdio_approval(1, "bot-a", "shell_exec", orig_args)
            .unwrap());
        assert!(!db
            .verify_and_consume_bot_approval(&id, 1, "bot-a", "shell_exec", orig_args)
            .unwrap());
    }
}
