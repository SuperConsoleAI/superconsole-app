pub mod schema;
pub mod types;
pub mod approvals;
pub mod usage;
pub mod bots;
pub mod sessions;
pub mod workspaces;
pub use types::*;
#[allow(unused_imports)]
pub use sessions::extract_file_name;

use rusqlite::Connection;
use sha2::{Digest, Sha256};
use std::path::PathBuf;
use std::sync::Mutex;

pub fn hash_api_token(raw: &str) -> String {
    let digest = Sha256::digest(raw.as_bytes());
    format!("sha256:{:x}", digest)
}

pub fn mask_api_token(raw: &str) -> String {
    if raw.len() > 8 {
        format!("{}...{}", &raw[..4], &raw[raw.len() - 4..])
    } else {
        "••••••••".to_string()
    }
}

pub struct Db(pub Mutex<Connection>);

/// The filesystem path to `superconsole.db`.
/// Registered as Tauri state alongside `Db` so that long-running sync
/// operations can open their own dedicated connection — never holding
/// the shared `Db` mutex during network I/O.
pub struct DbPath(pub PathBuf);

impl Db {
    pub fn init(app_data_dir: PathBuf) -> Result<(Self, DbPath), String> {
        std::fs::create_dir_all(&app_data_dir).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&app_data_dir, std::fs::Permissions::from_mode(0o700));
        }
        let db_path = app_data_dir.join("superconsole.db");
        let _ = crate::crypto::load_or_create_local_env_key_in_dir(&app_data_dir);
        let conn = Connection::open(&db_path).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&db_path, std::fs::Permissions::from_mode(0o600));
        }
        schema::localdb::provision_local_database(&conn)?;
        Ok((Db(Mutex::new(conn)), DbPath(db_path)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_redact_sensitive_patterns_and_tool_args_integrity() {
        // 1. String pattern redaction on command strings
        let cmd = r#"curl -H "Authorization: Bearer my-secret-jwt-token-12345" https://api.openai.com -d '{"apiKey": "sk-proj-9876543210abcdef", "token": "ghp_111222333444555666"}'"#;
        let redacted_cmd = Db::redact_sensitive_patterns(cmd);
        assert!(redacted_cmd.contains("Bearer ••••••••"));
        assert!(!redacted_cmd.contains("my-secret-jwt-token-12345"));
        assert!(redacted_cmd.contains("sk-••••••••"));
        assert!(!redacted_cmd.contains("sk-proj-9876543210abcdef"));
        assert!(redacted_cmd.contains("gh••••••••"));
        assert!(!redacted_cmd.contains("ghp_111222333444555666"));

        // 2. key=value, URL basic auth, JWT, AWS, PEM private key
        let kv_cmd = "python script.py --api_key=secret_12345678 --password=myadminpass http://user:pass123@localhost:8080";
        let redacted_kv = Db::redact_sensitive_patterns(kv_cmd);
        assert!(redacted_kv.contains("api_key=••••••••"));
        assert!(redacted_kv.contains("password=••••••••"));
        assert!(redacted_kv.contains("http://user:••••••••@localhost:8080"));

        let extended = concat!(
            "jwt=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U ",
            "aws=AKIAIOSFODNN7EXAMPLE ",
            "tg=123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw ",
            "-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEAtest\n-----END RSA PRIVATE KEY-----"
        );
        let redacted_ext = Db::redact_sensitive_patterns(extended);
        assert!(!redacted_ext.contains("dozjgNryP4J3jVmNHl0w5N"));
        assert!(!redacted_ext.contains("AKIAIOSFODNN7EXAMPLE"));
        assert!(!redacted_ext.contains("AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw"));
        assert!(!redacted_ext.contains("MIIEowIBAAKCAQEAtest"));
        assert!(redacted_ext.contains("[REDACTED PRIVATE KEY]"));

        // 3. JSON redaction on structured tool args with nested command string
        let tool_args_json = serde_json::json!({
            "command": "curl -H \"Authorization: Bearer secret-12345\" https://api.anthropic.com/v1/messages",
            "token": "ghp_topsecrettoken123",
            "url": "https://api.github.com"
        }).to_string();

        let display_redacted = Db::redact_sensitive_json_str(&tool_args_json);
        assert!(display_redacted.contains("Bearer ••••••••"));
        assert!(!display_redacted.contains("secret-12345"));
        assert!(display_redacted.contains("••••••••") || display_redacted.contains("gh••••23"));
        assert!(!display_redacted.contains("ghp_topsecrettoken123"));

        // 4. Stored payload integrity: bot_approvals retains raw arguments for gate execution
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        conn.execute(
            "INSERT OR REPLACE INTO workspaces (id, name, path) VALUES (1, 'test-ws', '/tmp/test')",
            [],
        ).unwrap();
        let db = Db(std::sync::Mutex::new(conn));

        let approval_id = db.insert_bot_approval(
            1,
            "coder",
            "sess-1",
            "connector_request",
            &tool_args_json,
            "Call GitHub connector",
        ).unwrap();

        // Check bot_approvals table: tool_args MUST be untampered original JSON!
        let conn = db.0.lock().unwrap();
        let stored_args: String = conn.query_row(
            "SELECT tool_args FROM bot_approvals WHERE id = ?1",
            rusqlite::params![approval_id],
            |r| r.get(0),
        ).unwrap();
        assert_eq!(stored_args, tool_args_json);

        // Check inbox table: output MUST be masked for display
        let inbox_output: String = conn.query_row(
            "SELECT output FROM inbox WHERE approval_id = ?1",
            rusqlite::params![approval_id],
            |r| r.get(0),
        ).unwrap();
        assert!(inbox_output.contains("Bearer ••••••••"));
        assert!(!inbox_output.contains("secret-12345"));
        assert!(!inbox_output.contains("ghp_topsecrettoken123"));
        drop(conn);

        // 5. Direct add_inbox_item (Mode M synced) must redact secrets before storage
        let inbox_id = db.add_inbox_item(
            1,
            None,
            "Job with secret sk-proj-secret00001111",
            "Output: Bearer super-secret-jwt && DATABASE_URL=postgres://u:pw123@host/db",
        ).unwrap();
        let conn = db.0.lock().unwrap();
        let (stored_title, stored_output): (String, String) = conn.query_row(
            "SELECT title, output FROM inbox WHERE id = ?1",
            [inbox_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        ).unwrap();
        assert!(!stored_title.contains("sk-proj-secret00001111"));
        assert!(!stored_output.contains("super-secret-jwt"));
        assert!(!stored_output.contains("pw123"));
        assert!(stored_output.contains("Bearer ••••••••"));
    }

    #[test]
    fn test_device_id_on_bot_approvals_and_startup_expiry() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        let db = Db(Mutex::new(conn));

        let machine_id = db.get_or_create_machine_id();
        assert!(!machine_id.is_empty());

        // 1. Insert approval via API -> stamps this device's device_id
        let app1_id = db
            .insert_bot_approval(
                1,
                "local-bot",
                "sess-1",
                "connector_request",
                r#"{"service":"github"}"#,
                "GitHub request",
            )
            .unwrap();

        // 2. Insert another pending approval simulating a synced remote approval from ANOTHER device
        let app2_id = "app-remote-device-999";
        let other_device_id = "device-macbook-remote-ulid";
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO bot_approvals (id, workspace_id, agent_id, session_id, tool_name, tool_args, summary, status, device_id)
                 VALUES (?1, 1, 'remote-bot', 'sess-2', 'shell', '{}', 'Remote action', 'pending', ?2)",
                rusqlite::params![app2_id, other_device_id],
            )
            .unwrap();
        }

        // Verify device_id is returned by list_pending_approvals
        let pending = db.list_pending_approvals().unwrap();
        let p1 = pending.iter().find(|a| a.id == app1_id).unwrap();
        let p2 = pending.iter().find(|a| a.id == app2_id).unwrap();
        assert_eq!(p1.device_id, machine_id);
        assert_eq!(p2.device_id, other_device_id);

        // 3. App restarts: expire orphaned pending approvals
        let expired_count = db.expire_orphaned_approvals().unwrap();
        assert_eq!(expired_count, 1, "Only this device's pending approval should expire");

        // 4. Verify this device's approval is expired
        let (status1, reason1) = {
            let conn = db.0.lock().unwrap();
            conn.query_row(
                "SELECT status, resolved_reason FROM bot_approvals WHERE id = ?1",
                rusqlite::params![app1_id],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
            )
            .unwrap()
        };
        assert_eq!(status1, "expired");
        assert_eq!(reason1, "App restarted while waiting");

        // 5. Verify the other device's approval remains pending
        let status2: String = {
            let conn = db.0.lock().unwrap();
            conn.query_row(
                "SELECT status FROM bot_approvals WHERE id = ?1",
                rusqlite::params![app2_id],
                |r| r.get(0),
            )
            .unwrap()
        };
        assert_eq!(status2, "pending", "Remote device approval must not expire on this device startup");
    }

    #[test]
    fn test_archive_keeps_usage_events_messages_and_session_log_totals_unchanged() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        conn.execute("INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'ws1', '/tmp/ws1', 'proj-1')", []).unwrap();
        let db = Db(Mutex::new(conn));

        // 1. Create chat session, session history, project session, messages, and usage events
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO chat_sessions (id, project_id, name, agent_id, cost_usd, tokens_prompt)
                 VALUES ('sess-arc-1', 'proj-1', 'Bot Chat 1', 'test-bot', 0.50, 100)",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO session_history (id, workspace_id, cli, session_id, agent_id, cost_usd, tokens_prompt)
                 VALUES (101, 1, 'test-bot', 'sess-arc-1', 'test-bot', 0.50, 100)",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO project_sessions (id, workspace_id, file_path, file_name, session_id, agent_name, agent_id, date, cost_usd, tokens, summary)
                 VALUES ('ps-1', 1, '.superconsole/sessions/sess-arc-1.md', 'sess-arc-1.md', 'sess-arc-1', 'test-bot', 'test-bot', '2026-10-16', 0.50, 100, 'A session log')",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO chat_messages (project_id, session_id, role, content)
                 VALUES ('proj-1', 'sess-arc-1', 'user', 'Hello bot'),
                        ('proj-1', 'sess-arc-1', 'assistant', 'Hello human')",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO usage_events (id, project_id, session_id, agent_id, cost_usd, tokens_prompt)
                 VALUES ('ue-1', 'proj-1', 'sess-arc-1', 'test-bot', 0.50, 100)",
                [],
            ).unwrap();
        }

        // Before archive: bot_usage and agent_usage show 0.50
        let bu_before = db.bot_usage("proj-1", "test-bot", None, None).unwrap();
        assert_eq!(bu_before.cost_usd, 0.50);
        let au_before = db.agent_usage("test-bot").unwrap();
        assert_eq!(au_before.0, 0.50);

        // 2. Archive session
        db.archive_session("sess-arc-1").unwrap();

        // Verify rows: is_archived = 1, archived_at is set
        {
            let conn = db.0.lock().unwrap();
            let (is_arc, arc_at): (i64, Option<String>) = conn.query_row(
                "SELECT is_archived, archived_at FROM chat_sessions WHERE id = 'sess-arc-1'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            ).unwrap();
            assert_eq!(is_arc, 1);
            assert!(arc_at.is_some());

            let (sh_arc, sh_at): (i64, Option<String>) = conn.query_row(
                "SELECT is_archived, archived_at FROM session_history WHERE session_id = 'sess-arc-1'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            ).unwrap();
            assert_eq!(sh_arc, 1);
            assert!(sh_at.is_some());

            // Messages and log files are fully preserved
            let msg_count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM chat_messages WHERE session_id = 'sess-arc-1'",
                [],
                |r| r.get(0),
            ).unwrap();
            assert_eq!(msg_count, 2);

            let log_count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM project_sessions WHERE session_id = 'sess-arc-1'",
                [],
                |r| r.get(0),
            ).unwrap();
            assert_eq!(log_count, 1);

            let ue_count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM usage_events WHERE session_id = 'sess-arc-1'",
                [],
                |r| r.get(0),
            ).unwrap();
            assert_eq!(ue_count, 1);
        }

        // Totals are completely unchanged!
        let bu_after = db.bot_usage("proj-1", "test-bot", None, None).unwrap();
        assert_eq!(bu_after.cost_usd, 0.50);
        assert_eq!(bu_after.tokens_total, 100);
        let au_after = db.agent_usage("test-bot").unwrap();
        assert_eq!(au_after.0, 0.50);

        // Active list excludes it, archived list includes it
        let active = db.list_chat_sessions("proj-1").unwrap();
        assert!(active.iter().all(|s| s.id != "sess-arc-1"));
        let archived = db.list_archived_chat_sessions("proj-1").unwrap();
        assert!(archived.iter().any(|s| s.id == "sess-arc-1"));
    }

    #[test]
    fn test_resume_latest_and_seeding_ignore_archived_sessions_and_restore_brings_back() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        conn.execute("INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'ws1', '/tmp/ws1', 'proj-1')", []).unwrap();
        let db = Db(Mutex::new(conn));

        // Create 2 sessions: session 1 older active, session 2 newer archived
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO chat_sessions (id, workspace_id, project_id, name, agent_id, updated_at, is_archived)
                 VALUES ('sess-1', 1, 'proj-1', 'Old Session', 'seed-bot', '2026-10-15T10:00:00', 0)",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO project_sessions (id, workspace_id, file_path, file_name, session_id, agent_name, agent_id, date, created_at, summary, is_archived)
                 VALUES ('ps-1', 1, '.superconsole/sessions/sess-1.md', 'sess-1.md', 'sess-1', 'seed-bot', 'seed-bot', '2026-10-15', '2026-10-15T10:00:00', 'Summary 1', 0)",
                [],
            ).unwrap();

            conn.execute(
                "INSERT INTO chat_sessions (id, workspace_id, project_id, name, agent_id, updated_at, is_archived)
                 VALUES ('sess-2', 1, 'proj-1', 'Newer Session', 'seed-bot', '2026-10-16T12:00:00', 0)",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO project_sessions (id, workspace_id, file_path, file_name, session_id, agent_name, agent_id, date, created_at, summary, is_archived)
                 VALUES ('ps-2', 1, '.superconsole/sessions/sess-2.md', 'sess-2.md', 'sess-2', 'seed-bot', 'seed-bot', '2026-10-16', '2026-10-16T12:00:00', 'Summary 2', 0)",
                [],
            ).unwrap();
        }

        // Before archiving, latest compaction summary picks Newer Session (Summary 2)
        let s_before = db.get_latest_bot_compaction_summary(1, "seed-bot").unwrap();
        assert_eq!(s_before, "Summary 2");

        // Archive newer session (sess-2)
        db.archive_session("sess-2").unwrap();

        // 1. get_latest_bot_compaction_summary ignores archived session and falls back to sess-1 (Summary 1)
        let s_archived = db.get_latest_bot_compaction_summary(1, "seed-bot").unwrap();
        assert_eq!(s_archived, "Summary 1");

        // 2. list_chat_sessions_for_agent ignores archived sessions (for resume latest)
        let agent_chats = db.list_chat_sessions_for_agent(1, "seed-bot").unwrap();
        assert_eq!(agent_chats.len(), 1);
        assert_eq!(agent_chats[0].id, "sess-1");

        // 3. Restore session 2 brings it back into both seeding and resume latest!
        db.restore_session("sess-2").unwrap();

        let s_restored = db.get_latest_bot_compaction_summary(1, "seed-bot").unwrap();
        assert_eq!(s_restored, "Summary 2");

        let agent_chats_restored = db.list_chat_sessions_for_agent(1, "seed-bot").unwrap();
        assert_eq!(agent_chats_restored.len(), 2);
        assert_eq!(agent_chats_restored[0].id, "sess-2"); // newer first
    }

    #[test]
    fn test_permanent_delete_leaves_bot_usage_unchanged_and_shows_under_deleted_sessions() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        conn.execute("INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'ws1', '/tmp/ws1', 'proj-1')", []).unwrap();
        let db = Db(Mutex::new(conn));

        // Insert session, messages, and usage events
        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO chat_sessions (id, project_id, name, agent_id, cost_usd, tokens_prompt)
                 VALUES ('sess-perm', 'proj-1', 'Session to Delete', 'del-bot', 1.25, 250)",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO chat_messages (project_id, session_id, role, content)
                 VALUES ('proj-1', 'sess-perm', 'user', 'Do something')",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO usage_events (id, project_id, session_id, agent_id, cost_usd, tokens_prompt)
                 VALUES ('ue-del', 'proj-1', 'sess-perm', 'del-bot', 1.25, 250)",
                [],
            ).unwrap();
        }

        let bu_pre = db.bot_usage("proj-1", "del-bot", None, None).unwrap();
        assert_eq!(bu_pre.cost_usd, 1.25);
        let au_pre = db.agent_usage("del-bot").unwrap();
        assert_eq!(au_pre.0, 1.25);

        // Delete permanently
        db.delete_session_permanently("sess-perm").unwrap();

        // 1. Session and messages are gone
        {
            let conn = db.0.lock().unwrap();
            let count_sess: i64 = conn.query_row("SELECT COUNT(*) FROM chat_sessions WHERE id = 'sess-perm'", [], |r| r.get(0)).unwrap();
            assert_eq!(count_sess, 0);
            let count_msg: i64 = conn.query_row("SELECT COUNT(*) FROM chat_messages WHERE session_id = 'sess-perm'", [], |r| r.get(0)).unwrap();
            assert_eq!(count_msg, 0);

            // 2. usage_events row is untouched!
            let count_ue: i64 = conn.query_row("SELECT COUNT(*) FROM usage_events WHERE session_id = 'sess-perm'", [], |r| r.get(0)).unwrap();
            assert_eq!(count_ue, 1);
        }

        // 3. bot_usage and agent_usage remain completely unchanged!
        let bu_post = db.bot_usage("proj-1", "del-bot", None, None).unwrap();
        assert_eq!(bu_post.cost_usd, 1.25);
        assert_eq!(bu_post.tokens_total, 250);
        let au_post = db.agent_usage("del-bot").unwrap();
        assert_eq!(au_post.0, 1.25);

        // 4. In list_bot_usage_sessions, shows as one line "Deleted sessions"
        let usage_items = db.list_bot_usage_sessions(1, "del-bot").unwrap();
        let del_row = usage_items.iter().find(|i| i.is_deleted).expect("must find deleted sessions row");
        assert_eq!(del_row.name, "Deleted sessions");
        assert_eq!(del_row.cost_usd, 1.25);
        assert_eq!(del_row.tokens, 250);
    }

    #[test]
    fn test_weekly_cap_counts_archived_and_deleted_sessions() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        conn.execute("INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'ws1', '/tmp/ws1', 'proj-1')", []).unwrap();
        let db = Db(Mutex::new(conn));

        // Create 3 sessions: active (0.30), archived (0.40), permanently deleted (0.50)
        {
            let conn = db.0.lock().unwrap();
            // Active session
            conn.execute(
                "INSERT INTO chat_sessions (id, workspace_id, project_id, name, agent_id, cost_usd, is_archived)
                 VALUES ('sess-act', 1, 'proj-1', 'Active', 'cap-bot', 0.30, 0)",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO usage_events (id, project_id, session_id, agent_id, cost_usd)
                 VALUES ('ue-act', 'proj-1', 'sess-act', 'cap-bot', 0.30)",
                [],
            ).unwrap();

            // Archived session
            conn.execute(
                "INSERT INTO chat_sessions (id, workspace_id, project_id, name, agent_id, cost_usd, is_archived)
                 VALUES ('sess-arc', 1, 'proj-1', 'Archived', 'cap-bot', 0.40, 0)",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO usage_events (id, project_id, session_id, agent_id, cost_usd)
                 VALUES ('ue-arc', 'proj-1', 'sess-arc', 'cap-bot', 0.40)",
                [],
            ).unwrap();

            // Session to permanently delete
            conn.execute(
                "INSERT INTO chat_sessions (id, workspace_id, project_id, name, agent_id, cost_usd, is_archived)
                 VALUES ('sess-del', 1, 'proj-1', 'Deleted', 'cap-bot', 0.50, 0)",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO usage_events (id, project_id, session_id, agent_id, cost_usd)
                 VALUES ('ue-del', 'proj-1', 'sess-del', 'cap-bot', 0.50)",
                [],
            ).unwrap();
        }

        db.archive_session("sess-arc").unwrap();
        db.delete_session_permanently("sess-del").unwrap();

        // Weekly cap calculation: bot_weekly_cost_usd
        let weekly_cost = db.bot_weekly_cost_usd(1, "cap-bot").unwrap();
        let diff = (weekly_cost - 1.20).abs();
        assert!(diff < 0.0001, "Weekly cap must sum active (0.30) + archived (0.40) + deleted (0.50) = 1.20, got {}", weekly_cost);
    }

    #[test]
    fn test_rebuild_agent_usage_equals_incremental() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        conn.execute("INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'ws1', '/tmp/ws1', 'proj-rebuild')", []).unwrap();
        let db = Db(Mutex::new(conn));

        // Create 2 events for agent "coder-bot"
        let ev1 = UsageEvent {
            id: "ue-rb-1".to_string(),
            project_id: "proj-rebuild".to_string(),
            org_id: None,
            user_id: None,
            session_id: Some("sess-rb-1".to_string()),
            model: Some("gpt-4o".to_string()),
            provider: Some("openai".to_string()),
            cli: Some("superconsole".to_string()),
            tokens_prompt: 150,
            tokens_prompt_cached: 50,
            tokens_completion: 80,
            tokens_reasoning: 20,
            cost_usd: 0.045,
            cache_hit_rate: 0.25,
            estimated: false,
            rate_prompt_per_1m: Some(5.0),
            rate_cached_per_1m: Some(2.5),
            rate_completion_per_1m: Some(15.0),
            rate_reasoning_per_1m: Some(15.0),
            started_at: Some("2026-10-17T10:00:00Z".to_string()),
            ended_at: Some("2026-10-17T10:05:00Z".to_string()),
            agent_id: Some("coder-bot".to_string()),
        };
        let ev2 = UsageEvent {
            id: "ue-rb-2".to_string(),
            project_id: "proj-rebuild".to_string(),
            org_id: None,
            user_id: None,
            session_id: Some("sess-rb-2".to_string()),
            model: Some("gpt-4o".to_string()),
            provider: Some("openai".to_string()),
            cli: Some("superconsole".to_string()),
            tokens_prompt: 250,
            tokens_prompt_cached: 100,
            tokens_completion: 120,
            tokens_reasoning: 30,
            cost_usd: 0.085,
            cache_hit_rate: 0.3,
            estimated: true,
            rate_prompt_per_1m: Some(5.0),
            rate_cached_per_1m: Some(2.5),
            rate_completion_per_1m: Some(15.0),
            rate_reasoning_per_1m: Some(15.0),
            started_at: Some("2026-10-17T11:00:00Z".to_string()),
            ended_at: Some("2026-10-17T11:06:00Z".to_string()),
            agent_id: Some("coder-bot".to_string()),
        };

        db.insert_usage_event(&ev1).unwrap();
        db.insert_usage_event(&ev2).unwrap();

        // Simulate incremental fold into agent_usage as done by record_usage
        let key = "proj-rebuild:coder-bot";
        let mut inc_row = crate::usage::zero_row(key);
        inc_row["id"] = serde_json::json!(key);
        inc_row["project_id"] = serde_json::json!("proj-rebuild");
        inc_row["agent_id"] = serde_json::json!("coder-bot");
        inc_row["first_event_at"] = serde_json::json!("2026-10-17T10:00:00Z");
        inc_row["last_event_at"] = serde_json::json!("2026-10-17T10:05:00Z");
        crate::usage::apply_event(&mut inc_row, &ev1, "agent", None);
        inc_row["session_count"] = serde_json::json!(1);

        inc_row["last_event_at"] = serde_json::json!("2026-10-17T11:06:00Z");
        crate::usage::apply_event(&mut inc_row, &ev2, "agent", None);
        inc_row["session_count"] = serde_json::json!(2);

        db.put_usage_row("agent_usage", &inc_row).unwrap();

        // Now rebuild agent_usage from usage_events
        let rebuilt = db.rebuild_agent_usage("proj-rebuild").unwrap();
        assert_eq!(rebuilt.len(), 1);

        let inc_read = db.get_usage_row("agent_usage", key).unwrap();
        let rb_row = &rebuilt[0];

        assert_eq!(rb_row["cost_lifetime_usd"], inc_read["cost_lifetime_usd"]);
        assert_eq!(rb_row["tokens_prompt_lifetime"], inc_read["tokens_prompt_lifetime"]);
        assert_eq!(rb_row["tokens_prompt_cached_lifetime"], inc_read["tokens_prompt_cached_lifetime"]);
        assert_eq!(rb_row["tokens_completion_lifetime"], inc_read["tokens_completion_lifetime"]);
        assert_eq!(rb_row["tokens_reasoning_lifetime"], inc_read["tokens_reasoning_lifetime"]);
        assert_eq!(rb_row["session_count"], inc_read["session_count"]);
        assert_eq!(rb_row["first_event_at"], inc_read["first_event_at"]);
        assert_eq!(rb_row["last_event_at"], inc_read["last_event_at"]);
    }

    #[test]
    fn test_permanent_delete_removes_markdown_file_and_file_bodies_row() {
        let temp_dir = std::env::temp_dir().join(format!("test_ws_del_{}", ulid::Ulid::new().to_string()));
        let sessions_dir = temp_dir.join(".superconsole").join("sessions");
        std::fs::create_dir_all(&sessions_dir).unwrap();

        let arc_file = sessions_dir.join("sess-arc.md");
        let del_file = sessions_dir.join("sess-del.md");
        std::fs::write(&arc_file, "# Archived Session Content").unwrap();
        std::fs::write(&del_file, "# Deleted Session Content").unwrap();

        let conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        conn.execute(
            "INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'ws1', ?1, 'proj-del')",
            rusqlite::params![temp_dir.to_str().unwrap()],
        ).unwrap();

        conn.execute(
            "INSERT INTO chat_sessions (id, workspace_id, project_id, name, agent_id, cost_usd)
             VALUES ('sess-arc', 1, 'proj-del', 'Arc', 'bot1', 0.10),
                    ('sess-del', 1, 'proj-del', 'Del', 'bot1', 0.20)",
            [],
        ).unwrap();

        conn.execute(
            "INSERT INTO file_bodies (scope, scope_id, rel_path, body)
             VALUES ('project', '1', '.superconsole/sessions/sess-arc.md', 'content-arc'),
                    ('project', '1', '.superconsole/sessions/sess-del.md', 'content-del')",
            [],
        ).unwrap();

        let db = Db(Mutex::new(conn));

        // Archive sess-arc
        db.archive_session("sess-arc").unwrap();
        assert!(arc_file.exists(), "Archive must keep the markdown session file on disk");
        {
            let conn = db.0.lock().unwrap();
            let count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM file_bodies WHERE rel_path = '.superconsole/sessions/sess-arc.md'",
                [],
                |r| r.get(0),
            ).unwrap();
            assert_eq!(count, 1, "Archive must preserve the file_bodies row");
        }

        // Delete sess-del permanently
        db.delete_session_permanently("sess-del").unwrap();
        assert!(!del_file.exists(), "Permanent delete must remove the markdown session file from disk");
        {
            let conn = db.0.lock().unwrap();
            let count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM file_bodies WHERE rel_path = '.superconsole/sessions/sess-del.md'",
                [],
                |r| r.get(0),
            ).unwrap();
            assert_eq!(count, 0, "Permanent delete must remove the file_bodies row");

            let chat_count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM chat_sessions WHERE id = 'sess-del'",
                [],
                |r| r.get(0),
            ).unwrap();
            assert_eq!(chat_count, 0, "Permanent delete must remove chat_sessions row");
        }

        // Test permanent delete on a bot CLI session id containing colons.
        let colon_file = sessions_dir.join("1:claude:sess-colon.md");
        std::fs::write(&colon_file, "# Colon Session Content").unwrap();
        assert!(colon_file.exists());

        let outside_file = temp_dir.join("outside_sessions.txt");
        std::fs::write(&outside_file, "must not be deleted").unwrap();

        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO chat_sessions (id, workspace_id, project_id, name, agent_id, cost_usd)
                 VALUES ('1:claude:sess-colon', 1, 'proj-del', 'Colon CLI', 'bot1', 0.30)",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO chat_messages (project_id, session_id, role, content)
                 VALUES ('proj-del', '1:claude:sess-colon', 'user', 'colon session msg')",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO usage_events (id, project_id, session_id, agent_id, cost_usd, tokens_prompt)
                 VALUES ('ue-colon', 'proj-del', '1:claude:sess-colon', 'bot1', 0.30, 150)",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO file_bodies (scope, scope_id, rel_path, body)
                 VALUES ('project', '1', '.superconsole/sessions/1:claude:sess-colon.md', 'content-colon')",
                [],
            ).unwrap();
        }

        let bu_pre = db.bot_usage("proj-del", "bot1", None, None).unwrap();
        let au_pre = db.agent_usage("bot1").unwrap();

        db.delete_session_permanently("1:claude:sess-colon").unwrap();

        // 1. Session file is deleted
        assert!(!colon_file.exists(), "Permanent delete must remove the colon session .md file from disk");
        // 2. File outside .superconsole/sessions is untouched
        assert!(outside_file.exists(), "Files outside .superconsole/sessions must not be touched");

        // 3. DB session rows and messages are gone
        {
            let conn = db.0.lock().unwrap();
            let count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM chat_sessions WHERE id = '1:claude:sess-colon'",
                [],
                |r| r.get(0),
            ).unwrap();
            assert_eq!(count, 0, "chat_sessions row must be deleted");

            let msg_count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM chat_messages WHERE session_id = '1:claude:sess-colon'",
                [],
                |r| r.get(0),
            ).unwrap();
            assert_eq!(msg_count, 0, "chat_messages rows must be deleted");

            let fb_count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM file_bodies WHERE rel_path = '.superconsole/sessions/1:claude:sess-colon.md'",
                [],
                |r| r.get(0),
            ).unwrap();
            assert_eq!(fb_count, 0, "file_bodies row must be deleted");

            // 4. usage_events is untouched
            let ue_count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM usage_events WHERE session_id = '1:claude:sess-colon'",
                [],
                |r| r.get(0),
            ).unwrap();
            assert_eq!(ue_count, 1, "usage_events row must remain untouched");
        }

        // 5. bot_usage and agent_usage are untouched
        let bu_post = db.bot_usage("proj-del", "bot1", None, None).unwrap();
        let au_post = db.agent_usage("bot1").unwrap();
        assert_eq!(bu_post.cost_usd, bu_pre.cost_usd);
        assert_eq!(bu_post.tokens_total, bu_pre.tokens_total);
        assert_eq!(au_post.0, au_pre.0);

        let _ = std::fs::remove_dir_all(&temp_dir);
    }

    #[test]
    fn test_single_cost_source_agreement() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        conn.execute("INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'ws1', '/tmp/ws1', 'proj-agree')", []).unwrap();
        let db = Db(Mutex::new(conn));

        {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO chat_sessions (id, workspace_id, project_id, name, agent_id, cost_usd, tokens_prompt, tokens_completion, tokens_reasoning)
                 VALUES ('sess-ag-1', 1, 'proj-agree', 'Chat sess', 'bot-agree', 0.50, 300, 200, 0)",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO session_history (id, workspace_id, cli, session_id, agent_id, cost_usd, tokens_prompt, tokens_completion, tokens_reasoning, started_at)
                 VALUES (201, 1, 'bot-agree', 'sess-ag-2', 'bot-agree', 0.75, 400, 350, 0, datetime('now'))",
                [],
            ).unwrap();
            conn.execute(
                "INSERT INTO usage_events (id, project_id, session_id, agent_id, cost_usd, tokens_prompt, tokens_completion, estimated)
                 VALUES ('ue-ag-1', 'proj-agree', 'sess-ag-1', 'bot-agree', 0.50, 300, 200, 1),
                        ('ue-ag-2', 'proj-agree', 'sess-ag-2', 'bot-agree', 0.75, 400, 350, 0)",
                [],
            ).unwrap();
        }

        // Rebuild agent_usage row
        db.rebuild_agent_usage("proj-agree").unwrap();

        // 1. One cost function: bot_usage
        let summary = db.bot_usage("proj-agree", "bot-agree", None, None).unwrap();
        assert!((summary.cost_usd - 1.25).abs() < 0.0001);
        assert_eq!(summary.tokens_total, 1250);
        assert!(summary.estimated, "Estimated flag should be true if any event was estimated");

        // 2. bot_weekly_cost_usd wrapper agrees
        let weekly_cost = db.bot_weekly_cost_usd(1, "bot-agree").unwrap();
        assert!((weekly_cost - summary.cost_usd).abs() < 0.0001);

        // 3. list_bot_usage_sessions agrees and carries estimated
        let sessions = db.list_bot_usage_sessions(1, "bot-agree").unwrap();
        let sessions_cost: f64 = sessions.iter().map(|s| s.cost_usd).sum();
        let sessions_tokens: i64 = sessions.iter().map(|s| s.tokens).sum();
        assert!((sessions_cost - summary.cost_usd).abs() < 0.0001);
        assert_eq!(sessions_tokens, summary.tokens_total);
        let chat_item = sessions.iter().find(|s| s.session_id == "sess-ag-1").unwrap();
        assert!(chat_item.estimated, "Session with estimated usage event must be marked estimated");
        let cli_item = sessions.iter().find(|s| s.session_id == "sess-ag-2").unwrap();
        assert!(!cli_item.estimated);

        // 4. agent_usage table row agrees
        let au_row = db.get_usage_row("agent_usage", "proj-agree:bot-agree").unwrap();
        assert!((au_row["cost_lifetime_usd"].as_f64().unwrap() - summary.cost_usd).abs() < 0.0001);
        let au_tokens = au_row["tokens_prompt_lifetime"].as_i64().unwrap()
            + au_row["tokens_completion_lifetime"].as_i64().unwrap();
        assert_eq!(au_tokens, summary.tokens_total);
    }

    #[test]
    fn test_two_devices_each_claims_job_only_owners_due_query_returns_it() {
        let conn_a = rusqlite::Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn_a).unwrap();
        conn_a.execute("INSERT INTO env_vars (scope, scope_id, key, value, is_secret, user_id, updated_by) VALUES ('account', 'local', 'device_id', 'device_alpha', 0, 'system', 'system')", []).unwrap();
        conn_a.execute("INSERT OR REPLACE INTO workspaces (id, name, path) VALUES (1, 'ws1', '/tmp/ws1')", []).unwrap();
        let db_a = Db(std::sync::Mutex::new(conn_a));

        let conn_b = rusqlite::Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn_b).unwrap();
        conn_b.execute("INSERT INTO env_vars (scope, scope_id, key, value, is_secret, user_id, updated_by) VALUES ('account', 'local', 'device_id', 'device_beta', 0, 'system', 'system')", []).unwrap();
        conn_b.execute("INSERT OR REPLACE INTO workspaces (id, name, path) VALUES (1, 'ws1', '/tmp/ws1')", []).unwrap();
        let db_b = Db(std::sync::Mutex::new(conn_b));

        let now = "2026-10-18 12:00:00";
        let due_time = "2026-10-18 11:59:00";

        for db in &[&db_a, &db_b] {
            let conn = db.0.lock().unwrap();
            conn.execute(
                "INSERT INTO jobs (id, workspace_id, name, command, schedule, enabled, next_run, run_mode, run_config, trigger_type, trigger_config, allowed_connectors, last_run_cost_usd, last_run_tokens, device_id)
                 VALUES (1, 1, 'Job Alpha', 'echo alpha', '0 * * * *', 1, ?1, 'cli', '{}', 'cron', '{}', '[]', 0.0, 0, 'device_alpha'),
                        (2, 1, 'Job Beta', 'echo beta', '0 * * * *', 1, ?1, 'cli', '{}', 'cron', '{}', '[]', 0.0, 0, 'device_beta'),
                        (3, 1, 'Job Shared', 'echo shared', '0 * * * *', 1, ?1, 'cli', '{}', 'cron', '{}', '[]', 0.0, 0, NULL)",
                rusqlite::params![due_time],
            ).unwrap();
        }

        // Query due_jobs on device Alpha
        let due_a = db_a.due_jobs(now).unwrap();
        let ids_a: Vec<i64> = due_a.iter().map(|j| j.id).collect();
        assert!(ids_a.contains(&1), "device_alpha must see Job 1 (owned by device_alpha)");
        assert!(!ids_a.contains(&3), "device_alpha must NOT see Job 3 (unassigned/NULL is inert)");
        assert!(!ids_a.contains(&2), "device_alpha must NOT see Job 2 (owned by device_beta)");

        // Query due_jobs on device Beta
        let due_b = db_b.due_jobs(now).unwrap();
        let ids_b: Vec<i64> = due_b.iter().map(|j| j.id).collect();
        assert!(ids_b.contains(&2), "device_beta must see Job 2 (owned by device_beta)");
        assert!(!ids_b.contains(&3), "device_beta must NOT see Job 3 (unassigned/NULL is inert)");
        assert!(!ids_b.contains(&1), "device_beta must NOT see Job 1 (owned by device_alpha)");

        // Device Alpha claims Job 3 using set_job_device
        db_a.set_job_device(3, "device_alpha").unwrap();
        let due_a_after = db_a.due_jobs(now).unwrap();
        let ids_a_after: Vec<i64> = due_a_after.iter().map(|j| j.id).collect();
        assert!(ids_a_after.contains(&1));
        assert!(ids_a_after.contains(&3), "device_alpha now sees Job 3 after claiming it");
        assert!(!ids_a_after.contains(&2));
    }
}


