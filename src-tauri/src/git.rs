use std::collections::HashMap;
use std::path::Path;
use std::process::Command;

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GitStatus {
    pub branch: String,
    pub is_dirty: bool,
    pub staged: Vec<String>,
    pub unstaged: Vec<String>,
    pub untracked: Vec<String>,
    pub ahead: u32,
    pub behind: u32,
    pub has_remote: bool,
    pub has_commits: bool,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FileStatusItem {
    pub path: String,
    pub status: String, // "M", "A", "D", "R", "?"
    pub old_path: Option<String>,
    pub additions: u32,
    pub deletions: u32,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ExtendedGitStatus {
    pub branch: String,
    pub default_branch: String,
    pub is_dirty: bool,
    pub staged: Vec<FileStatusItem>,
    pub unstaged: Vec<FileStatusItem>,
    pub untracked: Vec<String>,
    pub ahead: u32,
    pub behind: u32,
    pub has_remote: bool,
    pub has_commits: bool,
    pub worktree_path: Option<String>,
    pub is_worktree: bool,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GitCommitItem {
    pub sha: String,
    pub short_sha: String,
    pub message: String,
    pub author_name: String,
    pub timestamp: i64,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GitBranchItem {
    pub name: String,
    pub is_current: bool,
    pub is_remote: bool,
    pub is_default: bool,
    pub worktree_path: Option<String>,
    pub last_commit_timestamp: i64,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FileDiffDetail {
    pub path: String,
    pub old_path: Option<String>,
    pub status: String,
    pub is_staged: bool,
    pub patch: String,
    pub additions: u32,
    pub deletions: u32,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GitDiff {
    pub summary: String,
    pub files_changed: Vec<FileDiff>,
    pub insertions: u32,
    pub deletions: u32,
    pub total_files: usize, // actual total before capping
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FileDiff {
    pub path: String,
    pub status: String,
    pub insertions: u32,
    pub deletions: u32,
}

/// Get full git status for a workspace.
/// Returns Err("not a git repo") if workspace is not a git repo — frontend hides button.
pub fn git_status(workspace_path: &str) -> Result<GitStatus, String> {
    if run_git(workspace_path, &["rev-parse", "--git-dir"]).is_err() {
        return Err("not a git repo".to_string());
    }

    let has_commits = run_git(workspace_path, &["rev-parse", "HEAD"]).is_ok();

    let branch = if has_commits {
        run_git(workspace_path, &["rev-parse", "--abbrev-ref", "HEAD"])
            .unwrap_or_else(|_| "main".to_string())
            .trim()
            .to_string()
    } else {
        run_git(workspace_path, &["symbolic-ref", "--short", "HEAD"])
            .unwrap_or_else(|_| "main".to_string())
            .trim()
            .to_string()
    };

    let status_output = run_git(workspace_path, &["status", "--porcelain"]).unwrap_or_default();

    let mut staged: Vec<String> = vec![];
    let mut unstaged: Vec<String> = vec![];
    let mut untracked: Vec<String> = vec![];

    for line in status_output.lines() {
        if line.len() < 3 {
            continue;
        }
        let x = line.chars().nth(0).unwrap_or(' ');
        let y = line.chars().nth(1).unwrap_or(' ');
        let file = line[3..].trim().to_string();

        if x == '?' && y == '?' {
            untracked.push(file);
        } else {
            if x != ' ' {
                staged.push(file.clone());
            }
            if y != ' ' && y != '?' {
                unstaged.push(file);
            }
        }
    }

    let is_dirty = !staged.is_empty() || !unstaged.is_empty() || !untracked.is_empty();

    let (ahead, behind) = if has_commits {
        git_ahead_behind(workspace_path)
    } else {
        (0, 0)
    };

    let has_remote = run_git(workspace_path, &["remote"])
        .map(|r| !r.trim().is_empty())
        .unwrap_or(false);

    Ok(GitStatus {
        branch,
        is_dirty,
        staged,
        unstaged,
        untracked,
        ahead,
        behind,
        has_remote,
        has_commits,
    })
}

/// Get extended git status including diffstats, worktree status, and default branch.
pub fn git_extended_status(workspace_path: &str) -> Result<ExtendedGitStatus, String> {
    if run_git(workspace_path, &["rev-parse", "--git-dir"]).is_err() {
        return Err("not a git repo".to_string());
    }

    let has_commits = run_git(workspace_path, &["rev-parse", "HEAD"]).is_ok();

    let branch = if has_commits {
        run_git(workspace_path, &["rev-parse", "--abbrev-ref", "HEAD"])
            .unwrap_or_else(|_| "main".to_string())
            .trim()
            .to_string()
    } else {
        run_git(workspace_path, &["symbolic-ref", "--short", "HEAD"])
            .unwrap_or_else(|_| "main".to_string())
            .trim()
            .to_string()
    };

    // Determine default branch
    let default_branch = run_git(workspace_path, &["symbolic-ref", "--short", "refs/remotes/origin/HEAD"])
        .ok()
        .and_then(|r| r.trim().strip_prefix("origin/").map(|s| s.to_string()))
        .unwrap_or_else(|| {
            if run_git(workspace_path, &["show-ref", "--verify", "--quiet", "refs/heads/main"]).is_ok() {
                "main".to_string()
            } else if run_git(workspace_path, &["show-ref", "--verify", "--quiet", "refs/heads/master"]).is_ok() {
                "master".to_string()
            } else {
                "main".to_string()
            }
        });

    // Check if inside a worktree
    let git_dir = run_git(workspace_path, &["rev-parse", "--git-dir"]).unwrap_or_default();
    let common_dir = run_git(workspace_path, &["rev-parse", "--git-common-dir"]).unwrap_or_default();
    let is_worktree = !common_dir.trim().is_empty() && common_dir.trim() != git_dir.trim();
    let worktree_path = if is_worktree {
        run_git(workspace_path, &["rev-parse", "--show-toplevel"])
            .ok()
            .map(|s| s.trim().to_string())
    } else {
        None
    };

    let status_output = run_git(workspace_path, &["status", "--porcelain=v1"]).unwrap_or_default();

    let mut staged_raw: Vec<(char, String, Option<String>)> = Vec::new();
    let mut unstaged_raw: Vec<(char, String, Option<String>)> = Vec::new();
    let mut untracked: Vec<String> = Vec::new();

    for line in status_output.lines() {
        if line.len() < 3 {
            continue;
        }
        let x = line.chars().nth(0).unwrap_or(' ');
        let y = line.chars().nth(1).unwrap_or(' ');
        let rest = line[3..].trim();

        if x == '?' && y == '?' {
            untracked.push(rest.to_string());
            continue;
        }

        let (file_path, old_path) = if rest.contains(" -> ") {
            let parts: Vec<&str> = rest.split(" -> ").collect();
            (parts.get(1).unwrap_or(&rest).to_string(), Some(parts.get(0).unwrap_or(&"").to_string()))
        } else {
            (rest.to_string(), None)
        };

        if x != ' ' && x != '?' {
            staged_raw.push((x, file_path.clone(), old_path.clone()));
        }

        if y != ' ' && y != '?' {
            unstaged_raw.push((y, file_path, old_path));
        }
    }

    // Only compute numstat if there are actually changes, and avoid running on > 100 changes to prevent freezing
    let staged_numstat = if !staged_raw.is_empty() && staged_raw.len() <= 100 {
        parse_numstat(&run_git(workspace_path, &["diff", "--cached", "--numstat"]).unwrap_or_default())
    } else {
        HashMap::new()
    };

    let unstaged_numstat = if !unstaged_raw.is_empty() && unstaged_raw.len() <= 100 {
        parse_numstat(&run_git(workspace_path, &["diff", "--numstat"]).unwrap_or_default())
    } else {
        HashMap::new()
    };

    let staged: Vec<FileStatusItem> = staged_raw
        .into_iter()
        .map(|(x, file_path, old_path)| {
            let (add, del) = staged_numstat.get(&file_path).copied().unwrap_or((0, 0));
            FileStatusItem {
                path: file_path,
                status: x.to_string(),
                old_path,
                additions: add,
                deletions: del,
            }
        })
        .collect();

    let unstaged: Vec<FileStatusItem> = unstaged_raw
        .into_iter()
        .map(|(y, file_path, old_path)| {
            let (add, del) = unstaged_numstat.get(&file_path).copied().unwrap_or((0, 0));
            FileStatusItem {
                path: file_path,
                status: y.to_string(),
                old_path,
                additions: add,
                deletions: del,
            }
        })
        .collect();

    let is_dirty = !staged.is_empty() || !unstaged.is_empty() || !untracked.is_empty();

    let (ahead, behind) = if has_commits {
        git_ahead_behind(workspace_path)
    } else {
        (0, 0)
    };

    let has_remote = run_git(workspace_path, &["remote"])
        .map(|r| !r.trim().is_empty())
        .unwrap_or(false);

    Ok(ExtendedGitStatus {
        branch,
        default_branch,
        is_dirty,
        staged,
        unstaged,
        untracked,
        ahead,
        behind,
        has_remote,
        has_commits,
        worktree_path,
        is_worktree,
    })
}

/// Stage paths in workspace.
pub fn git_stage_paths(workspace_path: &str, paths: &[String]) -> Result<(), String> {
    if paths.is_empty() {
        return Ok(());
    }
    let mut args = vec!["add", "-A", "--"];
    for p in paths {
        args.push(p.as_str());
    }
    run_git(workspace_path, &args)?;
    Ok(())
}

/// Unstage paths in workspace.
pub fn git_unstage_paths(workspace_path: &str, paths: &[String]) -> Result<(), String> {
    if paths.is_empty() {
        return Ok(());
    }
    // Try git restore --staged first, fallback to git reset HEAD
    let mut args = vec!["restore", "--staged", "--"];
    for p in paths {
        args.push(p.as_str());
    }
    if run_git(workspace_path, &args).is_err() {
        let mut reset_args = vec!["reset", "HEAD", "--"];
        for p in paths {
            reset_args.push(p.as_str());
        }
        run_git(workspace_path, &reset_args)?;
    }
    Ok(())
}

/// Discard changes for paths in workspace.
pub fn git_discard_paths(workspace_path: &str, paths: &[String]) -> Result<(), String> {
    for p in paths {
        let path_obj = crate::files::safe_join(Path::new(workspace_path), p)?;
        // Check if tracked by git
        let is_tracked = run_git(workspace_path, &["ls-files", "--error-unmatch", p]).is_ok();
        if is_tracked {
            if run_git(workspace_path, &["restore", "--worktree", "--", p]).is_err() {
                let _ = run_git(workspace_path, &["checkout", "--", p]);
            }
        } else if path_obj.exists() {
            if path_obj.is_dir() {
                let _ = std::fs::remove_dir_all(&path_obj);
            } else {
                let _ = std::fs::remove_file(&path_obj);
            }
        }
    }
    Ok(())
}

/// List commits ahead of the base branch.
pub fn git_list_commits_ahead(
    workspace_path: &str,
    base_branch: Option<&str>,
) -> Result<Vec<GitCommitItem>, String> {
    let base = base_branch.unwrap_or("main");
    let range = format!("{}..HEAD", base);
    let output = run_git(
        workspace_path,
        &[
            "log",
            &range,
            "--pretty=format:%H%x09%h%x09%s%x09%an%x09%at",
            "-n",
            "50",
        ],
    )
    .or_else(|_| {
        // If comparison against base fails (e.g. detached or no upstream), fallback to HEAD commits
        run_git(
            workspace_path,
            &[
                "log",
                "--pretty=format:%H%x09%h%x09%s%x09%an%x09%at",
                "-n",
                "20",
            ],
        )
    })
    .unwrap_or_default();

    let mut commits = Vec::new();
    for line in output.lines() {
        let parts: Vec<&str> = line.split('\t').collect();
        if parts.len() >= 5 {
            commits.push(GitCommitItem {
                sha: parts[0].to_string(),
                short_sha: parts[1].to_string(),
                message: parts[2].to_string(),
                author_name: parts[3].to_string(),
                timestamp: parts[4].parse::<i64>().unwrap_or(0),
            });
        }
    }

    Ok(commits)
}

pub fn git_checkout_branch(workspace_path: &str, branch: &str) -> Result<(), String> {
    run_git(workspace_path, &["checkout", branch])?;
    Ok(())
}

pub fn git_create_and_checkout_branch(
    workspace_path: &str,
    branch: &str,
    base_branch: Option<&str>,
) -> Result<(), String> {
    if let Some(base) = base_branch {
        run_git(workspace_path, &["checkout", "-b", branch, base])?;
    } else {
        run_git(workspace_path, &["checkout", "-b", branch])?;
    }
    Ok(())
}

/// List all branches with last commit timestamps and worktree bindings.
pub fn git_list_branches_detailed(workspace_path: &str) -> Result<Vec<GitBranchItem>, String> {
    // Collect worktrees
    let worktrees = crate::worktree::git_worktree_list(workspace_path).unwrap_or_default();
    let mut branch_worktrees: HashMap<String, String> = HashMap::new();
    for wt in worktrees {
        if !wt.branch.is_empty() {
            branch_worktrees.insert(wt.branch, wt.path);
        }
    }

    let default_branch = run_git(workspace_path, &["symbolic-ref", "--short", "refs/remotes/origin/HEAD"])
        .ok()
        .and_then(|r| r.trim().strip_prefix("origin/").map(|s| s.to_string()))
        .unwrap_or_else(|| "main".to_string());

    let output = run_git(
        workspace_path,
        &[
            "branch",
            "-a",
            "--format=%(refname)%09%(authordate:unix)%09%(HEAD)",
        ],
    )
    .unwrap_or_default();

    let mut branches = Vec::new();
    let mut seen_names = std::collections::HashSet::new();

    for line in output.lines() {
        let parts: Vec<&str> = line.split('\t').collect();
        if parts.len() >= 3 {
            let refname = parts[0];
            let is_current = parts[2].trim() == "*";
            let timestamp = parts[1].trim().parse::<i64>().unwrap_or(0);

            let is_remote = refname.starts_with("refs/remotes/");
            let clean_name = if is_remote {
                refname
                    .trim_start_matches("refs/remotes/origin/")
                    .trim_start_matches("refs/remotes/")
                    .to_string()
            } else {
                refname.trim_start_matches("refs/heads/").to_string()
            };

            if clean_name.is_empty() || clean_name == "HEAD" || seen_names.contains(&clean_name) {
                continue;
            }
            seen_names.insert(clean_name.clone());

            let worktree_path = branch_worktrees.get(&clean_name).cloned();
            let is_default = clean_name == default_branch;

            branches.push(GitBranchItem {
                name: clean_name,
                is_current,
                is_remote,
                is_default,
                worktree_path,
                last_commit_timestamp: timestamp,
            });
        }
    }

    // Sort: default branch first, then active/worktree branches, then newest commits
    branches.sort_by(|a, b| {
        if a.is_default != b.is_default {
            return b.is_default.cmp(&a.is_default);
        }
        if a.is_current != b.is_current {
            return b.is_current.cmp(&a.is_current);
        }
        if a.worktree_path.is_some() != b.worktree_path.is_some() {
            return b.worktree_path.is_some().cmp(&a.worktree_path.is_some());
        }
        b.last_commit_timestamp.cmp(&a.last_commit_timestamp)
    });

    Ok(branches)
}

/// Get detailed diff patch for a single file.
pub fn git_file_diff(
    workspace_path: &str,
    path: &str,
    staged: bool,
) -> Result<FileDiffDetail, String> {
    let mut args = vec!["diff"];
    if staged {
        args.push("--cached");
    }
    args.push("-U3");
    args.push("--");
    args.push(path);

    let patch = run_git(workspace_path, &args).unwrap_or_default();
    let numstat = if staged {
        run_git(workspace_path, &["diff", "--cached", "--numstat", "--", path]).unwrap_or_default()
    } else {
        run_git(workspace_path, &["diff", "--numstat", "--", path]).unwrap_or_default()
    };

    let (mut add, mut del) = (0u32, 0u32);
    for line in numstat.lines() {
        let parts: Vec<&str> = line.split('\t').collect();
        if parts.len() >= 2 {
            add = parts[0].parse().unwrap_or(0);
            del = parts[1].parse().unwrap_or(0);
        }
    }

    // If patch is empty and file is untracked, build synthetic unified diff
    let patch = if patch.trim().is_empty() {
        let full_path = crate::files::safe_join(Path::new(workspace_path), path)?;
        if full_path.exists() && full_path.is_file() {
            if let Ok(content) = std::fs::read_to_string(&full_path) {
                let lines: Vec<&str> = content.lines().collect();
                add = lines.len() as u32;
                del = 0;
                let mut synth = format!("--- /dev/null\n+++ b/{}\n@@ -0,0 +1,{} @@\n", path, lines.len());
                for l in lines {
                    synth.push('+');
                    synth.push_str(l);
                    synth.push('\n');
                }
                synth
            } else {
                patch
            }
        } else {
            patch
        }
    } else {
        patch
    };

    Ok(FileDiffDetail {
        path: path.to_string(),
        old_path: None,
        status: if staged { "S".to_string() } else { "M".to_string() },
        is_staged: staged,
        patch,
        additions: add,
        deletions: del,
    })
}

/// Get diff summary for commit message generation and file list display.
pub fn git_diff(workspace_path: &str) -> Result<GitDiff, String> {
    const MAX_FILES: usize = 200;

    let has_commits = run_git(workspace_path, &["rev-parse", "HEAD"]).is_ok();

    let (stat, name_status) = if has_commits {
        let s = run_git(workspace_path, &["diff", "--stat", "HEAD"]).unwrap_or_default();
        let ns = run_git(workspace_path, &["diff", "--name-status", "HEAD"]).unwrap_or_default();
        (s, ns)
    } else {
        (String::new(), String::new())
    };

    let untracked = run_git(
        workspace_path,
        &["ls-files", "--others", "--exclude-standard", "--directory"],
    )
    .unwrap_or_default();

    let mut files_changed: Vec<FileDiff> = vec![];

    for line in name_status.lines() {
        let parts: Vec<&str> = line.splitn(2, '\t').collect();
        if parts.len() == 2 {
            files_changed.push(FileDiff {
                path: parts[1].to_string(),
                status: parts[0].chars().next().unwrap_or('M').to_string(),
                insertions: 0,
                deletions: 0,
            });
        }
    }

    for file in untracked.lines() {
        let file = file.trim();
        if !file.is_empty() && !files_changed.iter().any(|f| f.path == file) {
            files_changed.push(FileDiff {
                path: file.to_string(),
                status: "A".to_string(),
                insertions: 0,
                deletions: 0,
            });
        }
    }

    let total_files = files_changed.len();

    if files_changed.len() > MAX_FILES {
        files_changed.truncate(MAX_FILES);
    }

    let (insertions, deletions) = parse_stat(&stat);

    Ok(GitDiff {
        summary: stat,
        files_changed,
        insertions,
        deletions,
        total_files,
    })
}

/// Stage everything and commit. Works for first commit too.
pub fn git_commit(workspace_path: &str, message: &str) -> Result<(), String> {
    let lock = Path::new(workspace_path).join(".git/index.lock");
    if lock.exists() {
        let _ = std::fs::remove_file(&lock);
    }
    run_git(workspace_path, &["add", "-A"])?;
    run_git(workspace_path, &["commit", "-m", message])?;
    Ok(())
}

/// Initialize a new git repo in the workspace path.
pub fn git_init(workspace_path: &str) -> Result<(), String> {
    run_git(workspace_path, &["init"])?;
    Ok(())
}

/// Push to remote (uses existing tracking config).
pub fn git_push(workspace_path: &str) -> Result<String, String> {
    run_git(workspace_path, &["push"])
}

/// Push and return a GitHub PR URL if the remote is GitHub.
pub fn git_push_and_get_pr_url(
    workspace_path: &str,
    branch: &str,
    title: &str,
    body: &str,
) -> Result<Option<String>, String> {
    git_push(workspace_path)?;

    let remote_url = run_git(workspace_path, &["remote", "get-url", "origin"]).unwrap_or_default();

    let pr_url = if remote_url.contains("github.com") {
        extract_github_repo(&remote_url).map(|repo| {
            let encoded_title = url_encode(title);
            let encoded_body = url_encode(body);
            format!(
                "https://github.com/{}/compare/main...{}?quick_pull=1&title={}&body={}",
                repo, branch, encoded_title, encoded_body
            )
        })
    } else {
        None
    };

    Ok(pr_url)
}

// ── Helpers ───────────────────────────────────────────────────────────────────

pub(crate) fn run_git(workspace_path: &str, args: &[&str]) -> Result<String, String> {
    let output = Command::new("git")
        .args(args)
        .current_dir(workspace_path)
        .env("PATH", crate::pty::enriched_path())
        .output()
        .map_err(|e| e.to_string())?;

    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).to_string())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).to_string())
    }
}

fn git_ahead_behind(workspace_path: &str) -> (u32, u32) {
    let output = run_git(
        workspace_path,
        &["rev-list", "--count", "--left-right", "HEAD...@{upstream}"],
    )
    .unwrap_or_default();
    let parts: Vec<&str> = output.trim().split('\t').collect();
    let ahead = parts.first().and_then(|s| s.parse().ok()).unwrap_or(0);
    let behind = parts.get(1).and_then(|s| s.parse().ok()).unwrap_or(0);
    (ahead, behind)
}

fn parse_numstat(output: &str) -> HashMap<String, (u32, u32)> {
    let mut map = HashMap::new();
    for line in output.lines() {
        let parts: Vec<&str> = line.split('\t').collect();
        if parts.len() >= 3 {
            let add = parts[0].parse::<u32>().unwrap_or(0);
            let del = parts[1].parse::<u32>().unwrap_or(0);
            map.insert(parts[2].to_string(), (add, del));
        }
    }
    map
}

fn extract_github_repo(remote_url: &str) -> Option<String> {
    let url = remote_url.trim().trim_end_matches(".git");
    if let Some(pos) = url.find("github.com") {
        let rest = &url[pos + "github.com".len()..];
        let repo = rest.trim_start_matches('/').trim_start_matches(':');
        if !repo.is_empty() {
            return Some(repo.to_string());
        }
    }
    None
}

fn parse_stat(stat: &str) -> (u32, u32) {
    let mut insertions = 0u32;
    let mut deletions = 0u32;
    for line in stat.lines() {
        for part in line.split(',') {
            let p = part.trim();
            if p.contains("insertion") {
                if let Some(n) = p.split_whitespace().next().and_then(|s| s.parse().ok()) {
                    insertions = n;
                }
            }
            if p.contains("deletion") {
                if let Some(n) = p.split_whitespace().next().and_then(|s| s.parse().ok()) {
                    deletions = n;
                }
            }
        }
    }
    (insertions, deletions)
}

fn url_encode(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GitPrCheck {
    pub name: String,
    pub status: String,
    pub conclusion: Option<String>,
    pub details_url: Option<String>,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GitPrComment {
    pub id: serde_json::Value,
    pub author: String,
    pub body: String,
    pub created_at: String,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GitPrDetails {
    pub has_pr: bool,
    pub repo: Option<String>,
    pub compare_url: Option<String>,
    pub pr_number: Option<u64>,
    pub title: Option<String>,
    pub state: Option<String>,
    pub url: Option<String>,
    pub is_draft: Option<bool>,
    pub review_decision: Option<String>,
    pub checks: Vec<GitPrCheck>,
    pub comments: Vec<GitPrComment>,
}

pub fn git_get_pr_details(workspace_path: &str) -> Result<GitPrDetails, String> {
    let branch = run_git(workspace_path, &["rev-parse", "--abbrev-ref", "HEAD"])
        .unwrap_or_else(|_| "main".to_string())
        .trim()
        .to_string();

    let default_branch = run_git(workspace_path, &["symbolic-ref", "--short", "refs/remotes/origin/HEAD"])
        .ok()
        .and_then(|r| r.trim().strip_prefix("origin/").map(|s| s.to_string()))
        .unwrap_or_else(|| {
            if run_git(workspace_path, &["show-ref", "--verify", "--quiet", "refs/heads/main"]).is_ok() {
                "main".to_string()
            } else {
                "master".to_string()
            }
        });

    let remote_url = run_git(workspace_path, &["remote", "get-url", "origin"]).unwrap_or_default();
    let repo = extract_github_repo(&remote_url);
    let compare_url = repo.as_ref().map(|r| {
        format!("https://github.com/{}/compare/{}...{}?expand=1", r, default_branch, branch)
    });

    let gh_output = Command::new("gh")
        .args(&[
            "pr",
            "view",
            "--json",
            "number,title,state,url,statusCheckRollup,reviews,comments,reviewDecision,isDraft",
        ])
        .current_dir(workspace_path)
        .env("PATH", crate::pty::enriched_path())
        .output();

    if let Ok(out) = gh_output {
        if out.status.success() {
            if let Ok(data) = serde_json::from_slice::<serde_json::Value>(&out.stdout) {
                let pr_number = data.get("number").and_then(|v| v.as_u64());
                let title = data.get("title").and_then(|v| v.as_str()).map(|s| s.to_string());
                let state = data.get("state").and_then(|v| v.as_str()).map(|s| s.to_string());
                let url = data.get("url").and_then(|v| v.as_str()).map(|s| s.to_string());
                let is_draft = data.get("isDraft").and_then(|v| v.as_bool());
                let review_decision = data.get("reviewDecision").and_then(|v| v.as_str()).map(|s| s.to_string());

                let mut checks = Vec::new();
                if let Some(arr) = data.get("statusCheckRollup").and_then(|v| v.as_array()) {
                    for item in arr {
                        let name = item.get("name")
                            .or_else(|| item.get("context"))
                            .and_then(|v| v.as_str())
                            .unwrap_or("Check")
                            .to_string();
                        let status = item.get("status")
                            .or_else(|| item.get("state"))
                            .and_then(|v| v.as_str())
                            .unwrap_or("UNKNOWN")
                            .to_string();
                        let conclusion = item.get("conclusion")
                            .and_then(|v| v.as_str())
                            .map(|s| s.to_string());
                        let details_url = item.get("detailsUrl")
                            .or_else(|| item.get("targetUrl"))
                            .and_then(|v| v.as_str())
                            .map(|s| s.to_string());
                        checks.push(GitPrCheck { name, status, conclusion, details_url });
                    }
                }

                let mut comments = Vec::new();
                if let Some(arr) = data.get("comments").and_then(|v| v.as_array()) {
                    for item in arr {
                        let id = item.get("id").cloned().unwrap_or(serde_json::Value::Null);
                        let author = item.get("author")
                            .and_then(|a| a.get("login"))
                            .and_then(|v| v.as_str())
                            .unwrap_or("anonymous")
                            .to_string();
                        let body = item.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
                        let created_at = item.get("createdAt").and_then(|v| v.as_str()).unwrap_or("").to_string();
                        comments.push(GitPrComment { id, author, body, created_at });
                    }
                }
                if let Some(arr) = data.get("reviews").and_then(|v| v.as_array()) {
                    for item in arr {
                        let body = item.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
                        if !body.is_empty() {
                            let id = item.get("id").cloned().unwrap_or(serde_json::Value::Null);
                            let author = item.get("author")
                                .and_then(|a| a.get("login"))
                                .and_then(|v| v.as_str())
                                .unwrap_or("reviewer")
                                .to_string();
                            let created_at = item.get("submittedAt").and_then(|v| v.as_str()).unwrap_or("").to_string();
                            comments.push(GitPrComment { id, author, body, created_at });
                        }
                    }
                }

                return Ok(GitPrDetails {
                    has_pr: true,
                    repo,
                    compare_url,
                    pr_number,
                    title,
                    state,
                    url,
                    is_draft,
                    review_decision,
                    checks,
                    comments,
                });
            }
        }
    }

    Ok(GitPrDetails {
        has_pr: false,
        repo,
        compare_url,
        pr_number: None,
        title: None,
        state: None,
        url: None,
        is_draft: None,
        review_decision: None,
        checks: Vec::new(),
        comments: Vec::new(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;
    use std::fs;

    fn setup_test_git_repo() -> (tempfile::TempDir, String) {
        let dir = tempdir().expect("failed to create temp dir");
        let path = dir.path().to_str().unwrap().to_string();

        let _ = run_git(&path, &["init", "-b", "main"]);
        let _ = run_git(&path, &["config", "user.email", "test@superconsole.ai"]);
        let _ = run_git(&path, &["config", "user.name", "SuperConsole Tester"]);

        // Create initial commit
        fs::write(dir.path().join("README.md"), "# Hello SuperConsole\n").unwrap();
        run_git(&path, &["add", "README.md"]).unwrap();
        run_git(&path, &["commit", "-m", "initial commit"]).unwrap();

        (dir, path)
    }

    #[test]
    fn test_git_extended_status_clean_and_dirty() {
        let (dir, repo_path) = setup_test_git_repo();

        // 1. Clean repo
        let clean_status = git_extended_status(&repo_path).expect("failed to get status");
        assert_eq!(clean_status.branch, "main");
        assert!(!clean_status.is_dirty);
        assert!(clean_status.staged.is_empty());
        assert!(clean_status.unstaged.is_empty());
        assert!(clean_status.untracked.is_empty());
        assert!(clean_status.has_commits);

        // 2. Add an untracked file and modify existing file
        fs::write(dir.path().join("untracked.txt"), "new file").unwrap();
        fs::write(dir.path().join("README.md"), "# Hello SuperConsole\nUpdated line\n").unwrap();

        let dirty_status = git_extended_status(&repo_path).expect("failed to get status");
        assert!(dirty_status.is_dirty);
        assert!(dirty_status.untracked.contains(&"untracked.txt".to_string()));
        assert!(dirty_status.unstaged.iter().any(|f| f.path == "README.md"));
    }

    #[test]
    fn test_git_stage_unstage_discard_paths() {
        let (dir, repo_path) = setup_test_git_repo();

        // Modify README.md
        fs::write(dir.path().join("README.md"), "# Modified Content\n").unwrap();

        // 1. Stage
        git_stage_paths(&repo_path, &["README.md".to_string()]).expect("failed to stage");
        let staged_status = git_extended_status(&repo_path).expect("failed to get status");
        assert!(staged_status.staged.iter().any(|f| f.path == "README.md"));
        assert!(staged_status.unstaged.is_empty());

        // 2. Unstage
        git_unstage_paths(&repo_path, &["README.md".to_string()]).expect("failed to unstage");
        let unstage_status = git_extended_status(&repo_path).expect("failed to get status");
        assert!(unstage_status.staged.is_empty());
        assert!(unstage_status.unstaged.iter().any(|f| f.path == "README.md"));

        // 3. Discard
        git_discard_paths(&repo_path, &["README.md".to_string()]).expect("failed to discard");
        let reverted_content = fs::read_to_string(dir.path().join("README.md")).unwrap();
        assert_eq!(reverted_content, "# Hello SuperConsole\n");

        let clean_status = git_extended_status(&repo_path).expect("failed to get status");
        assert!(!clean_status.is_dirty);
    }

    #[test]
    fn test_git_list_branches_detailed() {
        let (_dir, repo_path) = setup_test_git_repo();

        // Create feature branch
        run_git(&repo_path, &["branch", "feat-test"]).unwrap();

        let branches = git_list_branches_detailed(&repo_path).expect("failed to list branches");
        assert_eq!(branches.len(), 2);
        let main_b = branches.iter().find(|b| b.name == "main").unwrap();
        let feat_b = branches.iter().find(|b| b.name == "feat-test").unwrap();

        assert!(main_b.is_current);
        assert!(main_b.is_default);
        assert!(!feat_b.is_current);
    }

    #[test]
    fn test_git_get_file_diff() {
        let (dir, repo_path) = setup_test_git_repo();

        fs::write(dir.path().join("README.md"), "# Hello SuperConsole\nExtra line added\n").unwrap();

        let diff = git_file_diff(&repo_path, "README.md", false).expect("failed to get diff");
        assert_eq!(diff.path, "README.md");
        assert!(diff.patch.contains("+Extra line added"));
        assert_eq!(diff.additions, 1);
    }
}
