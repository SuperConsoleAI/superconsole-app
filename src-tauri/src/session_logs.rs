// Phase B — Session log files.
//
// Opt-in log file saved by the user from the Sessions UI.
// File location: <workspace>/.superconsole/sessions/YYYY-MM-DD-<slug>.md
//
// Format:
//   ---
//   date: 2026-06-22
//   agent: newsletter-agent
//   model: claude-sonnet-4-6
//   cost: $0.42
//   tokens: 45000
//   ---
//
//   [summary — max 120 lines, trimmed to that on save]
//
// SQLite: `project_sessions` table (metadata index, no file content stored in DB).
// 3-Tier: `project_sessions` (project), `org_sessions` (org), `sessions` (account).

use crate::db::{Db, SessionLogFile};
use std::path::Path;
use tauri::{AppHandle, Manager};
use ulid::Ulid;

const SESSIONS_DIR: &str = ".superconsole/sessions";

// ── helpers ───────────────────────────────────────────────────────────────────

fn sessions_dir(ws_path: &str) -> Result<std::path::PathBuf, String> {
    crate::files::safe_join(Path::new(ws_path), SESSIONS_DIR)
}

fn log_file_path(ws_path: &str, date: &str, slug: &str) -> Result<std::path::PathBuf, String> {
    crate::files::validate_slug(date)?;
    crate::files::validate_slug(slug)?;
    crate::files::safe_join(&sessions_dir(ws_path)?, &format!("{}-{}.md", date, slug))
}

/// Trim summary to at most 120 lines.
fn trim_summary(summary: &str) -> String {
    summary.lines().take(120).collect::<Vec<_>>().join("\n")
}

fn build_log_md(
    date: &str,
    agent_name: &str,
    model: &str,
    cost_usd: f64,
    tokens: i64,
    summary: &str,
) -> String {
    format!(
        "---\ndate: {}\nagent: {}\nmodel: {}\ncost: ${:.4}\ntokens: {}\n---\n\n{}\n",
        date,
        agent_name,
        model,
        cost_usd,
        tokens,
        trim_summary(summary),
    )
}

#[tauri::command]
pub async fn save_session_log(
    app: AppHandle,
    workspace_id: i64,
    session_id: String,
    agent_name: String,
    model: String,
    cost_usd: f64,
    tokens: i64,
    summary: String,
    slug: String,
) -> Result<SessionLogFile, String> {
    // Resolve workspace path
    let ws_path = {
        let db = app.state::<Db>();
        db.get_workspace(workspace_id)?.path
    };

    // Sanitise slug (alphanumeric + dashes)
    let slug_clean: String = slug
        .trim()
        .to_lowercase()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' {
                c
            } else {
                '-'
            }
        })
        .collect::<String>()
        .split('-')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("-");
    if slug_clean.is_empty() {
        return Err("Invalid slug".into());
    }

    let date = chrono::Utc::now().format("%Y-%m-%d").to_string();
    let id = Ulid::new().to_string();

    // Write the markdown file
    let dir = sessions_dir(&ws_path)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = log_file_path(&ws_path, &date, &slug_clean)?;
    let md = build_log_md(&date, &agent_name, &model, cost_usd, tokens, &summary);
    std::fs::write(&file, &md).map_err(|e| e.to_string())?;

    let rel_path = format!("{}/{}-{}.md", SESSIONS_DIR, date, slug_clean);

    let db = app.state::<Db>();
    // Index in SQLite (project_sessions & sessions)
    let log = db.insert_session_log(
        workspace_id,
        &id,
        &rel_path,
        None, // agent_id — not tracked at this level yet
        Some(&session_id),
        &date,
        &agent_name,
        &model,
        cost_usd,
        tokens,
        &trim_summary(&summary),
    )?;

    // Also record in session_history table so list_session_history reflects it immediately
    let _ = db.log_session_with_meta(
        workspace_id,
        &session_id,
        &agent_name,
        Some(&trim_summary(&summary)),
        Some(&model),
    );

    Ok(log)
}

#[tauri::command]
pub fn list_session_logs(app: AppHandle, workspace_id: i64) -> Result<Vec<SessionLogFile>, String> {
    Ok(app.state::<Db>().list_session_logs(workspace_id))
}

#[tauri::command]
pub fn delete_session_log(app: AppHandle, workspace_id: i64, id: String) -> Result<(), String> {
    let db = app.state::<Db>();

    // Find the file path so we can delete the file too
    let logs = db.list_session_logs(workspace_id);
    if let Some(log) = logs.iter().find(|l| l.id == id) {
        let ws_path = db.get_workspace(workspace_id)?.path;
        let file = crate::files::safe_join(Path::new(&ws_path), &log.file_path)?;
        if file.exists() {
            std::fs::remove_file(&file).map_err(|e| e.to_string())?;
        }
    }

    db.delete_session_log_file(&id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_build_log_md_and_on_demand_file_save() {
        let temp_dir = tempfile::tempdir().unwrap();
        let ws_path = temp_dir.path().to_str().unwrap();

        let date = "2026-10-17";
        let agent_name = "test-agent";
        let model = "claude-sonnet-4-6";
        let cost_usd = 0.0542;
        let tokens = 1250;
        let summary = "Successfully migrated session logs to on-demand only.";
        let slug = "sync-migration";

        let dir = sessions_dir(ws_path).unwrap();
        std::fs::create_dir_all(&dir).unwrap();
        let file = log_file_path(ws_path, date, slug).unwrap();
        let md = build_log_md(date, agent_name, model, cost_usd, tokens, summary);
        std::fs::write(&file, &md).unwrap();

        // 1. File exists on disk at .superconsole/sessions/<date>-<slug>.md
        assert!(file.exists(), "On-demand session log file must exist on disk");
        assert_eq!(
            file.file_name().unwrap().to_str().unwrap(),
            "2026-10-17-sync-migration.md"
        );

        // 2. Content matches expected frontmatter + summary
        let read_back = std::fs::read_to_string(&file).unwrap();
        assert!(read_back.starts_with("---\n"));
        assert!(read_back.contains("date: 2026-10-17\n"));
        assert!(read_back.contains("agent: test-agent\n"));
        assert!(read_back.contains("model: claude-sonnet-4-6\n"));
        assert!(read_back.contains("cost: $0.0542\n"));
        assert!(read_back.contains("tokens: 1250\n"));
        assert!(read_back.contains(summary));
    }

    #[test]
    fn test_trim_summary_caps_at_120_lines() {
        let lines: Vec<String> = (0..200).map(|i| format!("Line {}", i)).collect();
        let input = lines.join("\n");
        let trimmed = trim_summary(&input);
        assert_eq!(trimmed.lines().count(), 120);
    }
}

