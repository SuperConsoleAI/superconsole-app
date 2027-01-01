use std::path::Path;
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct WorktreeItem {
    pub id: Option<i64>,
    pub workspace_id: Option<i64>,
    pub path: String,
    pub branch: String,
    pub head_sha: String,
    pub is_bare: bool,
    pub is_locked: bool,
    pub lock_reason: Option<String>,
    pub is_active: Option<bool>,
    pub is_archived: Option<bool>,
    pub created_at: Option<String>,
}

/// List all git worktrees in the repository.
pub fn git_worktree_list(repo_path: &str) -> Result<Vec<WorktreeItem>, String> {
    if crate::git::run_git(repo_path, &["rev-parse", "--is-inside-work-tree"]).is_err() {
        return Ok(Vec::new());
    }
    let output = match crate::git::run_git(repo_path, &["worktree", "list", "--porcelain"]) {
        Ok(out) => out,
        Err(_) => return Ok(Vec::new()),
    };
    let mut worktrees = Vec::new();
    let mut current_path = String::new();
    let mut current_head = String::new();
    let mut current_branch = String::new();
    let mut is_bare = false;
    let mut is_locked = false;
    let mut lock_reason = None;

    for line in output.lines() {
        let line = line.trim();
        if line.is_empty() {
            if !current_path.is_empty() {
                worktrees.push(WorktreeItem {
                    id: None,
                    workspace_id: None,
                    path: current_path.clone(),
                    branch: current_branch.clone(),
                    head_sha: current_head.clone(),
                    is_bare,
                    is_locked,
                    lock_reason: lock_reason.take(),
                    is_active: Some(true),
                    is_archived: Some(false),
                    created_at: None,
                });
                current_path.clear();
                current_head.clear();
                current_branch.clear();
                is_bare = false;
                is_locked = false;
            }
            continue;
        }

        if let Some(path) = line.strip_prefix("worktree ") {
            current_path = path.trim().to_string();
        } else if let Some(head) = line.strip_prefix("HEAD ") {
            current_head = head.trim().to_string();
        } else if let Some(branch_ref) = line.strip_prefix("branch ") {
            // refs/heads/feature-branch -> feature-branch
            current_branch = branch_ref
                .trim()
                .trim_start_matches("refs/heads/")
                .to_string();
        } else if line == "bare" {
            is_bare = true;
        } else if line == "detached" {
            current_branch = "HEAD (detached)".to_string();
        } else if let Some(reason) = line.strip_prefix("locked ") {
            is_locked = true;
            lock_reason = Some(reason.trim().to_string());
        } else if line == "locked" {
            is_locked = true;
        }
    }

    if !current_path.is_empty() {
        worktrees.push(WorktreeItem {
            id: None,
            workspace_id: None,
            path: current_path,
            branch: current_branch,
            head_sha: current_head,
            is_bare,
            is_locked,
            lock_reason,
            is_active: Some(true),
            is_archived: Some(false),
            created_at: None,
        });
    }

    Ok(worktrees)
}

/// Ensures repository is initialized and has a valid HEAD reference for worktree creation.
pub fn ensure_git_repo_ready(repo_path: &str) -> Result<(), String> {
    if !Path::new(repo_path).is_dir() {
        return Err(format!("Directory does not exist: {}", repo_path));
    }

    let is_git = crate::git::run_git(repo_path, &["rev-parse", "--is-inside-work-tree"]).is_ok();
    if !is_git {
        let _ = crate::git::run_git(repo_path, &["init", "-b", "main"])
            .or_else(|_| crate::git::run_git(repo_path, &["init"]));
    }

    // Ensure at least one commit exists so HEAD can be branched from
    let has_head = crate::git::run_git(repo_path, &["rev-parse", "--verify", "HEAD"]).is_ok();
    if !has_head {
        let _ = crate::git::run_git(
            repo_path,
            &[
                "-c",
                "user.name=SuperConsole",
                "-c",
                "user.email=app@superconsole.ai",
                "commit",
                "--allow-empty",
                "-m",
                "Initial commit",
            ],
        );
    }

    Ok(())
}

/// Ensure `.superconsole/` is in `.gitignore` so worktrees and local configs
/// do not pollute git status or cause nested repository warnings.
pub fn ensure_gitignore_has_superconsole(repo_path: &str) {
    let gitignore_path = Path::new(repo_path).join(".gitignore");
    let entry = "\n# SuperConsole internal worktrees and local database\n.superconsole/\n";
    if gitignore_path.exists() {
        if let Ok(content) = std::fs::read_to_string(&gitignore_path) {
            if !content.contains(".superconsole") {
                let mut updated = content;
                if !updated.ends_with('\n') {
                    updated.push('\n');
                }
                updated.push_str(entry.trim_start());
                let _ = std::fs::write(&gitignore_path, updated);
            }
        }
    } else {
        let _ = std::fs::write(&gitignore_path, entry.trim_start());
    }
}

/// Verify that `candidate` is strictly inside `<ws_path>/.superconsole/worktrees/`
/// (following zero uncanonicalized `..` escapes and refusing `.superconsole/worktrees` itself).
pub fn resolve_contained_worktree(ws_path: &str, candidate: &str) -> Result<std::path::PathBuf, String> {
    let trimmed = candidate.trim();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        return Err("Invalid worktree path".to_string());
    }
    let canonical_ws = Path::new(ws_path)
        .canonicalize()
        .map_err(|e| format!("Invalid workspace path: {e}"))?;
    let wt_root_rel = crate::files::safe_join(&canonical_ws, ".superconsole/worktrees")?;
    let wt_root = wt_root_rel
        .canonicalize()
        .map_err(|e| format!("Worktrees directory not initialized: {e}"))?;
    let canonical_cand = Path::new(trimmed)
        .canonicalize()
        .map_err(|e| format!("Invalid worktree path: {e}"))?;
    if canonical_cand == canonical_ws
        || canonical_cand == wt_root
        || !canonical_cand.starts_with(&wt_root)
    {
        return Err("Worktree path escapes .superconsole/worktrees".to_string());
    }
    Ok(canonical_cand)
}

/// Create an isolated git worktree for a branch.
/// Stores inside `<repo_path>/.superconsole/worktrees/<sanitized_branch>`.
pub fn git_worktree_create(
    repo_path: &str,
    branch: &str,
    base_branch: Option<&str>,
) -> Result<WorktreeItem, String> {
    ensure_git_repo_ready(repo_path)?;
    ensure_gitignore_has_superconsole(repo_path);

    let sanitized = branch
        .replace('/', "-")
        .replace('\\', "-")
        .replace(':', "-");
    let sanitized_trimmed = sanitized.trim();
    if sanitized_trimmed.is_empty() || sanitized_trimmed.chars().all(|c| c == '.') {
        return Err("Invalid worktree branch name".to_string());
    }
    let worktrees_dir = crate::files::safe_join(Path::new(repo_path), ".superconsole/worktrees")?;
    if !worktrees_dir.exists() {
        std::fs::create_dir_all(&worktrees_dir).map_err(|e| e.to_string())?;
    }
    let canon_wt_root = worktrees_dir.canonicalize().map_err(|e| e.to_string())?;

    let target_path = crate::files::safe_join(&worktrees_dir, sanitized_trimmed)?;
    if target_path == canon_wt_root || !target_path.starts_with(&canon_wt_root) {
        return Err("Worktree target must be a strict subdirectory of .superconsole/worktrees".to_string());
    }
    let target_str = target_path.to_string_lossy().to_string();

    // Check if target directory already exists
    if target_path.exists() {
        // Check if it's already an active worktree
        let existing = git_worktree_list(repo_path)?;
        if let Some(wt) = existing.into_iter().find(|w| w.path == target_str || w.branch == branch) {
            return Ok(wt);
        }
        // Clean up leftover stale directory
        let _ = std::fs::remove_dir_all(&target_path);
    }

    // Check if branch already exists in local branches
    let branch_exists = crate::git::run_git(
        repo_path,
        &["show-ref", "--verify", "--quiet", &format!("refs/heads/{}", branch)],
    )
    .is_ok();

    if branch_exists {
        crate::git::run_git(repo_path, &["worktree", "add", &target_str, branch])
            .map_err(|e| format!("Failed to add worktree for branch '{}': {}", branch, e))?;
    } else {
        let base = base_branch.unwrap_or("HEAD");
        crate::git::run_git(repo_path, &["worktree", "add", "-b", branch, &target_str, base])
            .map_err(|e| format!("Failed to create worktree '{}' from '{}': {}", branch, base, e))?;
    }

    // Best-practice worktree optimization: symlink node_modules and .env from main repo
    setup_worktree_shared_assets(Path::new(repo_path), &target_path);

    let list = git_worktree_list(repo_path)?;
    list.into_iter()
        .find(|w| w.path == target_str || w.branch == branch)
        .ok_or_else(|| "Worktree was created but could not be located in list".to_string())
}

fn create_symlink(original: &Path, link: &Path) -> std::io::Result<()> {
    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(original, link)
    }
    #[cfg(windows)]
    {
        if original.is_dir() {
            std::os::windows::fs::symlink_dir(original, link)
        } else {
            std::os::windows::fs::symlink_file(original, link)
        }
    }
    #[cfg(not(any(unix, windows)))]
    {
        Err(std::io::Error::new(std::io::ErrorKind::Unsupported, "Symlinks not supported on this platform"))
    }
}

fn remove_symlink_if_exists(path: &Path) {
    if let Ok(meta) = path.symlink_metadata() {
        if meta.file_type().is_symlink() {
            #[cfg(unix)]
            let _ = std::fs::remove_file(path);
            #[cfg(windows)]
            {
                if path.is_dir() {
                    let _ = std::fs::remove_dir(path);
                } else {
                    let _ = std::fs::remove_file(path);
                }
            }
        }
    }
}

/// Sets up shared dependencies and environment files from the main repo to the worktree:
/// - Symlinks `node_modules` (saves gigabytes of disk space and eliminates `npm install` wait time)
/// - Symlinks `.env` and `.env.local` (ensures dev servers and tools have required secrets/env vars)
pub fn setup_worktree_shared_assets(repo_path: &Path, target_path: &Path) {
    // 1. Shared node_modules (industry-standard worktree optimization)
    let main_node_modules = repo_path.join("node_modules");
    let target_node_modules = target_path.join("node_modules");
    if main_node_modules.is_dir() && !target_node_modules.exists() {
        if let Ok(canon) = main_node_modules.canonicalize() {
            let _ = create_symlink(&canon, &target_node_modules);
        } else {
            let _ = create_symlink(&main_node_modules, &target_node_modules);
        }
    }

    // 2. Shared environment files (.env, .env.local)
    for env_file in [".env", ".env.local"] {
        let Ok(main_env) = crate::files::safe_join(repo_path, env_file) else {
            continue;
        };
        let Ok(target_env) = crate::files::safe_join(target_path, env_file) else {
            continue;
        };
        if main_env.is_file() && !target_env.exists() {
            if let Ok(canon) = main_env.canonicalize() {
                let _ = create_symlink(&canon, &target_env);
            } else {
                let _ = create_symlink(&main_env, &target_env);
            }
        }
    }

    // 3. Shared SuperConsole agents folder (.superconsole/agents) so worktree sessions can read/update bot files
    let main_agents = repo_path.join(".superconsole").join("agents");
    let target_superconsole = target_path.join(".superconsole");
    let target_agents = target_superconsole.join("agents");
    if main_agents.is_dir() && !target_agents.exists() {
        let _ = std::fs::create_dir_all(&target_superconsole);
        if let Ok(canon) = main_agents.canonicalize() {
            let _ = create_symlink(&canon, &target_agents);
        } else {
            let _ = create_symlink(&main_agents, &target_agents);
        }
    }
}

/// Cleans up worktree symlinks before git worktree removal so git operates cleanly
pub fn cleanup_worktree_symlinks(worktree_path: &Path) {
    remove_symlink_if_exists(&worktree_path.join("node_modules"));
    remove_symlink_if_exists(&worktree_path.join(".env"));
    remove_symlink_if_exists(&worktree_path.join(".env.local"));
    remove_symlink_if_exists(&worktree_path.join(".superconsole").join("agents"));
}

/// Remove a git worktree.
pub fn git_worktree_remove(
    repo_path: &str,
    worktree_path: &str,
    force: bool,
) -> Result<(), String> {
    let canonical_repo = Path::new(repo_path)
        .canonicalize()
        .map_err(|e| format!("Invalid repository path: {e}"))?;
    let wt_root = crate::files::safe_join(&canonical_repo, ".superconsole/worktrees")
        .and_then(|p| p.canonicalize().map_err(|e| format!("Worktrees directory unavailable: {e}")))?;

    let raw_wt = Path::new(worktree_path);
    let canonical_wt = match std::fs::symlink_metadata(raw_wt) {
        Ok(meta) => {
            if meta.file_type().is_symlink() {
                return Err("Refusing to remove symlinked worktree path".to_string());
            }
            raw_wt
                .canonicalize()
                .map_err(|e| format!("Invalid worktree path: {e}"))?
        }
        Err(_) => {
            // Broken/missing leaf: canonicalize parent strictly and reject any `..`/multi-segment trickery.
            let parent = raw_wt
                .parent()
                .ok_or_else(|| "Invalid worktree path".to_string())?;
            let leaf = raw_wt
                .file_name()
                .and_then(|n| n.to_str())
                .ok_or_else(|| "Invalid worktree path".to_string())?;
            let parent_canon = parent
                .canonicalize()
                .map_err(|e| format!("Invalid worktree path: {e}"))?;
            crate::files::safe_join(&parent_canon, leaf)?
        }
    };
    if canonical_repo == canonical_wt {
        return Err("Cannot remove main repository working tree".to_string());
    }
    if !canonical_wt.starts_with(&wt_root) || canonical_wt == wt_root {
        return Err("Refusing to remove worktree outside .superconsole/worktrees".to_string());
    }

    // Clean up any symlinks first so git doesn't treat them as untracked files
    cleanup_worktree_symlinks(Path::new(worktree_path));
    if canonical_wt != canonical_repo {
        cleanup_worktree_symlinks(&canonical_wt);
    }

    let res = if force {
        crate::git::run_git(repo_path, &["worktree", "remove", "--force", worktree_path])
    } else {
        crate::git::run_git(repo_path, &["worktree", "remove", worktree_path])
    };

    if res.is_err() {
        // Force removal fallback
        let _ = crate::git::run_git(repo_path, &["worktree", "remove", "--force", worktree_path]);
        if Path::new(worktree_path).exists() {
            let _ = std::fs::remove_dir_all(worktree_path);
        }
        if canonical_wt.exists() && canonical_wt != canonical_repo {
            let _ = std::fs::remove_dir_all(&canonical_wt);
        }
    }

    let _ = crate::git::run_git(repo_path, &["worktree", "prune"]);
    Ok(())
}

/// Prune stale worktrees.
#[allow(dead_code)]
pub fn git_worktree_prune(repo_path: &str) -> Result<(), String> {
    crate::git::run_git(repo_path, &["worktree", "prune"])?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;
    use std::fs;

    fn setup_test_git_repo() -> (tempfile::TempDir, String) {
        let dir = tempdir().expect("failed to create temp dir");
        let path = dir.path().to_str().unwrap().to_string();

        let _ = crate::git::run_git(&path, &["init", "-b", "main"]);
        let _ = crate::git::run_git(&path, &["config", "user.email", "test@superconsole.ai"]);
        let _ = crate::git::run_git(&path, &["config", "user.name", "SuperConsole Tester"]);

        // Create an initial commit
        fs::write(dir.path().join("README.md"), "# Test Repo\n").unwrap();
        crate::git::run_git(&path, &["add", "README.md"]).unwrap();
        crate::git::run_git(&path, &["commit", "-m", "initial commit"]).unwrap();

        (dir, path)
    }

    #[test]
    fn test_worktree_lifecycle_end_to_end() {
        let (_dir, repo_path) = setup_test_git_repo();

        // 1. Initial worktree list should contain only main
        let initial_list = git_worktree_list(&repo_path).expect("failed to list worktrees");
        assert_eq!(initial_list.len(), 1);
        assert_eq!(initial_list[0].branch, "main");
        assert!(!initial_list[0].is_bare);

        // 2. Create a new worktree
        let wt = git_worktree_create(&repo_path, "feat-auth", Some("main"))
            .expect("failed to create worktree");
        assert_eq!(wt.branch, "feat-auth");
        assert!(wt.path.contains(".superconsole/worktrees/feat-auth"));
        assert!(Path::new(&wt.path).exists());

        // 3. Worktree list should now contain 2 items
        let updated_list = git_worktree_list(&repo_path).expect("failed to list updated worktrees");
        assert_eq!(updated_list.len(), 2);
        assert!(updated_list.iter().any(|w| w.branch == "feat-auth"));

        // 4. In the isolated worktree directory, create and commit a file
        fs::write(Path::new(&wt.path).join("auth.ts"), "export const auth = true;\n").unwrap();
        crate::git::run_git(&wt.path, &["add", "auth.ts"]).unwrap();
        crate::git::run_git(&wt.path, &["commit", "-m", "add auth file in worktree"]).unwrap();

        // Verify root repo does NOT have auth.ts in its working tree
        assert!(!Path::new(&repo_path).join("auth.ts").exists());

        // 5. Remove worktree
        git_worktree_remove(&repo_path, &wt.path, true).expect("failed to remove worktree");

        // 6. Verify list is back to 1
        let final_list = git_worktree_list(&repo_path).expect("failed to list worktrees after removal");
        assert_eq!(final_list.len(), 1);
        assert_eq!(final_list[0].branch, "main");
    }

    #[test]
    fn test_worktree_shared_assets_symlink() {
        let (_dir, repo_path) = setup_test_git_repo();
        let main_nm = Path::new(&repo_path).join("node_modules");
        let main_env = Path::new(&repo_path).join(".env");
        let main_agents = Path::new(&repo_path).join(".superconsole").join("agents");
        fs::create_dir_all(&main_nm).unwrap();
        fs::create_dir_all(main_agents.join("bot1")).unwrap();
        fs::write(main_nm.join("pkg.json"), "{\"name\":\"dummy\"}").unwrap();
        fs::write(&main_env, "SECRET=123").unwrap();
        fs::write(main_agents.join("bot1").join("SOUL.md"), "I am bot1").unwrap();

        // Create worktree
        let wt = git_worktree_create(&repo_path, "feat-symlink", Some("main"))
            .expect("failed to create worktree");

        let wt_nm = Path::new(&wt.path).join("node_modules");
        let wt_env = Path::new(&wt.path).join(".env");
        let wt_agents = Path::new(&wt.path).join(".superconsole").join("agents");

        // Check symlinks created
        assert!(wt_nm.exists(), "worktree node_modules must exist");
        assert!(wt_env.exists(), "worktree .env must exist");
        assert!(wt_agents.exists(), "worktree .superconsole/agents must exist");
        assert!(wt_nm.symlink_metadata().unwrap().file_type().is_symlink());
        assert!(wt_env.symlink_metadata().unwrap().file_type().is_symlink());
        assert!(wt_agents.symlink_metadata().unwrap().file_type().is_symlink());

        // Check content resolves correctly
        assert_eq!(fs::read_to_string(wt_nm.join("pkg.json")).unwrap(), "{\"name\":\"dummy\"}");
        assert_eq!(fs::read_to_string(&wt_env).unwrap(), "SECRET=123");
        assert_eq!(fs::read_to_string(wt_agents.join("bot1").join("SOUL.md")).unwrap(), "I am bot1");

        // Remove worktree
        git_worktree_remove(&repo_path, &wt.path, true).expect("failed to remove worktree");

        // Main repo node_modules, .env, and .superconsole/agents must still exist intact
        assert!(main_nm.join("pkg.json").exists(), "main node_modules must not be deleted");
        assert!(main_env.exists(), "main .env must not be deleted");
        assert!(main_agents.join("bot1").join("SOUL.md").exists(), "main agents must not be deleted");
    }

    #[test]
    fn test_worktree_rejects_dot_empty_traversal_and_outside_containment() {
        let (dir, repo_path) = setup_test_git_repo();
        let wt = git_worktree_create(&repo_path, "valid-wt", Some("main")).unwrap();

        // Creating with "." or "" must fail without wiping .superconsole/worktrees
        assert!(git_worktree_create(&repo_path, ".", None).is_err());
        assert!(git_worktree_create(&repo_path, "", None).is_err());
        assert!(git_worktree_create(&repo_path, "..", None).is_err());
        assert!(Path::new(&wt.path).exists(), "Existing worktree must remain intact");

        // Containment helper allows legitimate worktree, rejects root/wt_root/outside
        assert!(resolve_contained_worktree(&repo_path, &wt.path).is_ok());
        assert!(resolve_contained_worktree(&repo_path, &repo_path).is_err());
        assert!(resolve_contained_worktree(&repo_path, &format!("{repo_path}/.superconsole/worktrees")).is_err());
        let outside = dir.path().parent().unwrap().to_string_lossy().to_string();
        assert!(resolve_contained_worktree(&repo_path, &outside).is_err());

        // Non-existent / uncanonicalized .. traversal in git_worktree_remove must fail
        let bad_missing = format!("{repo_path}/.superconsole/worktrees/../missing_leaf");
        assert!(git_worktree_remove(&repo_path, &bad_missing, true).is_err());
        let bad_existing = format!("{repo_path}/.superconsole/worktrees/../../");
        assert!(git_worktree_remove(&repo_path, &bad_existing, true).is_err());
    }
}
