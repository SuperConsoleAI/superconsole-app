//! Device Sync Engine (Step 4: Bookkeeping, Triggers, Outbox Coalescing, and HLC)
//!
//! Implements local SQLite-based sync bookkeeping tables, trigger lifecycle,
//! unpushed outbox coalescing, tombstone deletion capture, autoincrement ULID
//! mapping, loop prevention guard, monotonic Hybrid Logical Clock (HLC),
//! and machine ID migration.

use base64::Engine;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::Manager;
use std::time::{SystemTime, UNIX_EPOCH};

pub const CURRENT_SCHEMA_VERSION: i64 = 2;
pub const DEFAULT_DAILY_WRITE_BUDGET: i64 = 200_000;
pub const WRITE_ROW_MULTIPLIER: usize = 2; // Real Turso rows written per outbox row (mirror upsert + sync_changes append)
pub const DEFAULT_MIRROR_SIZE_LIMIT_BYTES: i64 = 5 * 1024 * 1024 * 1024; // 5 GB
pub const DEFAULT_PUSH_DEBOUNCE_MS: i64 = 120_000; // 120 seconds (2 minutes)
pub const DEFAULT_PUSH_MAX_INTERVAL_MS: i64 = 300_000; // 5 minutes
pub const DEFAULT_PULL_INTERVAL_ACTIVE_MS: i64 = 180_000; // 3 minutes
pub const DEFAULT_PULL_INTERVAL_BG_MS: i64 = 900_000; // 15 minutes
pub const LARGE_FILE_LIMIT_BYTES: usize = 1_000_000; // 1 MB
pub const MAX_FILE_BODY_SIZE_BYTES: usize = 1_000_000; // 1 MB
pub const CHUNK_SIZE_BYTES: usize = 256 * 1024; // 256 KB

#[derive(Debug, Clone, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct ScanFileBodiesResult {
    pub files_scanned: usize,
    pub files_upserted: usize,
    pub files_deleted: usize,
    pub files_skipped_size: usize,
    pub files_skipped_invalid_path: usize,
    pub chunks_created: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub enum MirrorStatus {
    Normal,
    Warning,  // >= 70% capacity
    Critical, // >= 90% capacity
}

impl MirrorStatus {
    pub fn is_critical(&self) -> bool {
        matches!(self, MirrorStatus::Critical)
    }

    pub fn is_warning(&self) -> bool {
        matches!(self, MirrorStatus::Warning)
    }
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct SyncLimits {
    pub daily_write_budget: i64,
    pub daily_write_count: i64,
    pub daily_write_reset_at: i64,
    pub mirror_size_bytes: i64,
    pub mirror_size_limit_bytes: i64,
    pub mirror_capacity_pct: f64,
    pub mirror_status: MirrorStatus,
    pub push_debounce_ms: i64,
    pub push_max_interval_ms: i64,
    pub pull_interval_active_ms: i64,
    pub pull_interval_bg_ms: i64,
    pub is_paused: bool,
    pub is_enabled: bool,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct SyncProgress {
    pub unpushed_count: i64,
    pub total_outbox_count: i64,
    pub daily_write_count: i64,
    pub daily_write_budget: i64,
    pub daily_write_reset_at: i64,
    pub is_paused: bool,
    pub mirror_size_bytes: i64,
    pub mirror_size_limit_bytes: i64,
    pub mirror_capacity_pct: f64,
    pub mirror_status: MirrorStatus,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SyncTickResult {
    pub pushed: usize,
    pub pulled: usize,
    pub push_skipped_reason: Option<String>,
    pub pull_skipped_reason: Option<String>,
}

pub const DDL_REPLICA_META: &str = r#"
CREATE TABLE IF NOT EXISTS sync_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"#;

pub const DDL_REPLICA_DEVICES: &str = r#"
CREATE TABLE IF NOT EXISTS sync_devices (
    device_id    TEXT PRIMARY KEY,
    name         TEXT NOT NULL,
    last_seq     INTEGER NOT NULL DEFAULT 0,
    last_seen_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"#;

pub const DDL_REPLICA_CHANGES: &str = r#"
CREATE TABLE IF NOT EXISTS sync_changes (
    seq         INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name  TEXT NOT NULL,
    row_key     TEXT NOT NULL,
    hlc         TEXT NOT NULL,
    device_id   TEXT NOT NULL,
    op          TEXT NOT NULL,
    created_at  INTEGER NOT NULL
);
"#;

pub const DDL_SYNC_STATE: &str = r#"
CREATE TABLE IF NOT EXISTS sync_state (
    target_id               TEXT PRIMARY KEY,
    device_id               TEXT NOT NULL,
    hlc_wall_ms             INTEGER NOT NULL DEFAULT 0,
    hlc_counter             INTEGER NOT NULL DEFAULT 0,
    enabled                 INTEGER NOT NULL DEFAULT 0,
    paused                  INTEGER NOT NULL DEFAULT 0,
    last_pulled_seq         INTEGER NOT NULL DEFAULT 0,
    last_sync_at            INTEGER NOT NULL DEFAULT 0,
    daily_write_count       INTEGER NOT NULL DEFAULT 0,
    daily_write_reset_at    INTEGER NOT NULL DEFAULT 0,
    schema_version          INTEGER NOT NULL DEFAULT 0,
    daily_write_budget      INTEGER NOT NULL DEFAULT 200000,
    mirror_size_limit_bytes INTEGER NOT NULL DEFAULT 5368709120,
    mirror_size_bytes       INTEGER NOT NULL DEFAULT 0,
    push_debounce_ms        INTEGER NOT NULL DEFAULT 120000,
    push_max_interval_ms    INTEGER NOT NULL DEFAULT 300000,
    pull_interval_active_ms INTEGER NOT NULL DEFAULT 180000,
    pull_interval_bg_ms     INTEGER NOT NULL DEFAULT 900000,
    last_push_at            INTEGER NOT NULL DEFAULT 0,
    last_error              TEXT,
    epoch                   TEXT,
    sync_phase_message      TEXT,
    write_multiplier        INTEGER NOT NULL DEFAULT 4
);
"#;

pub const DDL_SYNC_ROW_IDS: &str = r#"
CREATE TABLE IF NOT EXISTS sync_row_ids (
    table_name TEXT NOT NULL,
    local_pk   INTEGER NOT NULL,
    sync_id    TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (table_name, local_pk),
    UNIQUE (table_name, sync_id)
);
"#;

pub const DDL_SYNC_OUTBOX: &str = r#"
CREATE TABLE IF NOT EXISTS sync_outbox (
    seq        INTEGER PRIMARY KEY AUTOINCREMENT,
    target_id  TEXT NOT NULL,
    table_name TEXT NOT NULL,
    row_key    TEXT NOT NULL,
    op         TEXT NOT NULL,
    row        TEXT NOT NULL,
    hlc        TEXT NOT NULL,
    pushed     INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    UNIQUE (target_id, table_name, row_key)
);
-- Deduplicate before creating the unique index (safe no-op on new DBs,
-- fixes bloated outboxes on existing ones by keeping the latest row per key).
DELETE FROM sync_outbox WHERE seq NOT IN (
    SELECT MAX(seq) FROM sync_outbox GROUP BY target_id, table_name, row_key
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_sync_outbox_key
ON sync_outbox (target_id, table_name, row_key);
"#;

pub const DDL_SYNC_CONFLICTS: &str = r#"
CREATE TABLE IF NOT EXISTS sync_conflicts (
    id          TEXT PRIMARY KEY,
    target_id   TEXT NOT NULL,
    table_name  TEXT NOT NULL,
    row_key     TEXT NOT NULL,
    winning_hlc TEXT NOT NULL,
    losing_hlc  TEXT NOT NULL,
    losing_row  TEXT NOT NULL,
    resolved    INTEGER NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL
);
"#;

pub const DDL_SYNC_LOOP_GUARD: &str = r#"
CREATE TABLE IF NOT EXISTS _sync_loop_guard (
    active INTEGER PRIMARY KEY
);
"#;

/// Provisions all sync bookkeeping tables and clears any stale loop guard flag.
pub fn provision_sync_bookkeeping(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(&format!(
        "{}\n{}\n{}\n{}\n{}",
        DDL_SYNC_STATE,
        DDL_SYNC_ROW_IDS,
        DDL_SYNC_OUTBOX,
        DDL_SYNC_CONFLICTS,
        DDL_SYNC_LOOP_GUARD,
    ))
    .map_err(|e| format!("Failed to provision sync bookkeeping tables: {e}"))?;

    // Safe column migrations for existing sync_state tables
    let _ = conn.execute("ALTER TABLE sync_state ADD COLUMN daily_write_budget INTEGER NOT NULL DEFAULT 200000", []);
    let _ = conn.execute("ALTER TABLE sync_state ADD COLUMN mirror_size_limit_bytes INTEGER NOT NULL DEFAULT 5368709120", []);
    let _ = conn.execute("ALTER TABLE sync_state ADD COLUMN mirror_size_bytes INTEGER NOT NULL DEFAULT 0", []);
    let _ = conn.execute("ALTER TABLE sync_state ADD COLUMN push_debounce_ms INTEGER NOT NULL DEFAULT 120000", []);
    let _ = conn.execute("ALTER TABLE sync_state ADD COLUMN push_max_interval_ms INTEGER NOT NULL DEFAULT 300000", []);
    let _ = conn.execute("ALTER TABLE sync_state ADD COLUMN pull_interval_active_ms INTEGER NOT NULL DEFAULT 180000", []);
    let _ = conn.execute("ALTER TABLE sync_state ADD COLUMN pull_interval_bg_ms INTEGER NOT NULL DEFAULT 900000", []);
    let _ = conn.execute("ALTER TABLE sync_state ADD COLUMN last_push_at INTEGER NOT NULL DEFAULT 0", []);
    let _ = conn.execute("ALTER TABLE sync_state ADD COLUMN last_error TEXT", []);
    let _ = conn.execute("ALTER TABLE sync_state ADD COLUMN epoch TEXT", []);
    let _ = conn.execute("ALTER TABLE sync_state ADD COLUMN sync_phase_message TEXT", []);
    let _ = conn.execute("ALTER TABLE sync_state ADD COLUMN write_multiplier INTEGER NOT NULL DEFAULT 4", []);

    // Drop legacy machine_id from sync_state if present (Item 2b)
    let has_machine_id: bool = conn
        .query_row(
            "SELECT 1 FROM pragma_table_info('sync_state') WHERE name = 'machine_id'",
            [],
            |_| Ok(true),
        )
        .unwrap_or(false);
    if has_machine_id {
        let _ = conn.execute("ALTER TABLE sync_state DROP COLUMN machine_id", []);
    }

    // Stale guard flag from prior crashed processes must never persist across startup
    let _ = conn.execute("DELETE FROM _sync_loop_guard", []);
    Ok(())
}

/// RAII Guard that suppresses trigger execution during remote change application.
pub struct LoopGuard<'a> {
    conn: &'a Connection,
    was_already_active: bool,
}

impl<'a> LoopGuard<'a> {
    pub fn enter(conn: &'a Connection) -> Result<Self, String> {
        let active: bool = conn
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM _sync_loop_guard WHERE active = 1)",
                [],
                |r| r.get(0),
            )
            .unwrap_or(false);

        if !active {
            conn.execute(
                "INSERT OR REPLACE INTO _sync_loop_guard (active) VALUES (1)",
                [],
            )
            .map_err(|e| format!("Failed to enter loop guard: {e}"))?;
        }
        Ok(LoopGuard {
            conn,
            was_already_active: active,
        })
    }
}

impl<'a> Drop for LoopGuard<'a> {
    fn drop(&mut self) {
        if !self.was_already_active {
            let _ = self.conn.execute("DELETE FROM _sync_loop_guard", []);
        }
    }
}

/// Returns current Unix epoch timestamp in milliseconds.
pub fn current_wall_time_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Monotonically generates the next Hybrid Logical Clock (HLC) string for target_id.
/// Guarantees strictly increasing HLC across clock rollback and restarts.
pub fn next_hlc(conn: &Connection, target_id: &str) -> Result<String, String> {
    next_hlc_with_time(conn, target_id, current_wall_time_ms())
}

/// Generates next HLC given an explicit wall time in milliseconds (for test rollback verification).
pub fn next_hlc_with_time(conn: &Connection, target_id: &str, wall_ms: i64) -> Result<String, String> {
    let mut stmt = conn
        .prepare("SELECT hlc_wall_ms, hlc_counter, device_id FROM sync_state WHERE target_id = ?1")
        .map_err(|e| e.to_string())?;

    let (last_wall, last_counter, device_id): (i64, i64, String) = stmt
        .query_row(params![target_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .map_err(|e| format!("Target {target_id} not found in sync_state: {e}"))?;

    let (new_wall, new_counter) = if wall_ms > last_wall {
        (wall_ms, 0)
    } else {
        (last_wall, last_counter + 1)
    };

    conn.execute(
        "UPDATE sync_state SET hlc_wall_ms = ?1, hlc_counter = ?2 WHERE target_id = ?3",
        params![new_wall, new_counter, target_id],
    )
    .map_err(|e| e.to_string())?;

    Ok(format!("{}:{}:{}", new_wall, new_counter, device_id))
}

/// Initializes or updates sync_state for a target.
/// If current_device_id differs from stored device_id (e.g. database copied or hardware recomputed),
/// sync_state is updated while keeping all sync_row_ids intact.
pub fn sync_init(
    conn: &Connection,
    target_id: &str,
    current_device_id: &str,
) -> Result<String, String> {
    provision_sync_bookkeeping(conn)?;

    let existing: Option<String> = conn
        .query_row(
            "SELECT device_id FROM sync_state WHERE target_id = ?1",
            params![target_id],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?;

    match existing {
        Some(stored_device) => {
            if stored_device != current_device_id {
                // Database was copied to another machine: update device_id, keep sync_row_ids
                conn.execute(
                    "UPDATE sync_state SET device_id = ?1 WHERE target_id = ?2",
                    params![current_device_id, target_id],
                )
                .map_err(|e| e.to_string())?;
                Ok(current_device_id.to_string())
            } else {
                Ok(stored_device)
            }
        }
        None => {
            conn.execute(
                "INSERT INTO sync_state (target_id, device_id, enabled, paused, schema_version)
                 VALUES (?1, ?2, 0, 0, ?3)",
                params![target_id, current_device_id, CURRENT_SCHEMA_VERSION],
            )
            .map_err(|e| e.to_string())?;
            Ok(current_device_id.to_string())
        }
    }
}

/// Returns whether a table has an integer primary key named `id` (autoincrement).
pub fn is_autoincrement_id_table(conn: &Connection, table_name: &str) -> bool {
    let mut stmt = match conn.prepare(&format!("PRAGMA table_info(\"{}\")", table_name)) {
        Ok(s) => s,
        Err(_) => return false,
    };

    let mut is_id_int_pk = false;
    let mut pk_count = 0;

    let rows = stmt.query_map([], |r| {
        let name: String = r.get(1)?;
        let col_type: String = r.get(2)?;
        let pk: i64 = r.get(5)?;
        Ok((name, col_type, pk))
    });

    if let Ok(iter) = rows {
        for row in iter.flatten() {
            if row.2 > 0 {
                pk_count += 1;
                if row.0 == "id" && row.1.to_uppercase().contains("INT") {
                    is_id_int_pk = true;
                }
            }
        }
    }

    is_id_int_pk && pk_count == 1
}

/// Columns kept strictly local (Mode L) even inside Mode M/P tables so device trust never syncs.
fn is_local_only_column(table_name: &str, col_name: &str) -> bool {
    table_name == "workspaces" && (col_name == "trusted" || col_name == "trusted_hashes")
}

/// Generates DDL trigger statements for a given table and target_id.
/// Mode L tables return an empty list (never get triggers).
pub fn generate_triggers_for_table(
    conn: &Connection,
    table_name: &str,
    target_id: &str,
) -> Result<Vec<String>, String> {
    if crate::sync_manifest::is_local_only(table_name) {
        return Ok(Vec::new());
    }

    let manifest_entry = crate::sync_manifest::get_manifest_entry(table_name)
        .ok_or_else(|| format!("Table {} not found in sync manifest", table_name))?;

    // Query columns
    let mut stmt = conn
        .prepare(&format!("PRAGMA table_info(\"{}\")", table_name))
        .map_err(|e| e.to_string())?;

    let columns: Vec<String> = stmt
        .query_map([], |r| r.get::<_, String>(1))
        .map_err(|e| e.to_string())?
        .flatten()
        .filter(|c| !is_local_only_column(table_name, c))
        .collect();

    if columns.is_empty() {
        return Ok(Vec::new());
    }

    let is_auto_id = is_autoincrement_id_table(conn, table_name);

    let (insert_key_expr, update_key_expr, delete_key_expr, pre_insert_sync_id) = if is_auto_id {
        (
            format!("(SELECT sync_id FROM sync_row_ids WHERE table_name = '{table_name}' AND local_pk = NEW.id)"),
            format!("(SELECT sync_id FROM sync_row_ids WHERE table_name = '{table_name}' AND local_pk = NEW.id)"),
            format!("COALESCE((SELECT sync_id FROM sync_row_ids WHERE table_name = '{table_name}' AND local_pk = OLD.id), CAST(OLD.id AS TEXT))"),
            format!(
                "INSERT OR IGNORE INTO sync_row_ids (table_name, local_pk, sync_id, created_at) \
                 VALUES ('{table_name}', NEW.id, lower(hex(randomblob(16))), CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER));\n"
            ),
        )
    } else {
        let key_cols = manifest_entry.key_columns;
        let make_expr = |prefix: &str| {
            let exprs: Vec<String> = key_cols
                .iter()
                .map(|c| {
                    if manifest_entry.translated_fk_columns.contains(c) {
                        let fk_table = match *c {
                            "workspace_id" => "workspaces",
                            "organization_id" => "organizations",
                            "job_id" => "jobs",
                            _ => "",
                        };
                        if !fk_table.is_empty() {
                            format!(
                                "COALESCE((SELECT sync_id FROM sync_row_ids WHERE table_name = '{fk_table}' AND local_pk = {prefix}.{c}), CAST({prefix}.{c} AS TEXT))"
                            )
                        } else {
                            format!("CAST({prefix}.{} AS TEXT)", c)
                        }
                    } else {
                        format!("CAST({prefix}.{} AS TEXT)", c)
                    }
                })
                .collect();
            if exprs.len() == 1 {
                exprs[0].clone()
            } else {
                exprs.join(" || ':' || ")
            }
        };

        let ins_expr = make_expr("NEW");
        let del_expr = make_expr("OLD");

        (ins_expr.clone(), ins_expr, del_expr, String::new())
    };

    // json_object serialization for NEW row (zeroizing secret columns like api_tokens.token)
    let json_cols = columns
        .iter()
        .map(|c| {
            if table_name == "api_tokens" && *c == "token" {
                "'token', ''".to_string()
            } else {
                format!("'{}', NEW.{}", c, c)
            }
        })
        .collect::<Vec<_>>()
        .join(", ");

    let when_clause = format!(
        "(SELECT active FROM _sync_loop_guard WHERE active = 1) IS NULL \
         AND (SELECT count(*) FROM sync_state WHERE target_id = '{target_id}' AND enabled = 1 AND paused = 0) > 0"
    );

    let when_clause_insert = if table_name == "inbox" {
        format!("{when_clause} AND (NEW.approval_id IS NULL OR NEW.approval_id NOT LIKE 'deletion_safety:%')")
    } else if table_name == "env_vars" {
        format!("{when_clause} AND (NEW.scope_id != 'local' AND NEW.value LIKE 'enc:v1:%')")
    } else if table_name == "account_cli" || table_name == "org_cli" || table_name == "project_cli" {
        let extra_guard = if table_name == "account_cli" { "NEW.user_id != 'local' AND " } else { "" };
        format!("{when_clause} AND ({extra_guard}(NEW.extra_env IS NULL OR NEW.extra_env = '' OR NEW.extra_env LIKE 'enc:v1:%'))")
    } else if table_name == "project_sessions" || table_name == "sessions" {
        format!("{when_clause} AND (NEW.file_path IS NOT NULL AND NEW.file_path != '' AND NEW.file_name IS NOT NULL AND NEW.file_name != '')")
    } else if table_name == "org_sessions" {
        format!("{when_clause} AND (NEW.file_name IS NOT NULL AND NEW.file_name != '')")
    } else {
        when_clause.clone()
    };

    let when_clause_update = if table_name == "inbox" {
        format!("{when_clause} AND (NEW.approval_id IS NULL OR NEW.approval_id NOT LIKE 'deletion_safety:%')")
    } else if table_name == "env_vars" {
        format!("{when_clause} AND (NEW.scope_id != 'local' AND NEW.value LIKE 'enc:v1:%')")
    } else if table_name == "account_cli" || table_name == "org_cli" || table_name == "project_cli" {
        let extra_guard = if table_name == "account_cli" { "NEW.user_id != 'local' AND " } else { "" };
        format!("{when_clause} AND ({extra_guard}(NEW.extra_env IS NULL OR NEW.extra_env = '' OR NEW.extra_env LIKE 'enc:v1:%'))")
    } else if table_name == "project_sessions" || table_name == "sessions" {
        format!("{when_clause} AND (NEW.file_path IS NOT NULL AND NEW.file_path != '' AND NEW.file_name IS NOT NULL AND NEW.file_name != '')")
    } else if table_name == "org_sessions" {
        format!("{when_clause} AND (NEW.file_name IS NOT NULL AND NEW.file_name != '')")
    } else {
        when_clause.clone()
    };

    let when_clause_delete = if table_name == "inbox" {
        format!("{when_clause} AND (OLD.approval_id IS NULL OR OLD.approval_id NOT LIKE 'deletion_safety:%')")
    } else if table_name == "env_vars" {
        format!("{when_clause} AND (OLD.scope_id != 'local' AND OLD.value LIKE 'enc:v1:%')")
    } else if table_name == "account_cli" || table_name == "org_cli" || table_name == "project_cli" {
        let extra_guard = if table_name == "account_cli" { "OLD.user_id != 'local' AND " } else { "" };
        format!("{when_clause} AND ({extra_guard}(OLD.extra_env IS NULL OR OLD.extra_env = '' OR OLD.extra_env LIKE 'enc:v1:%'))")
    } else if table_name == "project_sessions" || table_name == "sessions" {
        format!("{when_clause} AND (OLD.file_path IS NOT NULL AND OLD.file_path != '' AND OLD.file_name IS NOT NULL AND OLD.file_name != '')")
    } else if table_name == "org_sessions" {
        format!("{when_clause} AND (OLD.file_name IS NOT NULL AND OLD.file_name != '')")
    } else {
        when_clause.clone()
    };

    let hlc_tick = format!(
        "UPDATE sync_state SET \
           hlc_counter = CASE WHEN CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) > hlc_wall_ms THEN 0 ELSE hlc_counter + 1 END, \
           hlc_wall_ms = CASE WHEN CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) > hlc_wall_ms THEN CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) ELSE hlc_wall_ms END \
         WHERE target_id = '{target_id}';\n"
    );

    let ins_trg = format!(
        r#"CREATE TRIGGER IF NOT EXISTS sync_trg_{table_name}_insert
AFTER INSERT ON "{table_name}"
WHEN {when_clause_insert}
BEGIN
  {pre_insert_sync_id}
  {hlc_tick}
  INSERT INTO sync_outbox (target_id, table_name, row_key, op, row, hlc, pushed, created_at)
  SELECT
    '{target_id}',
    '{table_name}',
    {insert_key_expr},
    'insert',
    json_object({json_cols}),
    (hlc_wall_ms || ':' || hlc_counter || ':' || device_id),
    0,
    CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)
  FROM sync_state WHERE target_id = '{target_id}'
  ON CONFLICT (target_id, table_name, row_key)
  DO UPDATE SET
    op = excluded.op,
    row = excluded.row,
    hlc = excluded.hlc,
    pushed = 0,
    created_at = excluded.created_at;
END;"#
    );

    let upd_trg = format!(
        r#"CREATE TRIGGER IF NOT EXISTS sync_trg_{table_name}_update
AFTER UPDATE ON "{table_name}"
WHEN {when_clause_update}
BEGIN
  {pre_insert_sync_id}
  {hlc_tick}
  INSERT INTO sync_outbox (target_id, table_name, row_key, op, row, hlc, pushed, created_at)
  SELECT
    '{target_id}',
    '{table_name}',
    {update_key_expr},
    'update',
    json_object({json_cols}),
    (hlc_wall_ms || ':' || hlc_counter || ':' || device_id),
    0,
    CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)
  FROM sync_state WHERE target_id = '{target_id}'
  ON CONFLICT (target_id, table_name, row_key)
  DO UPDATE SET
    op = excluded.op,
    row = excluded.row,
    hlc = excluded.hlc,
    pushed = 0,
    created_at = excluded.created_at;
END;"#
    );

    let del_trg = format!(
        r#"CREATE TRIGGER IF NOT EXISTS sync_trg_{table_name}_delete
AFTER DELETE ON "{table_name}"
WHEN {when_clause_delete}
BEGIN
  {hlc_tick}
  INSERT INTO sync_outbox (target_id, table_name, row_key, op, row, hlc, pushed, created_at)
  SELECT
    '{target_id}',
    '{table_name}',
    {delete_key_expr},
    'delete',
    json_object('_deleted', 1),
    (hlc_wall_ms || ':' || hlc_counter || ':' || device_id),
    0,
    CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)
  FROM sync_state WHERE target_id = '{target_id}'
  ON CONFLICT (target_id, table_name, row_key)
  DO UPDATE SET
    op = excluded.op,
    row = excluded.row,
    hlc = excluded.hlc,
    pushed = 0,
    created_at = excluded.created_at;
END;"#
    );

    Ok(vec![ins_trg, upd_trg, del_trg])
}

/// Installs dynamic triggers for all non-L tables in the manifest.
pub fn install_triggers(conn: &Connection, target_id: &str) -> Result<(), String> {
    provision_sync_bookkeeping(conn)?;

    for entry in crate::sync_manifest::get_sync_manifest() {
        if entry.mode.is_local_only() {
            continue;
        }

        let triggers = generate_triggers_for_table(conn, entry.table_name, target_id)?;
        for trg in triggers {
            conn.execute_batch(&trg)
                .map_err(|e| format!("Failed to create trigger for {}: {e}", entry.table_name))?;
        }
    }

    conn.execute(
        "UPDATE sync_state SET schema_version = ?1 WHERE target_id = ?2",
        params![CURRENT_SCHEMA_VERSION, target_id],
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

/// Removes all dynamic triggers across all non-L tables.
pub fn remove_triggers(conn: &Connection) -> Result<(), String> {
    for entry in crate::sync_manifest::get_sync_manifest() {
        if entry.mode.is_local_only() {
            continue;
        }
        let tbl = entry.table_name;
        let drop_sql = format!(
            "DROP TRIGGER IF EXISTS sync_trg_{tbl}_insert;\n\
             DROP TRIGGER IF EXISTS sync_trg_{tbl}_update;\n\
             DROP TRIGGER IF EXISTS sync_trg_{tbl}_delete;"
        );
        let _ = conn.execute_batch(&drop_sql);
    }
    Ok(())
}

/// Backfills existing rows from non-L tables into sync_outbox on initial sync enable.
pub fn backfill_outbox(conn: &Connection, target_id: &str) -> Result<usize, String> {
    let mut backfilled_count = 0;

    // Purge outbox rows whose row_key UUID no longer maps to any live sync_row_ids entry.
    // This cleans up stale outbox entries from rows that were deleted+recreated (e.g. env_vars
    // being overwritten by the old non-upsert code), preventing orphaned UUIDs from being pushed.
    let _ = conn.execute(
        "DELETE FROM sync_outbox WHERE target_id = ?1 AND table_name IN (
            SELECT DISTINCT table_name FROM sync_row_ids
         ) AND row_key NOT IN (SELECT sync_id FROM sync_row_ids)",
        rusqlite::params![target_id],
    );

    for entry in crate::sync_manifest::get_sync_manifest() {
        if entry.mode.is_local_only() {
            continue;
        }
        let table_name = entry.table_name;

        // file_bodies are managed by scan_workspace_file_bodies (SHA256 change detection + triggers).
        // Backfilling all 81k chunks at startup would create an enormous push queue —
        // the scan handles incremental sync correctly without a full backfill.
        if table_name == "file_bodies" {
            continue;
        }

        // Ensure autoincrement tables populate sync_row_ids for existing rows.
        // First: purge orphaned entries whose local_pk no longer exists in the table
        // (e.g. env_vars rows deleted+re-inserted by non-upsert code leave stale UUIDs).
        if is_autoincrement_id_table(conn, table_name) {
            let cleanup_sql = format!(
                "DELETE FROM sync_row_ids WHERE table_name = '{table_name}' \
                 AND local_pk NOT IN (SELECT id FROM \"{table_name}\")"
            );
            let _ = conn.execute_batch(&cleanup_sql);

            let backfill_sync_ids_sql = format!(
                "INSERT OR IGNORE INTO sync_row_ids (table_name, local_pk, sync_id, created_at) \
                 SELECT '{table_name}', id, lower(hex(randomblob(16))), CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) \
                 FROM \"{table_name}\""
            );
            let _ = conn.execute_batch(&backfill_sync_ids_sql);
        }

        // Fetch columns
        let mut col_stmt = conn
            .prepare(&format!("PRAGMA table_info(\"{table_name}\")"))
            .map_err(|e| e.to_string())?;
        let columns: Vec<String> = col_stmt
            .query_map([], |r| r.get::<_, String>(1))
            .map_err(|e| e.to_string())?
            .flatten()
            .filter(|c| !is_local_only_column(table_name, c))
            .collect();

        if columns.is_empty() {
            continue;
        }

        let is_auto_id = is_autoincrement_id_table(conn, table_name);
        let key_expr = if is_auto_id {
            format!("(SELECT sync_id FROM sync_row_ids WHERE table_name = '{table_name}' AND local_pk = \"{table_name}\".id)")
        } else {
            let exprs: Vec<String> = entry
                .key_columns
                .iter()
                .map(|c| {
                    if entry.translated_fk_columns.contains(c) {
                        let fk_table = match *c {
                            "workspace_id" => "workspaces",
                            "organization_id" => "organizations",
                            "job_id" => "jobs",
                            _ => "",
                        };
                        if !fk_table.is_empty() {
                            format!(
                                "COALESCE((SELECT sync_id FROM sync_row_ids WHERE table_name = '{fk_table}' AND local_pk = \"{table_name}\".{c}), CAST(\"{table_name}\".{c} AS TEXT))"
                            )
                        } else {
                            format!("CAST(\"{table_name}\".{} AS TEXT)", c)
                        }
                    } else {
                        format!("CAST(\"{table_name}\".{} AS TEXT)", c)
                    }
                })
                .collect();
            if exprs.len() == 1 {
                exprs[0].clone()
            } else {
                exprs.join(" || ':' || ")
            }
        };

        let json_cols = columns
            .iter()
            .map(|c| {
                if table_name == "api_tokens" && *c == "token" {
                    "'token', ''".to_string()
                } else {
                    format!("'{}', \"{}\".{}", c, table_name, c)
                }
            })
            .collect::<Vec<_>>()
            .join(", ");

        let filter_clause = if table_name == "inbox" {
            "WHERE (approval_id IS NULL OR approval_id NOT LIKE 'deletion_safety:%')"
        } else if table_name == "env_vars" {
            "WHERE (scope_id != 'local' AND value LIKE 'enc:v1:%')"
        } else if table_name == "account_cli" {
            "WHERE (user_id != 'local' AND (extra_env IS NULL OR extra_env = '' OR extra_env LIKE 'enc:v1:%'))"
        } else if table_name == "org_cli" || table_name == "project_cli" {
            "WHERE (extra_env IS NULL OR extra_env = '' OR extra_env LIKE 'enc:v1:%')"
        } else if table_name == "project_sessions" || table_name == "sessions" {
            "WHERE (file_path IS NOT NULL AND file_path != '' AND file_name IS NOT NULL AND file_name != '')"
        } else if table_name == "org_sessions" {
            "WHERE (file_name IS NOT NULL AND file_name != '')"
        } else {
            ""
        };

        let hlc = next_hlc(conn, target_id)?;

        // Build the null-key guard: if filter_clause already starts with WHERE,
        // the key_expr check must use AND; otherwise open a new WHERE clause.
        // A second bare WHERE keyword is invalid SQL and causes silent failure
        // (unwrap_or(0)) which was why project_sessions was never backfilled.
        let key_null_guard = if filter_clause.trim_start().to_uppercase().starts_with("WHERE") {
            format!("AND {key_expr} IS NOT NULL")
        } else {
            format!("WHERE {key_expr} IS NOT NULL")
        };

        let insert_sql = format!(
            r#"INSERT OR IGNORE INTO sync_outbox (target_id, table_name, row_key, op, row, hlc, pushed, created_at)
SELECT
  ?1,
  ?2,
  {key_expr},
  'insert',
  json_object({json_cols}),
  ?3,
  0,
  CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)
FROM "{table_name}"
{filter_clause}
{key_null_guard};"#
        );

        let affected = conn
            .execute(&insert_sql, params![target_id, table_name, hlc])
            .unwrap_or(0);
        backfilled_count += affected;
    }

    Ok(backfilled_count)
}

/// Enables sync for target_id, installing triggers and backfilling existing rows.
pub fn sync_enable(conn: &Connection, target_id: &str, device_id: &str) -> Result<(), String> {
    sync_init(conn, target_id, device_id)?;

    conn.execute(
        "UPDATE sync_state SET enabled = 1, paused = 0 WHERE target_id = ?1",
        params![target_id],
    )
    .map_err(|e| e.to_string())?;

    install_triggers(conn, target_id)?;
    backfill_outbox(conn, target_id)?;

    Ok(())
}

/// Disconnects sync for target_id: removes triggers and clears outbox, cursors and counters.
/// CRITICAL: KEEPS sync_row_ids and device_id intact.
pub fn sync_disconnect(conn: &Connection, target_id: &str) -> Result<(), String> {
    remove_triggers(conn)?;

    conn.execute(
        "DELETE FROM sync_outbox WHERE target_id = ?1",
        params![target_id],
    )
    .map_err(|e| e.to_string())?;

    conn.execute(
        "UPDATE sync_state SET enabled = 0, paused = 0, last_pulled_seq = 0, daily_write_count = 0 WHERE target_id = ?1",
        params![target_id],
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

/// Pauses sync: stops pushing, leaves triggers and outbox intact.
pub fn sync_pause(conn: &Connection, target_id: &str) -> Result<(), String> {
    conn.execute(
        "UPDATE sync_state SET paused = 1 WHERE target_id = ?1",
        params![target_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// Resumes paused sync.
pub fn sync_resume(conn: &Connection, target_id: &str) -> Result<(), String> {
    conn.execute(
        "UPDATE sync_state SET paused = 0 WHERE target_id = ?1",
        params![target_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// Checks whether userdb credentials exist and sync is configured.
pub fn is_sync_configured_conn(conn: &Connection) -> bool {
    let has_cfg: bool = conn
        .query_row(
            "SELECT count(*) FROM userdb WHERE length(trim(url)) > 0 AND length(trim(token_encrypted)) > 0",
            [],
            |r| r.get::<_, i64>(0),
        )
        .map(|count| count > 0)
        .unwrap_or(false);

    if has_cfg {
        return true;
    }

    // Fallback to legacy env_vars
    conn.query_row(
        "SELECT count(*) FROM env_vars WHERE scope = 'account' AND (
            (key = 'userdb_url' AND length(trim(value)) > 0) OR
            (key = 'userdb_token' AND length(trim(value)) > 0)
         )",
        [],
        |r| r.get::<_, i64>(0),
    )
    .map(|count| count >= 2)
    .unwrap_or(false)
}

/// Checks whether userdb credentials exist for the active database.
pub fn is_sync_configured(db: &crate::db::Db) -> bool {
    if let Ok(conn) = db.0.lock() {
        is_sync_configured_conn(&conn)
    } else {
        false
    }
}

/// Generates replica DDL for the Turso cloud database:
/// - sync_meta, sync_devices, sync_changes bookkeeping tables.
/// - Mirror tables for every non-L table in SYNC_MANIFEST with sync metadata columns:
///   `_sid TEXT PRIMARY KEY`, `_hlc TEXT`, `_device TEXT`, `_deleted INTEGER`
///   plus sibling `<col>_sid TEXT` columns for integer FKs.
pub fn generate_replica_ddl(conn: &Connection) -> Result<Vec<String>, String> {
    let epoch = ulid::Ulid::new().to_string();
    generate_replica_ddl_with_epoch(conn, &epoch)
}

pub fn generate_replica_ddl_with_epoch(conn: &Connection, epoch: &str) -> Result<Vec<String>, String> {
    let mut ddl_statements = Vec::new();

    // 1. Replica bookkeeping tables
    ddl_statements.push(DDL_REPLICA_META.trim().to_string());
    ddl_statements.push(DDL_REPLICA_DEVICES.trim().to_string());
    ddl_statements.push(DDL_REPLICA_CHANGES.trim().to_string());
    ddl_statements.push(format!(
        "INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('schema_version', '{CURRENT_SCHEMA_VERSION}');"
    ));
    ddl_statements.push(format!(
        "INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('epoch', '{epoch}');"
    ));

    // 2. Mirror tables for all non-L tables
    for entry in crate::sync_manifest::get_sync_manifest() {
        if entry.mode.is_local_only() {
            continue;
        }

        let table_name = entry.table_name;
        let mut col_stmt = conn
            .prepare(&format!("PRAGMA table_info(\"{table_name}\")"))
            .map_err(|e| format!("Failed to inspect {table_name}: {e}"))?;

        let mut cols: Vec<(String, String)> = Vec::new();
        let rows = col_stmt
            .query_map([], |r| {
                let name: String = r.get(1)?;
                let col_type: String = r.get(2)?;
                Ok((name, col_type))
            })
            .map_err(|e| e.to_string())?;

        for r in rows.flatten() {
            if !is_local_only_column(table_name, &r.0) {
                cols.push(r);
            }
        }

        if cols.is_empty() {
            continue;
        }

        let mut col_defs = vec![
            "_sid TEXT PRIMARY KEY".to_string(),
            "_hlc TEXT NOT NULL".to_string(),
            "_device TEXT NOT NULL".to_string(),
            "_deleted INTEGER NOT NULL DEFAULT 0".to_string(),
        ];

        // Sibling <fk>_sid columns for translated foreign keys
        for fk in entry.translated_fk_columns {
            col_defs.push(format!("\"{fk}_sid\" TEXT"));
        }

        // Original columns (types preserved, primary key constraint moved to _sid)
        for (col_name, col_type) in cols {
            col_defs.push(format!("\"{col_name}\" {col_type}"));
        }

        let create_table = format!(
            "CREATE TABLE IF NOT EXISTS \"{table_name}\" (\n  {}\n);",
            col_defs.join(",\n  ")
        );
        ddl_statements.push(create_table);
    }

    Ok(ddl_statements)
}

/// Provisions all replica tables and metadata on the Turso cloud database (or simulated replica).
pub fn provision_replica(replica_conn: &Connection, local_conn: &Connection) -> Result<(), String> {
    let ddl = generate_replica_ddl(local_conn)?;
    for stmt in ddl {
        replica_conn
            .execute_batch(&stmt)
            .map_err(|e| format!("Replica DDL execution failed: {e}\nStatement: {stmt}"))?;
    }
    Ok(())
}

/// Validates that remote replica tables match the expected schema shape.
/// If any non-L table exists on the replica with missing sync columns (_sid, _hlc, _device, _deleted),
/// missing translated FK sibling columns (<fk>_sid), or missing expected local columns,
/// it returns a descriptive error string.
pub fn validate_replica_schema_shape(
    replica_conn: &Connection,
    local_conn: &Connection,
) -> Result<(), String> {
    for entry in crate::sync_manifest::get_sync_manifest() {
        if entry.mode.is_local_only() {
            continue;
        }
        let tbl = entry.table_name;
        let exists: bool = replica_conn
            .query_row(
                "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
                rusqlite::params![tbl],
                |r| r.get::<_, i64>(0),
            )
            .map(|c| c > 0)
            .unwrap_or(false);

        if !exists {
            continue;
        }

        let mut rep_stmt = replica_conn
            .prepare(&format!("PRAGMA table_info(\"{tbl}\")"))
            .map_err(|e| format!("Failed to inspect remote table '{tbl}': {e}"))?;
        let rep_cols: std::collections::HashSet<String> = rep_stmt
            .query_map([], |r| r.get::<_, String>(1))
            .map_err(|e| e.to_string())?
            .flatten()
            .collect();

        for required in &["_sid", "_hlc", "_device", "_deleted"] {
            if !rep_cols.contains(*required) {
                return Err(format!(
                    "Remote table '{tbl}' schema shape mismatch: missing required sync metadata column '{required}'. The sync engine owns the Turso schema and requires valid sync metadata."
                ));
            }
        }

        for fk in entry.translated_fk_columns {
            let fk_sid = format!("{fk}_sid");
            if !rep_cols.contains(&fk_sid) {
                return Err(format!(
                    "Remote table '{tbl}' schema shape mismatch: missing required translated FK column '{fk_sid}'."
                ));
            }
        }

        if let Ok(mut loc_stmt) = local_conn.prepare(&format!("PRAGMA table_info(\"{tbl}\")")) {
            let loc_cols: Vec<String> = loc_stmt
                .query_map([], |r| r.get::<_, String>(1))
                .map_err(|e| e.to_string())?
                .flatten()
                .collect();

            for col in loc_cols {
                if is_local_only_column(tbl, &col) {
                    continue;
                }
                if !rep_cols.contains(&col) {
                    return Err(format!(
                        "Remote table '{tbl}' schema shape mismatch: missing local column '{col}'."
                    ));
                }
            }
        }
    }
    Ok(())
}

static VALIDATED_REPLICA_TARGETS: Mutex<Option<HashSet<String>>> = Mutex::new(None);

/// Checks whether the replica schema shape for `target_id` was previously validated.
pub fn is_replica_schema_validated(target_id: &str) -> bool {
    if let Ok(guard) = VALIDATED_REPLICA_TARGETS.lock() {
        if let Some(set) = guard.as_ref() {
            return set.contains(target_id);
        }
    }
    false
}

/// Marks the replica schema shape for `target_id` as successfully validated.
pub fn mark_replica_schema_validated(target_id: &str) {
    if let Ok(mut guard) = VALIDATED_REPLICA_TARGETS.lock() {
        if guard.is_none() {
            *guard = Some(HashSet::new());
        }
        if let Some(set) = guard.as_mut() {
            set.insert(target_id.to_string());
        }
    }
}

/// Invalidates cached schema validation for `target_id` (e.g. after any push/pull error or config update).
pub fn invalidate_replica_schema_cache(target_id: &str) {
    if let Ok(mut guard) = VALIDATED_REPLICA_TARGETS.lock() {
        if let Some(set) = guard.as_mut() {
            set.remove(target_id);
        }
    }
}

/// Clears all cached schema shape validation results.
pub fn clear_all_replica_schema_caches() {
    if let Ok(mut guard) = VALIDATED_REPLICA_TARGETS.lock() {
        if let Some(set) = guard.as_mut() {
            set.clear();
        }
    }
}

/// Drops only the sync engine's tables on the user's Turso replica database (all non-L replicated tables
/// and sync bookkeeping tables: sync_meta, sync_devices, sync_changes), then re-provisions them matching localdb.
pub fn reset_replica_database(
    local_conn: &Connection,
    target_id: &str,
    transport: &dyn SyncTransport,
) -> Result<(), String> {
    let mut drop_stmts = Vec::new();
    for entry in crate::sync_manifest::get_sync_manifest() {
        if !entry.mode.is_local_only() {
            drop_stmts.push(format!("DROP TABLE IF EXISTS \"{}\";", entry.table_name));
        }
    }
    drop_stmts.push("DROP TABLE IF EXISTS \"sync_changes\";".to_string());
    drop_stmts.push("DROP TABLE IF EXISTS \"sync_devices\";".to_string());
    drop_stmts.push("DROP TABLE IF EXISTS \"sync_meta\";".to_string());

    let drop_requests: Vec<(String, Vec<rusqlite::types::Value>)> = drop_stmts
        .into_iter()
        .map(|stmt| (stmt, vec![]))
        .collect();

    transport.push_changes(&drop_requests)?;

    // Re-provision replica DDL with a fresh random epoch
    let new_epoch = ulid::Ulid::new().to_string();
    let ddl = generate_replica_ddl_with_epoch(local_conn, &new_epoch)?;
    let ddl_requests: Vec<(String, Vec<rusqlite::types::Value>)> = ddl
        .into_iter()
        .map(|stmt| (stmt, vec![]))
        .collect();

    transport.push_changes(&ddl_requests)?;

    // Invalidate schema cache so the fresh schema is re-verified on next tick
    invalidate_replica_schema_cache(target_id);

    // Clear any recorded last_error, reset last_pulled_seq to 0, and record new_epoch
    let _ = local_conn.execute(
        "UPDATE sync_state SET last_error = NULL, last_pulled_seq = 0, epoch = ?1, sync_phase_message = NULL WHERE target_id = ?2",
        params![new_epoch, target_id],
    );

    // Clear local outbox entirely — but KEEP sync_row_ids so that row identities
    // (UUIDs / _sid values) remain stable across the reset. Changing UUIDs would
    // confuse other devices that already know those sync_ids.
    // The fresh backfill will re-use existing sync_row_ids entries (INSERT OR IGNORE)
    // and only generate new UUIDs for rows that were never assigned one.
    let _ = local_conn.execute(
        "DELETE FROM sync_outbox WHERE target_id = ?1",
        params![target_id],
    );

    // Re-backfill immediately with stable UUIDs so the outbox is populated
    // and ready to push on the very next sync cycle (no extra trigger needed).
    let device_id = local_conn
        .query_row(
            "SELECT device_id FROM sync_state WHERE target_id = ?1",
            params![target_id],
            |r| r.get::<_, String>(0),
        )
        .unwrap_or_else(|_| format!("device-{}", ulid::Ulid::new()));
    let _ = sync_enable(local_conn, target_id, &device_id);

    Ok(())
}

#[derive(Debug, Clone)]
pub struct RemoteChange {
    pub seq: i64,
    pub table_name: String,
    pub row_key: String,
    pub hlc: String,
    pub device_id: String,
    pub op: String,
    pub created_at: i64,
}

#[derive(Debug, Clone)]
pub struct MirrorRow {
    pub sid: String,
    pub hlc: String,
    pub device_id: String,
    pub deleted: bool,
    pub data: serde_json::Map<String, serde_json::Value>,
}

/// Abstract transport layer between the local SQLite database and the Turso mirror replica.
pub trait SyncTransport: Send + Sync {
    /// Pushes atomic batch of statements (mirror upserts + sync_changes append) to the replica.
    fn push_changes(
        &self,
        statements: &[(String, Vec<rusqlite::types::Value>)],
    ) -> Result<(), String>;

    /// Fetches change feed from replica since last_seq.
    fn fetch_changes(&self, since_seq: i64, limit: usize) -> Result<Vec<RemoteChange>, String>;

    /// Fetches a mirror row from the replica by _sid.
    fn fetch_mirror_row(&self, table_name: &str, sid: &str) -> Result<Option<MirrorRow>, String>;

    /// Reads schema version from replica sync_meta.
    fn fetch_schema_version(&self) -> Result<i64, String>;

    /// Fetches the current epoch string from replica sync_meta, if present.
    fn fetch_epoch(&self) -> Result<Option<String>, String>;

    /// Fetches the replica database size in bytes.
    fn fetch_mirror_size_bytes(&self) -> Result<i64, String>;

    /// Validates the remote replica schema shape against local schema.
    fn validate_schema_shape(&self, local_conn: &Connection) -> Result<(), String>;
}

/// In-memory replica transport for deterministic unit and integration tests.
pub struct FakeTransport {
    pub replica: Arc<Mutex<Connection>>,
    pub simulated_mirror_size_bytes: Arc<Mutex<Option<i64>>>,
}

impl FakeTransport {
    pub fn new(replica_conn: Connection) -> Self {
        Self {
            replica: Arc::new(Mutex::new(replica_conn)),
            simulated_mirror_size_bytes: Arc::new(Mutex::new(None)),
        }
    }

    pub fn set_simulated_mirror_size(&self, size_bytes: i64) {
        if let Ok(mut g) = self.simulated_mirror_size_bytes.lock() {
            *g = Some(size_bytes);
        }
    }
}

impl SyncTransport for FakeTransport {
    fn push_changes(
        &self,
        statements: &[(String, Vec<rusqlite::types::Value>)],
    ) -> Result<(), String> {
        let conn = self.replica.lock().map_err(|e| e.to_string())?;
        let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
        for (sql, params) in statements {
            let mut stmt = tx
                .prepare(sql)
                .map_err(|e| format!("Failed to prepare {sql}: {e}"))?;
            stmt.execute(rusqlite::params_from_iter(params.iter()))
                .map_err(|e| format!("Failed to execute {sql}: {e}"))?;
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    fn fetch_changes(&self, since_seq: i64, limit: usize) -> Result<Vec<RemoteChange>, String> {
        let conn = self.replica.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT seq, table_name, row_key, hlc, device_id, op, created_at \
                 FROM sync_changes \
                 WHERE seq > ?1 \
                 ORDER BY seq ASC \
                 LIMIT ?2",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map(params![since_seq, limit as i64], |r| {
                Ok(RemoteChange {
                    seq: r.get(0)?,
                    table_name: r.get(1)?,
                    row_key: r.get(2)?,
                    hlc: r.get(3)?,
                    device_id: r.get(4)?,
                    op: r.get(5)?,
                    created_at: r.get(6)?,
                })
            })
            .map_err(|e| e.to_string())?;

        let mut res = Vec::new();
        for r in rows.flatten() {
            res.push(r);
        }
        Ok(res)
    }

    fn fetch_mirror_row(&self, table_name: &str, sid: &str) -> Result<Option<MirrorRow>, String> {
        let conn = self.replica.lock().map_err(|e| e.to_string())?;
        let mut col_stmt = conn
            .prepare(&format!("PRAGMA table_info(\"{table_name}\")"))
            .map_err(|e| e.to_string())?;
        let cols: Vec<String> = col_stmt
            .query_map([], |r| r.get(1))
            .map_err(|e| e.to_string())?
            .flatten()
            .collect();

        let query_sql = format!("SELECT * FROM \"{table_name}\" WHERE _sid = ?1");
        let mut stmt = match conn.prepare(&query_sql) {
            Ok(s) => s,
            Err(_) => return Ok(None),
        };

        let mut rows = stmt.query(params![sid]).map_err(|e| e.to_string())?;
        if let Some(row) = rows.next().map_err(|e| e.to_string())? {
            let mut data = serde_json::Map::new();
            let mut hlc = String::new();
            let mut device_id = String::new();
            let mut deleted = false;

            for (idx, col) in cols.iter().enumerate() {
                if col == "_sid" {
                    // key
                } else if col == "_hlc" {
                    hlc = row.get::<_, String>(idx).unwrap_or_default();
                } else if col == "_device" {
                    device_id = row.get::<_, String>(idx).unwrap_or_default();
                } else if col == "_deleted" {
                    deleted = row.get::<_, i64>(idx).unwrap_or(0) != 0;
                } else {
                    let val: rusqlite::types::Value =
                        row.get(idx).unwrap_or(rusqlite::types::Value::Null);
                    let jval = match val {
                        rusqlite::types::Value::Null => serde_json::Value::Null,
                        rusqlite::types::Value::Integer(i) => serde_json::json!(i),
                        rusqlite::types::Value::Real(f) => serde_json::json!(f),
                        rusqlite::types::Value::Text(t) => serde_json::json!(t),
                        rusqlite::types::Value::Blob(b) => serde_json::json!(b),
                    };
                    data.insert(col.clone(), jval);
                }
            }

            Ok(Some(MirrorRow {
                sid: sid.to_string(),
                hlc,
                device_id,
                deleted,
                data,
            }))
        } else {
            Ok(None)
        }
    }

    fn fetch_schema_version(&self) -> Result<i64, String> {
        let conn = self.replica.lock().map_err(|e| e.to_string())?;
        let v: String = conn
            .query_row(
                "SELECT value FROM sync_meta WHERE key = 'schema_version'",
                [],
                |r| r.get(0),
            )
            .unwrap_or_else(|_| "1".to_string());
        Ok(v.parse::<i64>().unwrap_or(1))
    }

    fn fetch_epoch(&self) -> Result<Option<String>, String> {
        let conn = self.replica.lock().map_err(|e| e.to_string())?;
        let v: Result<String, _> = conn.query_row(
            "SELECT value FROM sync_meta WHERE key = 'epoch'",
            [],
            |r| r.get(0),
        );
        Ok(v.ok().filter(|s| !s.is_empty()))
    }

    fn fetch_mirror_size_bytes(&self) -> Result<i64, String> {
        if let Ok(g) = self.simulated_mirror_size_bytes.lock() {
            if let Some(s) = *g {
                return Ok(s);
            }
        }
        let conn = self.replica.lock().map_err(|e| e.to_string())?;
        let page_count: i64 = conn
            .query_row("PRAGMA page_count", [], |r| r.get(0))
            .unwrap_or(0);
        let page_size: i64 = conn
            .query_row("PRAGMA page_size", [], |r| r.get(0))
            .unwrap_or(4096);
        Ok(page_count * page_size)
    }

    fn validate_schema_shape(&self, local_conn: &Connection) -> Result<(), String> {
        let rep = self.replica.lock().map_err(|e| e.to_string())?;
        validate_replica_schema_shape(&rep, local_conn)
    }
}

/// Remote Hrana transport over HTTP /v2/pipeline for Turso.
pub struct HranaTransport {
    pub cfg: crate::cloud::TursoConfig,
}

impl HranaTransport {
    pub fn new(url: String, token: String) -> Self {
        let clean_url = url
            .replacen("libsql://", "https://", 1)
            .replacen("wss://", "https://", 1);
        Self {
            cfg: crate::cloud::TursoConfig {
                url: clean_url,
                token,
            },
        }
    }
}

// block_on_safe is no longer used by HranaTransport — all HTTP calls now go
// through turso_execute_blocking (reqwest::blocking) which is deadlock-free.
// Kept here only for legacy callers outside device_sync if any.
#[allow(dead_code)]
pub fn block_on_safe<F, T>(fut: F) -> T
where
    F: std::future::Future<Output = T> + Send + 'static,
    T: Send + 'static,
{
    match tokio::runtime::Handle::try_current() {
        Ok(handle) => {
            std::thread::spawn(move || handle.block_on(fut))
                .join()
                .unwrap_or_else(|e| std::panic::resume_unwind(e))
        }
        Err(_) => tauri::async_runtime::block_on(fut),
    }
}

impl SyncTransport for HranaTransport {
    fn push_changes(
        &self,
        statements: &[(String, Vec<rusqlite::types::Value>)],
    ) -> Result<(), String> {
        // Convert rusqlite::types::Value → Hrana JSON args
        let hrana_statements: Vec<(String, Vec<serde_json::Value>)> = statements
            .iter()
            .map(|(sql, params)| {
                let args: Vec<serde_json::Value> = params
                    .iter()
                    .map(|p| match p {
                        rusqlite::types::Value::Null => serde_json::json!({ "type": "null" }),
                        rusqlite::types::Value::Integer(i) => {
                            serde_json::json!({ "type": "integer", "value": i.to_string() })
                        }
                        rusqlite::types::Value::Real(f) => {
                            serde_json::json!({ "type": "float", "value": f })
                        }
                        rusqlite::types::Value::Text(s) => {
                            serde_json::json!({ "type": "text", "value": s })
                        }
                        rusqlite::types::Value::Blob(b) => {
                            use base64::Engine;
                            serde_json::json!({ "type": "blob", "base64": base64::engine::general_purpose::STANDARD.encode(b) })
                        }
                    })
                    .collect();
                (sql.clone(), args)
            })
            .collect();

        crate::cloud::turso_execute_batch_blocking(&self.cfg, &hrana_statements)
    }

    fn fetch_changes(&self, since_seq: i64, limit: usize) -> Result<Vec<RemoteChange>, String> {
        let sql = "SELECT seq, table_name, row_key, hlc, device_id, op, created_at \
                   FROM sync_changes WHERE seq > ?1 ORDER BY seq ASC LIMIT ?2";
        let args = vec![Some(since_seq.to_string()), Some(limit.to_string())];

        let res = crate::cloud::turso_execute_blocking(&self.cfg, sql, args)?;
        let mut changes = Vec::new();
        for row in crate::cloud::rows(&res) {
            let cols = row.as_array().ok_or("Invalid row format")?;
            changes.push(RemoteChange {
                seq: cols[0]["value"].as_str().and_then(|s| s.parse().ok()).unwrap_or(0),
                table_name: cols[1]["value"].as_str().unwrap_or_default().to_string(),
                row_key: cols[2]["value"].as_str().unwrap_or_default().to_string(),
                hlc: cols[3]["value"].as_str().unwrap_or_default().to_string(),
                device_id: cols[4]["value"].as_str().unwrap_or_default().to_string(),
                op: cols[5]["value"].as_str().unwrap_or_default().to_string(),
                created_at: cols[6]["value"].as_str().and_then(|s| s.parse().ok()).unwrap_or(0),
            });
        }
        Ok(changes)
    }

    fn fetch_mirror_row(&self, table_name: &str, sid: &str) -> Result<Option<MirrorRow>, String> {
        let sql = format!("SELECT * FROM \"{table_name}\" WHERE _sid = ?1");
        let sid_owned = sid.to_string();
        let args = vec![Some(sid_owned.clone())];

        let res = crate::cloud::turso_execute_blocking(&self.cfg, &sql, args)?;
        let rows = crate::cloud::rows(&res);
        if rows.is_empty() {
            return Ok(None);
        }

        let col_names: Vec<String> = res["cols"]
            .as_array()
            .map(|a| {
                a.iter()
                    .filter_map(|c| c["name"].as_str().map(String::from))
                    .collect()
            })
            .unwrap_or_default();

        let row = &rows[0];
        let cells = row.as_array().ok_or("Invalid row format")?;

        let mut data = serde_json::Map::new();
        let mut hlc = String::new();
        let mut device_id = String::new();
        let mut deleted = false;

        for (idx, col) in col_names.iter().enumerate() {
            let cell = &cells[idx];
            if col == "_sid" {
                // row_key
            } else if col == "_hlc" {
                hlc = cell["value"].as_str().unwrap_or_default().to_string();
            } else if col == "_device" {
                device_id = cell["value"].as_str().unwrap_or_default().to_string();
            } else if col == "_deleted" {
                deleted = cell["value"].as_str().and_then(|s| s.parse::<i64>().ok()).unwrap_or(0) != 0;
            } else {
                let jval = match cell["type"].as_str().unwrap_or("null") {
                    "null" => serde_json::Value::Null,
                    "integer" => {
                        if let Some(i) = cell["value"].as_str().and_then(|s| s.parse::<i64>().ok()) {
                            serde_json::json!(i)
                        } else {
                            serde_json::Value::Null
                        }
                    }
                    "float" => {
                        if let Some(f) = cell["value"].as_f64() {
                            serde_json::json!(f)
                        } else {
                            serde_json::Value::Null
                        }
                    }
                    "text" => serde_json::json!(cell["value"].as_str().unwrap_or_default()),
                    _ => serde_json::json!(cell["value"]),
                };
                data.insert(col.clone(), jval);
            }
        }

        Ok(Some(MirrorRow {
            sid: sid_owned,
            hlc,
            device_id,
            deleted,
            data,
        }))
    }

    fn fetch_schema_version(&self) -> Result<i64, String> {
        let sql = "SELECT value FROM sync_meta WHERE key = 'schema_version'";
        let res = crate::cloud::turso_execute_blocking(&self.cfg, sql, vec![])?;
        let rows = crate::cloud::rows(&res);
        if rows.is_empty() {
            return Ok(1);
        }
        let val_str = rows[0][0]["value"].as_str().unwrap_or("1");
        Ok(val_str.parse::<i64>().unwrap_or(1))
    }

    fn fetch_epoch(&self) -> Result<Option<String>, String> {
        let sql = "SELECT value FROM sync_meta WHERE key = 'epoch'";
        let res = crate::cloud::turso_execute_blocking(&self.cfg, sql, vec![])?;
        let rows = crate::cloud::rows(&res);
        if rows.is_empty() {
            return Ok(None);
        }
        let val_str = rows[0][0]["value"].as_str().map(|s| s.to_string());
        Ok(val_str.filter(|s| !s.is_empty()))
    }

    fn fetch_mirror_size_bytes(&self) -> Result<i64, String> {
        let sql = "SELECT page_count * page_size FROM pragma_page_count(), pragma_page_size();";
        let res = crate::cloud::turso_execute_blocking(&self.cfg, sql, vec![])?;
        let rows = crate::cloud::rows(&res);
        if rows.is_empty() {
            return Ok(0);
        }
        let val_str = rows[0][0]["value"].as_str().unwrap_or("0");
        Ok(val_str.parse::<i64>().unwrap_or(0))
    }

    fn validate_schema_shape(&self, local_conn: &Connection) -> Result<(), String> {
        let res = crate::cloud::turso_execute_blocking(
            &self.cfg,
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
            vec![],
        )?;

        let remote_tables: std::collections::HashSet<String> = crate::cloud::rows(&res)
            .iter()
            .map(|r| crate::cloud::cell_text(r, 0))
            .filter(|s| !s.is_empty())
            .collect();

        for entry in crate::sync_manifest::get_sync_manifest() {
            if entry.mode.is_local_only() {
                continue;
            }
            let tbl = entry.table_name;
            if !remote_tables.contains(tbl) {
                continue;
            }

            let pragma_sql = format!("PRAGMA table_info(\"{tbl}\")");
            let col_res = crate::cloud::turso_execute_blocking(&self.cfg, &pragma_sql, vec![])?;

            let rep_cols: std::collections::HashSet<String> = crate::cloud::rows(&col_res)
                .iter()
                .map(|r| crate::cloud::cell_text(r, 1))
                .filter(|s| !s.is_empty())
                .collect();

            for required in &["_sid", "_hlc", "_device", "_deleted"] {
                if !rep_cols.contains(*required) {
                    return Err(format!(
                        "Remote table '{tbl}' schema shape mismatch: missing required sync metadata column '{required}'. The sync engine owns the Turso schema and requires valid sync metadata."
                    ));
                }
            }

            for fk in entry.translated_fk_columns {
                let fk_sid = format!("{fk}_sid");
                if !rep_cols.contains(&fk_sid) {
                    return Err(format!(
                        "Remote table '{tbl}' schema shape mismatch: missing required translated FK column '{fk_sid}'."
                    ));
                }
            }

            if let Ok(mut loc_stmt) = local_conn.prepare(&format!("PRAGMA table_info(\"{tbl}\")")) {
                // Collect (name, type, notnull, dflt_value) for each local column
                struct ColInfo { name: String, col_type: String, notnull: bool, dflt: Option<String> }
                let loc_col_info: Vec<ColInfo> = loc_stmt
                    .query_map([], |r| {
                        Ok(ColInfo {
                            name:     r.get::<_, String>(1)?,
                            col_type: r.get::<_, String>(2).unwrap_or_else(|_| "TEXT".to_string()),
                            notnull:  r.get::<_, i64>(3).unwrap_or(0) != 0,
                            dflt:     r.get::<_, Option<String>>(4).unwrap_or(None),
                        })
                    })
                    .map_err(|e| e.to_string())?
                    .flatten()
                    .collect();

                for ci in &loc_col_info {
                    if is_local_only_column(tbl, &ci.name) || rep_cols.contains(&ci.name) {
                        continue; // local-only Mode L column or already present on remote — all good
                    }
                    // Column exists locally but not on the remote replica.
                    // Auto-migrate: ALTER TABLE ADD COLUMN with the correct type.
                    // SQLite (and Turso/libSQL) require a DEFAULT or nullable column
                    // for ALTER TABLE ADD COLUMN, so we use NULL default for nullable
                    // columns and the declared default or a safe default otherwise.
                    let type_str = if ci.col_type.is_empty() { "TEXT" } else { &ci.col_type };
                    let alter_sql = if let Some(ref dflt) = ci.dflt {
                        format!("ALTER TABLE \"{tbl}\" ADD COLUMN \"{col}\" {type_str} DEFAULT {dflt}",
                            col = ci.name)
                    } else if ci.notnull {
                        // NOT NULL without a default — use type-appropriate safe default
                        let safe_default = if type_str.to_uppercase().contains("INT") { "0" } else { "''" };
                        format!("ALTER TABLE \"{tbl}\" ADD COLUMN \"{col}\" {type_str} NOT NULL DEFAULT {safe_default}",
                            col = ci.name)
                    } else {
                        format!("ALTER TABLE \"{tbl}\" ADD COLUMN \"{col}\" {type_str}",
                            col = ci.name)
                    };
                    // Ignore errors (column may have been added concurrently, or type conflicts)
                    let _ = crate::cloud::turso_execute_blocking(&self.cfg, &alter_sql, vec![]);
                }
            }
        }
        Ok(())
    }
}

/// Computes capacity status: Normal (< 70%), Warning (70-89%), Critical (>= 90%).
pub fn compute_mirror_status(size_bytes: i64, limit_bytes: i64) -> MirrorStatus {
    if limit_bytes <= 0 {
        return MirrorStatus::Normal;
    }
    let ratio = size_bytes as f64 / limit_bytes as f64;
    if ratio >= 0.90 {
        MirrorStatus::Critical
    } else if ratio >= 0.70 {
        MirrorStatus::Warning
    } else {
        MirrorStatus::Normal
    }
}

/// Checks and resets daily write budget if 24 hours (86,400,000 ms) have elapsed.
/// Returns (daily_write_count, daily_write_budget, daily_write_reset_at).
pub fn check_and_reset_daily_budget(
    conn: &Connection,
    target_id: &str,
    now_ms: i64,
) -> Result<(i64, i64, i64), String> {
    let row = conn
        .query_row(
            "SELECT daily_write_count, daily_write_budget, daily_write_reset_at \
             FROM sync_state WHERE target_id = ?1",
            params![target_id],
            |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?, r.get::<_, i64>(2)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let (mut count, budget, reset_at) = match row {
        Some(r) => r,
        None => return Err(format!("Target {target_id} not initialized in sync_state")),
    };

    if reset_at == 0 {
        let new_reset = now_ms + 86_400_000;
        conn.execute(
            "UPDATE sync_state SET daily_write_reset_at = ?1 WHERE target_id = ?2",
            params![new_reset, target_id],
        )
        .map_err(|e| e.to_string())?;
        return Ok((count, budget, new_reset));
    }

    if now_ms >= reset_at {
        let new_reset = now_ms + 86_400_000;
        conn.execute(
            "UPDATE sync_state SET daily_write_count = 0, daily_write_reset_at = ?1 WHERE target_id = ?2",
            params![new_reset, target_id],
        )
        .map_err(|e| e.to_string())?;
        count = 0;
        return Ok((count, budget, new_reset));
    }

    Ok((count, budget, reset_at))
}

/// Pauses sync pushes and creates an alert item in the inbox.
pub fn raise_budget_exceeded_alert(conn: &Connection, target_id: &str) -> Result<(), String> {
    conn.execute(
        "UPDATE sync_state SET paused = 1 WHERE target_id = ?1",
        params![target_id],
    )
    .map_err(|e| e.to_string())?;

    let workspace_id: Option<i64> = conn
        .query_row(
            "SELECT id FROM workspaces ORDER BY id ASC LIMIT 1",
            [],
            |r| r.get(0),
        )
        .optional()
        .unwrap_or(None);

    if let Some(ws_id) = workspace_id {
        let alert_title = "Daily sync write budget reached (200,000 rows)";
        let exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM inbox WHERE workspace_id = ?1 AND title = ?2 AND status = 'unread'",
                params![ws_id, alert_title],
                |r| r.get(0),
            )
            .unwrap_or(0);

        if exists == 0 {
            let _ = crate::db::Db::insert_inbox_conn(
                conn,
                ws_id,
                None,
                alert_title,
                "The daily limit of 200,000 rows written to your Turso replica has been reached. \
                 Sync pushes have been paused to protect against write quota overages. \
                 Pushes will resume tomorrow after the daily budget resets.",
                "unread",
                None,
                None,
                None,
                None,
                None,
                None,
                None,
            );
        }
    }

    Ok(())
}

/// Evaluates whether a push should occur based on debounce and continuous-editing intervals.
pub fn should_push(
    conn: &Connection,
    target_id: &str,
    now_ms: i64,
) -> Result<bool, String> {
    let row: Option<(i64, i64, i64, i64, i64)> = conn
        .query_row(
            "SELECT enabled, paused, push_debounce_ms, push_max_interval_ms, last_push_at \
             FROM sync_state WHERE target_id = ?1",
            params![target_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let (enabled, paused, debounce_ms, max_interval_ms, last_push_at) = match row {
        Some(r) => r,
        None => return Ok(false),
    };

    if enabled != 1 || paused != 0 {
        return Ok(false);
    }

    let outbox_info: Option<(i64, i64, i64)> = conn
        .query_row(
            "SELECT MIN(created_at), MAX(created_at), COUNT(*) \
             FROM sync_outbox WHERE target_id = ?1 AND pushed = 0",
            params![target_id],
            |r| {
                let count: i64 = r.get(2)?;
                if count == 0 {
                    Ok(None)
                } else {
                    Ok(Some((r.get(0)?, r.get(1)?, count)))
                }
            },
        )
        .optional()
        .map_err(|e| e.to_string())?
        .flatten();

    let (first_unpushed_at, last_unpushed_at, count) = match outbox_info {
        Some(info) => info,
        None => return Ok(false),
    };

    if count == 0 {
        return Ok(false);
    }

    // Rule A: Debounce - 30s after the last change
    let elapsed_since_last_change = now_ms.saturating_sub(last_unpushed_at);
    if elapsed_since_last_change >= debounce_ms {
        return Ok(true);
    }

    // Rule B: Continuous editing - max every 5 min while editing
    let reference_time = if last_push_at > 0 {
        last_push_at
    } else {
        first_unpushed_at
    };
    let elapsed_since_start = now_ms.saturating_sub(reference_time);
    if elapsed_since_start >= max_interval_ms {
        return Ok(true);
    }

    Ok(false)
}

/// Evaluates whether a pull should occur based on active/background intervals.
pub fn should_pull(
    conn: &Connection,
    target_id: &str,
    is_active: bool,
    now_ms: i64,
) -> Result<bool, String> {
    let row: Option<(i64, i64, i64, i64)> = conn
        .query_row(
            "SELECT enabled, last_sync_at, pull_interval_active_ms, pull_interval_bg_ms \
             FROM sync_state WHERE target_id = ?1",
            params![target_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let (enabled, last_sync_at, interval_active, interval_bg) = match row {
        Some(r) => r,
        None => return Ok(false),
    };

    if enabled != 1 {
        return Ok(false);
    }

    let interval = if is_active {
        interval_active
    } else {
        interval_bg
    };
    if last_sync_at == 0 || now_ms.saturating_sub(last_sync_at) >= interval {
        return Ok(true);
    }

    Ok(false)
}

/// Sets configurable daily write budget in rows.
pub fn set_daily_write_budget(conn: &Connection, target_id: &str, budget: i64) -> Result<(), String> {
    conn.execute(
        "UPDATE sync_state SET daily_write_budget = ?1 WHERE target_id = ?2",
        params![budget, target_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// Sets configurable mirror size quota in bytes.
pub fn set_mirror_size_limit(conn: &Connection, target_id: &str, limit_bytes: i64) -> Result<(), String> {
    conn.execute(
        "UPDATE sync_state SET mirror_size_limit_bytes = ?1 WHERE target_id = ?2",
        params![limit_bytes, target_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// Queries current sync limits and quota status.
pub fn get_sync_limits(conn: &Connection, target_id: &str) -> Result<SyncLimits, String> {
    let row = conn
        .query_row(
            "SELECT enabled, paused, daily_write_budget, daily_write_count, daily_write_reset_at, \
                    mirror_size_bytes, mirror_size_limit_bytes, push_debounce_ms, push_max_interval_ms, \
                    pull_interval_active_ms, pull_interval_bg_ms \
             FROM sync_state WHERE target_id = ?1",
            params![target_id],
            |r| {
                Ok((
                    r.get::<_, i64>(0)?,
                    r.get::<_, i64>(1)?,
                    r.get::<_, i64>(2)?,
                    r.get::<_, i64>(3)?,
                    r.get::<_, i64>(4)?,
                    r.get::<_, i64>(5)?,
                    r.get::<_, i64>(6)?,
                    r.get::<_, i64>(7)?,
                    r.get::<_, i64>(8)?,
                    r.get::<_, i64>(9)?,
                    r.get::<_, i64>(10)?,
                ))
            },
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let (
        enabled,
        paused,
        budget,
        count,
        reset_at,
        mirror_size,
        mirror_limit,
        debounce,
        max_int,
        pull_act,
        pull_bg,
    ) = row.ok_or_else(|| format!("Target {target_id} not initialized in sync_state"))?;

    let mirror_capacity_pct = if mirror_limit > 0 {
        (mirror_size as f64 / mirror_limit as f64) * 100.0
    } else {
        0.0
    };

    let mirror_status = compute_mirror_status(mirror_size, mirror_limit);

    Ok(SyncLimits {
        daily_write_budget: budget,
        daily_write_count: count,
        daily_write_reset_at: reset_at,
        mirror_size_bytes: mirror_size,
        mirror_size_limit_bytes: mirror_limit,
        mirror_capacity_pct,
        mirror_status,
        push_debounce_ms: debounce,
        push_max_interval_ms: max_int,
        pull_interval_active_ms: pull_act,
        pull_interval_bg_ms: pull_bg,
        is_paused: paused == 1,
        is_enabled: enabled == 1,
    })
}

/// Queries current sync progress metrics for display in settings and status popups.
pub fn get_sync_progress(conn: &Connection, target_id: &str) -> Result<SyncProgress, String> {
    let limits = get_sync_limits(conn, target_id)?;

    let unpushed_count: i64 = conn
        .query_row(
            "SELECT count(*) FROM sync_outbox WHERE target_id = ?1 AND pushed = 0",
            params![target_id],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let total_outbox_count: i64 = conn
        .query_row(
            "SELECT count(*) FROM sync_outbox WHERE target_id = ?1",
            params![target_id],
            |r| r.get(0),
        )
        .unwrap_or(0);

    Ok(SyncProgress {
        unpushed_count,
        total_outbox_count,
        daily_write_count: limits.daily_write_count,
        daily_write_budget: limits.daily_write_budget,
        daily_write_reset_at: limits.daily_write_reset_at,
        is_paused: limits.is_paused,
        mirror_size_bytes: limits.mirror_size_bytes,
        mirror_size_limit_bytes: limits.mirror_size_limit_bytes,
        mirror_capacity_pct: limits.mirror_capacity_pct,
        mirror_status: limits.mirror_status,
    })
}

/// Throttled push entry point: respects 30s debounce and 5min max interval unless force is true.
pub fn sync_push_throttled(
    conn: &Connection,
    target_id: &str,
    transport: &dyn SyncTransport,
    force: bool,
    limit: usize,
) -> Result<usize, String> {
    let now_ms = current_wall_time_ms();
    if !force && !should_push(conn, target_id, now_ms)? {
        return Ok(0);
    }
    sync_push(conn, target_id, transport, limit)
}

/// Backfill batch step: pushes unpushed outbox rows in chunks under the daily budget.
pub fn sync_backfill_batch(
    conn: &Connection,
    target_id: &str,
    transport: &dyn SyncTransport,
    batch_size: usize,
) -> Result<usize, String> {
    sync_push(conn, target_id, transport, batch_size)
}

/// Resolves the SuperConsole application data directory without relying on desktop-only Tauri handles.
pub fn resolve_app_data_dir() -> PathBuf {
    if let Ok(val) = std::env::var("SUPERCONSOLE_DATA_DIR") {
        if !val.trim().is_empty() {
            return PathBuf::from(val.trim());
        }
    }
    #[cfg(any(target_os = "macos", target_os = "ios"))]
    {
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home)
                .join("Library")
                .join("Application Support")
                .join("com.superconsole.app");
        }
    }
    #[cfg(target_os = "windows")]
    {
        if let Ok(appdata) = std::env::var("APPDATA") {
            return PathBuf::from(appdata).join("com.superconsole.app");
        }
    }
    #[cfg(target_os = "linux")]
    {
        if let Ok(data_home) = std::env::var("XDG_DATA_HOME") {
            return PathBuf::from(data_home).join("com.superconsole.app");
        }
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home).join(".local").join("share").join("com.superconsole.app");
        }
    }
    std::env::temp_dir().join("superconsole")
}

/// Returns the managed root path for a project sync_id: `<app_data>/projects/<project_sid>`.
pub fn get_managed_project_path(project_sid: &str, app_data_dir: Option<&Path>) -> PathBuf {
    let base = match app_data_dir {
        Some(p) => p.to_path_buf(),
        None => resolve_app_data_dir(),
    };
    let _ = std::fs::create_dir_all(&base);
    if let Ok(slug) = crate::files::validate_slug(project_sid) {
        if let Ok(p) = crate::files::safe_join(&base, &format!("projects/{}", slug)) {
            return p;
        }
    }
    let fallback_slug: String = project_sid
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    let safe_sid = if fallback_slug.is_empty() {
        "invalid".to_string()
    } else {
        fallback_slug
    };
    crate::files::safe_join(&base, &format!("projects/{}", safe_sid))
        .unwrap_or_else(|_| base.join("projects"))
}

/// Scaffolds a managed project folder with `.superconsole/` subdirectories:
/// `<app_data>/projects/<project_sid>/.superconsole/{agents, skills, wiki, memory, hooks, commands, context}`.
pub fn scaffold_managed_project(
    project_sid: &str,
    app_data_dir: Option<&Path>,
) -> Result<PathBuf, String> {
    let root = get_managed_project_path(project_sid, app_data_dir);
    let superconsole_dir = root.join(".superconsole");
    std::fs::create_dir_all(&superconsole_dir)
        .map_err(|e| format!("Failed to scaffold managed root: {e}"))?;
    for sub in ["agents", "skills", "wiki", "memory", "hooks", "commands", "context"] {
        let sub_dir = crate::files::safe_join(&superconsole_dir, sub)
            .map_err(|e| format!("Failed to resolve managed root subfolder {sub}: {e}"))?;
        std::fs::create_dir_all(sub_dir)
            .map_err(|e| format!("Failed to scaffold managed root subfolder {sub}: {e}"))?;
    }
    Ok(root)
}

/// Helper to look up a workspace path by scope_id (either local integer pk or ULID sync_id).
pub fn get_workspace_path_by_scope_id(conn: &Connection, scope_id: &str) -> Option<String> {
    if let Ok(local_id) = scope_id.parse::<i64>() {
        conn.query_row(
            "SELECT path FROM workspaces WHERE id = ?1 AND length(trim(path)) > 0",
            params![local_id],
            |r| r.get(0),
        )
        .ok()
    } else {
        conn.query_row(
            "SELECT w.path FROM workspaces w JOIN sync_row_ids s ON w.id = s.local_pk \
             WHERE s.table_name = 'workspaces' AND s.sync_id = ?1 AND length(trim(w.path)) > 0",
            params![scope_id],
            |r| r.get(0),
        )
        .ok()
    }
}

/// Recursively collects all files under a base directory, recording (abs_path, normalized_rel_path).
fn collect_files_recursive(
    dir: &Path,
    base: &Path,
    out: &mut Vec<(PathBuf, String)>,
) -> std::io::Result<()> {
    let Ok(dir_meta) = std::fs::symlink_metadata(dir) else {
        return Ok(());
    };
    if dir_meta.file_type().is_symlink() || !dir_meta.is_dir() {
        return Ok(());
    }
    for entry in std::fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        let Ok(meta) = std::fs::symlink_metadata(&path) else {
            continue;
        };
        if meta.file_type().is_symlink() {
            continue;
        }
        if meta.is_dir() {
            if path.file_name().and_then(|n| n.to_str()) == Some(".sync-trash") {
                continue;
            }
            collect_files_recursive(&path, base, out)?;
        } else if meta.is_file() {
            if let Ok(rel) = path.strip_prefix(base) {
                let rel_str = rel.to_string_lossy().replace('\\', "/");
                out.push((path, rel_str));
            }
        }
    }
    Ok(())
}

/// Atomically writes file bytes to disk with the specified mode bit.
/// Enforces SYNC.md §7 hook security rule: hooks always apply non-executable until user enables them.
pub fn write_file_body_atomically(
    target_path: &Path,
    bytes: &[u8],
    mode: i64,
    kind: &str,
    rel_path: &str,
) -> Result<(), String> {
    let parent = target_path
        .parent()
        .ok_or_else(|| "Invalid target path parent".to_string())?;
    std::fs::create_dir_all(parent)
        .map_err(|e| format!("Failed to create parent dirs: {e}"))?;

    let tmp_file_name = format!(
        ".tmp_{}_{}",
        std::process::id(),
        ulid::Ulid::new().to_string()
    );
    let tmp_path = crate::files::safe_join(parent, &tmp_file_name)?;

    std::fs::write(&tmp_path, bytes)
        .map_err(|e| format!("Failed to write temp file {:?}: {e}", tmp_path))?;

    // Hook security rule from read.md:60 & SYNC.md §7:
    // Hooks apply non-executable on receiving device until user enables them!
    let is_hook = kind == "hook" || rel_path.starts_with("hooks/");
    let raw_mode = (mode as u32) & 0o777;
    let effective_mode = if is_hook {
        0o644
    } else if raw_mode == 0 {
        0o644
    } else {
        raw_mode
    };

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(
            &tmp_path,
            std::fs::Permissions::from_mode(effective_mode),
        );
    }

    std::fs::rename(&tmp_path, target_path).map_err(|e| {
        format!(
            "Failed to atomically rename {:?} to {:?}: {e}",
            tmp_path, target_path
        )
    })?;

    Ok(())
}

fn safe_superconsole_path(ws_path: &Path, rel_path: &str, create_sc_dir: bool) -> Result<PathBuf, String> {
    if rel_path.trim().is_empty() {
        return Err("Empty rel_path".into());
    }
    let sc_dir = crate::files::safe_join(ws_path, ".superconsole")?;
    if create_sc_dir && !sc_dir.exists() {
        std::fs::create_dir_all(&sc_dir).map_err(|e| e.to_string())?;
    }
    crate::files::safe_join(&sc_dir, rel_path)
}

/// Moves a deleted file to the workspace's `.superconsole/.sync-trash/<YYYY-MM-DD>/` directory.
pub fn move_file_to_sync_trash(ws_path: &Path, rel_path: &str) {
    let Ok(disk_file) = safe_superconsole_path(ws_path, rel_path, false) else {
        return;
    };
    if disk_file.exists() {
        let date_folder = chrono::Utc::now().format("%Y-%m-%d").to_string();
        let Ok(trash_dir) = safe_superconsole_path(ws_path, &format!(".sync-trash/{}", date_folder), true) else {
            return;
        };
        let _ = std::fs::create_dir_all(&trash_dir);
        let file_name = Path::new(rel_path)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or_default();
        if let Ok(dest_file) = crate::files::safe_join(&trash_dir, file_name) {
            if std::fs::rename(&disk_file, &dest_file).is_err() {
                let _ = std::fs::copy(&disk_file, &dest_file);
                let _ = std::fs::remove_file(&disk_file);
            }
        }
    }
}

/// Scans `<workspace_path>/.superconsole/` and upserts changed files into `file_bodies`.
/// Chunks files > 256 KB, skips files > 1 MB with a warning, and detects disk deletions.
pub fn scan_workspace_file_bodies(
    conn: &Connection,
    workspace_id: i64,
    workspace_path: &Path,
) -> Result<ScanFileBodiesResult, String> {
    // Item 7: a file counts as deleted only if the workspace root and .superconsole/ exist and are readable
    if !workspace_path.exists() || !workspace_path.is_dir() || std::fs::read_dir(workspace_path).is_err() {
        return Ok(ScanFileBodiesResult::default());
    }
    let superconsole_dir = workspace_path.join(".superconsole");
    if !superconsole_dir.exists() || !superconsole_dir.is_dir() || std::fs::read_dir(&superconsole_dir).is_err() {
        return Ok(ScanFileBodiesResult::default());
    }

    let mut result = ScanFileBodiesResult::default();
    let mut files = Vec::new();
    collect_files_recursive(&superconsole_dir, &superconsole_dir, &mut files)
        .map_err(|e| format!("Failed to read .superconsole directory: {e}"))?;

    let mut found_rel_paths = HashSet::new();

    for (abs_path, rel_path) in files {
        // Skip paths with characters invalid on Windows
        if rel_path
            .chars()
            .any(|c| matches!(c, ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        {
            result.files_skipped_invalid_path += 1;
            continue;
        }

        // Never sync secret/key files even if placed inside .superconsole/
        let file_name_lower = std::path::Path::new(&rel_path)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if file_name_lower == ".env"
            || file_name_lower.starts_with(".env.")
            || file_name_lower.ends_with(".pem")
            || file_name_lower.ends_with(".key")
            || file_name_lower.ends_with(".p12")
            || file_name_lower.ends_with(".pfx")
        {
            eprintln!("[device_sync] Sensitive file name '{}' excluded from file_bodies sync.", rel_path);
            continue;
        }

        let meta = match std::fs::symlink_metadata(&abs_path) {
            Ok(m) => m,
            Err(_) => continue,
        };

        if meta.file_type().is_symlink() || !meta.is_file() {
            continue;
        }

        let file_size = meta.len() as usize;
        result.files_scanned += 1;
        found_rel_paths.insert(rel_path.clone());

        // Skip files over 1 MB with warning
        if file_size > MAX_FILE_BODY_SIZE_BYTES {
            result.files_skipped_size += 1;
            continue;
        }

        let bytes = match std::fs::read(&abs_path) {
            Ok(b) => b,
            Err(_) => continue,
        };

        let full_sha = format!("{:x}", Sha256::digest(&bytes));

        // Check if existing sha256 matches for chunk 0
        let existing_sha: Option<String> = conn
            .query_row(
                "SELECT sha256 FROM file_bodies WHERE scope = 'project' AND scope_id = ?1 AND rel_path = ?2 AND chunk = 0",
                params![workspace_id.to_string(), rel_path],
                |r| r.get(0),
            )
            .optional()
            .unwrap_or(None);

        if existing_sha.as_deref() == Some(&full_sha) {
            continue;
        }

        #[cfg(unix)]
        let mode = {
            use std::os::unix::fs::PermissionsExt;
            (meta.permissions().mode() & 0o777) as i64
        };
        #[cfg(not(unix))]
        let mode = 420; // 0o644

        let (kind, owner) = crate::db::schema::localdb::classify_file_body(&rel_path);

        let (encoding, body_str) = match std::str::from_utf8(&bytes) {
            Ok(s) => ("utf8", s.to_string()),
            Err(_) => (
                "base64",
                base64::engine::general_purpose::STANDARD.encode(&bytes),
            ),
        };

        // Redaction check (A2 enforcement): If file body contains sensitive token patterns, skip cloud sync
        if encoding == "utf8" {
            let redacted = crate::db::Db::redact_sensitive_patterns(&body_str);
            if redacted != body_str {
                eprintln!("[device_sync] Sensitive credential pattern detected in {rel_path}. Skipping cloud sync to prevent token leakage.");
                continue;
            }
        }

        if file_size <= CHUNK_SIZE_BYTES {
            conn.execute(
                "INSERT INTO file_bodies (scope, scope_id, rel_path, chunk, body, encoding, kind, owner, sha256, mode, updated_at) \
                 VALUES ('project', ?1, ?2, 0, ?3, ?4, ?5, ?6, ?7, ?8, datetime('now')) \
                 ON CONFLICT(scope, scope_id, rel_path, chunk) DO UPDATE SET \
                   body = excluded.body, \
                   encoding = excluded.encoding, \
                   kind = excluded.kind, \
                   owner = excluded.owner, \
                   sha256 = excluded.sha256, \
                   mode = excluded.mode, \
                   updated_at = excluded.updated_at;",
                params![
                    workspace_id.to_string(),
                    rel_path,
                    body_str,
                    encoding,
                    kind,
                    owner,
                    full_sha,
                    mode,
                ],
            )
            .map_err(|e| format!("Failed to upsert file_bodies: {e}"))?;

            let _ = conn.execute(
                "DELETE FROM file_bodies WHERE scope = 'project' AND scope_id = ?1 AND rel_path = ?2 AND chunk > 0",
                params![workspace_id.to_string(), rel_path],
            );

            result.files_upserted += 1;
            result.chunks_created += 1;
        } else {
            // Split into chunks of 256 KB
            let chunk_size = CHUNK_SIZE_BYTES;
            let mut start = 0;
            let mut chunk_idx = 0;
            while start < body_str.len() {
                let mut end = (start + chunk_size).min(body_str.len());
                while !body_str.is_char_boundary(end) {
                    end -= 1;
                }
                let chunk_content = &body_str[start..end];

                conn.execute(
                    "INSERT INTO file_bodies (scope, scope_id, rel_path, chunk, body, encoding, kind, owner, sha256, mode, updated_at) \
                     VALUES ('project', ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, datetime('now')) \
                     ON CONFLICT(scope, scope_id, rel_path, chunk) DO UPDATE SET \
                       body = excluded.body, \
                       encoding = excluded.encoding, \
                       kind = excluded.kind, \
                       owner = excluded.owner, \
                       sha256 = excluded.sha256, \
                       mode = excluded.mode, \
                       updated_at = excluded.updated_at;",
                    params![
                        workspace_id.to_string(),
                        rel_path,
                        chunk_idx as i64,
                        chunk_content,
                        encoding,
                        kind,
                        owner,
                        full_sha,
                        mode,
                    ],
                )
                .map_err(|e| format!("Failed to upsert chunk {chunk_idx}: {e}"))?;

                start = end;
                chunk_idx += 1;
                result.chunks_created += 1;
            }

            let _ = conn.execute(
                "DELETE FROM file_bodies WHERE scope = 'project' AND scope_id = ?1 AND rel_path = ?2 AND chunk >= ?3",
                params![workspace_id.to_string(), rel_path, chunk_idx as i64],
            );

            result.files_upserted += 1;
        }
    }

    // Detect deleted files on disk
    let mut stmt = conn
        .prepare(
            "SELECT DISTINCT rel_path FROM file_bodies WHERE scope = 'project' AND scope_id = ?1",
        )
        .map_err(|e| e.to_string())?;

    let existing_paths: Vec<String> = stmt
        .query_map(params![workspace_id.to_string()], |r| r.get(0))
        .map_err(|e| e.to_string())?
        .flatten()
        .collect();

    let existing_count = existing_paths.len();
    let to_delete: Vec<String> = existing_paths
        .into_iter()
        .filter(|p| !found_rel_paths.contains(p))
        .collect();

    if !to_delete.is_empty() {
        // Item 7: If a scan would delete >20 files or >25% of a workspace's file_bodies rows, delete nothing and raise an inbox item.
        let is_over_count = to_delete.len() > 20;
        let is_over_pct = existing_count > 20 && (to_delete.len() as f64 / existing_count as f64) > 0.25;

        if is_over_count || is_over_pct {
            let reason = format!(
                "Scan aborted: safety guard triggered. Attempted to delete {} of {} files (over threshold).",
                to_delete.len(),
                existing_count
            );
            let payload = serde_json::json!({
                "kind": "scan",
                "workspace_id": workspace_id,
                "paths": to_delete,
            }).to_string();

            let pending_id_opt: Option<i64> = conn
                .query_row(
                    "SELECT id FROM inbox WHERE approval_id LIKE ?1 AND status NOT IN ('approved', 'rejected') LIMIT 1",
                    params![format!("deletion_safety:scan:{workspace_id}:%")],
                    |r| r.get(0),
                )
                .ok();

            let safe_reason = crate::db::Db::redact_sensitive_patterns(&reason);
            let safe_payload = crate::db::Db::redact_sensitive_patterns(&payload);
            if let Some(pending_id) = pending_id_opt {
                let _ = conn.execute(
                    "UPDATE inbox SET output = ?1, payload = ?2 WHERE id = ?3",
                    params![safe_reason, safe_payload, pending_id],
                );
            } else {
                let approval_id = format!("deletion_safety:scan:{workspace_id}:{}", ulid::Ulid::new());
                let _ = crate::db::Db::insert_inbox_conn(
                    conn,
                    workspace_id,
                    None,
                    "Deletion Safety Guard Triggered",
                    &safe_reason,
                    "unread",
                    None,
                    Some(&approval_id),
                    Some(&payload),
                    None,
                    None,
                    None,
                    None,
                );
            }
            return Ok(result);
        }

        for p in to_delete {
            move_file_to_sync_trash(workspace_path, &p);
            conn.execute(
                "DELETE FROM file_bodies WHERE scope = 'project' AND scope_id = ?1 AND rel_path = ?2",
                params![workspace_id.to_string(), p],
            )
            .map_err(|e| e.to_string())?;
            result.files_deleted += 1;
        }
    }

    Ok(result)
}

/// Scans `.superconsole/` across all linked workspaces in the database.
pub fn scan_all_workspaces_file_bodies(conn: &Connection) -> Result<ScanFileBodiesResult, String> {
    let mut stmt = conn
        .prepare("SELECT id, path FROM workspaces WHERE length(trim(path)) > 0")
        .map_err(|e| e.to_string())?;

    let workspaces: Vec<(i64, String)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
        .map_err(|e| e.to_string())?
        .flatten()
        .collect();

    let mut total = ScanFileBodiesResult::default();
    for (ws_id, path_str) in workspaces {
        let res = scan_workspace_file_bodies(conn, ws_id, Path::new(&path_str))?;
        total.files_scanned += res.files_scanned;
        total.files_upserted += res.files_upserted;
        total.files_deleted += res.files_deleted;
        total.files_skipped_size += res.files_skipped_size;
        total.files_skipped_invalid_path += res.files_skipped_invalid_path;
        total.chunks_created += res.chunks_created;
    }

    Ok(total)
}

/// Applies incoming remote file_body change to disk atomically.
fn apply_file_body_to_disk(
    conn: &Connection,
    data: &serde_json::Map<String, serde_json::Value>,
) -> Result<(), String> {
    let scope = data.get("scope").and_then(|v| v.as_str()).unwrap_or("");
    let scope_id = data
        .get("scope_id")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let rel_path = data
        .get("rel_path")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let mode = data.get("mode").and_then(|v| v.as_i64()).unwrap_or(420);
    let kind = data
        .get("kind")
        .and_then(|v| v.as_str())
        .unwrap_or("other");

    if scope != "project" || scope_id.is_empty() || rel_path.is_empty() {
        return Ok(());
    }

    let Some(ws_path) = get_workspace_path_by_scope_id(conn, scope_id) else {
        return Ok(());
    };

    // Reassemble all chunks
    let mut stmt = conn
        .prepare(
            "SELECT body, encoding FROM file_bodies \
             WHERE scope = ?1 AND scope_id = ?2 AND rel_path = ?3 \
             ORDER BY chunk ASC",
        )
        .map_err(|e| e.to_string())?;

    let chunks: Vec<(String, String)> = stmt
        .query_map(params![scope, scope_id, rel_path], |r| {
            Ok((r.get(0)?, r.get(1)?))
        })
        .map_err(|e| e.to_string())?
        .flatten()
        .collect();

    if chunks.is_empty() {
        return Ok(());
    }

    let encoding = &chunks[0].1;
    let assembled: String = chunks.iter().map(|c| c.0.as_str()).collect();
    let bytes = if encoding == "base64" {
        base64::engine::general_purpose::STANDARD
            .decode(&assembled)
            .map_err(|e| format!("Invalid base64 in file_bodies: {e}"))?
    } else {
        assembled.into_bytes()
    };

    // If expected sha256 is present, verify all chunks have arrived
    let expected_sha = data
        .get("sha256")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if !expected_sha.is_empty() {
        let assembled_sha = format!("{:x}", Sha256::digest(&bytes));
        if assembled_sha != expected_sha {
            // Partial chunks arrived so far, wait for remaining chunks before writing to disk
            return Ok(());
        }
    }

    let target_file = safe_superconsole_path(Path::new(&ws_path), rel_path, true)?;
    write_file_body_atomically(&target_file, &bytes, mode, kind, rel_path)?;

    // Update local agents table if agent.md arrived
    if kind == "agent" && rel_path.ends_with("agent.md") {
        if let Ok(content) = std::str::from_utf8(&bytes) {
            if let Some(agent) = crate::agents::parse_agent_md(content) {
                let ws_id: Option<i64> = if let Ok(id) = scope_id.parse::<i64>() {
                    Some(id)
                } else {
                    conn.query_row(
                        "SELECT local_pk FROM sync_row_ids WHERE table_name = 'workspaces' AND sync_id = ?1",
                        params![scope_id],
                        |r| r.get(0),
                    )
                    .ok()
                };
                if let Some(ws_id) = ws_id {
                    let rows_affected = conn.execute(
                        "UPDATE agents SET is_bot = ?1, display_name = ?2, label = ?3, description = ?4, updated_at = datetime('now') \
                         WHERE workspace_id = ?5 AND name = ?6",
                        params![
                            if agent.bot { 1 } else { 0 },
                            agent.display_name,
                            agent.label,
                            agent.description,
                            ws_id,
                            agent.name,
                        ],
                    ).unwrap_or(0);
                    if rows_affected == 0 {
                        let agent_id = format!("{}:{}", ws_id, agent.name);
                        let _ = conn.execute(
                            "INSERT OR IGNORE INTO agents (id, workspace_id, name, display_name, label, description, is_bot, is_active) \
                             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1)",
                            params![
                                agent_id,
                                ws_id,
                                agent.name,
                                agent.display_name,
                                agent.label,
                                agent.description,
                                if agent.bot { 1 } else { 0 },
                            ],
                        );
                    }
                }
            }
        }
    }

    Ok(())
}

/// Window focus trigger: pulls immediately when window regains focus.
pub fn on_window_focus(
    conn: &Connection,
    target_id: &str,
    transport: &dyn SyncTransport,
) -> Result<usize, String> {
    let _ = scan_all_workspaces_file_bodies(conn);
    sync_pull(conn, target_id, transport, 500)
}

/// Periodic sync tick coordinating scheduled push and pull cycles.
pub fn sync_tick(
    conn: &Connection,
    target_id: &str,
    transport: &dyn SyncTransport,
    is_active: bool,
    now_ms: i64,
) -> Result<SyncTickResult, String> {
    let _ = scan_all_workspaces_file_bodies(conn);

    let mut result = SyncTickResult {
        pushed: 0,
        pulled: 0,
        push_skipped_reason: None,
        pull_skipped_reason: None,
    };

    if should_pull(conn, target_id, is_active, now_ms)? {
        match sync_pull(conn, target_id, transport, 100) {
            Ok(n) => result.pulled = n,
            Err(e) => result.pull_skipped_reason = Some(e),
        }
    } else {
        result.pull_skipped_reason = Some("Pull throttle interval not elapsed".to_string());
    }

    if should_push(conn, target_id, now_ms)? {
        match sync_push(conn, target_id, transport, 100) {
            Ok(n) => result.pushed = n,
            Err(e) => result.push_skipped_reason = Some(e),
        }
    } else {
        result.push_skipped_reason = Some("Push debounce/interval not elapsed or sync paused/disabled".to_string());
    }

    Ok(result)
}

/// Item 2: Reset and generations. Each device stores the epoch it last saw.
/// If it differs at the start of a push or pull, the device sets last_pulled_seq = 0,
/// marks every syncable row for re-push (outbox pushed = 0 for all rows, under the write budget),
/// clears the schema cache, and shows "Re-syncing after a reset" in the status card.
pub fn check_epoch_and_resync_if_needed(
    conn: &Connection,
    target_id: &str,
    transport: &dyn SyncTransport,
) -> Result<bool, String> {
    let remote_epoch_opt = transport.fetch_epoch()?;
    let Some(remote_epoch) = remote_epoch_opt else {
        return Ok(false);
    };

    let stored_epoch: Option<String> = conn
        .query_row(
            "SELECT epoch FROM sync_state WHERE target_id = ?1",
            params![target_id],
            |r| r.get(0),
        )
        .unwrap_or(None);

    if let Some(stored) = stored_epoch {
        if !stored.is_empty() && stored != remote_epoch {
            // Epoch differs! Reset last_pulled_seq = 0, mark all outbox rows pushed = 0,
            // invalidate replica schema cache, and show "Re-syncing after a reset" in status card.
            invalidate_replica_schema_cache(target_id);
            conn.execute(
                "UPDATE sync_state SET last_pulled_seq = 0, epoch = ?1, sync_phase_message = 'Re-syncing after a reset' WHERE target_id = ?2",
                params![remote_epoch, target_id],
            ).map_err(|e| e.to_string())?;

            conn.execute(
                "UPDATE sync_outbox SET pushed = 0 WHERE target_id = ?1",
                params![target_id],
            ).map_err(|e| e.to_string())?;

            return Ok(true);
        }
    } else {
        // First sync: record the epoch
        let _ = conn.execute(
            "UPDATE sync_state SET epoch = ?1 WHERE target_id = ?2",
            params![remote_epoch, target_id],
        );
    }

    Ok(false)
}

/// Item 4: Applies blocked deletions suspended by deletion safety.
/// Moves files to .sync-trash and deletes records, advancing the pull cursor if it was a pull.
pub fn apply_blocked_deletions(
    conn: &Connection,
    approval_id: &str,
    _transport_opt: Option<&dyn SyncTransport>,
) -> Result<(), String> {
    let payload_str: String = conn
        .query_row(
            "SELECT payload FROM inbox WHERE approval_id = ?1 AND status NOT IN ('approved', 'rejected')",
            params![approval_id],
            |r| r.get(0),
        )
        .map_err(|e| format!("Pending deletion safety inbox item not found: {e}"))?;

    let payload: serde_json::Value =
        serde_json::from_str(&payload_str).map_err(|e| e.to_string())?;

    let kind = payload["kind"].as_str().unwrap_or("");
    if kind == "scan" {
        let ws_id = payload["workspace_id"].as_i64().unwrap_or(0);
        let paths: Vec<String> = payload["paths"]
            .as_array()
            .map(|arr| arr.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect())
            .unwrap_or_default();

        let ws_path_opt: Option<String> = conn
            .query_row("SELECT path FROM workspaces WHERE id = ?1", params![ws_id], |r| r.get(0))
            .ok();

        conn.execute_batch("BEGIN TRANSACTION;").map_err(|e| e.to_string())?;

        let res = (|| -> Result<(), rusqlite::Error> {
            let mut del_stmt = conn.prepare(
                "DELETE FROM file_bodies WHERE scope = 'project' AND scope_id = ?1 AND rel_path = ?2",
            )?;

            for rel_path in &paths {
                if let Some(ws_path) = &ws_path_opt {
                    move_file_to_sync_trash(Path::new(ws_path), rel_path);
                }
                del_stmt.execute(params![ws_id.to_string(), rel_path])?;
            }
            Ok(())
        })();

        if let Err(e) = res {
            let _ = conn.execute_batch("ROLLBACK;");
            return Err(e.to_string());
        } else {
            conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
        }

        let _ = conn.execute(
            "UPDATE inbox SET status = 'approved' WHERE approval_id LIKE ?1 AND status NOT IN ('approved', 'rejected')",
            params![format!("deletion_safety:scan:{ws_id}:%")],
        );
    } else if kind == "pull" {
        let target_id = payload["target_id"].as_str().unwrap_or("default");
        let blocked_keys: Vec<String> = payload["blocked_keys"]
            .as_array()
            .map(|arr| arr.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect())
            .unwrap_or_default();
        let max_seq = payload["blocked_seq_max"].as_i64().unwrap_or(0);

        conn.execute_batch("BEGIN TRANSACTION;").map_err(|e| e.to_string())?;

        let res = (|| -> Result<(), rusqlite::Error> {
            let mut del_stmt = conn.prepare(
                "DELETE FROM file_bodies WHERE scope = ?1 AND scope_id = ?2 AND rel_path = ?3",
            )?;

            for key in blocked_keys {
                let parts: Vec<&str> = key.split(':').collect();
                if parts.len() >= 3 {
                    let scope_id = parts[1];
                    let rel_path = parts[2];
                    if let Some(ws_path) = get_workspace_path_by_scope_id(conn, scope_id) {
                        move_file_to_sync_trash(Path::new(&ws_path), rel_path);
                    }
                    del_stmt.execute(params![parts[0], scope_id, rel_path])?;
                }
            }
            Ok(())
        })();

        if let Err(e) = res {
            let _ = conn.execute_batch("ROLLBACK;");
            return Err(e.to_string());
        } else {
            conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
        }

        if max_seq > 0 {
            let _ = conn.execute(
                "UPDATE sync_state SET last_pulled_seq = MAX(last_pulled_seq, ?1) WHERE target_id = ?2",
                params![max_seq, target_id],
            );
        }

        let _ = conn.execute(
            "UPDATE inbox SET status = 'approved' WHERE approval_id LIKE ?1 AND status NOT IN ('approved', 'rejected')",
            params![format!("deletion_safety:pull:{target_id}:%")],
        );
    }

    let _ = conn.execute(
        "UPDATE inbox SET status = 'approved' WHERE approval_id = ?1",
        params![approval_id],
    );

    Ok(())
}

/// Item 4: Keeps files suspended by deletion safety.
/// Drops tombstones (scan) or re-creates files from mirror (pull), and advances the pull cursor.
pub fn keep_blocked_files(
    conn: &Connection,
    approval_id: &str,
    transport_opt: Option<&dyn SyncTransport>,
) -> Result<(), String> {
    let payload_str: String = conn
        .query_row(
            "SELECT payload FROM inbox WHERE approval_id = ?1 AND status NOT IN ('approved', 'rejected')",
            params![approval_id],
            |r| r.get(0),
        )
        .map_err(|e| format!("Pending deletion safety inbox item not found: {e}"))?;

    let payload: serde_json::Value =
        serde_json::from_str(&payload_str).map_err(|e| e.to_string())?;

    let kind = payload["kind"].as_str().unwrap_or("");
    if kind == "scan" {
        let ws_id = payload["workspace_id"].as_i64().unwrap_or(0);
        let paths: Vec<String> = payload["paths"]
            .as_array()
            .map(|arr| arr.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect())
            .unwrap_or_default();

        let ws_path_opt: Option<String> = conn
            .query_row("SELECT path FROM workspaces WHERE id = ?1", params![ws_id], |r| r.get(0))
            .ok();

        if let Some(ws_path) = &ws_path_opt {
            for p in &paths {
                let Ok(full_path) = safe_superconsole_path(Path::new(ws_path), p, true) else {
                    continue;
                };
                if let Ok(mut stmt) = conn.prepare(
                    "SELECT body, encoding, mode FROM file_bodies WHERE scope = 'project' AND scope_id = ?1 AND rel_path = ?2 ORDER BY chunk ASC",
                ) {
                    let rows: Vec<(String, String, i64)> = stmt
                        .query_map(params![ws_id.to_string(), p], |r| {
                            Ok((r.get(0)?, r.get(1)?, r.get(2)?))
                        })
                        .ok()
                        .map(|iter| iter.flatten().collect())
                        .unwrap_or_default();

                    if !rows.is_empty() {
                        if let Some(parent) = full_path.parent() {
                            let _ = std::fs::create_dir_all(parent);
                        }
                        let encoding = &rows[0].1;
                        let mode = rows[0].2;
                        let mut full_bytes = Vec::new();
                        for (body, _, _) in &rows {
                            if encoding == "base64" {
                                if let Ok(decoded) =
                                    base64::engine::general_purpose::STANDARD.decode(body)
                                {
                                    full_bytes.extend(decoded);
                                }
                            } else {
                                full_bytes.extend(body.as_bytes());
                            }
                        }
                        let (kind, _) = crate::db::schema::localdb::classify_file_body(p);
                        let _ = write_file_body_atomically(
                            &full_path,
                            &full_bytes,
                            mode,
                            &kind,
                            p,
                        );
                    }
                }
            }
        }

        conn.execute_batch("BEGIN TRANSACTION;").map_err(|e| e.to_string())?;

        let res = (|| -> Result<(), rusqlite::Error> {
            let mut del_stmt = conn.prepare(
                "DELETE FROM sync_outbox WHERE table_name = 'file_bodies' AND op = 'delete' AND row_key LIKE ?1",
            )?;
            for p in &paths {
                del_stmt.execute(params![format!("%:{p}:%")])?;
            }
            Ok(())
        })();

        if let Err(e) = res {
            let _ = conn.execute_batch("ROLLBACK;");
            return Err(e.to_string());
        } else {
            conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
        }

        let _ = conn.execute(
            "UPDATE inbox SET status = 'rejected' WHERE approval_id LIKE ?1 AND status NOT IN ('approved', 'rejected')",
            params![format!("deletion_safety:scan:{ws_id}:%")],
        );
    } else if kind == "pull" {
        let target_id = payload["target_id"].as_str().unwrap_or("default");
        let max_seq = payload["blocked_seq_max"].as_i64().unwrap_or(0);
        let blocked_keys: Vec<String> = payload["blocked_keys"]
            .as_array()
            .map(|arr| arr.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect())
            .unwrap_or_default();

        if let Some(transport) = transport_opt {
            for key in &blocked_keys {
                if let Ok(Some(row)) = transport.fetch_mirror_row("file_bodies", key) {
                    if !row.deleted {
                        let _ = apply_remote_row(conn, "file_bodies", &row, "");
                    }
                }
            }
        }

        if max_seq > 0 {
            let _ = conn.execute(
                "UPDATE sync_state SET last_pulled_seq = MAX(last_pulled_seq, ?1) WHERE target_id = ?2",
                params![max_seq, target_id],
            );
        }

        let _ = conn.execute(
            "UPDATE inbox SET status = 'rejected' WHERE approval_id LIKE ?1 AND status NOT IN ('approved', 'rejected')",
            params![format!("deletion_safety:pull:{target_id}:%")],
        );
    }

    let _ = conn.execute(
        "UPDATE inbox SET status = 'rejected' WHERE approval_id = ?1",
        params![approval_id],
    );

    Ok(())
}

/// Pushes unpushed outbox rows from the local database to the Turso mirror replica.
/// Returns the number of outbox rows pushed.
pub fn sync_push(
    conn: &Connection,
    target_id: &str,
    transport: &dyn SyncTransport,
    limit: usize,
) -> Result<usize, String> {
    // Item 2: check epoch on replica before push
    let _ = check_epoch_and_resync_if_needed(conn, target_id, transport);

    let now_ms = current_wall_time_ms();

    // 1. Check and reset daily budget
    let (mut daily_count, daily_budget, _) =
        check_and_reset_daily_budget(conn, target_id, now_ms)?;

    let is_paused: i64 = conn
        .query_row(
            "SELECT paused FROM sync_state WHERE target_id = ?1",
            params![target_id],
            |r| r.get(0),
        )
        .unwrap_or(0);

    if is_paused == 1 {
        return Ok(0);
    }

    if !is_replica_schema_validated(target_id) {
        if let Err(e) = transport.validate_schema_shape(conn) {
            invalidate_replica_schema_cache(target_id);
            let _ = conn.execute(
                "UPDATE sync_state SET last_error = ?1 WHERE target_id = ?2",
                params![e, target_id],
            );
            return Err(e);
        }
        mark_replica_schema_validated(target_id);
    }

    if daily_count >= daily_budget {
        raise_budget_exceeded_alert(conn, target_id)?;
        return Ok(0);
    }

    // Item 9: Configurable write multiplier in sync_state (default 4)
    let write_multiplier: i64 = conn
        .query_row(
            "SELECT COALESCE(write_multiplier, 4) FROM sync_state WHERE target_id = ?1",
            params![target_id],
            |r| r.get(0),
        )
        .unwrap_or(4)
        .max(1);

    let remaining_budget = (daily_budget - daily_count).max(0) as usize;
    let max_outbox_rows = remaining_budget / (write_multiplier as usize);
    let effective_limit = std::cmp::min(limit, max_outbox_rows);
    if effective_limit == 0 {
        if remaining_budget < (write_multiplier as usize) {
            raise_budget_exceeded_alert(conn, target_id)?;
        }
        return Ok(0);
    }

    // 2. Fetch mirror size and compute capacity status
    let mirror_size_limit_bytes: i64 = conn
        .query_row(
            "SELECT mirror_size_limit_bytes FROM sync_state WHERE target_id = ?1",
            params![target_id],
            |r| r.get(0),
        )
        .unwrap_or(DEFAULT_MIRROR_SIZE_LIMIT_BYTES);

    let mirror_size_bytes = match transport.fetch_mirror_size_bytes() {
        Ok(sz) => {
            let _ = conn.execute(
                "UPDATE sync_state SET mirror_size_bytes = ?1 WHERE target_id = ?2",
                params![sz, target_id],
            );
            sz
        }
        Err(_) => conn
            .query_row(
                "SELECT mirror_size_bytes FROM sync_state WHERE target_id = ?1",
                params![target_id],
                |r| r.get(0),
            )
            .unwrap_or(0),
    };

    let mirror_status = compute_mirror_status(mirror_size_bytes, mirror_size_limit_bytes);

    let device_id: String = conn
        .query_row(
            "SELECT device_id FROM sync_state WHERE target_id = ?1",
            params![target_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;

    let mut stmt = conn
        .prepare(
            "SELECT seq, table_name, row_key, op, row, hlc \
             FROM sync_outbox \
             WHERE target_id = ?1 AND pushed = 0 \
             ORDER BY seq ASC \
             LIMIT ?2",
        )
        .map_err(|e| e.to_string())?;

    let outbox_rows: Vec<(i64, String, String, String, String, String)> = stmt
        .query_map(params![target_id, effective_limit as i64], |r| {
            Ok((
                r.get(0)?,
                r.get(1)?,
                r.get(2)?,
                r.get(3)?,
                r.get(4)?,
                r.get(5)?,
            ))
        })
        .map_err(|e| e.to_string())?
        .flatten()
        .collect();

    if outbox_rows.is_empty() {
        let _ = conn.execute(
            "UPDATE sync_state SET sync_phase_message = NULL WHERE target_id = ?1",
            params![target_id],
        );
        return Ok(0);
    }

    let mut statements: Vec<(String, Vec<rusqlite::types::Value>)> = Vec::new();
    let mut pushed_seqs: Vec<i64> = Vec::new();
    let mut pushed_rows_count = 0;

    for (seq, table_name, row_key, op, row_json, hlc) in &outbox_rows {
        // At >= 90% capacity, stop pushing files over 1 MB (queued with pushed = 0 per Item 6)
        if mirror_status == MirrorStatus::Critical && table_name == "file_bodies" {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(row_json) {
                let body_len = val
                    .get("body")
                    .and_then(|b| b.as_str())
                    .map(|s| s.len())
                    .unwrap_or(0);
                if body_len > LARGE_FILE_LIMIT_BYTES {
                    continue;
                }
            }
        }

        if op == "delete" {
            let sql = format!(
                "INSERT INTO \"{table_name}\" (_sid, _hlc, _device, _deleted) \
                 VALUES (?1, ?2, ?3, 1) \
                 ON CONFLICT(_sid) DO UPDATE SET \
                   _hlc = excluded._hlc, \
                   _device = excluded._device, \
                   _deleted = 1;"
            );
            let params = vec![
                rusqlite::types::Value::Text(row_key.clone()),
                rusqlite::types::Value::Text(hlc.clone()),
                rusqlite::types::Value::Text(device_id.clone()),
            ];
            statements.push((sql, params));
        } else {
            let map: serde_json::Map<String, serde_json::Value> =
                serde_json::from_str(row_json).unwrap_or_default();

            let manifest = crate::sync_manifest::get_manifest_entry(table_name);
            let translated_fks = manifest.map(|m| m.translated_fk_columns).unwrap_or(&[]);

            let mut col_names = vec![
                "_sid".to_string(),
                "_hlc".to_string(),
                "_device".to_string(),
                "_deleted".to_string(),
            ];
            let mut params = vec![
                rusqlite::types::Value::Text(row_key.clone()),
                rusqlite::types::Value::Text(hlc.clone()),
                rusqlite::types::Value::Text(device_id.clone()),
                rusqlite::types::Value::Integer(0),
            ];

            // Add translated FK sibling columns
            for fk in translated_fks {
                let fk_sid_col = format!("{fk}_sid");
                let sid_val = if let Some(local_fk_val) = map.get(*fk).and_then(|v| v.as_i64()) {
                    let fk_table = if *fk == "organization_id" {
                        "organizations"
                    } else if *fk == "workspace_id" {
                        "workspaces"
                    } else if *fk == "job_id" {
                        "jobs"
                    } else {
                        ""
                    };
                    if !fk_table.is_empty() {
                        conn.query_row(
                            "SELECT sync_id FROM sync_row_ids WHERE table_name = ?1 AND local_pk = ?2",
                            params![fk_table, local_fk_val],
                            |r| r.get(0),
                        )
                        .ok()
                    } else {
                        None
                    }
                } else {
                    None
                };

                col_names.push(fk_sid_col);
                params.push(
                    sid_val
                        .map(rusqlite::types::Value::Text)
                        .unwrap_or(rusqlite::types::Value::Null),
                );
            }

            // Add regular data columns
            for (k, v) in map {
                col_names.push(format!("\"{k}\""));
                let val = match v {
                    serde_json::Value::Null => rusqlite::types::Value::Null,
                    serde_json::Value::Bool(b) => {
                        rusqlite::types::Value::Integer(if b { 1 } else { 0 })
                    }
                    serde_json::Value::Number(n) => {
                        if let Some(i) = n.as_i64() {
                            rusqlite::types::Value::Integer(i)
                        } else if let Some(f) = n.as_f64() {
                            rusqlite::types::Value::Real(f)
                        } else {
                            rusqlite::types::Value::Null
                        }
                    }
                    serde_json::Value::String(s) => rusqlite::types::Value::Text(s),
                    serde_json::Value::Array(_) | serde_json::Value::Object(_) => {
                        rusqlite::types::Value::Text(v.to_string())
                    }
                };
                params.push(val);
            }

            let placeholders: Vec<String> =
                (1..=col_names.len()).map(|i| format!("?{i}")).collect();
            let updates: Vec<String> = col_names
                .iter()
                .filter(|c| c.as_str() != "_sid")
                .map(|c| format!("{c} = excluded.{c}"))
                .collect();

            let sql = format!(
                "INSERT INTO \"{table_name}\" ({}) VALUES ({}) \
                 ON CONFLICT(_sid) DO UPDATE SET {};",
                col_names.join(", "),
                placeholders.join(", "),
                updates.join(", ")
            );
            statements.push((sql, params));
        }

        // Change feed entry
        let change_sql = "INSERT INTO sync_changes (table_name, row_key, hlc, device_id, op, created_at) \
                          VALUES (?1, ?2, ?3, ?4, ?5, CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER));".to_string();
        let change_params = vec![
            rusqlite::types::Value::Text(table_name.clone()),
            rusqlite::types::Value::Text(row_key.clone()),
            rusqlite::types::Value::Text(hlc.clone()),
            rusqlite::types::Value::Text(device_id.clone()),
            rusqlite::types::Value::Text(op.clone()),
        ];
        statements.push((change_sql, change_params));
        pushed_seqs.push(*seq);
        pushed_rows_count += 1;
    }

    if !statements.is_empty() {
        if let Err(e) = transport.push_changes(&statements) {
            invalidate_replica_schema_cache(target_id);
            let _ = conn.execute(
                "UPDATE sync_state SET last_error = ?1 WHERE target_id = ?2",
                params![e, target_id],
            );
            return Err(e);
        }
    }

    // Mark ONLY pushed rows as pushed = 1 (skipped files stay queued with pushed = 0 per Item 6)
    for seq in &pushed_seqs {
        conn.execute(
            "UPDATE sync_outbox SET pushed = 1 WHERE target_id = ?1 AND seq = ?2",
            params![target_id, seq],
        )
        .map_err(|e| e.to_string())?;
    }

    // Prune outbox rows that have been pushed and are older than 48 hours.
    // Without pruning, the outbox grows forever — every row ever pushed accumulates.
    // 48h gives enough time for conflict resolution and debugging.
    let cutoff_ms = current_wall_time_ms() - 48 * 3600 * 1000;
    let _ = conn.execute(
        "DELETE FROM sync_outbox WHERE target_id = ?1 AND pushed = 1 AND created_at < ?2",
        params![target_id, cutoff_ms],
    );

    let remaining_unpushed: i64 = conn
        .query_row(
            "SELECT count(*) FROM sync_outbox WHERE target_id = ?1 AND pushed = 0",
            params![target_id],
            |r| r.get(0),
        )
        .unwrap_or(0);
    if remaining_unpushed == 0 {
        let _ = conn.execute(
            "UPDATE sync_state SET sync_phase_message = NULL WHERE target_id = ?1",
            params![target_id],
        );
    }

    // Item 9: Count real rows written per push (mirror upserts + sync_changes appends: multiplier = 2)
    let real_rows_written = statements.len() as i64;

    conn.execute(
        "UPDATE sync_state SET \
           daily_write_count = daily_write_count + ?1, \
           last_push_at = ?2, \
           last_sync_at = ?2, \
           last_error = NULL \
         WHERE target_id = ?3",
        params![real_rows_written, now_ms, target_id],
    )
    .map_err(|e| e.to_string())?;

    daily_count += real_rows_written;
    if daily_count >= daily_budget {
        raise_budget_exceeded_alert(conn, target_id)?;
    }

    Ok(pushed_rows_count)
}

/// Returns topological apply priority (parents before children).
fn table_apply_rank(table_name: &str) -> usize {
    match table_name {
        "organizations" => 0,
        "workspaces" => 1,
        "worktrees" => 2,
        "jobs" => 2,
        "agents" => 2,
        "devices" => 2,
        _ => 10,
    }
}

/// Pulls remote change feed from the Turso mirror replica and applies changes locally.
/// Returns the number of remote changes applied.
pub fn sync_pull(
    conn: &Connection,
    target_id: &str,
    transport: &dyn SyncTransport,
    limit: usize,
) -> Result<usize, String> {
    // Item 2: check epoch on replica before pull
    let _ = check_epoch_and_resync_if_needed(conn, target_id, transport);

    if !is_replica_schema_validated(target_id) {
        if let Err(e) = transport.validate_schema_shape(conn) {
            invalidate_replica_schema_cache(target_id);
            let _ = conn.execute(
                "UPDATE sync_state SET last_error = ?1 WHERE target_id = ?2",
                params![e, target_id],
            );
            return Err(e);
        }
        mark_replica_schema_validated(target_id);
    }

    let remote_version = match transport.fetch_schema_version() {
        Ok(v) => v,
        Err(e) => {
            invalidate_replica_schema_cache(target_id);
            let _ = conn.execute(
                "UPDATE sync_state SET last_error = ?1 WHERE target_id = ?2",
                params![e, target_id],
            );
            return Err(e);
        }
    };
    if remote_version > CURRENT_SCHEMA_VERSION {
        return Err(format!(
            "Remote replica schema version {remote_version} is newer than local version {CURRENT_SCHEMA_VERSION}. Please update SuperConsole."
        ));
    }

    let (my_device_id, last_pulled_seq): (String, i64) = conn
        .query_row(
            "SELECT device_id, last_pulled_seq FROM sync_state WHERE target_id = ?1",
            params![target_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .map_err(|e| e.to_string())?;

    let mut changes = match transport.fetch_changes(last_pulled_seq, limit) {
        Ok(c) => c,
        Err(e) => {
            invalidate_replica_schema_cache(target_id);
            let _ = conn.execute(
                "UPDATE sync_state SET last_error = ?1 WHERE target_id = ?2",
                params![e, target_id],
            );
            return Err(e);
        }
    };
    if changes.is_empty() {
        let now_ms = current_wall_time_ms();
        let _ = conn.execute(
            "UPDATE sync_state SET last_sync_at = ?1, last_error = NULL WHERE target_id = ?2",
            params![now_ms, target_id],
        );
        return Ok(0);
    }

    // Sort topologically (parents before children)
    changes.sort_by_key(|c| (table_apply_rank(&c.table_name), c.seq));

    // Item 4 & 7: Check if remote batch would delete >20 files
    let mut remote_file_deletes = 0;
    let mut blocked_delete_keys = Vec::new();
    let mut first_blocked_seq: Option<i64> = None;
    let mut last_blocked_seq = last_pulled_seq;

    for change in &changes {
        if change.device_id == my_device_id {
            continue;
        }
        if change.table_name == "file_bodies" {
            if let Ok(Some(row)) = transport.fetch_mirror_row(&change.table_name, &change.row_key) {
                if row.deleted {
                    remote_file_deletes += 1;
                    blocked_delete_keys.push(change.row_key.clone());
                    if first_blocked_seq.is_none() {
                        first_blocked_seq = Some(change.seq);
                    }
                    if change.seq > last_blocked_seq {
                        last_blocked_seq = change.seq;
                    }
                }
            }
        }
    }

    let is_pull_blocked = remote_file_deletes > 20;
    if is_pull_blocked {
        let ws_id: i64 = conn
            .query_row("SELECT id FROM workspaces LIMIT 1", [], |r| r.get(0))
            .unwrap_or(1);
        let reason = format!(
            "Pull aborted: safety guard triggered. Remote batch would delete {} files (>20 limit).",
            remote_file_deletes
        );
        let payload = serde_json::json!({
            "kind": "pull",
            "target_id": target_id,
            "blocked_keys": blocked_delete_keys,
            "blocked_seq_min": first_blocked_seq.unwrap_or(last_pulled_seq + 1),
            "blocked_seq_max": last_blocked_seq,
        }).to_string();

        let pending_id_opt: Option<i64> = conn
            .query_row(
                "SELECT id FROM inbox WHERE approval_id LIKE ?1 AND status NOT IN ('approved', 'rejected') LIMIT 1",
                params![format!("deletion_safety:pull:{target_id}:%")],
                |r| r.get(0),
            )
            .ok();

        if let Some(pending_id) = pending_id_opt {
            let safe_reason = crate::db::Db::redact_sensitive_patterns(&reason);
            let safe_payload = crate::db::Db::redact_sensitive_patterns(&payload);
            let _ = conn.execute(
                "UPDATE inbox SET output = ?1, payload = ?2 WHERE id = ?3",
                params![safe_reason, safe_payload, pending_id],
            );
        } else {
            let approval_id = format!("deletion_safety:pull:{target_id}:{}", ulid::Ulid::new());
            let _ = crate::db::Db::insert_inbox_conn(
                conn,
                ws_id,
                None,
                "Deletion Safety Guard Triggered",
                &reason,
                "unread",
                Some("datetime('now')"),
                Some(&approval_id),
                Some(&payload),
                None,
                None,
                None,
                None,
            );
        }
    }

    let mut applied_count = 0;
    let mut new_last_seq = last_pulled_seq;

    {
        // Enforce LoopGuard: remote changes applied locally must NEVER fire outbox triggers!
        let _guard = LoopGuard::enter(conn)?;

        for change in changes {
            // If pull is blocked, skip the blocked file_bodies deletions
            if is_pull_blocked && change.table_name == "file_bodies" && blocked_delete_keys.contains(&change.row_key) {
                continue;
            }

            if change.device_id == my_device_id {
                if !is_pull_blocked || change.seq < first_blocked_seq.unwrap_or(i64::MAX) {
                    if change.seq > new_last_seq {
                        new_last_seq = change.seq;
                    }
                }
                continue;
            }

            let mirror_row = match transport.fetch_mirror_row(&change.table_name, &change.row_key) {
                Ok(r) => r,
                Err(e) => {
                    invalidate_replica_schema_cache(target_id);
                    let _ = conn.execute(
                        "UPDATE sync_state SET last_error = ?1 WHERE target_id = ?2",
                        params![e, target_id],
                    );
                    return Err(e);
                }
            };
            if let Some(row) = mirror_row {
                apply_remote_row(conn, &change.table_name, &row, &my_device_id)?;
                applied_count += 1;
            }

            // Pull cursor must NOT advance past the blocked batch
            if !is_pull_blocked || change.seq < first_blocked_seq.unwrap_or(i64::MAX) {
                if change.seq > new_last_seq {
                    new_last_seq = change.seq;
                }
            }
        }
    }

    let now_ms = current_wall_time_ms();
    conn.execute(
        "UPDATE sync_state SET last_pulled_seq = ?1, last_sync_at = ?2, last_error = NULL WHERE target_id = ?3",
        params![new_last_seq, now_ms, target_id],
    )
    .map_err(|e| e.to_string())?;

    Ok(applied_count)
}

fn apply_remote_row(
    conn: &Connection,
    table_name: &str,
    row: &MirrorRow,
    my_device_id: &str,
) -> Result<(), String> {
    let _guard = LoopGuard::enter(conn)?;
    let manifest = crate::sync_manifest::get_manifest_entry(table_name)
        .ok_or_else(|| format!("Unknown table {table_name}"))?;

    let is_auto_id = is_autoincrement_id_table(conn, table_name);

    if row.deleted {
        if is_auto_id {
            if let Ok(local_pk) = conn.query_row(
                "SELECT local_pk FROM sync_row_ids WHERE table_name = ?1 AND sync_id = ?2",
                params![table_name, row.sid],
                |r| r.get::<_, i64>(0),
            ) {
                if table_name == "env_vars" {
                    if let Ok((scope, scope_id, key)) = conn.query_row(
                        "SELECT scope, scope_id, key FROM env_vars WHERE id = ?1",
                        params![local_pk],
                        |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?)),
                    ) {
                        if scope == "project" {
                            if let Ok(ws_path) = conn.query_row(
                                "SELECT path FROM workspaces WHERE project_id = ?1 LIMIT 1",
                                params![scope_id],
                                |r| r.get::<_, String>(0),
                            ) {
                                let _ = crate::files::delete_env_entry(&ws_path, &key);
                            }
                        }
                    }
                }
                let _ = conn.execute(
                    &format!("DELETE FROM \"{table_name}\" WHERE id = ?1"),
                    params![local_pk],
                );
            }
        } else {
            let key_cols = manifest.key_columns;
            if key_cols.len() == 1 {
                let _ = conn.execute(
                    &format!("DELETE FROM \"{table_name}\" WHERE {} = ?1", key_cols[0]),
                    params![row.sid],
                );
            } else {
                let parts: Vec<String> = if table_name == "file_bodies" {
                    let p: Vec<&str> = row.sid.split(':').collect();
                    if p.len() >= 4 {
                        let scope = p[0].to_string();
                        let scope_id = p[1].to_string();
                        let chunk = p[p.len() - 1].to_string();
                        let rel_path = p[2..p.len() - 1].join(":");
                        vec![scope, scope_id, rel_path, chunk]
                    } else {
                        p.into_iter().map(|s| s.to_string()).collect()
                    }
                } else if key_cols.len() == 2 {
                    if let Some((first, second)) = row.sid.split_once(':') {
                        vec![first.to_string(), second.to_string()]
                    } else {
                        vec![row.sid.clone()]
                    }
                } else {
                    row.sid.split(':').map(|s| s.to_string()).collect()
                };

                if parts.len() == key_cols.len() {
                    let where_clause = key_cols
                        .iter()
                        .enumerate()
                        .map(|(i, c)| format!("{c} = ?{}", i + 1))
                        .collect::<Vec<_>>()
                        .join(" AND ");
                    let mut params: Vec<rusqlite::types::Value> = Vec::new();
                    for (i, c) in key_cols.iter().enumerate() {
                        if manifest.translated_fk_columns.contains(c) {
                            let fk_table = match *c {
                                "workspace_id" => "workspaces",
                                "organization_id" => "organizations",
                                "job_id" => "jobs",
                                _ => "",
                            };
                            if !fk_table.is_empty() {
                                if let Ok(local_pk) = conn.query_row(
                                    "SELECT local_pk FROM sync_row_ids WHERE table_name = ?1 AND sync_id = ?2",
                                    params![fk_table, parts[i]],
                                    |r| r.get::<_, i64>(0),
                                ) {
                                    params.push(rusqlite::types::Value::Integer(local_pk));
                                    continue;
                                }
                            }
                        }
                        params.push(rusqlite::types::Value::Text(parts[i].clone()));
                    }
                    let _ = conn.execute(
                        &format!("DELETE FROM \"{table_name}\" WHERE {where_clause}"),
                        rusqlite::params_from_iter(params.iter()),
                    );
                }

                if table_name == "file_bodies" && parts.len() == 4 {
                    let scope = &parts[0];
                    let scope_id = &parts[1];
                    let rel_path = &parts[2];
                    if scope == "project" {
                        let remaining: i64 = conn
                            .query_row(
                                "SELECT count(*) FROM file_bodies WHERE scope = ?1 AND scope_id = ?2 AND rel_path = ?3",
                                params![scope, scope_id, rel_path],
                                |r| r.get(0),
                            )
                            .unwrap_or(0);
                        if remaining == 0 {
                            if let Some(ws_path) = get_workspace_path_by_scope_id(conn, scope_id) {
                                move_file_to_sync_trash(Path::new(&ws_path), rel_path);
                            }
                        }
                    }
                }
            }
        }
        return Ok(());
    }

    let mut col_stmt = conn
        .prepare(&format!("PRAGMA table_info(\"{table_name}\")"))
        .map_err(|e| e.to_string())?;
    let local_cols: Vec<String> = col_stmt
        .query_map([], |r| r.get::<_, String>(1))
        .map_err(|e| e.to_string())?
        .flatten()
        .filter(|c| !is_local_only_column(table_name, c))
        .collect();

    let mut final_data = row.data.clone();
    if table_name == "workspaces" {
        final_data.remove("trusted");
        final_data.remove("trusted_hashes");
    }

    // Sibling FK translation: map <fk>_sid back to local integer FK
    for fk in manifest.translated_fk_columns {
        let sid_key = format!("{fk}_sid");
        if let Some(target_sid) = row.data.get(&sid_key).and_then(|v| v.as_str()) {
            let fk_table = if *fk == "organization_id" {
                "organizations"
            } else if *fk == "workspace_id" {
                "workspaces"
            } else if *fk == "job_id" {
                "jobs"
            } else {
                ""
            };
            if !fk_table.is_empty() {
                if let Ok(local_pk) = conn.query_row(
                    "SELECT local_pk FROM sync_row_ids WHERE table_name = ?1 AND sync_id = ?2",
                    params![fk_table, target_sid],
                    |r| r.get::<_, i64>(0),
                ) {
                    final_data.insert(fk.to_string(), serde_json::json!(local_pk));
                }
            }
        }
    }

    // Special cases from SYNC.md §6
    if table_name == "devices" {
        final_data.insert(
            "is_current_machine".to_string(),
            serde_json::json!(if row.sid == my_device_id { 1 } else { 0 }),
        );
    }
    let mut workspace_scripts_changed_pk: Option<i64> = None;
    if table_name == "workspaces" && is_auto_id {
        // path and root_kind are device-bound overlay: preserve local path & root_kind if already present
        let existing: Option<(i64, String, String, String, String, String)> = conn
            .query_row(
                "SELECT w.id, w.path, COALESCE(w.root_kind, 'linked'), COALESCE(w.script_setup, ''), COALESCE(w.script_run, ''), COALESCE(w.script_teardown, '')
                 FROM workspaces w JOIN sync_row_ids s ON w.id = s.local_pk
                 WHERE s.table_name = 'workspaces' AND s.sync_id = ?1",
                params![row.sid],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)),
            )
            .ok();

        if let Some((ws_id, existing_path, existing_root_kind, prev_setup, prev_run, prev_td)) = existing {
            final_data.insert("path".to_string(), serde_json::json!(existing_path));
            final_data.insert("root_kind".to_string(), serde_json::json!(existing_root_kind));
            let next_setup = final_data
                .get("script_setup")
                .and_then(|v| v.as_str())
                .unwrap_or(&prev_setup)
                .trim();
            let next_run = final_data
                .get("script_run")
                .and_then(|v| v.as_str())
                .unwrap_or(&prev_run)
                .trim();
            let next_td = final_data
                .get("script_teardown")
                .and_then(|v| v.as_str())
                .unwrap_or(&prev_td)
                .trim();
            if next_setup != prev_setup.trim()
                || next_run != prev_run.trim()
                || next_td != prev_td.trim()
            {
                workspace_scripts_changed_pk = Some(ws_id);
            }
        } else {
            // New workspace arriving by sync on this device!
            // Project arriving by sync with no linked folder gets <app_data>/projects/<sid>/ scaffolded.
            let managed_path = scaffold_managed_project(&row.sid, None)?;
            final_data.insert(
                "path".to_string(),
                serde_json::json!(managed_path.to_string_lossy().to_string()),
            );
            final_data.insert("root_kind".to_string(), serde_json::json!("managed"));
        }
    }

    let existing_local_pk: Option<i64> = if is_auto_id {
        conn.query_row(
            "SELECT local_pk FROM sync_row_ids WHERE table_name = ?1 AND sync_id = ?2",
            params![table_name, row.sid],
            |r| r.get(0),
        )
        .ok()
    } else {
        None
    };

    // P4-03: Never trust remote `jobs.device_id` claims. New remote jobs (or remote edits altering
    // command/schedule/exit_condition/run_config or trying to enable) arrive with `enabled = 0` and
    // create an `inbox` approval item.
    let mut force_remote_job_approval = false;
    if table_name == "jobs" {
        // Overwrite claimed payload device_id with mirror row's provenance (never let remote claim local device_id).
        let source_device = if row.device_id.is_empty() || row.device_id == my_device_id {
            "remote-untrusted".to_string()
        } else {
            row.device_id.clone()
        };
        final_data.insert("device_id".to_string(), serde_json::json!(source_device));

        let incoming_enabled = final_data
            .get("enabled")
            .and_then(|v| v.as_i64())
            .unwrap_or(0)
            != 0;
        let should_gate = if let Some(local_pk) = existing_local_pk {
            let local_job: Option<(String, String, String, String, String, bool)> = conn
                .query_row(
                    "SELECT COALESCE(command,''), COALESCE(schedule,''), COALESCE(exit_condition,''), COALESCE(run_config,''), COALESCE(run_mode,''), COALESCE(enabled,0) FROM jobs WHERE id = ?1",
                    params![local_pk],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get::<_, i64>(5)? != 0)),
                )
                .ok();
            match local_job {
                Some((cmd, sched, exit_c, run_cfg, run_m, loc_en)) => {
                    let next_cmd = final_data.get("command").and_then(|v| v.as_str()).unwrap_or(&cmd);
                    let next_sched = final_data.get("schedule").and_then(|v| v.as_str()).unwrap_or(&sched);
                    let next_exit = final_data.get("exit_condition").and_then(|v| v.as_str()).unwrap_or(&exit_c);
                    let next_cfg = final_data.get("run_config").and_then(|v| v.as_str()).unwrap_or(&run_cfg);
                    let next_mode = final_data.get("run_mode").and_then(|v| v.as_str()).unwrap_or(&run_m);
                    next_cmd != cmd
                        || next_sched != sched
                        || next_exit != exit_c
                        || next_cfg != run_cfg
                        || next_mode != run_m
                        || (!loc_en && incoming_enabled)
                }
                None => true,
            }
        } else {
            true
        };
        if should_gate {
            final_data.insert("enabled".to_string(), serde_json::json!(0));
            force_remote_job_approval = true;
        }
    }

    if table_name == "api_tokens" {
        // Mode K: token is zeroized in sync to userdb; do not overwrite an existing local token with empty string
        if existing_local_pk.is_some() {
            if let Some(t) = final_data.get("token").and_then(|v| v.as_str()) {
                if t.is_empty() {
                    final_data.remove("token");
                }
            }
        }
    }

    if table_name == "inbox" {
        for col in ["title", "output", "payload"] {
            if let Some(serde_json::Value::String(s)) = final_data.get(col).cloned() {
                final_data.insert(
                    col.to_string(),
                    serde_json::Value::String(crate::db::Db::redact_sensitive_patterns(&s)),
                );
            }
        }
    }

    if is_auto_id {
        if let Some(local_pk) = existing_local_pk {
            let mut set_clauses = Vec::new();
            let mut params_vec: Vec<rusqlite::types::Value> = Vec::new();

            for col in &local_cols {
                if col == "id" {
                    continue;
                }
                if let Some(val) = final_data.get(col) {
                    set_clauses.push(format!("\"{col}\" = ?{}", params_vec.len() + 1));
                    params_vec.push(json_to_rusqlite(val));
                }
            }

            if !set_clauses.is_empty() {
                params_vec.push(rusqlite::types::Value::Integer(local_pk));
                let sql = format!(
                    "UPDATE \"{table_name}\" SET {} WHERE id = ?{}",
                    set_clauses.join(", "),
                    params_vec.len()
                );
                conn.execute(&sql, rusqlite::params_from_iter(params_vec.iter()))
                    .map_err(|e| format!("Failed to update local {table_name}: {e}"))?;
            }
        } else {
            let mut cols = Vec::new();
            let mut placeholders = Vec::new();
            let mut params_vec: Vec<rusqlite::types::Value> = Vec::new();

            for col in &local_cols {
                if col == "id" {
                    continue;
                }
                if let Some(val) = final_data.get(col) {
                    cols.push(format!("\"{col}\""));
                    placeholders.push(format!("?{}", params_vec.len() + 1));
                    params_vec.push(json_to_rusqlite(val));
                }
            }

            // Use INSERT OR IGNORE to safely handle the case where sync_row_ids
            // was wiped by a reset but the local row already exists (e.g. workspace
            // with a unique path). If ignored, the row already exists — find it.
            let sql = format!(
                "INSERT OR IGNORE INTO \"{table_name}\" ({}) VALUES ({})",
                cols.join(", "),
                placeholders.join(", ")
            );
            conn.execute(&sql, rusqlite::params_from_iter(params_vec.iter()))
                .map_err(|e| format!("Failed to insert local {table_name}: {e}"))?;

            let new_local_pk = if conn.changes() > 0 {
                conn.last_insert_rowid()
            } else {
                // Row already existed (INSERT OR IGNORE skipped) — find its id.
                // Try matching by the remote id if present in the data, else fall
                // back to first matching row.
                if let Some(remote_id) = final_data.get("id").and_then(|v| v.as_i64()) {
                    conn.query_row(
                        &format!("SELECT id FROM \"{table_name}\" WHERE id = ?1"),
                        params![remote_id],
                        |r| r.get(0),
                    ).unwrap_or(0)
                } else {
                    0
                }
            };

            if new_local_pk > 0 {
                conn.execute(
                    "INSERT OR REPLACE INTO sync_row_ids (table_name, local_pk, sync_id, created_at) \
                     VALUES (?1, ?2, ?3, CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))",
                    params![table_name, new_local_pk, row.sid],
                )
                .map_err(|e| e.to_string())?;

                // If row already existed and we just registered it, run the update path too
                if conn.changes() == 0 || new_local_pk != conn.last_insert_rowid() {
                    let mut set_clauses = Vec::new();
                    let mut update_params: Vec<rusqlite::types::Value> = Vec::new();
                    for col in &local_cols {
                        if col == "id" { continue; }
                        if let Some(val) = final_data.get(col) {
                            set_clauses.push(format!("\"{col}\" = ?{}", update_params.len() + 1));
                            update_params.push(json_to_rusqlite(val));
                        }
                    }
                    if !set_clauses.is_empty() {
                        update_params.push(rusqlite::types::Value::Integer(new_local_pk));
                        let update_sql = format!(
                            "UPDATE \"{table_name}\" SET {} WHERE id = ?{}",
                            set_clauses.join(", "),
                            update_params.len()
                        );
                        let _ = conn.execute(&update_sql, rusqlite::params_from_iter(update_params.iter()));
                    }
                }
            }
        }
        if let Some(ws_id) = workspace_scripts_changed_pk {
            let _ = conn.execute(
                "UPDATE workspaces SET trusted = 0, trusted_hashes = '{}' WHERE id = ?1",
                params![ws_id],
            );
        }
        if force_remote_job_approval {
            let job_ws_id = final_data
                .get("workspace_id")
                .and_then(|v| v.as_i64())
                .or_else(|| {
                    conn.query_row("SELECT id FROM workspaces ORDER BY id LIMIT 1", [], |r| r.get(0))
                        .ok()
                })
                .unwrap_or(1);
            let job_name = final_data
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("Remote Job");
            let job_cmd = final_data
                .get("command")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let job_sched = final_data
                .get("schedule")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let origin = if row.device_id.is_empty() {
                "remote"
            } else {
                &row.device_id
            };
            let title = format!("[remote job approval] {}", job_name);
            let output = format!(
                "A scheduled job synced from device `{}` has been disabled (`enabled = 0`) pending review.\n\n**Schedule:** `{}`\n**Command / Prompt:**\n```\n{}\n```",
                origin, job_sched, job_cmd
            );
            let approval_id = format!("remote_job:{}:{}", row.sid, ulid::Ulid::new());
            let _ = crate::db::Db::insert_inbox_conn(
                conn,
                job_ws_id,
                Some(existing_local_pk.unwrap_or_else(|| conn.last_insert_rowid())),
                &title,
                &output,
                "pending",
                None,
                Some(&approval_id),
                None,
                final_data.get("project_id").and_then(|v| v.as_str()),
                Some(origin),
                None,
                None,
            );
        }
        if table_name == "env_vars" {
            let scope = final_data.get("scope").and_then(|v| v.as_str());
            let scope_id = final_data.get("scope_id").and_then(|v| v.as_str());
            let key = final_data.get("key").and_then(|v| v.as_str());
            let value = final_data.get("value").and_then(|v| v.as_str());
            if let (Some("project"), Some(pid), Some(k), Some(v)) = (scope, scope_id, key, value) {
                if let Ok(ws_path) = conn.query_row(
                    "SELECT path FROM workspaces WHERE project_id = ?1 LIMIT 1",
                    params![pid],
                    |r| r.get::<_, String>(0),
                ) {
                    match crate::crypto::decrypt_env_var(v, "project", pid, k) {
                        Ok(plain_v) => {
                            if let Err(reason) = crate::files::validate_env_key(k)
                                .and_then(|_| crate::files::validate_env_value(&plain_v))
                            {
                                eprintln!(
                                    "[device_sync] Invalid remote project env '{}': {} — logging sync conflict",
                                    k, reason
                                );
                                let conflict_id = ulid::Ulid::new().to_string();
                                let now_ms = current_wall_time_ms();
                                let target_id: String = conn
                                    .query_row(
                                        "SELECT target_id FROM sync_state ORDER BY enabled DESC LIMIT 1",
                                        [],
                                        |r| r.get(0),
                                    )
                                    .unwrap_or_else(|_| "default".to_string());
                                let _ = conn.execute(
                                    "INSERT INTO sync_conflicts (id, target_id, table_name, sync_id, rel_path, local_hlc, remote_hlc, local_row, remote_row, resolved, created_at)
                                     VALUES (?1, ?2, 'env_vars', ?3, ?4, ?5, ?6, ?7, ?8, 0, ?9)",
                                    params![
                                        conflict_id,
                                        target_id,
                                        row.sid,
                                        format!("env_var:{}:rejected({})", k, reason),
                                        row.hlc,
                                        row.hlc,
                                        "{}",
                                        serde_json::Value::Object(final_data.clone()).to_string(),
                                        now_ms,
                                    ],
                                );
                            } else {
                                let _ = crate::files::set_env_entry(&ws_path, k, &plain_v);
                            }
                        }
                        Err(e) => {
                            eprintln!("[device_sync] Failed to decrypt remote project env '{}': {} — skipping .env write", k, e);
                        }
                    }
                }
            }
        }
    } else {
        if table_name == "file_bodies" {
            // Check for concurrent unpushed local edit (LWW conflict)
            let unpushed_edit: Option<(i64, String, String)> = conn
                .query_row(
                    "SELECT seq, hlc, row FROM sync_outbox WHERE table_name = 'file_bodies' AND row_key = ?1 AND pushed = 0",
                    params![row.sid],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                )
                .ok();

            if let Some((outbox_seq, local_hlc, local_row_json)) = unpushed_edit {
                let remote_cmp = parse_hlc(&row.hlc).unwrap_or((0, 0, String::new()));
                let local_cmp = parse_hlc(&local_hlc).unwrap_or((0, 0, String::new()));

                if (remote_cmp.0, remote_cmp.1) >= (local_cmp.0, local_cmp.1) {
                    // Remote wins! Local edit is loser
                    let conflict_id = ulid::Ulid::new().to_string();
                    let now_ms = current_wall_time_ms();
                    let target_id: String = conn
                        .query_row(
                            "SELECT target_id FROM sync_state ORDER BY enabled DESC LIMIT 1",
                            [],
                            |r| r.get(0),
                        )
                        .unwrap_or_else(|_| "default".to_string());

                    let _ = conn.execute(
                        "INSERT INTO sync_conflicts (id, target_id, table_name, row_key, winning_hlc, losing_hlc, losing_row, resolved, created_at) \
                         VALUES (?1, ?2, 'file_bodies', ?3, ?4, ?5, ?6, 0, ?7)",
                        params![
                            conflict_id,
                            target_id,
                            row.sid,
                            row.hlc,
                            local_hlc,
                            local_row_json,
                            now_ms,
                        ],
                    );
                    let _ = conn.execute("UPDATE sync_outbox SET pushed = 1 WHERE seq = ?1", params![outbox_seq]);
                } else {
                    // Local wins! Remote edit is loser
                    let conflict_id = ulid::Ulid::new().to_string();
                    let now_ms = current_wall_time_ms();
                    let target_id: String = conn
                        .query_row(
                            "SELECT target_id FROM sync_state ORDER BY enabled DESC LIMIT 1",
                            [],
                            |r| r.get(0),
                        )
                        .unwrap_or_else(|_| "default".to_string());

                    let remote_json = serde_json::to_string(&row.data).unwrap_or_default();
                    let _ = conn.execute(
                        "INSERT INTO sync_conflicts (id, target_id, table_name, row_key, winning_hlc, losing_hlc, losing_row, resolved, created_at) \
                         VALUES (?1, ?2, 'file_bodies', ?3, ?4, ?5, ?6, 0, ?7)",
                        params![
                            conflict_id,
                            target_id,
                            row.sid,
                            local_hlc,
                            row.hlc,
                            remote_json,
                            now_ms,
                        ],
                    );
                    return Ok(());
                }
            }
        }

        // Defensive: Ensure file_name is populated for sessions metadata tables
        if (table_name == "project_sessions" || table_name == "sessions" || table_name == "org_sessions")
            && final_data.get("file_name").and_then(|v| v.as_str()).unwrap_or("").is_empty()
        {
            if let Some(fp) = final_data.get("file_path").and_then(|v| v.as_str()) {
                let fname = std::path::Path::new(fp)
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or(fp);
                final_data.insert("file_name".to_string(), serde_json::json!(fname));
            } else if let Some((_, fname)) = row.sid.split_once(':') {
                final_data.insert("file_name".to_string(), serde_json::json!(fname));
            }
        }

        let mut cols = Vec::new();
        let mut placeholders = Vec::new();
        let mut updates = Vec::new();
        let mut params_vec: Vec<rusqlite::types::Value> = Vec::new();

        for col in &local_cols {
            if let Some(val) = final_data.get(col) {
                cols.push(format!("\"{col}\""));
                placeholders.push(format!("?{}", params_vec.len() + 1));
                if !manifest.key_columns.contains(&col.as_str()) && col != "id" && col != "created_at" {
                    updates.push(format!("\"{col}\" = excluded.\"{col}\""));
                }
                params_vec.push(json_to_rusqlite(val));
            }
        }

        if !cols.is_empty() {
            let conflict_target = manifest
                .key_columns
                .iter()
                .map(|c| format!("\"{c}\""))
                .collect::<Vec<_>>()
                .join(", ");
            let sql = if updates.is_empty() {
                format!(
                    "INSERT OR IGNORE INTO \"{table_name}\" ({}) VALUES ({})",
                    cols.join(", "),
                    placeholders.join(", ")
                )
            } else {
                format!(
                    "INSERT INTO \"{table_name}\" ({}) VALUES ({}) \
                     ON CONFLICT({conflict_target}) DO UPDATE SET {}",
                    cols.join(", "),
                    placeholders.join(", "),
                    updates.join(", ")
                )
            };
            conn.execute(&sql, rusqlite::params_from_iter(params_vec.iter()))
                .map_err(|e| format!("Failed to upsert local {table_name}: {e}"))?;
        }

        if table_name == "file_bodies" {
            let _ = apply_file_body_to_disk(conn, &final_data);
        }
    }

    Ok(())
}

fn json_to_rusqlite(v: &serde_json::Value) -> rusqlite::types::Value {
    match v {
        serde_json::Value::Null => rusqlite::types::Value::Null,
        serde_json::Value::Bool(b) => rusqlite::types::Value::Integer(if *b { 1 } else { 0 }),
        serde_json::Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                rusqlite::types::Value::Integer(i)
            } else if let Some(f) = n.as_f64() {
                rusqlite::types::Value::Real(f)
            } else {
                rusqlite::types::Value::Null
            }
        }
        serde_json::Value::String(s) => rusqlite::types::Value::Text(s.clone()),
        serde_json::Value::Array(_) | serde_json::Value::Object(_) => {
            rusqlite::types::Value::Text(v.to_string())
        }
    }
}

/// Parses an HLC string into `(wall_ms, counter, device_id)`.
pub fn parse_hlc(hlc_str: &str) -> Option<(i64, i64, String)> {
    let parts: Vec<&str> = hlc_str.splitn(3, ':').collect();
    if parts.len() >= 2 {
        let wall = parts[0].parse::<i64>().ok()?;
        let counter = parts[1].parse::<i64>().ok()?;
        let device = if parts.len() == 3 {
            parts[2].to_string()
        } else {
            String::new()
        };
        Some((wall, counter, device))
    } else {
        None
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LinkFolderResult {
    pub workspace_id: i64,
    pub old_path: String,
    pub new_path: String,
    pub files_merged: usize,
    pub conflicts_recorded: usize,
}

/// Switches a workspace from its current root (managed or linked) to a linked folder.
/// Merges `.superconsole/` files: newer `updated_at` wins, loser saved to `sync_conflicts`.
pub fn link_workspace_folder(
    conn: &Connection,
    workspace_id: i64,
    new_folder_path: &Path,
) -> Result<LinkFolderResult, String> {
    if !new_folder_path.is_dir() {
        return Err(format!("Destination path {:?} is not a directory", new_folder_path));
    }

    let (old_path_str, _old_root_kind): (String, String) = conn
        .query_row(
            "SELECT path, COALESCE(root_kind, 'linked') FROM workspaces WHERE id = ?1",
            params![workspace_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .map_err(|e| format!("Workspace not found: {e}"))?;

    let project_sid: String = conn
        .query_row(
            "SELECT sync_id FROM sync_row_ids WHERE table_name = 'workspaces' AND local_pk = ?1",
            params![workspace_id],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| workspace_id.to_string());

    let old_path = PathBuf::from(&old_path_str);
    let new_canonical = new_folder_path
        .canonicalize()
        .unwrap_or_else(|_| new_folder_path.to_path_buf());

    if old_path == new_canonical {
        return Ok(LinkFolderResult {
            workspace_id,
            old_path: old_path_str,
            new_path: new_canonical.to_string_lossy().to_string(),
            files_merged: 0,
            conflicts_recorded: 0,
        });
    }

    let old_superconsole = old_path.join(".superconsole");
    let new_superconsole = new_canonical.join(".superconsole");
    let mut files_merged = 0;
    let mut conflicts_recorded = 0;

    if old_superconsole.is_dir() {
        std::fs::create_dir_all(&new_superconsole)
            .map_err(|e| format!("Failed to create destination .superconsole: {e}"))?;

        let mut old_files = Vec::new();
        collect_files_recursive(&old_superconsole, &old_superconsole, &mut old_files)
            .map_err(|e| format!("Failed to collect old files: {e}"))?;

        for (old_abs, rel_path) in old_files {
            let new_abs = crate::files::safe_join(&new_superconsole, &rel_path)?;
            let old_bytes = std::fs::read(&old_abs)
                .map_err(|e| format!("Failed to read {:?}: {e}", old_abs))?;
            let old_mtime = std::fs::metadata(&old_abs)
                .and_then(|m| m.modified())
                .map(|t| t.duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as i64)
                .unwrap_or(0);

            let (kind, _) = crate::db::schema::localdb::classify_file_body(&rel_path);

            if !new_abs.exists() {
                write_file_body_atomically(&new_abs, &old_bytes, 0o644, &kind, &rel_path)?;
                files_merged += 1;
            } else {
                let new_bytes = std::fs::read(&new_abs)
                    .map_err(|e| format!("Failed to read {:?}: {e}", new_abs))?;
                let new_mtime = std::fs::metadata(&new_abs)
                    .and_then(|m| m.modified())
                    .map(|t| t.duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as i64)
                    .unwrap_or(0);

                if old_bytes != new_bytes {
                    let target_id: String = conn
                        .query_row(
                            "SELECT target_id FROM sync_state ORDER BY enabled DESC LIMIT 1",
                            [],
                            |r| r.get(0),
                        )
                        .unwrap_or_else(|_| "default".to_string());

                    if new_mtime >= old_mtime {
                        // Linked folder file is newer: it wins, old file is loser
                        let loser_content = match std::str::from_utf8(&old_bytes) {
                            Ok(s) => s.to_string(),
                            Err(_) => base64::engine::general_purpose::STANDARD.encode(&old_bytes),
                        };
                        let conflict_id = ulid::Ulid::new().to_string();
                        let now_ms = SystemTime::now()
                            .duration_since(UNIX_EPOCH)
                            .unwrap_or_default()
                            .as_millis() as i64;

                        conn.execute(
                            "INSERT INTO sync_conflicts (id, target_id, table_name, row_key, winning_hlc, losing_hlc, losing_row, resolved, created_at) \
                             VALUES (?1, ?2, 'file_bodies', ?3, ?4, ?5, ?6, 0, ?7)",
                            params![
                                conflict_id,
                                target_id,
                                format!("project:{}:{}", project_sid, rel_path),
                                format!("{}:linked", new_mtime),
                                format!("{}:managed", old_mtime),
                                loser_content,
                                now_ms,
                            ],
                        )
                        .map_err(|e| format!("Failed to insert sync conflict: {e}"))?;

                        conflicts_recorded += 1;
                        files_merged += 1;
                    } else {
                        // Managed root file is newer: it wins, new file is loser
                        let loser_content = match std::str::from_utf8(&new_bytes) {
                            Ok(s) => s.to_string(),
                            Err(_) => base64::engine::general_purpose::STANDARD.encode(&new_bytes),
                        };
                        let conflict_id = ulid::Ulid::new().to_string();
                        let now_ms = SystemTime::now()
                            .duration_since(UNIX_EPOCH)
                            .unwrap_or_default()
                            .as_millis() as i64;

                        conn.execute(
                            "INSERT INTO sync_conflicts (id, target_id, table_name, row_key, winning_hlc, losing_hlc, losing_row, resolved, created_at) \
                             VALUES (?1, ?2, 'file_bodies', ?3, ?4, ?5, ?6, 0, ?7)",
                            params![
                                conflict_id,
                                target_id,
                                format!("project:{}:{}", project_sid, rel_path),
                                format!("{}:managed", old_mtime),
                                format!("{}:linked", new_mtime),
                                loser_content,
                                now_ms,
                            ],
                        )
                        .map_err(|e| format!("Failed to insert sync conflict: {e}"))?;

                        // Write winning old bytes to destination
                        write_file_body_atomically(&new_abs, &old_bytes, 0o644, &kind, &rel_path)?;
                        conflicts_recorded += 1;
                        files_merged += 1;
                    }
                }
            }
        }
    }

    let new_path_str = new_canonical.to_string_lossy().to_string();
    conn.execute(
        "UPDATE workspaces SET path = ?1, root_kind = 'linked' WHERE id = ?2",
        params![new_path_str, workspace_id],
    )
    .map_err(|e| format!("Failed to update workspace path: {e}"))?;

    let _ = scan_workspace_file_bodies(conn, workspace_id, &new_canonical);

    Ok(LinkFolderResult {
        workspace_id,
        old_path: old_path_str,
        new_path: new_path_str,
        files_merged,
        conflicts_recorded,
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncConflict {
    pub id: String,
    pub target_id: String,
    pub table_name: String,
    pub row_key: String,
    pub winning_hlc: String,
    pub losing_hlc: String,
    pub losing_row: String,
    pub resolved: bool,
    pub created_at: i64,
}

/// Lists all unresolved sync conflicts.
pub fn list_sync_conflicts(conn: &Connection) -> Result<Vec<SyncConflict>, String> {
    let _ = provision_sync_bookkeeping(conn);
    let Ok(mut stmt) = conn
        .prepare(
            "SELECT id, target_id, table_name, row_key, winning_hlc, losing_hlc, losing_row, resolved, created_at \
             FROM sync_conflicts WHERE resolved = 0 ORDER BY created_at DESC",
        ) else {
            return Ok(Vec::new());
        };

    let rows = stmt
        .query_map([], |r| {
            Ok(SyncConflict {
                id: r.get(0)?,
                target_id: r.get(1)?,
                table_name: r.get(2)?,
                row_key: r.get(3)?,
                winning_hlc: r.get(4)?,
                losing_hlc: r.get(5)?,
                losing_row: r.get(6)?,
                resolved: r.get::<_, i64>(7)? != 0,
                created_at: r.get(8)?,
            })
        })
        .map_err(|e| e.to_string())?
        .flatten()
        .collect();

    Ok(rows)
}

/// Restores the losing content from a sync conflict and marks the conflict as resolved.
pub fn restore_sync_conflict(conn: &Connection, conflict_id: &str) -> Result<(), String> {
    let _ = provision_sync_bookkeeping(conn);
    let (table_name, row_key, losing_row): (String, String, String) = conn
        .query_row(
            "SELECT table_name, row_key, losing_row FROM sync_conflicts WHERE id = ?1",
            params![conflict_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(|e| format!("Conflict not found: {e}"))?;

    if table_name == "file_bodies" {
        // row_key: "project:<scope_id>:<rel_path>"
        let parts: Vec<&str> = row_key.splitn(3, ':').collect();
        if parts.len() == 3 {
            let scope_id = parts[1];
            let rel_path = parts[2];
            if let Some(ws_path) = get_workspace_path_by_scope_id(conn, scope_id) {
                let target_path = safe_superconsole_path(Path::new(&ws_path), rel_path, true)?;
                let (kind, _) = crate::db::schema::localdb::classify_file_body(rel_path);
                write_file_body_atomically(&target_path, losing_row.as_bytes(), 0o644, &kind, rel_path)?;

                if let Ok(ws_id) = scope_id.parse::<i64>() {
                    let _ = scan_workspace_file_bodies(conn, ws_id, Path::new(&ws_path));
                }
            }
        }
    }

    conn.execute(
        "UPDATE sync_conflicts SET resolved = 1 WHERE id = ?1",
        params![conflict_id],
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceSyncFullStatus {
    pub target_id: String,
    pub is_enabled: bool,
    pub is_paused: bool,
    pub is_configured: bool,
    pub device_id: String,
    pub last_sync_at: Option<i64>,
    pub last_push_at: Option<i64>,
    pub last_pulled_seq: i64,
    pub pending_outbox_count: i64,
    pub total_outbox_count: i64,
    pub daily_write_count: i64,
    pub daily_write_budget: i64,
    pub daily_write_reset_at: i64,
    pub mirror_size_bytes: i64,
    pub mirror_size_limit_bytes: i64,
    pub mirror_capacity_pct: f64,
    pub mirror_status: MirrorStatus,
    pub unresolved_conflicts_count: i64,
    pub error_message: Option<String>,
    pub sync_phase_message: Option<String>,
    pub write_multiplier: i64,
    pub estimated_daily_writes: i64,
}

/// Retrieves the comprehensive sync status for the given target, including quotas, pending counts, and mirror size.
pub fn get_device_sync_full_status(
    conn: &Connection,
    target_id_opt: Option<&str>,
    is_configured: bool,
) -> Result<DeviceSyncFullStatus, String> {
    let _ = provision_sync_bookkeeping(conn);
    let target_id = target_id_opt.unwrap_or("default");

    let row = conn
        .query_row(
            "SELECT target_id, device_id, enabled, paused, \
                    last_sync_at, last_push_at, last_pulled_seq, \
                    daily_write_count, daily_write_budget, daily_write_reset_at, \
                    mirror_size_bytes, mirror_size_limit_bytes, last_error \
             FROM sync_state WHERE target_id = ?1",
            params![target_id],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, i64>(2)?,
                    r.get::<_, i64>(3)?,
                    r.get::<_, i64>(4)?,
                    r.get::<_, i64>(5)?,
                    r.get::<_, i64>(6)?,
                    r.get::<_, i64>(7)?,
                    r.get::<_, i64>(8)?,
                    r.get::<_, i64>(9)?,
                    r.get::<_, i64>(10)?,
                    r.get::<_, i64>(11)?,
                    r.get::<_, Option<String>>(12)?,
                ))
            },
        )
        .optional()
        .unwrap_or(None);

    let (
        t_id,
        d_id,
        enabled,
        paused,
        last_sync,
        last_push,
        pulled_seq,
        count,
        budget,
        reset_at,
        mirror_size,
        mirror_limit,
        last_err,
    ) = match row {
        Some(t) => t,
        None => {
            let fallback_row = conn
                .query_row(
                    "SELECT target_id, device_id, enabled, paused, \
                            last_sync_at, last_push_at, last_pulled_seq, \
                            daily_write_count, daily_write_budget, daily_write_reset_at, \
                            mirror_size_bytes, mirror_size_limit_bytes, last_error \
                     FROM sync_state ORDER BY enabled DESC LIMIT 1",
                    [],
                    |r| {
                        Ok((
                            r.get::<_, String>(0)?,
                            r.get::<_, String>(1)?,
                            r.get::<_, i64>(2)?,
                            r.get::<_, i64>(3)?,
                            r.get::<_, i64>(4)?,
                            r.get::<_, i64>(5)?,
                            r.get::<_, i64>(6)?,
                            r.get::<_, i64>(7)?,
                            r.get::<_, i64>(8)?,
                            r.get::<_, i64>(9)?,
                            r.get::<_, i64>(10)?,
                            r.get::<_, i64>(11)?,
                            r.get::<_, Option<String>>(12)?,
                        ))
                    },
                )
                .optional()
                .unwrap_or(None);

            fallback_row.unwrap_or((
                target_id.to_string(),
                String::new(),
                0,
                0,
                0,
                0,
                0,
                0,
                200000,
                0,
                0,
                5368709120,
                None,
            ))
        }
    };

    let pending_outbox_count: i64 = conn
        .query_row(
            "SELECT count(*) FROM sync_outbox WHERE pushed = 0",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let total_outbox_count: i64 = conn
        .query_row("SELECT count(*) FROM sync_outbox", [], |r| r.get(0))
        .unwrap_or(0);

    let unresolved_conflicts_count: i64 = conn
        .query_row(
            "SELECT count(*) FROM sync_conflicts WHERE resolved = 0",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let mirror_capacity_pct = if mirror_limit > 0 {
        (mirror_size as f64 / mirror_limit as f64) * 100.0
    } else {
        0.0
    };

    let mirror_status = compute_mirror_status(mirror_size, mirror_limit);

    let (phase_msg, write_mult): (Option<String>, i64) = conn
        .query_row(
            "SELECT sync_phase_message, COALESCE(write_multiplier, 4) FROM sync_state WHERE target_id = ?1",
            params![t_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap_or((None, 4));
    let estimated_daily_writes = count * write_mult;

    Ok(DeviceSyncFullStatus {
        target_id: t_id,
        is_enabled: enabled == 1,
        is_paused: paused == 1,
        is_configured,
        device_id: d_id,
        last_sync_at: if last_sync > 0 { Some(last_sync) } else { None },
        last_push_at: if last_push > 0 { Some(last_push) } else { None },
        last_pulled_seq: pulled_seq,
        pending_outbox_count,
        total_outbox_count,
        daily_write_count: count,
        daily_write_budget: budget,
        daily_write_reset_at: reset_at,
        mirror_size_bytes: mirror_size,
        mirror_size_limit_bytes: mirror_limit,
        mirror_capacity_pct,
        mirror_status,
        unresolved_conflicts_count,
        error_message: last_err,
        sync_phase_message: phase_msg,
        write_multiplier: write_mult,
        estimated_daily_writes,
    })
}

/// Toggles whether sync is paused for a given target.
pub fn toggle_sync_pause(conn: &Connection, target_id: &str, paused: bool) -> Result<(), String> {
    let _ = provision_sync_bookkeeping(conn);
    let paused_val = if paused { 1 } else { 0 };
    conn.execute(
        "UPDATE sync_state SET paused = ?1 WHERE target_id = ?2",
        params![paused_val, target_id],
    )
    .map_err(|e| format!("Failed to update sync pause: {e}"))?;
    Ok(())
}

/// Updates the write multiplier for estimated daily writes (default 4).
pub fn set_sync_write_multiplier(conn: &Connection, target_id: &str, multiplier: i64) -> Result<(), String> {
    let _ = provision_sync_bookkeeping(conn);
    let m = multiplier.max(1);
    conn.execute(
        "UPDATE sync_state SET write_multiplier = ?1 WHERE target_id = ?2",
        params![m, target_id],
    )
    .map_err(|e| format!("Failed to update write multiplier: {e}"))?;
    Ok(())
}

/// Item 3: Runs one bounded push (max 5 s), then exits.
pub fn run_bounded_quit_push(app: &tauri::AppHandle, timeout: std::time::Duration) {
    let app_handle = app.clone();
    let target_id = "personal";
    let userdb_cfg = {
        let db = app_handle.state::<crate::db::Db>();
        crate::userdb::resolve_userdb_config(&db)
    };
    let Some(cfg) = userdb_cfg else { return; };
    if cfg.url.is_empty() || cfg.token.is_empty() { return; }

    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let db = app_handle.state::<crate::db::Db>();
        if let Ok(conn) = db.0.lock() {
            let transport = HranaTransport::new(cfg.url, cfg.token);
            let res = sync_push(&conn, target_id, &transport, 100);
            let _ = tx.send(res);
        };
    });

    let _ = rx.recv_timeout(timeout);
}

/// Triggers an immediate sync cycle: scans workspace file bodies, and if configured with credentials, pushes and pulls.
pub fn trigger_device_sync_now(
    conn: &Connection,
    target_id: &str,
    userdb_cfg: Option<crate::cloud::TursoConfig>,
) -> Result<DeviceSyncFullStatus, String> {
    let _ = provision_sync_bookkeeping(conn);
    // 1. Scan local workspaces
    let _ = scan_all_workspaces_file_bodies(conn);

    // 2. If configured with Turso credentials, push and pull
    let is_configured = if let Some(cfg) = &userdb_cfg {
        if !cfg.url.is_empty() && !cfg.token.is_empty() {
            // Only call sync_enable if the sync_state row is missing or disabled.
            // sync_enable calls backfill_outbox which must NOT run on every cycle —
            // doing so re-queues all already-pushed rows, bloating the outbox to 600+
            // entries and spamming Turso with duplicate writes.
            let is_already_enabled: bool = conn
                .query_row(
                    "SELECT count(*) FROM sync_state WHERE target_id = ?1 AND enabled = 1",
                    params![target_id],
                    |r| r.get::<_, i64>(0),
                )
                .unwrap_or(0) > 0;

            let stored_version: i64 = conn
                .query_row(
                    "SELECT schema_version FROM sync_state WHERE target_id = ?1",
                    params![target_id],
                    |r| r.get(0),
                )
                .unwrap_or(0);

            if !is_already_enabled {
                let device_id = conn
                    .query_row("SELECT device_id FROM sync_state WHERE target_id = ?1", params![target_id], |r| r.get::<_, String>(0))
                    .unwrap_or_else(|_| format!("device-{}", ulid::Ulid::new()));
                let _ = sync_enable(conn, target_id, &device_id);
            } else if stored_version < CURRENT_SCHEMA_VERSION {
                let _ = install_triggers(conn, target_id);
                let _ = backfill_outbox(conn, target_id);
            } else {
                let _ = install_triggers(conn, target_id);
            }

            let transport = HranaTransport::new(cfg.url.clone(), cfg.token.clone());
            let _ = sync_push(conn, target_id, &transport, 500);
            let _ = sync_pull(conn, target_id, &transport, 100);
            true
        } else {
            false
        }
    } else {
        false
    };

    let now_ms = current_wall_time_ms();
    let _ = conn.execute(
        "UPDATE sync_state SET last_sync_at = ?1 WHERE target_id = ?2",
        params![now_ms, target_id],
    );

    get_device_sync_full_status(conn, Some(target_id), is_configured)
}


#[cfg(test)]
#[path = "device_sync_tests.rs"]
mod tests;
