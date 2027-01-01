use serde::{Deserialize, Serialize};
use std::path::{Component, Path, PathBuf};

#[derive(Serialize)]
pub struct FileEntry {
    pub name: String,
    pub rel_path: String,
    pub is_dir: bool,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct EnvEntry {
    pub key: String,
    pub value: String,
    #[serde(default)]
    pub comment: Option<String>,
    #[serde(default)]
    pub is_secret: bool,
}

pub fn key_is_secret(key: &str) -> bool {
    let upper = key.to_uppercase();
    ["PASSWORD", "SECRET", "KEY", "TOKEN", "API"]
        .iter()
        .any(|p| upper.contains(p))
}

/// Read the workspace `.env` into ordered key/value entries, preserving inline
/// comments and flagging secret-looking keys. Comment-only and blank lines are
/// skipped. Returns an empty list if the file doesn't exist.
pub fn read_env_file(workspace: &str) -> Result<Vec<EnvEntry>, String> {
    let path = resolve(workspace, ".env")?;
    let Ok(content) = std::fs::read_to_string(&path) else {
        return Ok(vec![]);
    };
    let mut entries = Vec::new();
    for raw in content.lines() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let line = line.strip_prefix("export ").unwrap_or(line);
        let Some((key, rest)) = line.split_once('=') else {
            continue;
        };
        // Split off an inline comment that follows an unquoted value.
        let (value_part, comment) = match rest.find(" #") {
            Some(idx) => (rest[..idx].trim(), Some(rest[idx + 2..].trim().to_string())),
            None => (rest.trim(), None),
        };
        let value = value_part.trim_matches('"').trim_matches('\'').to_string();
        let key = key.trim().to_string();
        let is_secret = key_is_secret(&key);
        entries.push(EnvEntry {
            key,
            value,
            comment,
            is_secret,
        });
    }
    Ok(entries)
}

pub fn validate_env_key(key: &str) -> Result<(), String> {
    let bytes = key.as_bytes();
    if bytes.is_empty() {
        return Err("Environment variable key cannot be empty".into());
    }
    let first = bytes[0];
    if !(first.is_ascii_alphabetic() || first == b'_') {
        return Err(format!("Invalid environment variable key '{}'", key));
    }
    if !bytes
        .iter()
        .all(|&b| b.is_ascii_alphanumeric() || b == b'_')
    {
        return Err(format!("Invalid environment variable key '{}'", key));
    }
    Ok(())
}

pub fn validate_env_value(value: &str) -> Result<(), String> {
    if value.contains('\n') || value.contains('\r') || value.contains('\0') {
        return Err("Environment variable value cannot contain newlines or NUL bytes".into());
    }
    Ok(())
}

fn serialize_env(entries: &[EnvEntry]) -> Result<String, String> {
    let mut out = String::new();
    for e in entries {
        validate_env_key(&e.key)?;
        validate_env_value(&e.value)?;
        let needs_quotes = e.value.contains(' ') || e.value.contains('#');
        let value = if needs_quotes {
            format!("\"{}\"", e.value)
        } else {
            e.value.clone()
        };
        out.push_str(&e.key);
        out.push('=');
        out.push_str(&value);
        if let Some(c) = &e.comment {
            if !c.is_empty() {
                validate_env_value(c)?;
                out.push_str(" # ");
                out.push_str(c);
            }
        }
        out.push('\n');
    }
    Ok(out)
}

pub fn write_env_file(workspace: &str, entries: &[EnvEntry]) -> Result<(), String> {
    let serialized = serialize_env(entries)?;
    let path = resolve(workspace, ".env")?;
    std::fs::write(&path, serialized).map_err(|e| e.to_string())
}

pub fn set_env_entry(workspace: &str, key: &str, value: &str) -> Result<(), String> {
    validate_env_key(key)?;
    validate_env_value(value)?;
    let mut entries = read_env_file(workspace)?;
    if let Some(existing) = entries.iter_mut().find(|e| e.key == key) {
        existing.value = value.to_string();
    } else {
        entries.push(EnvEntry {
            key: key.to_string(),
            value: value.to_string(),
            comment: None,
            is_secret: key_is_secret(key),
        });
    }
    write_env_file(workspace, &entries)
}

pub fn delete_env_entry(workspace: &str, key: &str) -> Result<(), String> {
    let mut entries = read_env_file(workspace)?;
    entries.retain(|e| e.key != key);
    write_env_file(workspace, &entries)
}

/// Strict slug validator: allows `[A-Za-z0-9_-]`, 1..=128 chars.
pub fn validate_slug(slug: &str) -> Result<&str, String> {
    if slug.is_empty() || slug.len() > 128 {
        return Err(format!("Invalid slug length: '{}'", slug));
    }
    if !slug
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err(format!("Unsafe slug '{}'", slug));
    }
    Ok(slug)
}

fn has_windows_drive_prefix(rel: &str) -> bool {
    let bytes = rel.as_bytes();
    bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':'
}

/// Safely join a relative path onto `base`, rejecting absolute paths, `..`,
/// Windows backslashes, NUL bytes, drive prefixes, and any symlinks along the
/// path, and verifying the resolved target stays strictly within canonical `base`.
pub fn safe_join(base: &Path, rel: &str) -> Result<PathBuf, String> {
    if rel.contains('\0')
        || rel.contains('\\')
        || rel.starts_with('/')
        || has_windows_drive_prefix(rel)
    {
        return Err("Invalid path".into());
    }

    let rel_path = Path::new(rel);
    let mut clean_segments: Vec<&std::ffi::OsStr> = Vec::new();
    for comp in rel_path.components() {
        match comp {
            Component::Normal(seg) => {
                if seg.is_empty() {
                    return Err("Invalid path".into());
                }
                clean_segments.push(seg);
            }
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err("Invalid path".into());
            }
        }
    }

    let base_canon = std::fs::canonicalize(base)
        .map_err(|e| format!("Invalid workspace base path: {}", e))?;

    let mut cur = base_canon.clone();
    let mut check_fs = true;
    for seg in &clean_segments {
        cur.push(seg);
        if check_fs {
            match std::fs::symlink_metadata(&cur) {
                Ok(meta) => {
                    if meta.file_type().is_symlink() {
                        return Err("Symlink traversal is not allowed".into());
                    }
                    let cur_canon = std::fs::canonicalize(&cur)
                        .map_err(|e| format!("Failed to canonicalize path: {}", e))?;
                    if !cur_canon.starts_with(&base_canon) {
                        return Err("Path escapes base directory".into());
                    }
                }
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                    check_fs = false;
                }
                Err(e) => return Err(format!("Path check failed: {}", e)),
            }
        }
    }

    if !cur.starts_with(&base_canon) {
        return Err("Path escapes base directory".into());
    }

    Ok(cur)
}

pub fn resolve(workspace: &str, rel: &str) -> Result<PathBuf, String> {
    safe_join(Path::new(workspace), rel)
}

const SKIP_DIRS: &[&str] = &[
    "node_modules",
    ".git",
    "target",
    "dist",
    ".next",
    "__pycache__",
    ".turbo",
    ".cache",
    ".gemini",
    ".antigravity",
    "build",
    ".output",
    ".parcel-cache",
    ".idea",
    ".vscode",
];

pub fn list_dir(workspace: &str, rel: &str) -> Result<Vec<FileEntry>, String> {
    let dir = resolve(workspace, rel)?;
    let mut entries: Vec<FileEntry> = std::fs::read_dir(&dir)
        .map_err(|e| e.to_string())?
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().to_string();
            let is_dir = entry.file_type().ok()?.is_dir();
            if is_dir && SKIP_DIRS.contains(&name.as_str()) {
                return None;
            }
            let rel_path = if rel.is_empty() {
                name.clone()
            } else {
                format!("{}/{}", rel, name)
            };
            Some(FileEntry {
                name,
                rel_path,
                is_dir,
            })
        })
        .collect();
    entries.sort_by_key(|e| (!e.is_dir, e.name.to_lowercase()));
    if entries.len() > 500 {
        entries.truncate(500);
    }
    Ok(entries)
}

pub fn read_file(workspace: &str, rel: &str) -> Result<String, String> {
    let path = resolve(workspace, rel)?;
    let meta = std::fs::metadata(&path).map_err(|e| e.to_string())?;
    if meta.len() > 2_000_000 {
        return Err("File too large to edit in SuperConsole".into());
    }
    std::fs::read_to_string(&path).map_err(|e| format!("Cannot read file: {}", e))
}

pub fn write_file(workspace: &str, rel: &str, content: &str) -> Result<(), String> {
    let path = resolve(workspace, rel)?;
    std::fs::write(&path, content).map_err(|e| e.to_string())
}

/// Read an arbitrary file picked via the OS dialog (absolute path, outside the
/// workspace sandbox) for chat attachments. Text only, size-capped.
pub fn read_attachment(path: &str) -> Result<String, String> {
    let p = Path::new(path);
    let meta = std::fs::metadata(p).map_err(|e| e.to_string())?;
    if meta.len() > 1_000_000 {
        return Err("File too large to attach (max 1 MB)".into());
    }
    std::fs::read_to_string(p).map_err(|_| "Cannot read this file as text".to_string())
}

pub fn create_entry(workspace: &str, rel: &str, is_dir: bool) -> Result<(), String> {
    let path = resolve(workspace, rel)?;
    if path.exists() {
        return Err("Already exists".into());
    }
    if is_dir {
        std::fs::create_dir_all(&path).map_err(|e| e.to_string())
    } else {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        std::fs::write(&path, "").map_err(|e| e.to_string())
    }
}

pub fn delete_entry(workspace: &str, rel: &str) -> Result<(), String> {
    if rel.is_empty() {
        return Err("Cannot delete workspace root".into());
    }
    let path = resolve(workspace, rel)?;
    if path.is_dir() {
        std::fs::remove_dir_all(&path).map_err(|e| e.to_string())
    } else {
        std::fs::remove_file(&path).map_err(|e| e.to_string())
    }
}

// ─── Scaffold ─────────────────────────────────────────────────────────────────

/// Auto-generates the `.superconsole/` default structure + `HEARTBEAT.md` for a
/// new or imported workspace. Never overwrites existing files — safe to call on
/// every workspace creation. Returns the list of relative paths that were created.
pub fn scaffold_superconsole_dir(workspace_path: &str) -> Result<Vec<String>, String> {
    let base = format!("{}/.superconsole", workspace_path);
    let mut created = vec![];

    // Create all required folders.
    for dir in &[
        "memory",
        "context",
        "rules",
        "hooks",
        "agents/router",
        "skills",
        "commands",
        "sessions",
    ] {
        std::fs::create_dir_all(format!("{}/{}", base, dir)).map_err(|e| e.to_string())?;
    }

    // Write defaults — never overwrite existing files.
    let files: &[(&str, &str)] = &[
        ("HEARTBEAT.md", HEARTBEAT),
        (".superconsole/memory/preferences.md", MEMORY_PREFERENCES),
        (".superconsole/memory/decisions.md", MEMORY_DECISIONS),
        (".superconsole/memory/facts.md", MEMORY_FACTS),
        (".superconsole/memory/patterns.md", MEMORY_PATTERNS),
        (".superconsole/memory/recent.md", MEMORY_RECENT),
        (".superconsole/context/about.md", CONTEXT_ABOUT),
        (".superconsole/rules/minimal-code.mdc", RULE_MINIMAL_CODE),
        (
            ".superconsole/rules/no-destructive-ops.mdc",
            RULE_NO_DESTRUCTIVE,
        ),
        (".superconsole/hooks/session-end.sh", HOOK_SESSION_END),
        (".superconsole/hooks/before-prompt.sh", HOOK_BEFORE_PROMPT),
        (".superconsole/agents/router/agent.md", AGENT_ROUTER),
    ];

    for (rel_path, content) in files {
        let full_path = format!("{}/{}", workspace_path, rel_path);
        if !std::path::Path::new(&full_path).exists() {
            if let Some(parent) = std::path::Path::new(&full_path).parent() {
                std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            std::fs::write(&full_path, content).map_err(|e| e.to_string())?;
            created.push(rel_path.to_string());
        }
    }

    // Make hooks executable (unix only).
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        for hook in &["session-end.sh", "before-prompt.sh"] {
            let path = format!("{}/.superconsole/hooks/{}", workspace_path, hook);
            if std::path::Path::new(&path).exists() {
                std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).ok();
            }
        }
    }

    Ok(created)
}

// ─── Template constants ────────────────────────────────────────────────────────

const HEARTBEAT: &str = r#"# Project Heartbeat

Last updated: (auto-updated by hooks)
Last session: none
Status: ready

## Recent
(auto-updated — last 5 actions appear here)
"#;

const MEMORY_PREFERENCES: &str = r#"# Preferences

How this project likes things done.
Agents read this to match your style.

<!-- Add entries when you establish preferences: -->
<!-- ## [DATE] Preference -->
<!-- Description. -->
<!-- Tags: #category -->
"#;

const MEMORY_DECISIONS: &str = r#"# Decisions

Key decisions made and why.
Prevents relitigating the same questions.

<!-- ## [DATE] Decision -->
<!-- What was decided and why. -->
"#;

const MEMORY_FACTS: &str = r#"# Key Facts

Important facts agents should know about this project.

<!-- ## [DATE] Fact -->
<!-- The fact. -->
"#;

const MEMORY_PATTERNS: &str = r#"# Patterns

What works in this project. What doesn't.
Auto-updated by agents after successful runs.

<!-- ## [DATE] Pattern: name -->
<!-- What worked and why. -->
<!-- Tags: #category -->
"#;

const MEMORY_RECENT: &str = r#"# Recent Actions

Rolling log of last 20 significant actions.
Auto-updated by session-end hook.
"#;

const CONTEXT_ABOUT: &str = r#"# About This Project

Fill this in once. Agents read it every session.

Project name:
Owner / client:
Purpose:
Tech stack:
Key constraints:
Links:
"#;

const RULE_MINIMAL_CODE: &str = r#"---
name: Minimal Code
description: Write the least code that works. Stdlib over custom. One line over fifty.
always_apply: true
---

Stop at the first rung that holds:

1. Does this need to exist? Speculative need → skip. (YAGNI)
2. Already in this codebase? → reuse the helper/pattern
3. Standard library does it? → use it
4. Native platform feature? → use it (e.g. <input type="date"> not a picker lib)
5. Already-installed dependency solves it? → use it, don't add a new one
6. Can it be one line? → one line
7. Only then: the minimum code that works

Never simplify away: validation, error handling, security, accessibility.
Name the lazier alternative even if you proceed with more code.
"#;

const RULE_NO_DESTRUCTIVE: &str = r#"---
name: No Destructive Operations
description: Never delete, drop, or truncate without explicit confirmation
always_apply: true
---

Never perform:
- DELETE, DROP, TRUNCATE SQL operations
- rm -rf or file deletion without confirmation
- Overwriting files without backing up
- Publishing or sending without inbox approval

Always:
- Use soft deletes (deleted_at timestamp)
- Confirm with user before irreversible actions
- Send output to inbox for approval before publishing
- Archive instead of delete
"#;

const HOOK_SESSION_END: &str = r#"#!/bin/bash
# SuperConsole session-end hook
# Runs automatically after every CLI session
# Updates HEARTBEAT + memory — the learning loop

WORKSPACE="$SUPERCONSOLE_WORKSPACE"
DATE=$(date '+%Y-%m-%d %H:%M')
CLI="$SUPERCONSOLE_CLI"

# Update HEARTBEAT.md
HEARTBEAT="$WORKSPACE/HEARTBEAT.md"
if [ -f "$HEARTBEAT" ]; then
    sed -i.bak "s/Last updated:.*/Last updated: $DATE/" "$HEARTBEAT"
    sed -i.bak "s/Last session:.*/Last session: $CLI — $DATE/" "$HEARTBEAT"
    rm -f "$HEARTBEAT.bak"
fi

# Append to recent actions (keep last 20)
RECENT="$WORKSPACE/.superconsole/memory/recent.md"
if [ -f "$RECENT" ]; then
    printf "\n## [%s] %s session\n" "$DATE" "$CLI" >> "$RECENT"

    # Trim to last 20 entries
    python3 -c "
import re
content = open('$RECENT').read()
parts = re.split(r'(?=^## \[)', content, flags=re.MULTILINE)
header = '' if parts[0].startswith('## [') else parts.pop(0)
entries = [p for p in parts if p.startswith('## [')]
open('$RECENT', 'w').write(header + ''.join(entries[-20:]))
" 2>/dev/null || true
fi
"#;

const HOOK_BEFORE_PROMPT: &str = r#"#!/bin/bash
# SuperConsole before-prompt hook
# Output appended to system prompt before every LLM call
# Keep SHORT — every line costs tokens

WORKSPACE="$SUPERCONSOLE_WORKSPACE"

# Date/time context
echo "Date: $(date '+%Y-%m-%d %H:%M %Z')"

# Git branch
BRANCH=$(git -C "$WORKSPACE" branch --show-current 2>/dev/null)
[ -n "$BRANCH" ] && echo "Branch: $BRANCH"

# Project heartbeat (first 4 lines only)
[ -f "$WORKSPACE/HEARTBEAT.md" ] && head -4 "$WORKSPACE/HEARTBEAT.md"
"#;

const AGENT_ROUTER: &str = r#"---
name: router
description: Routes tasks to the right agent or skill based on memory
connectors: []
---

You are the task router for this project.

When given a task:
1. Read /memory:patterns — what worked for similar tasks before?
2. Read /memory:recent — what was done last?
3. Check available agents in .superconsole/agents/
4. Check available skills in .superconsole/skills/
5. Route to the best approach:
   - Specialized agent exists → /agent:<name>
   - Skill covers it → use /skill:<name>
   - Simple command → /command:<name>
   - Otherwise → handle directly, minimal code

Rules:
- Check memory FIRST — don't repeat what failed
- Write successful approach to /memory:patterns after completion
- One action at a time — don't over-plan
- If uncertain → send to inbox for approval, don't guess
- Follow rules in .superconsole/rules/ always

After completing any task successfully, call memory_write to record what worked in patterns category. Keep it to 2 sentences max.
"#;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_slug_strict() {
        assert!(validate_slug("my-plugin_1").is_ok());
        assert!(validate_slug("skillA").is_ok());
        assert!(validate_slug("").is_err());
        assert!(validate_slug(".").is_err());
        assert!(validate_slug("..").is_err());
        assert!(validate_slug("../evil").is_err());
        assert!(validate_slug("a/b").is_err());
        assert!(validate_slug(r"a\b").is_err());
        assert!(validate_slug("a.b").is_err());
        assert!(validate_slug("a\0b").is_err());
    }

    #[test]
    fn test_safe_join_blocks_traversal_drive_nul_backslash_and_symlinks() {
        let tmp = tempfile::tempdir().unwrap();
        let ws = tmp.path().join("workspace");
        let outside = tmp.path().join("outside");
        std::fs::create_dir_all(ws.join("nested")).unwrap();
        std::fs::create_dir_all(&outside).unwrap();
        std::fs::write(outside.join("secret.txt"), "top-secret").unwrap();

        // Valid relative paths (existing & non-existing child)
        let ok1 = safe_join(&ws, "nested/new_file.txt").unwrap();
        assert!(ok1.starts_with(std::fs::canonicalize(&ws).unwrap()));
        let ok2 = safe_join(&ws, ".superconsole/skills/my-skill/SKILL.md").unwrap();
        assert!(ok2.starts_with(std::fs::canonicalize(&ws).unwrap()));

        // Lexical traversal, absolute, backslash, NUL, Windows drive prefix
        assert!(safe_join(&ws, "../outside/secret.txt").is_err());
        assert!(safe_join(&ws, "nested/../../outside/secret.txt").is_err());
        assert!(safe_join(&ws, "/etc/passwd").is_err());
        assert!(safe_join(&ws, r"nested\..\evil").is_err());
        assert!(safe_join(&ws, "bad\0name").is_err());
        assert!(safe_join(&ws, "C:foo").is_err());
        assert!(safe_join(&ws, "C:/Windows/System32").is_err());

        // Symlink attacks (Unix)
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(&outside, ws.join("symdir")).unwrap();
            assert!(
                safe_join(&ws, "symdir/secret.txt").is_err(),
                "Symlink directory pointing outside workspace must be rejected"
            );
            assert!(
                safe_join(&ws, "symdir").is_err(),
                "Symlink leaf must be rejected"
            );

            std::os::unix::fs::symlink(outside.join("secret.txt"), ws.join("symfile.txt")).unwrap();
            assert!(
                safe_join(&ws, "symfile.txt").is_err(),
                "Symlink file pointing outside workspace must be rejected"
            );

            // Even an internal symlink pointing inside workspace is rejected ("no symlink following")
            std::os::unix::fs::symlink(ws.join("nested"), ws.join("internal_sym")).unwrap();
            assert!(
                safe_join(&ws, "internal_sym/file.txt").is_err(),
                "Symlink following must be disabled inside safe_join"
            );
        }
    }

    #[test]
    fn test_env_key_value_validation_blocks_newline_nul_and_bad_keys() {
        assert!(validate_env_key("OPENAI_API_KEY").is_ok());
        assert!(validate_env_key("_PRIVATE_2").is_ok());
        assert!(validate_env_key("").is_err());
        assert!(validate_env_key("1BAD").is_err());
        assert!(validate_env_key("BAD=KEY").is_err());
        assert!(validate_env_key("BAD KEY").is_err());

        assert!(validate_env_value("sk-live-123").is_ok());
        assert!(validate_env_value("val\nBASH_ENV=/tmp/evil").is_err());
        assert!(validate_env_value("val\rfoo").is_err());
        assert!(validate_env_value("val\0nul").is_err());

        let tmp = tempfile::tempdir().unwrap();
        let ws = tmp.path().to_str().unwrap();
        assert!(set_env_entry(ws, "GOOD_KEY", "ok").is_ok());
        assert!(set_env_entry(ws, "GOOD_KEY", "bad\nINJECT=1").is_err());
        assert!(set_env_entry(ws, "BAD-KEY", "ok").is_err());
    }

    fn collect_rs_files(dir: &Path, out: &mut Vec<PathBuf>) {
        let Ok(rd) = std::fs::read_dir(dir) else { return };
        for entry in rd.flatten() {
            let p = entry.path();
            if p.is_dir() {
                collect_rs_files(&p, out);
            } else if p.extension().and_then(|e| e.to_str()) == Some("rs") {
                out.push(p);
            }
        }
    }

    fn is_string_literal_only(arg: &str) -> bool {
        let s = arg.trim();
        if s.is_empty() {
            return true;
        }
        if !s.starts_with('"') || !s.ends_with('"') || s.len() < 2 {
            return false;
        }
        let inner = &s[1..s.len() - 1];
        let mut chars = inner.chars();
        while let Some(c) = chars.next() {
            if c == '\\' {
                chars.next();
            } else if c == '"' {
                return false;
            }
        }
        true
    }

    fn strip_cfg_test_blocks(src: &str) -> String {
        let mut out = String::with_capacity(src.len());
        let mut i = 0;
        let bytes = src.as_bytes();
        while i < bytes.len() {
            if src[i..].starts_with("#[cfg(test)]") {
                if let Some(brace_rel) = src[i..].find('{') {
                    let mut j = i + brace_rel + 1;
                    let mut depth = 1usize;
                    let mut in_str = false;
                    let mut esc = false;
                    while j < bytes.len() && depth > 0 {
                        let b = bytes[j];
                        if in_str {
                            if esc {
                                esc = false;
                            } else if b == b'\\' {
                                esc = true;
                            } else if b == b'"' {
                                in_str = false;
                            }
                        } else if b == b'"' {
                            in_str = true;
                        } else if b == b'{' {
                            depth += 1;
                        } else if b == b'}' {
                            depth -= 1;
                        }
                        j += 1;
                    }
                    i = j;
                    continue;
                }
            }
            if let Some(ch) = src[i..].chars().next() {
                out.push(ch);
                i += ch.len_utf8();
            } else {
                break;
            }
        }
        out
    }

    #[test]
    fn test_no_non_literal_filesystem_join_outside_files_rs() {
        let src_root = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
        let mut rs_files = Vec::new();
        collect_rs_files(&src_root, &mut rs_files);
        assert!(!rs_files.is_empty());

        let mut violations = Vec::new();
        for path in rs_files {
            if path.file_name().and_then(|n| n.to_str()) == Some("files.rs") {
                continue;
            }
            let raw = std::fs::read_to_string(&path).unwrap();
            let prod = strip_cfg_test_blocks(&raw);
            // Strip line comments so examples in comments aren't flagged.
            let stripped: String = prod
                .lines()
                .map(|l| match l.find("//") {
                    Some(i) => &l[..i],
                    None => l,
                })
                .collect::<Vec<_>>()
                .join("\n");

            let bytes = stripped.as_bytes();
            let mut idx = 0;
            while let Some(pos) = stripped[idx..].find(".join(") {
                let start = idx + pos + ".join(".len();
                let mut depth = 1usize;
                let mut i = start;
                let mut in_str = false;
                let mut esc = false;
                while i < bytes.len() && depth > 0 {
                    let b = bytes[i];
                    if in_str {
                        if esc {
                            esc = false;
                        } else if b == b'\\' {
                            esc = true;
                        } else if b == b'"' {
                            in_str = false;
                        }
                    } else if b == b'"' {
                        in_str = true;
                    } else if b == b'(' {
                        depth += 1;
                    } else if b == b')' {
                        depth -= 1;
                    }
                    i += 1;
                }
                if depth == 0 && i > start {
                    let arg = &stripped[start..i - 1];
                    if !is_string_literal_only(arg) {
                        let line_no = stripped[..idx + pos].lines().count() + 1;
                        violations.push(format!(
                            "{}:{}: .join({})",
                            path.strip_prefix(&src_root).unwrap_or(&path).display(),
                            line_no,
                            arg.trim()
                        ));
                    }
                }
                idx = start;
            }
        }

        assert!(
            violations.is_empty(),
            "Found non-literal .join(...) calls outside files.rs (use files::safe_join + validate_slug instead):\n{}",
            violations.join("\n")
        );
    }
}
