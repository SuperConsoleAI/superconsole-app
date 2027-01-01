//! Tasks Module — Builder-Centric Task Backlog & Agent Delegation
//!
//! Provides lean and clean management of work items, issues, and feature cards,
//! with instant 1-click delegation to AI agents (Claude Code, Antigravity, Droid)
//! executing in either Direct Mode (main path) or Sandbox Mode (worktree).

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

use crate::db::{Db, Task};

#[allow(dead_code)]
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateTaskInput {
    pub workspace_id: i64,
    pub title: String,
    pub description: Option<String>,
    pub priority: Option<String>,
    pub target_mode: Option<String>,
    pub target_branch: Option<String>,
    pub assignee: Option<String>,
    pub labels: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskDelegationResult {
    pub task_id: i64,
    pub workspace_id: i64,
    pub title: String,
    pub prompt: String,
    pub target_mode: String,
    pub target_path: String,
    pub suggested_cli: String,
}

#[tauri::command]
pub fn list_tasks(db: State<Db>, workspace_id: i64) -> Result<Vec<Task>, String> {
    db.list_tasks(workspace_id)
}

#[tauri::command]
pub fn get_task(db: State<Db>, id: i64) -> Result<Task, String> {
    db.get_task(id)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub fn create_task(
    db: State<Db>,
    workspace_id: i64,
    title: String,
    description: Option<String>,
    priority: Option<String>,
    target_mode: Option<String>,
    target_branch: Option<String>,
    assignee: Option<String>,
    labels: Option<String>,
    worktree_id: Option<String>,
    run_mode: Option<String>,
    default_cli: Option<String>,
    default_provider: Option<String>,
    default_model: Option<String>,
    effort: Option<String>,
) -> Result<Task, String> {
    db.create_task(
        workspace_id,
        &title,
        &description.unwrap_or_default(),
        &priority.unwrap_or_else(|| "medium".into()),
        &target_mode.unwrap_or_else(|| "direct".into()),
        target_branch.as_deref(),
        &assignee.unwrap_or_default(),
        &labels.unwrap_or_else(|| "[]".into()),
        worktree_id.as_deref(),
        run_mode.as_deref(),
        default_cli.as_deref(),
        default_provider.as_deref(),
        default_model.as_deref(),
        effort.as_deref(),
    )
}

#[tauri::command]
pub fn update_task_status(db: State<Db>, id: i64, status: String) -> Result<(), String> {
    db.update_task_status(id, &status)
}

#[tauri::command]
pub fn update_task_session(db: State<Db>, id: i64, session_id: String) -> Result<(), String> {
    db.update_task_session(id, &session_id)
}

#[tauri::command]
pub fn delete_task(db: State<Db>, id: i64) -> Result<(), String> {
    db.delete_task(id)
}

fn resolve_delegate_worktree_path(ws_path: &str, worktree_id: Option<&str>, target_branch: Option<&str>) -> String {
    if let Some(wt_id) = worktree_id {
        if let Ok(valid_wt) = crate::worktree::resolve_contained_worktree(ws_path, wt_id) {
            return valid_wt.to_string_lossy().to_string();
        }
    }
    let sanitized_raw = target_branch
        .unwrap_or("agent-task")
        .replace(['/', '\\', ':'], "-");
    let sanitized = sanitized_raw.trim();
    let branch = if sanitized.is_empty() || sanitized.chars().all(|c| c == '.') {
        "agent-task"
    } else {
        sanitized
    };
    if let Ok(wt_root) = crate::files::safe_join(std::path::Path::new(ws_path), ".superconsole/worktrees") {
        if let Ok(worktree_dir) = crate::files::safe_join(&wt_root, branch) {
            let wt_root_canon = wt_root.canonicalize().unwrap_or(wt_root.clone());
            if worktree_dir.exists() && worktree_dir != wt_root_canon && worktree_dir.starts_with(&wt_root_canon) {
                return worktree_dir.to_string_lossy().to_string();
            }
        }
    }
    match crate::worktree::git_worktree_create(ws_path, branch, Some("main")) {
        Ok(item) => item.path,
        Err(_) => ws_path.to_string(),
    }
}

/// Prepares and generates the prompt & execution target for delegating a task to an agent
#[tauri::command]
pub fn delegate_task(
    app: AppHandle,
    id: i64,
    cli_override: Option<String>,
) -> Result<TaskDelegationResult, String> {
    let db = app.state::<Db>();
    let task = db.get_task(id)?;
    let ws = db.get_workspace(task.workspace_id)?;

    // Format agent instruction prompt
    let prompt = if task.description.trim().is_empty() {
        format!("Task: {}\nPlease complete this task and verify the solution.", task.title)
    } else {
        format!(
            "Task: {}\n\nDetails & Requirements:\n{}\n\nPlease implement the requested changes, test them, and report back when finished.",
            task.title, task.description
        )
    };

    let target_path = if task.target_mode == "worktree" {
        resolve_delegate_worktree_path(&ws.path, task.worktree_id.as_deref(), task.target_branch.as_deref())
    } else {
        ws.path.clone()
    };

    let suggested_cli = cli_override.unwrap_or_else(|| {
        if !task.default_cli.is_empty() {
            task.default_cli.clone()
        } else if !task.assignee.is_empty() {
            task.assignee.clone()
        } else {
            ws.default_cli.clone()
        }
    });

    // Mark task in progress
    let _ = db.update_task_status(id, "in_progress");

    Ok(TaskDelegationResult {
        task_id: task.id,
        workspace_id: task.workspace_id,
        title: task.title,
        prompt,
        target_mode: task.target_mode,
        target_path,
        suggested_cli,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_resolve_delegate_worktree_path_rejects_curdir_and_outside_paths() {
        let dir = tempfile::tempdir().unwrap();
        let ws = dir.path().to_str().unwrap();
        crate::worktree::ensure_git_repo_ready(ws).unwrap();
        let wt_root = crate::files::safe_join(dir.path(), ".superconsole").unwrap();
        std::fs::create_dir_all(&wt_root).unwrap();
        let worktrees = crate::files::safe_join(&wt_root, "worktrees").unwrap();
        std::fs::create_dir_all(&worktrees).unwrap();

        let outside = dir.path().parent().unwrap().to_str().unwrap();
        let wt_root_canon = worktrees.canonicalize().unwrap();

        // `.` or outside worktree_id must NEVER return `.superconsole/worktrees` or `outside`
        let res_dot = resolve_delegate_worktree_path(ws, Some(outside), Some("."));
        assert_ne!(std::path::Path::new(&res_dot), wt_root_canon);
        assert_ne!(res_dot, outside);
        assert!(res_dot.contains("agent-task") || res_dot == ws);

        let res_dot_slash = resolve_delegate_worktree_path(ws, None, Some("./."));
        assert_ne!(std::path::Path::new(&res_dot_slash), wt_root_canon);
    }
}
