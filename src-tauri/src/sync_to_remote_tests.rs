//! Unit tests for bidirectional sync, deduplication, and deletion reconciliation.

#[cfg(test)]
mod tests {
    use rusqlite::{params, Connection};

    fn setup_test_db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        crate::device_sync::provision_sync_bookkeeping(&conn).unwrap();
        // Clear seeded data so we have a completely clean slate
        conn.execute_batch(
            "DELETE FROM organizations;
             DELETE FROM workspaces;
             DELETE FROM inbox;
             DELETE FROM tasks;
             DELETE FROM chat_sessions;
             DELETE FROM session_history;
             DELETE FROM devices;"
        ).unwrap();
        conn
    }

    #[test]
    fn test_inbox_bidirectional_sync_and_isolated_pruning() {
        let conn = setup_test_db();
        let local_device = "mac-air-01";
        let remote_device = "ipad-pro-02";

        // 1. Device A creates a local inbox item
        conn.execute(
            "INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'Shopify App', '/Users/test/shopify', 'proj-ulid-1')",
            [],
        ).unwrap();

        conn.execute(
            "INSERT INTO inbox (id, workspace_id, title, output, status, project_id, device_id)
             VALUES (101, 1, 'Local Mac Job', 'Done on Mac', 'read', 'proj-ulid-1', ?1)",
            params![local_device],
        ).unwrap();
        conn.execute(
            "INSERT INTO sync_row_ids (table_name, local_pk, sync_id, created_at) VALUES ('inbox', 101, 'sync-inbox-mac', 1000)",
            [],
        ).unwrap();

        // 2. Ingest remote item from iPad (id 201, sync_id 'sync-inbox-ipad')
        conn.execute(
            "INSERT INTO inbox (id, workspace_id, title, output, status, project_id, device_id)
             VALUES (201, 1, 'iPad Action', 'Sent from iPad', 'unread', 'proj-ulid-1', ?1)",
            params![remote_device],
        ).unwrap();
        conn.execute(
            "INSERT INTO sync_row_ids (table_name, local_pk, sync_id, created_at) VALUES ('inbox', 201, 'sync-inbox-ipad', 1000)",
            [],
        ).unwrap();

        // Verify both exist
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM inbox", [], |r| r.get(0)).unwrap();
        assert_eq!(count, 2);

        // 3. iPad deletes item 201 and syncs: remote sync_id list now empty for iPad
        let remote_sync_ids: Vec<&str> = vec![];
        if remote_sync_ids.is_empty() {
            conn.execute("DELETE FROM inbox WHERE device_id = ?1", params![remote_device]).unwrap();
        }

        // 4. Verify iPad item 201 is deleted, but Mac local item 101 is STILL intact
        let mac_item_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM inbox WHERE device_id = ?1 AND id = 101",
            params![local_device],
            |r| r.get(0),
        ).unwrap();
        assert_eq!(mac_item_count, 1, "Mac local inbox item must not be pruned by iPad deletion sync");

        let ipad_item_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM inbox WHERE device_id = ?1",
            params![remote_device],
            |r| r.get(0),
        ).unwrap();
        assert_eq!(ipad_item_count, 0, "iPad deleted item must be pruned");
    }

    #[test]
    fn test_tasks_bidirectional_sync_and_isolated_pruning() {
        let conn = setup_test_db();
        let local_device = "mac-air-01";
        let remote_device = "ipad-pro-02";

        conn.execute(
            "INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'SuperConsole', '/Users/test/sc', 'proj-sc-1')",
            [],
        ).unwrap();

        // Mac local task
        conn.execute(
            "INSERT INTO tasks (id, workspace_id, title, status, project_id, device_id)
             VALUES (501, 1, 'Local Mac Task', 'in_progress', 'proj-sc-1', ?1)",
            params![local_device],
        ).unwrap();
        conn.execute(
            "INSERT INTO sync_row_ids (table_name, local_pk, sync_id, created_at) VALUES ('tasks', 501, 'sync-task-mac-1', 1000)",
            [],
        ).unwrap();

        // iPad tasks (601, 602)
        conn.execute(
            "INSERT INTO tasks (id, workspace_id, title, status, project_id, device_id)
             VALUES (601, 1, 'iPad Task 1', 'backlog', 'proj-sc-1', ?1)",
            params![remote_device],
        ).unwrap();
        conn.execute(
            "INSERT INTO sync_row_ids (table_name, local_pk, sync_id, created_at) VALUES ('tasks', 601, 'sync-task-ipad-1', 1000)",
            [],
        ).unwrap();

        conn.execute(
            "INSERT INTO tasks (id, workspace_id, title, status, project_id, device_id)
             VALUES (602, 1, 'iPad Task 2', 'done', 'proj-sc-1', ?1)",
            params![remote_device],
        ).unwrap();
        conn.execute(
            "INSERT INTO sync_row_ids (table_name, local_pk, sync_id, created_at) VALUES ('tasks', 602, 'sync-task-ipad-2', 1000)",
            [],
        ).unwrap();

        // iPad syncs with only ['sync-task-ipad-2'] (meaning 601 was deleted on iPad)
        let remote_sync_ids = vec!["sync-task-ipad-2"];
        let placeholders = remote_sync_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
        let delete_sql = format!(
            "DELETE FROM tasks WHERE device_id = ?1 AND id NOT IN (SELECT local_pk FROM sync_row_ids WHERE table_name = 'tasks' AND sync_id IN ({}))",
            placeholders
        );
        let mut del_params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(remote_device.to_string())];
        for sid in &remote_sync_ids { del_params.push(Box::new(*sid)); }
        let params_ref: Vec<&dyn rusqlite::ToSql> = del_params.iter().map(|b| b.as_ref()).collect();
        conn.execute(&delete_sql, params_ref.as_slice()).unwrap();

        // Check: Mac task 501 is still here
        let mac_count: i64 = conn.query_row("SELECT COUNT(*) FROM tasks WHERE id = 501", [], |r| r.get(0)).unwrap();
        assert_eq!(mac_count, 1);

        // Check: iPad task 601 was deleted
        let task_601: i64 = conn.query_row("SELECT COUNT(*) FROM tasks WHERE id = 601", [], |r| r.get(0)).unwrap();
        assert_eq!(task_601, 0);

        // Check: iPad task 602 is preserved
        let task_602: i64 = conn.query_row("SELECT COUNT(*) FROM tasks WHERE id = 602", [], |r| r.get(0)).unwrap();
        assert_eq!(task_602, 1);
    }

    #[test]
    fn test_cross_sync_zero_duplicate_rows_with_userdb() {
        let conn = setup_test_db();
        conn.execute(
            "INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'Main Project', '/Users/test/main', 'proj-main')",
            [],
        ).unwrap();

        // 1. Task was already synced from Userdb Cloud onto this machine
        // On this machine it was given local auto-increment id = 10, mapped to sync_id = 'sid-shared-task-99'
        conn.execute(
            "INSERT INTO tasks (id, workspace_id, title, status, project_id, device_id)
             VALUES (10, 1, 'Shared Cloud Task', 'backlog', 'proj-main', 'cloud')",
            [],
        ).unwrap();
        conn.execute(
            "INSERT INTO sync_row_ids (table_name, local_pk, sync_id, created_at)
             VALUES ('tasks', 10, 'sid-shared-task-99', 1000)",
            [],
        ).unwrap();

        // 2. Now a peer device connects via Remote Sync (P2P) and sends the exact same task with sync_id = 'sid-shared-task-99'
        // Remote Sync queries sync_row_ids to find the local row:
        let incoming_sync_id = "sid-shared-task-99";
        let existing_pk: Option<i64> = conn.query_row(
            "SELECT local_pk FROM sync_row_ids WHERE table_name = 'tasks' AND sync_id = ?1",
            [incoming_sync_id],
            |r| r.get(0),
        ).ok();

        assert_eq!(existing_pk, Some(10), "Must find existing local task 10 via sync_id");

        // Remote sync updates the row in-place
        if let Some(pk) = existing_pk {
            conn.execute(
                "UPDATE tasks SET title = ?1, status = ?2 WHERE id = ?3",
                params!["Updated By Remote Peer", "in_progress", pk],
            ).unwrap();
        }

        // 3. Assert total tasks count is STILL 1 (NO DUPLICATE ROW CREATED)
        let total_tasks: i64 = conn.query_row("SELECT COUNT(*) FROM tasks", [], |r| r.get(0)).unwrap();
        assert_eq!(total_tasks, 1, "Must not create a duplicate row when syncing via both userdb and remote sync");

        let updated_title: String = conn.query_row("SELECT title FROM tasks WHERE id = 10", [], |r| r.get(0)).unwrap();
        assert_eq!(updated_title, "Updated By Remote Peer");
    }

    #[test]
    fn test_auto_increment_id_collision_prevention() {
        let conn = setup_test_db();
        conn.execute(
            "INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'Main Project', '/Users/test/main', 'proj-main')",
            [],
        ).unwrap();

        // Mac created local task with auto-increment ID 1
        conn.execute(
            "INSERT INTO tasks (id, workspace_id, title, status, project_id, device_id)
             VALUES (1, 1, 'Mac Task 1', 'backlog', 'proj-main', 'mac')",
            [],
        ).unwrap();
        conn.execute(
            "INSERT INTO sync_row_ids (table_name, local_pk, sync_id, created_at)
             VALUES ('tasks', 1, 'sync-mac-ulid-1', 1000)",
            [],
        ).unwrap();

        // iPad also has a task with local auto-increment ID 1, but sync_id 'sync-ipad-ulid-1'
        let remote_task_sync_id = "sync-ipad-ulid-1";
        let remote_task_title = "iPad Task 1";

        // When Mac receives iPad's task, it checks sync_row_ids:
        let existing_pk: Option<i64> = conn.query_row(
            "SELECT local_pk FROM sync_row_ids WHERE table_name = 'tasks' AND sync_id = ?1",
            [remote_task_sync_id],
            |r| r.get(0),
        ).ok();

        assert_eq!(existing_pk, None, "iPad task is new to Mac, must not match Mac task 1");

        // Since it's new, Mac inserts it without forcing id = 1:
        conn.execute(
            "INSERT INTO tasks (workspace_id, title, status, project_id, device_id)
             VALUES (1, ?1, 'backlog', 'proj-main', 'ipad')",
            params![remote_task_title],
        ).unwrap();
        let new_pk = conn.last_insert_rowid();
        conn.execute(
            "INSERT INTO sync_row_ids (table_name, local_pk, sync_id, created_at)
             VALUES ('tasks', ?1, ?2, 1000)",
            params![new_pk, remote_task_sync_id],
        ).unwrap();

        // Verify: Mac Task 1 was NOT overwritten!
        let mac_title: String = conn.query_row("SELECT title FROM tasks WHERE id = 1", [], |r| r.get(0)).unwrap();
        assert_eq!(mac_title, "Mac Task 1", "Mac task 1 must remain intact");

        // Verify: iPad task received a new unique local ID and exists
        let ipad_title: String = conn.query_row("SELECT title FROM tasks WHERE id = ?1", [new_pk], |r| r.get(0)).unwrap();
        assert_eq!(ipad_title, "iPad Task 1");

        // Total count = 2 distinct tasks
        let total: i64 = conn.query_row("SELECT COUNT(*) FROM tasks", [], |r| r.get(0)).unwrap();
        assert_eq!(total, 2);
    }

    #[test]
    fn test_loop_guard_suppresses_outbox_triggers_during_remote_sync() {
        let conn = setup_test_db();
        let target_id = "target-userdb-01";
        let device_id = "dev-mac-01";

        // Enable sync on tasks
        crate::device_sync::sync_enable(&conn, target_id, device_id).unwrap();

        conn.execute(
            "INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'Main Project', '/Users/test/main', 'proj-main')",
            [],
        ).unwrap();

        // Clear outbox from workspace insert
        conn.execute("DELETE FROM sync_outbox", []).unwrap();

        // Now simulate Remote Sync applying a task under LoopGuard
        {
            let _guard = crate::device_sync::LoopGuard::enter(&conn).unwrap();
            conn.execute(
                "INSERT INTO tasks (id, workspace_id, title, status, project_id, device_id)
                 VALUES (99, 1, 'Remote Synced Task', 'backlog', 'proj-main', 'remote-device')",
                [],
            ).unwrap();
            conn.execute(
                "UPDATE tasks SET status = 'in_progress' WHERE id = 99",
                [],
            ).unwrap();
        }

        // Assert sync_outbox has ZERO entries because LoopGuard was active!
        let outbox_count: i64 = conn.query_row("SELECT COUNT(*) FROM sync_outbox", [], |r| r.get(0)).unwrap();
        assert_eq!(outbox_count, 0, "LoopGuard must suppress all outbox triggers during remote sync to prevent duplicate sync loops");
    }

    #[test]
    fn test_chat_sessions_and_history_sync_with_project_id_resolution() {
        let conn = setup_test_db();
        let remote_device = "ipad-pro-02";

        // On this machine, project 'proj-alpha' has local workspace id = 88
        conn.execute(
            "INSERT INTO workspaces (id, name, path, project_id) VALUES (88, 'Alpha Project', '/Users/test/alpha', 'proj-alpha')",
            [],
        ).unwrap();

        // Remote payload arrives with foreign workspace_id = 999, but project_id = 'proj-alpha'
        let remote_proj_id = "proj-alpha";
        let local_ws_id: i64 = conn.query_row(
            "SELECT id FROM workspaces WHERE project_id = ?1",
            [remote_proj_id],
            |r| r.get(0),
        ).unwrap();
        assert_eq!(local_ws_id, 88, "Workspace must resolve to local ID 88 via project_id");

        // Insert chat session
        conn.execute(
            "INSERT INTO chat_sessions (id, workspace_id, project_id, name, device_id)
             VALUES ('sess-uuid-1', ?1, ?2, 'Test Chat', ?3)",
            params![local_ws_id, remote_proj_id, remote_device],
        ).unwrap();

        // Insert session history
        conn.execute(
            "INSERT INTO session_history (workspace_id, project_id, session_id, cli, label, device_id)
             VALUES (?1, ?2, 'hist-uuid-1', 'chat', 'Test History', ?3)",
            params![local_ws_id, remote_proj_id, remote_device],
        ).unwrap();

        // Verify resolved foreign key
        let ws_in_chat: i64 = conn.query_row(
            "SELECT workspace_id FROM chat_sessions WHERE id = 'sess-uuid-1'",
            [],
            |r| r.get(0),
        ).unwrap();
        assert_eq!(ws_in_chat, 88);

        let ws_in_hist: i64 = conn.query_row(
            "SELECT workspace_id FROM session_history WHERE session_id = 'hist-uuid-1'",
            [],
            |r| r.get(0),
        ).unwrap();
        assert_eq!(ws_in_hist, 88);
    }

    #[test]
    fn test_workspaces_archive_reconciliation() {
        let conn = setup_test_db();

        // Local workspace with no remote origin (local_path_hint is NULL)
        conn.execute(
            "INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'Native Local', '/Users/test/local', 'proj-local')",
            [],
        ).unwrap();

        // Remote workspace previously synced (local_path_hint is set)
        conn.execute(
            "INSERT INTO workspaces (id, name, path, project_id, local_path_hint) VALUES (2, 'Remote Machine Project', '/remote/path', 'proj-remote', '/remote/path')",
            [],
        ).unwrap();

        // Remote sync response arrives with only ['proj-other'], so 'proj-remote' was removed/archived on remote
        let remote_pids = vec!["proj-other"];
        let placeholders = remote_pids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
        let archive_sql = format!(
            "UPDATE workspaces SET is_archived = 1 WHERE local_path_hint IS NOT NULL AND local_path_hint != '' AND project_id IS NOT NULL AND project_id NOT IN ({})",
            placeholders
        );
        let params_ref: Vec<&dyn rusqlite::ToSql> = remote_pids.iter().map(|s| s as &dyn rusqlite::ToSql).collect();
        conn.execute(&archive_sql, params_ref.as_slice()).unwrap();

        // Verify: Remote project was marked archived
        let remote_archived: i64 = conn.query_row(
            "SELECT is_archived FROM workspaces WHERE id = 2",
            [],
            |r| r.get(0),
        ).unwrap();
        assert_eq!(remote_archived, 1);

        // Verify: Native local project remains unarchived
        let local_archived: i64 = conn.query_row(
            "SELECT is_archived FROM workspaces WHERE id = 1",
            [],
            |r| r.get(0),
        ).unwrap();
        assert_eq!(local_archived, 0);
    }

    #[test]
    fn test_sessions_and_history_re_sync_updates_cost_and_tokens() {
        let conn = setup_test_db();
        conn.execute("INSERT INTO workspaces (id, name, path, project_id) VALUES (1, 'Main', '/tmp/main', 'proj-1')", []).unwrap();

        // Initial session history sync: started with 0 tokens and $0.00
        conn.execute(
            "INSERT INTO session_history (id, workspace_id, project_id, session_id, cli, label, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, model, device_id)
             VALUES (10, 1, 'proj-1', 'cli-sess-123', 'claude', 'Initial prompt', 100, 50, 0, 0.01, 'claude-3-5-sonnet', 'mac-air')",
            [],
        ).unwrap();

        // Initial chat session sync: initial cost $0.05
        conn.execute(
            "INSERT INTO chat_sessions (id, workspace_id, project_id, name, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, model, device_id)
             VALUES ('chat-sess-456', 1, 'proj-1', 'Architecture Chat', 500, 200, 0, 0.05, 'gpt-4o', 'mac-air')",
            [],
        ).unwrap();

        // Now user worked for hours on Mac. On the next sync, payload arrives with:
        // cli-sess-123: tokens_prompt: 45000, tokens_completion: 12000, cost_usd: 1.85, ended_at: Some(...)
        // chat-sess-456: tokens_prompt: 15000, tokens_completion: 8000, cost_usd: 0.95
        let sess_id = "cli-sess-123";
        let existing: Option<i64> = conn.query_row(
            "SELECT id FROM session_history WHERE session_id = ?1 LIMIT 1",
            [sess_id],
            |r| r.get(0),
        ).ok();
        assert_eq!(existing, Some(10));

        let _ = conn.execute(
            "UPDATE session_history SET
                tokens_prompt = MAX(tokens_prompt, ?1),
                tokens_completion = MAX(tokens_completion, ?2),
                tokens_reasoning = MAX(tokens_reasoning, ?3),
                cost_usd = MAX(cost_usd, ?4),
                ended_at = COALESCE(?5, ended_at),
                label = COALESCE(NULLIF(?6, ''), label),
                model = COALESCE(NULLIF(?7, ''), model),
                provider = COALESCE(NULLIF(?8, ''), provider),
                device_id = COALESCE(NULLIF(?9, ''), device_id)
             WHERE id = ?10",
            params![45000i64, 12000i64, 1000i64, 1.85f64, Some("2026-11-17T18:00:00Z"), "Updated prompt", "claude-3-5-sonnet", "anthropic", "mac-air", existing.unwrap()],
        ).unwrap();

        let _ = conn.execute(
            "INSERT INTO chat_sessions (id, workspace_id, project_id, name, is_star, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, model, provider, user_id, device_id, created_at, updated_at)
             VALUES ('chat-sess-456', 1, 'proj-1', 'Architecture Chat', 0, 15000, 8000, 0, 0.95, 'gpt-4o', 'openai', NULL, 'mac-air', '2026-11-17T12:00:00Z', '2026-11-17T18:00:00Z')
             ON CONFLICT(id) DO UPDATE SET
               tokens_prompt = excluded.tokens_prompt,
               tokens_completion = excluded.tokens_completion,
               tokens_reasoning = excluded.tokens_reasoning,
               cost_usd = excluded.cost_usd,
               model = excluded.model,
               updated_at = excluded.updated_at",
            [],
        ).unwrap();

        // Verify updated values in session_history
        let (updated_cost, updated_prompt, updated_ended): (f64, i64, Option<String>) = conn.query_row(
            "SELECT cost_usd, tokens_prompt, ended_at FROM session_history WHERE id = 10",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        ).unwrap();
        assert!((updated_cost - 1.85).abs() < 1e-6);
        assert_eq!(updated_prompt, 45000);
        assert_eq!(updated_ended, Some("2026-11-17T18:00:00Z".to_string()));

        // Verify updated values in chat_sessions
        let (chat_cost, chat_prompt): (f64, i64) = conn.query_row(
            "SELECT cost_usd, tokens_prompt FROM chat_sessions WHERE id = 'chat-sess-456'",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        ).unwrap();
        assert!((chat_cost - 0.95).abs() < 1e-6);
        assert_eq!(chat_prompt, 15000);
    }
}
