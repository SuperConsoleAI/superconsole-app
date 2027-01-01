use super::*;
use rusqlite::OptionalExtension;

impl Db {
    const WORKSPACE_SELECT_COLS: &'static str = "id, name, path, cli, organization_id, org_id, created_at, project_id, default_run_mode, default_cli, default_provider, default_model, script_setup, script_run, script_teardown, script_auto_run, repo_url, description, env_files, is_active, is_public, show_usage, show_team, tagline, details, logo_url, image_url, slider, is_archived, COALESCE(root_kind, 'linked'), local_path_hint, COALESCE(trusted, 0), COALESCE(trusted_hashes, '{}')";

    fn workspace_from_row(r: &rusqlite::Row) -> rusqlite::Result<Workspace> {
        Ok(Workspace {
            id: r.get(0)?,
            name: r.get(1)?,
            path: r.get(2)?,
            cli: r.get(3)?,
            organization_id: r.get(4)?,
            org_id: r.get(5)?,
            created_at: r.get(6)?,
            project_id: r.get(7)?,
            default_run_mode: r.get(8)?,
            default_cli: r.get(9)?,
            default_provider: r.get(10)?,
            default_model: r.get::<_, Option<String>>(11)?.unwrap_or_default(),
            script_setup: r.get::<_, Option<String>>(12)?.unwrap_or_default(),
            script_run: r.get::<_, Option<String>>(13)?.unwrap_or_default(),
            script_teardown: r.get::<_, Option<String>>(14)?.unwrap_or_default(),
            script_auto_run: r.get::<_, Option<i64>>(15)?.map(|v| v != 0).unwrap_or(false),
            repo_url: r.get::<_, Option<String>>(16)?.unwrap_or_default(),
            description: r.get::<_, Option<String>>(17)?.unwrap_or_default(),
            env_files: r.get::<_, Option<String>>(18)?.unwrap_or_else(|| "[]".into()),
            is_active: r.get::<_, Option<i64>>(19)?.map(|v| v != 0).unwrap_or(true),
            is_public: r.get::<_, Option<i64>>(20)?.map(|v| v != 0).unwrap_or(false),
            show_usage: r.get::<_, Option<i64>>(21)?.map(|v| v != 0).unwrap_or(false),
            show_team: r.get::<_, Option<i64>>(22)?.map(|v| v != 0).unwrap_or(false),
            tagline: r.get::<_, Option<String>>(23)?,
            details: r.get::<_, Option<String>>(24)?,
            logo_url: r.get::<_, Option<String>>(25)?,
            image_url: r.get::<_, Option<String>>(26)?,
            slider: r.get::<_, Option<String>>(27)?.unwrap_or_else(|| "[]".into()),
            is_archived: r.get::<_, Option<i64>>(28)?.map(|v| v != 0).unwrap_or(false),
            root_kind: r.get::<_, Option<String>>(29)?.unwrap_or_else(|| "linked".into()),
            local_path_hint: r.get::<_, Option<String>>(30)?,
            trusted: r.get::<_, Option<i64>>(31)?.map(|v| v != 0).unwrap_or(false),
            trusted_hashes: r.get::<_, Option<String>>(32)?.unwrap_or_else(|| "{}".into()),
        })
    }

    pub fn list_organizations(&self) -> Result<Vec<Organization>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare("SELECT id, org_id, name, created_at FROM organizations ORDER BY name")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(Organization {
                    id: r.get(0)?,
                    org_id: r.get(1)?,
                    name: r.get(2)?,
                    created_at: r.get(3)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }

    pub fn get_organization(&self, id: i64) -> Result<Organization, String> {
        let conn = self.0.lock().unwrap();
        conn.query_row(
            "SELECT id, org_id, name, created_at FROM organizations WHERE id = ?1",
            [id],
            |r| {
                Ok(Organization {
                    id: r.get(0)?,
                    org_id: r.get(1)?,
                    name: r.get(2)?,
                    created_at: r.get(3)?,
                })
            },
        )
        .map_err(|e| e.to_string())
    }

    pub fn set_organization_org_id(&self, id: i64, org_id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE organizations SET org_id = ?1 WHERE id = ?2",
            rusqlite::params![org_id, id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn add_organization(&self, name: &str, org_id: Option<&str>) -> Result<Organization, String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO organizations (org_id, name) VALUES (?1, ?2)",
            rusqlite::params![org_id, name],
        )
        .map_err(|e| e.to_string())?;
        let id = conn.last_insert_rowid();
        conn.query_row(
            "SELECT id, org_id, name, created_at FROM organizations WHERE id = ?1",
            [id],
            |r| {
                Ok(Organization {
                    id: r.get(0)?,
                    org_id: r.get(1)?,
                    name: r.get(2)?,
                    created_at: r.get(3)?,
                })
            },
        )
        .map_err(|e| e.to_string())
    }

    pub fn list_workspaces(&self) -> Result<Vec<Workspace>, String> {
        let conn = self.0.lock().unwrap();
        let query = format!("SELECT {} FROM workspaces WHERE is_archived = 0 ORDER BY name", Self::WORKSPACE_SELECT_COLS);
        let mut stmt = conn
            .prepare(&query)
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], Self::workspace_from_row)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }

    pub fn add_workspace(
        &self,
        name: &str,
        path: &str,
        cli: &str,
        organization_id: i64,
        org_id: Option<&str>,
        project_id: Option<&str>,
    ) -> Result<Workspace, String> {
        let conn = self.0.lock().unwrap();
        let resolved_org_id: Option<String> = if let Some(o) = org_id.filter(|s| !s.is_empty()) {
            Some(o.to_string())
        } else {
            conn.query_row(
                "SELECT org_id FROM organizations WHERE id = ?1",
                [organization_id],
                |r| r.get(0),
            )
            .ok()
            .flatten()
        };

        let resolved_project_id = project_id.filter(|s| !s.is_empty());

        let existing: Option<(i64, bool)> = conn
            .query_row(
                "SELECT id, is_archived FROM workspaces WHERE path = ?1",
                [path],
                |r| Ok((r.get(0)?, r.get::<_, i64>(1)? != 0)),
            )
            .ok();

        let id = if let Some((existing_id, is_archived)) = existing {
            if is_archived {
                conn.execute(
                    "UPDATE workspaces SET name = ?1, cli = ?2, organization_id = ?3, org_id = ?4, project_id = ?5, is_archived = 0, is_active = 1 WHERE id = ?6",
                    rusqlite::params![name, cli, organization_id, resolved_org_id, resolved_project_id, existing_id],
                )
                .map_err(|e| e.to_string())?;
                existing_id
            } else {
                return Err(format!("Workspace with path '{}' already exists", path));
            }
        } else {
            conn.execute(
                "INSERT INTO workspaces (name, path, cli, organization_id, org_id, project_id, is_archived) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0)",
                rusqlite::params![name, path, cli, organization_id, resolved_org_id, resolved_project_id],
            )
            .map_err(|e| e.to_string())?;
            conn.last_insert_rowid()
        };

        let query = format!("SELECT {} FROM workspaces WHERE id = ?1", Self::WORKSPACE_SELECT_COLS);
        conn.query_row(
            &query,
            [id],
            Self::workspace_from_row,
        )
        .map_err(|e| e.to_string())
    }

    pub fn update_workspace_cli(&self, id: i64, cli: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute("UPDATE workspaces SET cli = ?1 WHERE id = ?2", (cli, id))
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    #[allow(clippy::too_many_arguments)]
    pub fn update_workspace(
        &self,
        id: i64,
        default_run_mode: &str,
        default_cli: &str,
        default_provider: &str,
        default_model: &str,
        script_setup: &str,
        script_run: &str,
        script_teardown: &str,
        script_auto_run: bool,
        repo_url: &str,
        description: &str,
        tagline: Option<&str>,
        details: Option<&str>,
        logo_url: Option<&str>,
        image_url: Option<&str>,
        slider: Option<&str>,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE workspaces SET
                default_run_mode = ?1, default_cli = ?2, default_provider = ?3,
                default_model = ?4, script_setup = ?5, script_run = ?6,
                script_teardown = ?7, script_auto_run = ?8, repo_url = ?9,
                description = ?10, tagline = ?11, details = ?12, logo_url = ?13,
                image_url = ?14, slider = COALESCE(?15, slider, '[]')
             WHERE id = ?16",
            rusqlite::params![
                default_run_mode,
                default_cli,
                default_provider,
                default_model.trim(),
                script_setup.trim(),
                script_run.trim(),
                script_teardown.trim(),
                script_auto_run as i64,
                repo_url.trim(),
                description.trim(),
                tagline.unwrap_or("").trim(),
                details.unwrap_or("").trim(),
                logo_url.unwrap_or("").trim(),
                image_url.unwrap_or("").trim(),
                slider.unwrap_or("[]").trim(),
                id,
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Apply cloud-synced project settings to the local workspace row matched by
    /// project_id. Env files and the workspace .env stay local and are untouched.
    #[allow(clippy::too_many_arguments)]
    pub fn update_workspace_settings_by_project(
        &self,
        project_id: &str,
        default_run_mode: &str,
        default_cli: &str,
        default_provider: &str,
        default_model: &str,
        script_setup: &str,
        script_run: &str,
        script_teardown: &str,
        script_auto_run: bool,
        repo_url: &str,
        description: &str,
        tagline: Option<&str>,
        details: Option<&str>,
        logo_url: Option<&str>,
        image_url: Option<&str>,
        slider: Option<&str>,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let prev_scripts: Option<(String, String, String)> = conn
            .query_row(
                "SELECT COALESCE(script_setup, ''), COALESCE(script_run, ''), COALESCE(script_teardown, '') FROM workspaces WHERE project_id = ?1 LIMIT 1",
                rusqlite::params![project_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .ok();
        let scripts_changed = prev_scripts.map_or(false, |(prev_setup, prev_run, prev_td)| {
            prev_setup.trim() != script_setup.trim()
                || prev_run.trim() != script_run.trim()
                || prev_td.trim() != script_teardown.trim()
        });
        conn.execute(
            "UPDATE workspaces SET
                default_run_mode = ?1, default_cli = ?2, default_provider = ?3,
                default_model = ?4, script_setup = ?5, script_run = ?6,
                script_teardown = ?7, script_auto_run = ?8, repo_url = ?9,
                description = ?10, tagline = ?11, details = ?12, logo_url = ?13,
                image_url = ?14, slider = COALESCE(?15, slider, '[]'),
                trusted = CASE WHEN ?17 = 1 THEN 0 ELSE trusted END
             WHERE project_id = ?16",
            rusqlite::params![
                default_run_mode,
                default_cli,
                default_provider,
                default_model.trim(),
                script_setup.trim(),
                script_run.trim(),
                script_teardown.trim(),
                script_auto_run as i64,
                repo_url.trim(),
                description.trim(),
                tagline.unwrap_or("").trim(),
                details.unwrap_or("").trim(),
                logo_url.unwrap_or("").trim(),
                image_url.unwrap_or("").trim(),
                slider.unwrap_or("[]").trim(),
                project_id,
                scripts_changed as i64,
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// P4-01 / P5-05: Read raw local trust flag + approved SHA-256 hash map for a workspace id.
    pub fn get_workspace_trust_state(&self, workspace_id: i64) -> Result<(bool, String, String, String, String, String), String> {
        let conn = self.0.lock().unwrap();
        conn.query_row(
            "SELECT COALESCE(trusted, 0), COALESCE(trusted_hashes, '{}'), path, COALESCE(script_setup, ''), COALESCE(script_run, ''), COALESCE(script_teardown, '')
             FROM workspaces WHERE id = ?1",
            rusqlite::params![workspace_id],
            |r| {
                Ok((
                    r.get::<_, i64>(0)? != 0,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, String>(3)?,
                    r.get::<_, String>(4)?,
                    r.get::<_, String>(5)?,
                ))
            },
        )
        .map_err(|e| e.to_string())
    }

    /// P4-01: Read raw local trust flag + approved SHA-256 hash map matched by workspace filesystem path.
    pub fn get_workspace_trust_by_path(&self, ws_path: &str) -> Result<(i64, bool, String, String, String, String), String> {
        let conn = self.0.lock().unwrap();
        let norm = ws_path.trim_end_matches('/');
        conn.query_row(
            "SELECT id, COALESCE(trusted, 0), COALESCE(trusted_hashes, '{}'), COALESCE(script_setup, ''), COALESCE(script_run, ''), COALESCE(script_teardown, '')
             FROM workspaces WHERE path = ?1 OR rtrim(path, '/') = ?2 LIMIT 1",
            rusqlite::params![ws_path, norm],
            |r| {
                Ok((
                    r.get::<_, i64>(0)?,
                    r.get::<_, i64>(1)? != 0,
                    r.get::<_, String>(2)?,
                    r.get::<_, String>(3)?,
                    r.get::<_, String>(4)?,
                    r.get::<_, String>(5)?,
                ))
            },
        )
        .map_err(|e| e.to_string())
    }

    /// P4-01: Store local-only Workspace Trust decision + approved SHA-256 snapshot.
    pub fn set_workspace_trust(&self, workspace_id: i64, trusted: bool, trusted_hashes_json: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE workspaces SET trusted = ?1, trusted_hashes = ?2 WHERE id = ?3",
            rusqlite::params![trusted as i64, trusted_hashes_json, workspace_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// P4-01 / P5-05: Compute current trust status verifying SHA-256 hashes of hooks, MCP servers & synced scripts.
    pub fn is_workspace_trusted_effective(&self, workspace_id: i64, ws_path: &str) -> bool {
        let Ok((trusted, hashes_json, db_path, script_setup, script_run, script_teardown)) =
            self.get_workspace_trust_state(workspace_id)
        else {
            return false;
        };
        if !trusted {
            return false;
        }
        let path_to_check = if ws_path.is_empty() { db_path } else { ws_path.to_string() };
        let info = crate::hooks::inspect_workspace_trust(
            workspace_id,
            &path_to_check,
            trusted,
            &hashes_json,
            &script_setup,
            &script_run,
            &script_teardown,
        );
        info.trusted && !info.requires_reapproval
    }

    pub fn set_workspace_slider(&self, id: i64, slider: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE workspaces SET slider = ?1 WHERE id = ?2",
            (slider, id),
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn set_workspace_env_files(&self, id: i64, env_files: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE workspaces SET env_files = ?1 WHERE id = ?2",
            (env_files, id),
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn remove_workspace(&self, id: i64) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE workspaces SET is_archived = 1, is_active = 0 WHERE id = ?1",
            [id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn create_worktree_record(
        &self,
        workspace_id: i64,
        project_id: Option<&str>,
        org_id: Option<&str>,
        branch: &str,
        base_branch: &str,
        path: &str,
    ) -> Result<WorktreeRecord, String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO worktrees (workspace_id, project_id, org_id, branch, base_branch, path, is_active, is_archived)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, 0)
             ON CONFLICT(path) DO UPDATE SET
                branch = excluded.branch,
                base_branch = excluded.base_branch,
                workspace_id = excluded.workspace_id,
                project_id = COALESCE(excluded.project_id, worktrees.project_id),
                org_id = COALESCE(excluded.org_id, worktrees.org_id),
                is_active = 1,
                is_archived = 0",
            rusqlite::params![
                workspace_id,
                project_id,
                org_id,
                branch,
                base_branch,
                path
            ],
        )
        .map_err(|e| e.to_string())?;

        conn.query_row(
            "SELECT id, workspace_id, project_id, org_id, branch, base_branch, path, is_locked, lock_reason, is_active, is_archived, created_at
             FROM worktrees WHERE path = ?1",
            [path],
            Self::worktree_record_from_row,
        )
        .map_err(|e| e.to_string())
    }

    pub fn list_worktree_records(&self, workspace_id: i64) -> Result<Vec<WorktreeRecord>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare(
                "SELECT id, workspace_id, project_id, org_id, branch, base_branch, path, is_locked, lock_reason, is_active, is_archived, created_at
                 FROM worktrees WHERE workspace_id = ?1 AND is_archived = 0 ORDER BY created_at DESC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([workspace_id], Self::worktree_record_from_row)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn delete_worktree_record(&self, workspace_id: i64, path: &str, hard_delete: bool) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let trimmed_path = path.trim_end_matches(['/', '\\']);
        let trailing_path = format!("{}/", trimmed_path);
        if hard_delete {
            conn.execute(
                "DELETE FROM worktrees WHERE workspace_id = ?1 AND (path = ?2 OR path = ?3 OR path = ?4)",
                rusqlite::params![workspace_id, path, trimmed_path, trailing_path],
            )
            .map_err(|e| e.to_string())?;
        } else {
            conn.execute(
                "UPDATE worktrees SET is_archived = 1, is_active = 0 WHERE workspace_id = ?1 AND (path = ?2 OR path = ?3 OR path = ?4)",
                rusqlite::params![workspace_id, path, trimmed_path, trailing_path],
            )
            .map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    fn worktree_record_from_row(r: &rusqlite::Row) -> rusqlite::Result<WorktreeRecord> {
        Ok(WorktreeRecord {
            id: r.get(0)?,
            workspace_id: r.get(1)?,
            project_id: r.get(2)?,
            org_id: r.get(3)?,
            branch: r.get(4)?,
            base_branch: r.get(5)?,
            path: r.get(6)?,
            is_locked: r.get::<_, i64>(7)? != 0,
            lock_reason: r.get(8)?,
            is_active: r.get::<_, i64>(9)? != 0,
            is_archived: r.get::<_, i64>(10)? != 0,
            created_at: r.get(11)?,
        })
    }

    const JOB_SELECT: &'static str =
        "SELECT id, workspace_id, name, command, schedule, enabled, last_run, next_run, \
         run_mode, run_config, trigger_type, trigger_config, allowed_connectors, \
         last_run_cost_usd, last_run_tokens, last_run_session_id, agent_id, user_id, \
         exit_condition, max_attempts, current_attempt, device_id, worktree_id, effort FROM jobs";

    fn job_from_row(r: &rusqlite::Row) -> rusqlite::Result<Job> {
        Ok(Job {
            id: r.get(0)?,
            workspace_id: r.get(1)?,
            name: r.get(2)?,
            command: r.get(3)?,
            schedule: r.get(4)?,
            enabled: r.get::<_, i64>(5)? != 0,
            last_run: r.get(6)?,
            next_run: r.get(7)?,
            run_mode: r.get(8)?,
            run_config: r.get(9)?,
            trigger_type: r.get(10)?,
            trigger_config: r.get(11)?,
            allowed_connectors: r.get(12)?,
            last_run_cost_usd: r.get::<_, f64>(13).unwrap_or(0.0),
            last_run_tokens: r.get::<_, i64>(14).unwrap_or(0),
            last_run_session_id: r.get(15).unwrap_or(None),
            agent_id: r.get(16).unwrap_or(None),
            user_id: r.get(17).unwrap_or(None),
            exit_condition: r.get(18).unwrap_or(None),
            max_attempts: r.get::<_, i64>(19).unwrap_or(1),
            current_attempt: r.get::<_, i64>(20).unwrap_or(0),
            device_id: r.get(21).unwrap_or(None),
            worktree_id: r.get(22).unwrap_or(None),
            effort: r.get::<_, String>(23).unwrap_or_default(),
        })
    }

    pub fn list_jobs(&self, workspace_id: i64) -> Result<Vec<Job>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare(&format!("{} WHERE workspace_id = ?1 ORDER BY name", Self::JOB_SELECT))
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([workspace_id], Self::job_from_row)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }

    pub fn due_jobs(&self, now: &str) -> Result<Vec<Job>, String> {
        let conn = self.0.lock().unwrap();
        let current_dev_id = Self::current_device_id_from_conn(&conn).unwrap_or_default();

        if current_dev_id.is_empty() {
            return Ok(Vec::new());
        }

        let mut stmt = conn
            .prepare(&format!("{} WHERE enabled = 1 AND next_run IS NOT NULL AND next_run <= ?1 AND device_id = ?2", Self::JOB_SELECT))
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([now, &current_dev_id], Self::job_from_row)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }

    pub fn get_job(&self, id: i64) -> Result<Job, String> {
        let conn = self.0.lock().unwrap();
        conn.query_row(
            &format!("{} WHERE id = ?1", Self::JOB_SELECT),
            [id],
            Self::job_from_row,
        )
        .map_err(|e| e.to_string())
    }

    #[allow(clippy::too_many_arguments)]
    pub fn add_job(
        &self,
        workspace_id: i64,
        name: &str,
        command: &str,
        schedule: &str,
        next_run: Option<&str>,
        run_mode: &str,
        run_config: &str,
        trigger_type: &str,
        trigger_config: &str,
        allowed_connectors: &str,
        exit_condition: Option<&str>,
        max_attempts: i64,
        worktree_id: Option<&str>,
        effort: Option<&str>,
    ) -> Result<Job, String> {
        let user_id = self.current_user_id();
        let current_dev_id = self.get_or_create_device_id();
        let conn = self.0.lock().unwrap();

        conn.execute(
            "INSERT INTO jobs (workspace_id, name, command, schedule, next_run, run_mode, run_config, trigger_type, trigger_config, allowed_connectors, exit_condition, max_attempts, user_id, device_id, worktree_id, effort) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, COALESCE(?16, ''))",
            rusqlite::params![workspace_id, name, command, schedule, next_run, run_mode, run_config, trigger_type, trigger_config, allowed_connectors, exit_condition, max_attempts, user_id, current_dev_id, worktree_id, effort],
        )
        .map_err(|e| e.to_string())?;
        let id = conn.last_insert_rowid();
        conn.query_row(
            &format!("{} WHERE id = ?1", Self::JOB_SELECT),
            [id],
            Self::job_from_row,
        )
        .map_err(|e| e.to_string())
    }

    #[allow(clippy::too_many_arguments)]
    pub fn update_job(
        &self,
        id: i64,
        name: &str,
        command: &str,
        schedule: &str,
        next_run: Option<&str>,
        run_mode: &str,
        run_config: &str,
        trigger_type: &str,
        trigger_config: &str,
        allowed_connectors: &str,
        exit_condition: Option<&str>,
        max_attempts: i64,
        worktree_id: Option<&str>,
        effort: Option<&str>,
    ) -> Result<Job, String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE jobs SET name = ?1, command = ?2, schedule = ?3, next_run = ?4, run_mode = ?5, \
             run_config = ?6, trigger_type = ?7, trigger_config = ?8, allowed_connectors = ?9, \
             exit_condition = ?10, max_attempts = ?11, \
             worktree_id = CASE WHEN ?12 IS NOT NULL THEN ?12 ELSE worktree_id END, \
             effort = CASE WHEN ?13 IS NOT NULL THEN ?13 ELSE effort END \
             WHERE id = ?14",
            rusqlite::params![name, command, schedule, next_run, run_mode, run_config, trigger_type, trigger_config, allowed_connectors, exit_condition, max_attempts, worktree_id, effort, id],
        )
        .map_err(|e| e.to_string())?;
        conn.query_row(
            &format!("{} WHERE id = ?1", Self::JOB_SELECT),
            [id],
            Self::job_from_row,
        )
        .map_err(|e| e.to_string())
    }

    pub fn set_job_device(&self, id: i64, device_id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE jobs SET device_id = ?1 WHERE id = ?2",
            rusqlite::params![device_id, id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn set_job_enabled(
        &self,
        id: i64,
        enabled: bool,
        next_run: Option<&str>,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE jobs SET enabled = ?1, next_run = ?2 WHERE id = ?3",
            (enabled as i64, next_run, id),
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn mark_job_ran(
        &self,
        id: i64,
        last_run: &str,
        next_run: Option<&str>,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE jobs SET last_run = ?1, next_run = ?2, current_attempt = 0 WHERE id = ?3",
            (last_run, next_run, id),
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Increment the current_attempt counter for a looping job.
    pub fn set_job_attempt(&self, job_id: i64, attempt: i64) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE jobs SET current_attempt = ?1 WHERE id = ?2",
            (attempt, job_id),
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Reset current_attempt to 0 (job completed or gave up).
    pub fn reset_job_attempt(&self, job_id: i64) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE jobs SET current_attempt = 0 WHERE id = ?1",
            [job_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Schedule a retry: set next_run to N seconds from now.
    pub fn set_job_next_run_relative(&self, job_id: i64, seconds: i64) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            &format!(
                "UPDATE jobs SET next_run = datetime('now', '+{} seconds') WHERE id = ?1",
                seconds
            ),
            [job_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Get the status of an inbox item (for inbox_approved exit condition).
    pub fn get_inbox_status(&self, inbox_id: i64) -> Result<String, String> {
        let conn = self.0.lock().unwrap();
        conn.query_row("SELECT status FROM inbox WHERE id = ?1", [inbox_id], |r| {
            r.get(0)
        })
        .map_err(|e| e.to_string())
    }

    pub fn delete_job(&self, id: i64) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute("DELETE FROM jobs WHERE id = ?1", [id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    // ── Task tracking (Builder backlog & delegation) ─────────────────────────

    const TASK_SELECT: &'static str = "SELECT id, workspace_id, title, description, status, priority, assignee, labels, \
                  source, external_id, target_mode, target_branch, session_id, created_at, updated_at, worktree_id, run_mode, \
                  default_cli, default_provider, default_model, effort, project_id, device_id, user_id \
                  FROM tasks";

    fn task_from_row(r: &rusqlite::Row) -> rusqlite::Result<Task> {
        Ok(Task {
            id: r.get(0)?,
            workspace_id: r.get(1)?,
            title: r.get(2)?,
            description: r.get(3)?,
            status: r.get(4)?,
            priority: r.get(5)?,
            assignee: r.get(6)?,
            labels: r.get(7)?,
            source: r.get(8)?,
            external_id: r.get(9)?,
            target_mode: r.get(10)?,
            target_branch: r.get(11)?,
            session_id: r.get(12)?,
            created_at: r.get(13)?,
            updated_at: r.get(14)?,
            worktree_id: r.get(15).unwrap_or(None),
            run_mode: r.get(16).unwrap_or_else(|_| "cli".into()),
            default_cli: r.get(17).unwrap_or_default(),
            default_provider: r.get(18).unwrap_or_default(),
            default_model: r.get(19).unwrap_or_default(),
            effort: r.get(20).unwrap_or_default(),
            project_id: r.get(21).ok(),
            device_id: r.get(22).ok(),
            user_id: r.get(23).ok(),
        })
    }

    pub fn list_tasks(&self, workspace_id: i64) -> Result<Vec<Task>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare(
                &format!(
                    "{} WHERE workspace_id = ?1 ORDER BY CASE priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 WHEN 'low' THEN 4 ELSE 5 END, id DESC",
                    Self::TASK_SELECT
                ),
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([workspace_id], Self::task_from_row)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn get_task(&self, id: i64) -> Result<Task, String> {
        let conn = self.0.lock().unwrap();
        conn.query_row(
            &format!("{} WHERE id = ?1", Self::TASK_SELECT),
            [id],
            Self::task_from_row,
        )
        .map_err(|e| e.to_string())
    }

    #[allow(clippy::too_many_arguments)]
    pub fn create_task(
        &self,
        workspace_id: i64,
        title: &str,
        description: &str,
        priority: &str,
        target_mode: &str,
        target_branch: Option<&str>,
        assignee: &str,
        labels: &str,
        worktree_id: Option<&str>,
        run_mode: Option<&str>,
        default_cli: Option<&str>,
        default_provider: Option<&str>,
        default_model: Option<&str>,
        effort: Option<&str>,
    ) -> Result<Task, String> {
        let conn = self.0.lock().unwrap();
        let project_id: Option<String> = conn.query_row(
            "SELECT project_id FROM workspaces WHERE id = ?1",
            [workspace_id],
            |r| r.get(0),
        ).ok();
        let device_id = Self::current_device_id_from_conn(&conn);
        let user_id = Self::current_user_id_from_conn(&conn);
        let rm = run_mode.unwrap_or("cli");
        let d_cli = default_cli.unwrap_or("");
        let d_prov = default_provider.unwrap_or("");
        let d_mod = default_model.unwrap_or("");
        let eff = effort.unwrap_or("");
        conn.execute(
            "INSERT INTO tasks (workspace_id, title, description, priority, target_mode, target_branch, assignee, labels, worktree_id, run_mode, default_cli, default_provider, default_model, effort, project_id, device_id, user_id) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)",
            rusqlite::params![workspace_id, title, description, priority, target_mode, target_branch, assignee, labels, worktree_id, rm, d_cli, d_prov, d_mod, eff, project_id, device_id, user_id],
        )
        .map_err(|e| e.to_string())?;
        let id = conn.last_insert_rowid();
        conn.query_row(
            &format!("{} WHERE id = ?1", Self::TASK_SELECT),
            [id],
            Self::task_from_row,
        )
        .map_err(|e| e.to_string())
    }

    pub fn update_task_status(&self, id: i64, status: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE tasks SET status = ?1, updated_at = datetime('now') WHERE id = ?2",
            rusqlite::params![status, id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn update_task_session(&self, id: i64, session_id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE tasks SET session_id = ?1, status = 'in_progress', updated_at = datetime('now') WHERE id = ?2",
            rusqlite::params![session_id, id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_task(&self, id: i64) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute("DELETE FROM tasks WHERE id = ?1", [id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Return all enabled jobs with a given trigger_type for this device.
    pub fn get_jobs_by_trigger_type(&self, trigger_type: &str) -> Vec<Job> {
        let current_dev_id = self.get_or_create_device_id();
        self.get_jobs_by_trigger_type_for_device(trigger_type, &current_dev_id)
    }

    /// Return all enabled jobs with a given trigger_type for a specific device.
    pub fn get_jobs_by_trigger_type_for_device(&self, trigger_type: &str, device_id: &str) -> Vec<Job> {
        if device_id.is_empty() {
            return Vec::new();
        }
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            &format!("{} WHERE enabled = 1 AND trigger_type = ?1 AND device_id = ?2", Self::JOB_SELECT),
        ) else {
            return Vec::new();
        };
        stmt.query_map([trigger_type, device_id], Self::job_from_row)
            .ok()
            .map(|rows| rows.filter_map(|r| r.ok()).collect())
            .unwrap_or_default()
    }

    /// Overwrite the trigger_config JSON for a job.
    /// Used by the email polling loop to persist last_checked timestamps.
    pub fn update_job_trigger_config(
        &self,
        job_id: i64,
        trigger_config: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE jobs SET trigger_config = ?1 WHERE id = ?2",
            rusqlite::params![trigger_config, job_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn add_inbox_item(
        &self,
        workspace_id: i64,
        job_id: Option<i64>,
        title: &str,
        output: &str,
    ) -> Result<i64, String> {
        let conn = self.0.lock().unwrap();
        let project_id: Option<String> = conn.query_row(
            "SELECT project_id FROM workspaces WHERE id = ?1",
            [workspace_id],
            |r| r.get(0),
        ).ok();
        let device_id = Self::current_device_id_from_conn(&conn);
        let user_id = Self::current_user_id_from_conn(&conn);
        let safe_title = Self::redact_sensitive_patterns(title);
        let safe_output = Self::redact_sensitive_patterns(output);
        Self::insert_inbox_conn(
            &conn,
            workspace_id,
            job_id,
            &safe_title,
            &safe_output,
            "unread",
            None,
            None,
            None,
            project_id.as_deref(),
            device_id.as_deref(),
            None,
            user_id.as_deref(),
        )?;
        Ok(conn.last_insert_rowid())
    }

    /// Canonical, secret-redacted `inbox` row insertion helper used across all code paths (`P2-02`).
    #[allow(clippy::too_many_arguments)]
    pub fn insert_inbox_conn(
        conn: &rusqlite::Connection,
        workspace_id: i64,
        job_id: Option<i64>,
        title: &str,
        output: &str,
        status: &str,
        created_at: Option<&str>,
        approval_id: Option<&str>,
        payload: Option<&str>,
        project_id: Option<&str>,
        device_id: Option<&str>,
        worktree_id: Option<&str>,
        user_id: Option<&str>,
    ) -> Result<i64, String> {
        let safe_title = Self::redact_sensitive_patterns(title);
        let safe_output = Self::redact_sensitive_patterns(output);
        let safe_payload = payload.map(Self::redact_sensitive_patterns);
        if let Some(ts) = created_at.filter(|s| !s.is_empty()) {
            conn.execute(
                "INSERT INTO inbox (workspace_id, job_id, title, output, status, created_at, approval_id, payload, project_id, worktree_id, device_id, user_id)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
                rusqlite::params![
                    workspace_id,
                    job_id,
                    safe_title,
                    safe_output,
                    status,
                    ts,
                    approval_id,
                    safe_payload,
                    project_id,
                    worktree_id,
                    device_id,
                    user_id
                ],
            )
            .map_err(|e| e.to_string())?;
        } else {
            conn.execute(
                "INSERT INTO inbox (workspace_id, job_id, title, output, status, approval_id, payload, project_id, worktree_id, device_id, user_id)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                rusqlite::params![
                    workspace_id,
                    job_id,
                    safe_title,
                    safe_output,
                    status,
                    approval_id,
                    safe_payload,
                    project_id,
                    worktree_id,
                    device_id,
                    user_id
                ],
            )
            .map_err(|e| e.to_string())?;
        }
        Ok(conn.last_insert_rowid())
    }

    pub fn list_inbox(&self) -> Result<Vec<InboxItem>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare("SELECT id, workspace_id, job_id, title, output, status, created_at, approval_id, project_id, worktree_id, device_id, user_id FROM inbox ORDER BY created_at DESC LIMIT 200")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(InboxItem {
                    id: r.get(0)?,
                    workspace_id: r.get(1)?,
                    job_id: r.get(2)?,
                    title: r.get(3)?,
                    output: r.get(4)?,
                    status: r.get(5)?,
                    created_at: r.get(6)?,
                    approval_id: r.get(7)?,
                    project_id: r.get(8).unwrap_or(None),
                    worktree_id: r.get(9).unwrap_or(None),
                    device_id: r.get(10).unwrap_or(None),
                    user_id: r.get(11).unwrap_or(None),
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }

    pub fn unread_count(&self) -> Result<i64, String> {
        let conn = self.0.lock().unwrap();
        conn.query_row(
            "SELECT COUNT(*) FROM inbox WHERE status = 'unread'",
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())
    }

    pub fn mark_inbox_read(&self, id: i64) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE inbox SET status = 'read' WHERE id = ?1 AND status = 'unread'",
            [id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn set_inbox_status(&self, id: i64, status: &str) -> Result<(), String> {
        if !["read", "approved", "rejected"].contains(&status) {
            return Err(format!("Invalid status '{}'", status));
        }
        let conn = self.0.lock().unwrap();
        conn.execute("UPDATE inbox SET status = ?1 WHERE id = ?2", (status, id))
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_inbox_item(&self, id: i64) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute("DELETE FROM inbox WHERE id = ?1", [id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_setting(&self, key: &str) -> Option<String> {
        let conn = self.0.lock().unwrap();
        if key == "api_token" {
            let stored: Option<String> = conn.query_row(
                "SELECT token FROM api_tokens WHERE name = 'http_trigger' OR name = 'default' ORDER BY id ASC LIMIT 1",
                [],
                |r| r.get(0),
            ).ok();
            return stored.and_then(|t| {
                if t.starts_with("sha256:") {
                    crate::remote::get_cached_http_trigger_token(&t)
                } else {
                    Some(t)
                }
            });
        }
        let current_uid = Self::current_user_id_from_conn(&conn);
        let raw_val: Option<String> = if let Some(ref uid) = current_uid {
            conn.query_row(
                "SELECT value FROM env_vars WHERE scope = 'account' AND (scope_id = ?1 OR scope_id = 'local') AND key = ?2 ORDER BY (scope_id = ?1) DESC LIMIT 1",
                rusqlite::params![uid, key],
                |r| r.get(0),
            )
            .ok()
        } else {
            conn.query_row(
                "SELECT value FROM env_vars WHERE scope = 'account' AND scope_id = 'local' AND key = ?1 ORDER BY rowid DESC LIMIT 1",
                [key],
                |r| r.get(0),
            )
            .ok()
        };
        raw_val.and_then(|v| {
            if crate::crypto::is_encrypted_env_value(&v) {
                let sid = current_uid.as_deref().unwrap_or("local");
                crate::crypto::decrypt_env_var(&v, "account", sid, key)
                    .or_else(|_| crate::crypto::decrypt_env_var(&v, "account", "local", key))
                    .ok()
            } else {
                Some(v)
            }
        })
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), String> {
        if key == "api_token" {
            let hashed = crate::db::hash_api_token(value);
            let masked = crate::db::mask_api_token(value);
            crate::remote::cache_http_trigger_token(&hashed, value);
            let conn = self.0.lock().unwrap();
            conn.execute(
                "INSERT INTO api_tokens (name, token, token_masked, description) VALUES ('http_trigger', ?1, ?2, 'Local HTTP trigger auth token')
                 ON CONFLICT(name) DO UPDATE SET token = ?1, token_masked = ?2",
                rusqlite::params![hashed, masked],
            )
            .map_err(|e| e.to_string())?;
            return Ok(());
        }
        let current_uid = self.current_user_id();
        let uid = current_uid.as_deref().unwrap_or("local");
        let is_secret = key == "telegram_token"
            || crate::files::key_is_secret(key)
            || key.ends_with("_token")
            || key.ends_with("_secret");
        self.set_env_var("account", uid, key, value, is_secret, Some(uid))
    }

    pub fn delete_setting(&self, key: &str) -> Result<(), String> {
        let current_uid = self.current_user_id();
        let uid = current_uid.as_deref().unwrap_or("local");
        self.delete_env_var("account", Some(uid), key)
    }

    pub fn all_settings(&self) -> Result<std::collections::HashMap<String, String>, String> {
        let conn = self.0.lock().unwrap();
        let current_uid = Self::current_user_id_from_conn(&conn);
        let (query, param): (String, Option<String>) = if let Some(uid) = current_uid {
            (
                "SELECT key, value FROM env_vars WHERE scope = 'account' AND (scope_id = ?1 OR scope_id = 'local')
                 ORDER BY (scope_id = ?1) ASC".to_string(),
                Some(uid),
            )
        } else {
            (
                "SELECT key, value FROM env_vars WHERE scope = 'account' AND scope_id = 'local' ORDER BY rowid ASC".to_string(),
                None,
            )
        };
        let mut stmt = conn.prepare(&query).map_err(|e| e.to_string())?;
        let mut map = std::collections::HashMap::new();
        if let Some(ref uid) = param {
            let mut rows = stmt.query([uid]).map_err(|e| e.to_string())?;
            while let Some(row) = rows.next().map_err(|e| e.to_string())? {
                let k: String = row.get(0).map_err(|e| e.to_string())?;
                let v: String = row.get(1).map_err(|e| e.to_string())?;
                if let Ok(v_plain) = crate::crypto::decrypt_env_var(&v, "account", uid, &k)
                    .or_else(|_| crate::crypto::decrypt_env_var(&v, "account", "local", &k))
                {
                    map.insert(k, v_plain);
                }
            }
        } else {
            let mut rows = stmt.query([]).map_err(|e| e.to_string())?;
            while let Some(row) = rows.next().map_err(|e| e.to_string())? {
                let k: String = row.get(0).map_err(|e| e.to_string())?;
                let v: String = row.get(1).map_err(|e| e.to_string())?;
                if let Ok(v_plain) = crate::crypto::decrypt_env_var(&v, "account", "local", &k) {
                    map.insert(k, v_plain);
                }
            }
        }
        if let Ok(token) = conn.query_row(
            "SELECT token FROM api_tokens WHERE name = 'http_trigger' OR name = 'default' ORDER BY id ASC LIMIT 1",
            [],
            |r| r.get::<_, String>(0),
        ) {
            if !token.trim().is_empty() {
                if token.starts_with("sha256:") {
                    if let Some(raw) = crate::remote::get_cached_http_trigger_token(&token) {
                        map.insert("api_token".to_string(), raw);
                    }
                } else {
                    map.insert("api_token".to_string(), token);
                }
            }
        }
        Ok(map)
    }

    pub fn get_env_vars(&self, scope: Option<&str>, scope_id: Option<&str>) -> Result<Vec<EnvVarRecord>, String> {
        let conn = self.0.lock().unwrap();
        let current_uid = Self::current_user_id_from_conn(&conn);

        let mut query = "SELECT id, scope, scope_id, key, value, is_secret, user_id, updated_by, created_at, updated_at FROM env_vars WHERE 1=1".to_string();
        let mut params: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();

        if let Some(s) = scope {
            query.push_str(" AND scope = ?");
            params.push(Box::new(s.to_string()));

            if s == "account" {
                if let Some(ref uid) = current_uid {
                    query.push_str(" AND (scope_id = ? OR scope_id = 'local')");
                    params.push(Box::new(uid.clone()));
                } else if let Some(sid) = scope_id {
                    query.push_str(" AND scope_id = ?");
                    params.push(Box::new(sid.to_string()));
                }
            } else if let Some(sid) = scope_id {
                query.push_str(" AND scope_id = ?");
                params.push(Box::new(sid.to_string()));
            }
        } else if let Some(sid) = scope_id {
            query.push_str(" AND scope_id = ?");
            params.push(Box::new(sid.to_string()));
        }
        query.push_str(" ORDER BY key ASC");

        let mut stmt = conn.prepare(&query).map_err(|e| e.to_string())?;
        let params_refs: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| p.as_ref()).collect();

        let rows = stmt
            .query_map(params_refs.as_slice(), |r| {
                let is_sec_int: i64 = r.get(5)?;
                let scope: String = r.get(1)?;
                let scope_id: String = r.get(2)?;
                let key: String = r.get(3)?;
                let val: String = r.get(4)?;
                let plain_val = crate::crypto::decrypt_env_var(&val, &scope, &scope_id, &key)
                    .map_err(|e| rusqlite::Error::FromSqlConversionFailure(4, rusqlite::types::Type::Text, Box::new(std::io::Error::other(e))))?;
                Ok(EnvVarRecord {
                    id: r.get(0)?,
                    scope,
                    scope_id,
                    key,
                    value: plain_val,
                    is_secret: is_sec_int != 0,
                    user_id: r.get(6)?,
                    updated_by: r.get(7)?,
                    created_at: r.get(8)?,
                    updated_at: r.get(9)?,
                })
            })
            .map_err(|e| e.to_string())?;

        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn set_env_var(
        &self,
        scope: &str,
        scope_id: &str,
        key: &str,
        value: &str,
        is_secret: bool,
        user_id: Option<&str>,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let is_sec_int = if is_secret { 1 } else { 0 };
        let active_user = Self::current_user_id_from_conn(&conn);
        let uid = user_id
            .filter(|u| !u.trim().is_empty() && *u != "local" && *u != "Local")
            .or(active_user.as_deref())
            .unwrap_or("local");

        let effective_sid = if scope == "account" && (scope_id == "local" || scope_id.trim().is_empty()) {
            active_user.as_deref().unwrap_or("local")
        } else {
            scope_id
        };

        // Skip write ONLY if existing row is already encrypted, decrypts to the same value, and is_secret matches.
        if let Ok((existing_val, existing_sec)) = conn.query_row(
            "SELECT value, is_secret FROM env_vars WHERE scope = ?1 AND scope_id = ?2 AND key = ?3",
            [scope, effective_sid, key],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)),
        ) {
            if crate::crypto::is_encrypted_env_value(&existing_val) {
                if let Ok(existing_plain) = crate::crypto::decrypt_env_var(&existing_val, scope, effective_sid, key) {
                    if existing_plain == value && (existing_sec != 0) == is_secret {
                        return Ok(());
                    }
                }
            }
        }

        // Encrypt value before writing to SQLite (P1-07: never store plaintext env_vars or skip
        // encryption if user input happens to begin with an `enc:` prefix).
        let enc_value = crate::crypto::encrypt_env_var_or_local(value, scope, effective_sid, key)?;

        // Single-statement upsert: the UNIQUE constraint on (scope, scope_id, key) guarantees
        // exactly one row per key regardless of repeated writes or race conditions.
        conn.execute(
            "INSERT INTO env_vars (scope, scope_id, key, value, is_secret, user_id, updated_by, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6, datetime('now'), datetime('now'))
             ON CONFLICT(scope, scope_id, key) DO UPDATE SET
               value      = excluded.value,
               is_secret  = excluded.is_secret,
               user_id    = COALESCE(NULLIF(env_vars.user_id, ''), NULLIF(env_vars.user_id, 'local'), NULLIF(env_vars.user_id, 'system'), excluded.user_id),
               updated_by = excluded.updated_by,
               updated_at = datetime('now')",
            rusqlite::params![scope, effective_sid, key, enc_value, is_sec_int, uid],
        )
        .map_err(|e| e.to_string())?;

        // If we just wrote with a real user UUID as scope_id, delete any stale 'local' row
        // for the same key — and vice versa. This prevents the split where device_id exists
        // under BOTH (account, 'local', key) AND (account, user_uuid, key).
        if scope == "account" && effective_sid != "local" {
            let _ = conn.execute(
                "DELETE FROM env_vars WHERE scope = 'account' AND scope_id = 'local' AND key = ?1",
                rusqlite::params![key],
            );
        }

        Ok(())
    }

    pub fn delete_env_var(&self, scope: &str, scope_id: Option<&str>, key: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let active_user = Self::current_user_id_from_conn(&conn);
        if scope == "account" {
            if let Some(ref uid) = active_user {
                conn.execute(
                    "DELETE FROM env_vars WHERE scope = 'account' AND (scope_id = ?1 OR scope_id = 'local') AND key = ?2",
                    rusqlite::params![uid, key],
                )
            } else {
                let sid = scope_id.unwrap_or("local");
                conn.execute(
                    "DELETE FROM env_vars WHERE scope = 'account' AND (scope_id = ?1 OR scope_id = 'local') AND key = ?2",
                    rusqlite::params![sid, key],
                )
            }
        } else {
            let sid = scope_id.unwrap_or("local");
            conn.execute(
                "DELETE FROM env_vars WHERE scope = ?1 AND scope_id = ?2 AND key = ?3",
                rusqlite::params![scope, sid, key],
            )
        }
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_account_env_pairs(&self) -> Vec<(String, String)> {
        let conn = match self.0.lock() {
            Ok(c) => c,
            Err(_) => return Vec::new(),
        };
        let active_user = Self::current_user_id_from_conn(&conn);
        let (query, param): (String, Option<String>) = if let Some(uid) = active_user {
            (
                "SELECT key, value FROM env_vars WHERE scope = 'account' AND (scope_id = ?1 OR scope_id = 'local')
                 AND key NOT IN ('account_env_files', 'default_chat_provider', 'default_chat_model', 'telegram_token', 'telegram_chat_id', 'http_enabled', 'http_port', 'api_token')
                 ORDER BY (scope_id = ?1) ASC, key ASC".to_string(),
                Some(uid),
            )
        } else {
            (
                "SELECT key, value FROM env_vars WHERE scope = 'account' AND scope_id = 'local'
                 AND key NOT IN ('account_env_files', 'default_chat_provider', 'default_chat_model', 'telegram_token', 'telegram_chat_id', 'http_enabled', 'http_port', 'api_token')
                 ORDER BY key ASC".to_string(),
                None,
            )
        };
        let mut stmt = match conn.prepare(&query) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let mut pairs = Vec::new();
        if let Some(ref uid) = param {
            if let Ok(mut rows) = stmt.query([uid]) {
                while let Ok(Some(row)) = rows.next() {
                    if let (Ok(k), Ok(v)) = (row.get::<_, String>(0), row.get::<_, String>(1)) {
                        match crate::crypto::decrypt_env_var(&v, "account", uid, &k)
                            .or_else(|_| crate::crypto::decrypt_env_var(&v, "account", "local", &k))
                        {
                            Ok(plain_v) => pairs.push((k, plain_v)),
                            Err(e) => eprintln!("[env_vars] Skipping undecryptable account env '{}': {}", k, e),
                        }
                    }
                }
            }
        } else {
            if let Ok(mut rows) = stmt.query([]) {
                while let Ok(Some(row)) = rows.next() {
                    if let (Ok(k), Ok(v)) = (row.get::<_, String>(0), row.get::<_, String>(1)) {
                        match crate::crypto::decrypt_env_var(&v, "account", "local", &k) {
                            Ok(plain_v) => pairs.push((k, plain_v)),
                            Err(e) => eprintln!("[env_vars] Skipping undecryptable local env '{}': {}", k, e),
                        }
                    }
                }
            }
        }
        pairs
    }

    pub fn find_workspace_by_name(&self, name: &str) -> Result<Workspace, String> {
        let conn = self.0.lock().unwrap();
        let query = format!("SELECT {} FROM workspaces WHERE LOWER(name) = LOWER(?1)", Self::WORKSPACE_SELECT_COLS);
        conn.query_row(
            &query,
            [name],
            Self::workspace_from_row,
        )
        .map_err(|_| format!("No workspace named '{}'", name))
    }

    pub fn get_workspace_project_id(&self, id: i64) -> Option<String> {
        let conn = self.0.lock().unwrap();
        conn.query_row(
            "SELECT project_id FROM workspaces WHERE id = ?1",
            [id],
            |r| r.get::<_, Option<String>>(0),
        )
        .ok()
        .flatten()
    }

    pub fn get_or_create_workspace_project_id(&self, id: i64) -> Result<String, String> {
        if let Some(existing) = self.get_workspace_project_id(id) {
            if !existing.trim().is_empty() {
                return Ok(existing);
            }
        }
        let new_id = ulid::Ulid::new().to_string();
        self.set_workspace_project_id(id, &new_id)?;
        Ok(new_id)
    }

    pub fn get_scoped_env_pairs(&self, scope: &str, scope_id: &str) -> Vec<(String, String)> {
        let conn = match self.0.lock() {
            Ok(c) => c,
            Err(_) => return Vec::new(),
        };
        let mut stmt = match conn.prepare(
            "SELECT key, value FROM env_vars WHERE scope = ?1 AND scope_id = ?2 ORDER BY key ASC"
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let rows = stmt.query_map(rusqlite::params![scope, scope_id], |r| {
            let k: String = r.get(0)?;
            let v: String = r.get(1)?;
            Ok((k, v))
        });
        match rows {
            Ok(iter) => iter
                .flatten()
                .filter_map(|(k, v)| match crate::crypto::decrypt_env_var(&v, scope, scope_id, &k) {
                    Ok(plain_v) => Some((k, plain_v)),
                    Err(e) => {
                        eprintln!("[env_vars] Skipping undecryptable {} env '{}': {}", scope, k, e);
                        None
                    }
                })
                .collect(),
            Err(_) => Vec::new(),
        }
    }

    #[allow(dead_code)]
    pub fn set_workspace_project_id(&self, id: i64, project_id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE workspaces SET project_id = ?1 WHERE id = ?2",
            (project_id, id),
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn set_workspace_cloud_link(&self, id: i64, project_id: &str, org_id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE workspaces SET project_id = ?1, org_id = ?2 WHERE id = ?3",
            (project_id, org_id, id),
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    #[allow(dead_code)]
    pub fn set_workspace_org_id(&self, id: i64, org_id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE workspaces SET org_id = ?1 WHERE id = ?2",
            (org_id, id),
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn sync_organizations_from_cloud_identity(&self) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let raw_payload: Option<String> = conn
            .query_row("SELECT payload FROM cloud_identity WHERE id = 1", [], |r| r.get(0))
            .ok();
        let Some(raw) = raw_payload else {
            return Ok(());
        };
        let json = if raw.starts_with(crate::crypto::ENV_VAR_PREFIX) {
            let Ok(dec) = crate::crypto::decrypt_env_var(&raw, "account", "cloud_identity", "payload") else {
                return Ok(());
            };
            dec
        } else {
            raw
        };
        let Ok(v) = serde_json::from_str::<serde_json::Value>(&json) else {
            return Ok(());
        };
        let Some(orgs) = v["orgs"].as_array() else {
            return Ok(());
        };

        for org in orgs {
            let Some(org_id) = org["id"].as_str().filter(|s| !s.is_empty()) else { continue; };
            let Some(name) = org["name"].as_str().filter(|s| !s.is_empty()) else { continue; };

            let existing_by_name: Option<i64> = conn
                .query_row("SELECT id FROM organizations WHERE LOWER(name) = LOWER(?1)", [name], |r| r.get(0))
                .ok();
            let existing_by_org_id: Option<i64> = conn
                .query_row("SELECT id FROM organizations WHERE org_id = ?1", [org_id], |r| r.get(0))
                .ok();

            if let Some(id) = existing_by_name {
                let _ = conn.execute(
                    "UPDATE organizations SET org_id = ?1 WHERE id = ?2",
                    rusqlite::params![org_id, id],
                );
            } else if let Some(id) = existing_by_org_id {
                let _ = conn.execute(
                    "UPDATE organizations SET name = ?1 WHERE id = ?2",
                    rusqlite::params![name, id],
                );
            } else {
                let _ = conn.execute(
                    "INSERT INTO organizations (org_id, name) VALUES (?1, ?2)",
                    rusqlite::params![org_id, name],
                );
            }
        }

        // Auto-assign workspaces.org_id where matching organizations.org_id is present
        let _ = conn.execute(
            "UPDATE workspaces
             SET org_id = (SELECT org_id FROM organizations WHERE organizations.id = workspaces.organization_id)
             WHERE (workspaces.org_id IS NULL OR workspaces.org_id = '')
               AND EXISTS (SELECT 1 FROM organizations WHERE organizations.id = workspaces.organization_id AND org_id IS NOT NULL AND org_id != '');",
            [],
        );

        Ok(())
    }

    pub fn set_cloud_identity(&self, payload: &str) -> Result<(), String> {
        let active_uid = {
            let conn = self.0.lock().unwrap();
            conn.execute(
                "INSERT INTO cloud_identity (id, payload) VALUES (1, ?1)
                 ON CONFLICT(id) DO UPDATE SET payload = excluded.payload",
                [payload],
            )
            .map_err(|e| e.to_string())?;
            Self::current_user_id_from_conn(&conn)
        };
        let _ = self.sync_organizations_from_cloud_identity();
        if let Ok(info) = serde_json::from_str::<crate::auth::AuthInfo>(payload) {
            let _ = self.upsert_cached_user_from_auth_user(&info.user);
        }
        if let Some(uid) = active_uid {
            let conn = self.0.lock().unwrap();
            // P1-07: re-encrypt and re-scope local env_vars cleanly (never mutate scope_id in SQL without re-encrypting AAD)
            let _ = crate::db::schema::localdb::rescope_local_env_vars_to_user(&conn, &uid);
            let _ = conn.execute(
                "UPDATE env_vars
                 SET user_id = CASE WHEN user_id IN ('local', 'Local', 'system') OR user_id IS NULL THEN ?1 ELSE user_id END,
                     updated_by = ?1
                 WHERE scope = 'account' AND scope_id = ?1 AND user_id IN ('local', 'Local', 'system')",
                [&uid],
            );
        }
        Ok(())
    }

    pub fn get_cloud_identity(&self) -> Option<String> {
        let conn = self.0.lock().ok()?;
        let raw: String = conn
            .query_row("SELECT payload FROM cloud_identity WHERE id = 1", [], |r| {
                r.get(0)
            })
            .ok()?;
        if raw.starts_with(crate::crypto::ENV_VAR_PREFIX) {
            crate::crypto::decrypt_env_var(&raw, "account", "cloud_identity", "payload").ok()
        } else {
            Some(raw)
        }
    }

    pub fn current_user_id_from_conn(conn: &rusqlite::Connection) -> Option<String> {
        let raw: String = conn
            .query_row("SELECT payload FROM cloud_identity WHERE id = 1", [], |r| r.get(0))
            .ok()?;
        let payload = if raw.starts_with(crate::crypto::ENV_VAR_PREFIX) {
            crate::crypto::decrypt_env_var(&raw, "account", "cloud_identity", "payload").ok()?
        } else {
            raw
        };
        let v: serde_json::Value = serde_json::from_str(&payload).ok()?;
        v["user"]["id"].as_str().map(String::from)
    }

    pub fn current_device_id_from_conn(conn: &rusqlite::Connection) -> Option<String> {
        conn.query_row(
            "SELECT scope_id, value FROM env_vars WHERE scope = 'account' AND key = 'device_id' ORDER BY id DESC LIMIT 1",
            [],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
        )
        .ok()
        .and_then(|(sid, v)| {
            if crate::crypto::is_encrypted_env_value(&v) {
                crate::crypto::decrypt_env_var(&v, "account", &sid, "device_id")
                    .or_else(|_| crate::crypto::decrypt_env_var(&v, "account", "local", "device_id"))
                    .ok()
            } else {
                Some(v)
            }
        })
        .filter(|s| !s.is_empty() && !crate::crypto::is_encrypted_env_value(s))
        .or_else(|| {
            conn.query_row(
                "SELECT id FROM devices WHERE is_current_machine = 1 AND id NOT LIKE 'enc:%' LIMIT 1",
                [],
                |r| r.get(0),
            )
            .ok()
        })
    }

    pub fn current_user_id(&self) -> Option<String> {
        let conn = self.0.lock().ok()?;
        Self::current_user_id_from_conn(&conn)
    }

    pub fn clear_cloud_identity(&self) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute("DELETE FROM cloud_identity WHERE id = 1", [])
            .map_err(|e| e.to_string())?;
        let _ = conn.execute("DELETE FROM users", []);
        Ok(())
    }

    pub fn upsert_cached_user_from_auth_user(&self, user: &crate::auth::AuthUser) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO users (id, workos_id, email, username, full_name, name, avatar_url, logo_url, banner, bio, social, theme, is_active, is_public, show_team, show_projects, show_usage, off_platform, go_local, presets, leaderboard, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, datetime('now'))
             ON CONFLICT(id) DO UPDATE SET
                workos_id = excluded.workos_id,
                email = excluded.email,
                username = excluded.username,
                full_name = excluded.full_name,
                name = excluded.name,
                avatar_url = excluded.avatar_url,
                logo_url = excluded.logo_url,
                banner = excluded.banner,
                bio = excluded.bio,
                social = excluded.social,
                theme = excluded.theme,
                is_active = excluded.is_active,
                is_public = excluded.is_public,
                show_team = excluded.show_team,
                show_projects = excluded.show_projects,
                show_usage = excluded.show_usage,
                off_platform = excluded.off_platform,
                go_local = excluded.go_local,
                presets = excluded.presets,
                leaderboard = excluded.leaderboard,
                updated_at = datetime('now')",
            rusqlite::params![
                user.id,
                user.workos_id,
                user.email,
                user.username,
                user.full_name,
                user.name,
                user.avatar_url,
                user.logo_url,
                user.banner,
                user.bio,
                user.social,
                user.theme,
                user.is_active,
                user.is_public,
                user.show_team,
                user.show_projects,
                user.show_usage,
                user.off_platform,
                user.go_local,
                user.presets,
                user.leaderboard,
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Wipe all locally cached cloud data. Used on sign-out and before a fresh
    /// startup sync so a previous user's data never lingers on the machine.
    /// NOTE: `agents` is NOT wiped — it is a working index, not a cloud cache.
    pub fn clear_cloud_cache(&self) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute_batch(
            "DELETE FROM project_llm_keys;
             DELETE FROM org_llm_keys;
             DELETE FROM account_llm_keys;
             DELETE FROM project_connectors;
             DELETE FROM org_connectors;
             DELETE FROM account_connectors;
             DELETE FROM project_org_cache;
             DELETE FROM project_usage;
             DELETE FROM org_usage;
             DELETE FROM account_usage;
             DELETE FROM user_usage;",
        )
        .map_err(|e| e.to_string())
    }
    pub fn replace_cached_llm_keys(
        &self,
        scope: &str,
        scope_id: &str,
        keys: &[CachedLlmKey],
        synced_at: &str,
    ) -> Result<(), String> {
        let mut conn = self.0.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;

        match scope {
            "project" => {
                let _ = tx.execute("DELETE FROM project_llm_keys WHERE project_id = ?1", [scope_id]);
                for k in keys {
                    let _ = tx.execute(
                        "INSERT INTO project_llm_keys (project_id, provider, credentials_encrypted, base_url, model, effort, extra_env, synced_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                        rusqlite::params![scope_id, k.provider, k.credentials_encrypted, k.base_url, k.model, k.effort, k.extra_env, synced_at],
                    );
                }
            }
            "org" => {
                let _ = tx.execute("DELETE FROM org_llm_keys WHERE org_id = ?1", [scope_id]);
                for k in keys {
                    let _ = tx.execute(
                        "INSERT INTO org_llm_keys (org_id, provider, credentials_encrypted, base_url, model, effort, extra_env, synced_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                        rusqlite::params![scope_id, k.provider, k.credentials_encrypted, k.base_url, k.model, k.effort, k.extra_env, synced_at],
                    );
                }
            }
            "account" => {
                let _ = tx.execute("DELETE FROM account_llm_keys WHERE user_id = ?1", [scope_id]);
                for k in keys {
                    let _ = tx.execute(
                        "INSERT INTO account_llm_keys (user_id, provider, credentials_encrypted, base_url, model, effort, extra_env, synced_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                        rusqlite::params![scope_id, k.provider, k.credentials_encrypted, k.base_url, k.model, k.effort, k.extra_env, synced_at],
                    );
                }
            }
            _ => {}
        }

        tx.commit().map_err(|e| e.to_string())
    }

    pub fn upsert_cached_llm_key(
        &self,
        scope: &str,
        scope_id: &str,
        key: &CachedLlmKey,
        synced_at: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        match scope {
            "project" => {
                conn.execute(
                    "INSERT INTO project_llm_keys (project_id, provider, credentials_encrypted, base_url, model, effort, extra_env, synced_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
                     ON CONFLICT(project_id, provider) DO UPDATE SET
                       credentials_encrypted = COALESCE(excluded.credentials_encrypted, project_llm_keys.credentials_encrypted),
                       base_url = excluded.base_url,
                       model = excluded.model,
                       effort = excluded.effort,
                       extra_env = excluded.extra_env,
                       synced_at = excluded.synced_at",
                    rusqlite::params![scope_id, key.provider, key.credentials_encrypted, key.base_url, key.model, key.effort, key.extra_env, synced_at],
                ).map_err(|e| e.to_string())?;
            }
            "org" => {
                conn.execute(
                    "INSERT INTO org_llm_keys (org_id, provider, credentials_encrypted, base_url, model, effort, extra_env, synced_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
                     ON CONFLICT(org_id, provider) DO UPDATE SET
                       credentials_encrypted = COALESCE(excluded.credentials_encrypted, org_llm_keys.credentials_encrypted),
                       base_url = excluded.base_url,
                       model = excluded.model,
                       effort = excluded.effort,
                       extra_env = excluded.extra_env,
                       synced_at = excluded.synced_at",
                    rusqlite::params![scope_id, key.provider, key.credentials_encrypted, key.base_url, key.model, key.effort, key.extra_env, synced_at],
                ).map_err(|e| e.to_string())?;
            }
            "account" => {
                conn.execute(
                    "INSERT INTO account_llm_keys (user_id, provider, credentials_encrypted, base_url, model, effort, extra_env, synced_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
                     ON CONFLICT(user_id, provider) DO UPDATE SET
                       credentials_encrypted = COALESCE(excluded.credentials_encrypted, account_llm_keys.credentials_encrypted),
                       base_url = excluded.base_url,
                       model = excluded.model,
                       effort = excluded.effort,
                       extra_env = excluded.extra_env,
                       synced_at = excluded.synced_at",
                    rusqlite::params![scope_id, key.provider, key.credentials_encrypted, key.base_url, key.model, key.effort, key.extra_env, synced_at],
                ).map_err(|e| e.to_string())?;
            }
            _ => {}
        }
        Ok(())
    }

    pub fn delete_cached_llm_key(
        &self,
        scope: &str,
        scope_id: &str,
        provider: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        match scope {
            "project" => {
                let _ = conn.execute(
                    "DELETE FROM project_llm_keys WHERE project_id = ?1 AND provider = ?2",
                    rusqlite::params![scope_id, provider],
                );
            }
            "org" => {
                let _ = conn.execute(
                    "DELETE FROM org_llm_keys WHERE org_id = ?1 AND provider = ?2",
                    rusqlite::params![scope_id, provider],
                );
            }
            "account" => {
                let _ = conn.execute(
                    "DELETE FROM account_llm_keys WHERE user_id = ?1 AND provider = ?2",
                    rusqlite::params![scope_id, provider],
                );
            }
            _ => {}
        }
        Ok(())
    }

    pub fn get_cached_llm_keys(&self, scope: &str, scope_id: &str) -> Vec<CachedLlmKey> {
        let conn = self.0.lock().unwrap();
        let query_res: rusqlite::Result<Vec<CachedLlmKey>> = match scope {
            "project" => {
                if let Ok(mut stmt) = conn.prepare(
                    "SELECT provider, credentials_encrypted, base_url, model, effort, extra_env
                     FROM project_llm_keys WHERE project_id = ?1 ORDER BY provider",
                ) {
                    stmt.query_map([scope_id], |r| {
                        Ok(CachedLlmKey {
                            provider: r.get(0)?,
                            credentials_encrypted: r.get(1)?,
                            base_url: r.get(2)?,
                            model: r.get(3)?,
                            effort: r.get(4)?,
                            extra_env: r.get(5)?,
                        })
                    }).map(|iter| iter.flatten().collect())
                } else {
                    Ok(Vec::new())
                }
            }
            "org" => {
                if let Ok(mut stmt) = conn.prepare(
                    "SELECT provider, credentials_encrypted, base_url, model, effort, extra_env
                     FROM org_llm_keys WHERE org_id = ?1 ORDER BY provider",
                ) {
                    stmt.query_map([scope_id], |r| {
                        Ok(CachedLlmKey {
                            provider: r.get(0)?,
                            credentials_encrypted: r.get(1)?,
                            base_url: r.get(2)?,
                            model: r.get(3)?,
                            effort: r.get(4)?,
                            extra_env: r.get(5)?,
                        })
                    }).map(|iter| iter.flatten().collect())
                } else {
                    Ok(Vec::new())
                }
            }
            "account" => {
                if let Ok(mut stmt) = conn.prepare(
                    "SELECT provider, credentials_encrypted, base_url, model, effort, extra_env
                     FROM account_llm_keys WHERE user_id = ?1 ORDER BY provider",
                ) {
                    stmt.query_map([scope_id], |r| {
                        Ok(CachedLlmKey {
                            provider: r.get(0)?,
                            credentials_encrypted: r.get(1)?,
                            base_url: r.get(2)?,
                            model: r.get(3)?,
                            effort: r.get(4)?,
                            extra_env: r.get(5)?,
                        })
                    }).map(|iter| iter.flatten().collect())
                } else {
                    Ok(Vec::new())
                }
            }
            _ => Ok(Vec::new()),
        };

        query_res.unwrap_or_default()
    }

    fn encrypt_cli_extra_env(raw: &Option<String>, scope: &str, scope_id: &str, cli: &str) -> Result<Option<String>, String> {
        let Some(val) = raw.as_deref() else {
            return Ok(None);
        };
        if val.trim().is_empty() {
            return Ok(None);
        }
        let key = format!("cli:{}:extra_env", cli.trim().to_ascii_lowercase());
        crate::crypto::encrypt_env_var_or_local(val, scope, scope_id, &key).map(Some)
    }

    fn decrypt_cli_extra_env(raw: Option<String>, scope: &str, scope_id: &str, cli: &str) -> Option<String> {
        let val = raw?;
        if val.trim().is_empty() {
            return None;
        }
        if crate::crypto::is_encrypted_env_value(&val) {
            let key = format!("cli:{}:extra_env", cli.trim().to_ascii_lowercase());
            crate::crypto::decrypt_env_var(&val, scope, scope_id, &key)
                .or_else(|_| {
                    if scope == "account" {
                        crate::crypto::decrypt_env_var(&val, "account", "local", &key)
                    } else {
                        Err("decrypt failed".to_string())
                    }
                })
                .ok()
        } else {
            Some(val)
        }
    }

    pub fn get_cli_runner_configs(&self, scope: &str, scope_id: &str) -> Vec<CliRunnerConfig> {
        let conn = self.0.lock().unwrap();
        let query_res: rusqlite::Result<Vec<CliRunnerConfig>> = match scope {
            "project" => {
                if let Ok(mut stmt) = conn.prepare(
                    "SELECT cli, user_id, label, model, effort, command, prompt_args, resume_args, fork_args, prompt_transport, hooks_enabled, extra_env, custom_args, order_index, is_enabled, updated_by, updated_at
                     FROM project_cli WHERE project_id = ?1 ORDER BY order_index ASC, cli ASC"
                ) {
                    stmt.query_map([scope_id], |r| {
                        let cli: String = r.get(0)?;
                        let raw_extra: Option<String> = r.get(11)?;
                        let extra_env = Self::decrypt_cli_extra_env(raw_extra, "project", scope_id, &cli);
                        Ok(CliRunnerConfig {
                            cli,
                            user_id: r.get(1)?,
                            label: r.get(2)?,
                            model: r.get(3)?,
                            effort: r.get(4)?,
                            command: r.get(5)?,
                            prompt_args: r.get(6)?,
                            resume_args: r.get(7)?,
                            fork_args: r.get(8)?,
                            prompt_transport: r.get(9)?,
                            hooks_enabled: r.get::<_, Option<i32>>(10)?.map(|v| v != 0),
                            extra_env,
                            custom_args: r.get(12)?,
                            order_index: r.get(13)?,
                            is_enabled: r.get::<_, Option<i32>>(14)?.map(|v| v != 0),
                            updated_by: r.get(15)?,
                            updated_at: r.get(16)?,
                        })
                    }).map(|iter| iter.flatten().collect())
                } else {
                    Ok(Vec::new())
                }
            }
            "org" => {
                if let Ok(mut stmt) = conn.prepare(
                    "SELECT cli, user_id, label, model, effort, command, prompt_args, resume_args, fork_args, prompt_transport, hooks_enabled, extra_env, custom_args, order_index, is_enabled, updated_by, updated_at
                     FROM org_cli WHERE org_id = ?1 ORDER BY order_index ASC, cli ASC"
                ) {
                    stmt.query_map([scope_id], |r| {
                        let cli: String = r.get(0)?;
                        let raw_extra: Option<String> = r.get(11)?;
                        let extra_env = Self::decrypt_cli_extra_env(raw_extra, "org", scope_id, &cli);
                        Ok(CliRunnerConfig {
                            cli,
                            user_id: r.get(1)?,
                            label: r.get(2)?,
                            model: r.get(3)?,
                            effort: r.get(4)?,
                            command: r.get(5)?,
                            prompt_args: r.get(6)?,
                            resume_args: r.get(7)?,
                            fork_args: r.get(8)?,
                            prompt_transport: r.get(9)?,
                            hooks_enabled: r.get::<_, Option<i32>>(10)?.map(|v| v != 0),
                            extra_env,
                            custom_args: r.get(12)?,
                            order_index: r.get(13)?,
                            is_enabled: r.get::<_, Option<i32>>(14)?.map(|v| v != 0),
                            updated_by: r.get(15)?,
                            updated_at: r.get(16)?,
                        })
                    }).map(|iter| iter.flatten().collect())
                } else {
                    Ok(Vec::new())
                }
            }
            "account" => {
                if let Ok(mut stmt) = conn.prepare(
                    "SELECT cli, user_id, label, model, effort, command, prompt_args, resume_args, fork_args, prompt_transport, hooks_enabled, extra_env, custom_args, order_index, is_enabled, updated_by, updated_at
                     FROM account_cli WHERE user_id = ?1 ORDER BY order_index ASC, cli ASC"
                ) {
                    stmt.query_map([scope_id], |r| {
                        let cli: String = r.get(0)?;
                        let raw_extra: Option<String> = r.get(11)?;
                        let extra_env = Self::decrypt_cli_extra_env(raw_extra, "account", scope_id, &cli);
                        Ok(CliRunnerConfig {
                            cli,
                            user_id: r.get(1)?,
                            label: r.get(2)?,
                            model: r.get(3)?,
                            effort: r.get(4)?,
                            command: r.get(5)?,
                            prompt_args: r.get(6)?,
                            resume_args: r.get(7)?,
                            fork_args: r.get(8)?,
                            prompt_transport: r.get(9)?,
                            hooks_enabled: r.get::<_, Option<i32>>(10)?.map(|v| v != 0),
                            extra_env,
                            custom_args: r.get(12)?,
                            order_index: r.get(13)?,
                            is_enabled: r.get::<_, Option<i32>>(14)?.map(|v| v != 0),
                            updated_by: r.get(15)?,
                            updated_at: r.get(16)?,
                        })
                    }).map(|iter| iter.flatten().collect())
                } else {
                    Ok(Vec::new())
                }
            }
            _ => Ok(Vec::new()),
        };
        query_res.unwrap_or_default()
    }

    pub fn upsert_cli_runner_config(&self, scope: &str, scope_id: &str, cfg: &CliRunnerConfig) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let hooks_val = cfg.hooks_enabled.map(|b| if b { 1 } else { 0 }).unwrap_or(1);
        let enabled_val = cfg.is_enabled.map(|b| if b { 1 } else { 0 }).unwrap_or(1);
        let transport = cfg.prompt_transport.as_deref().unwrap_or("argv");
        let order_val = cfg.order_index.unwrap_or(0);
        let enc_extra_env = Self::encrypt_cli_extra_env(&cfg.extra_env, scope, scope_id, &cfg.cli)?;

        match scope {
            "project" => {
                conn.execute(
                    "INSERT INTO project_cli (project_id, cli, user_id, label, model, effort, command, prompt_args, resume_args, fork_args, prompt_transport, hooks_enabled, extra_env, custom_args, order_index, is_enabled, updated_by, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, datetime('now'))
                     ON CONFLICT(project_id, cli) DO UPDATE SET
                        user_id = excluded.user_id,
                        label = excluded.label,
                        model = excluded.model,
                        effort = excluded.effort,
                        command = excluded.command,
                        prompt_args = excluded.prompt_args,
                        resume_args = excluded.resume_args,
                        fork_args = excluded.fork_args,
                        prompt_transport = excluded.prompt_transport,
                        hooks_enabled = excluded.hooks_enabled,
                        extra_env = excluded.extra_env,
                        custom_args = excluded.custom_args,
                        order_index = excluded.order_index,
                        is_enabled = excluded.is_enabled,
                        updated_by = excluded.updated_by,
                        updated_at = datetime('now')",
                    rusqlite::params![
                        scope_id,
                        cfg.cli,
                        cfg.user_id,
                        cfg.label,
                        cfg.model,
                        cfg.effort,
                        cfg.command,
                        cfg.prompt_args,
                        cfg.resume_args,
                        cfg.fork_args,
                        transport,
                        hooks_val,
                        enc_extra_env,
                        cfg.custom_args,
                        order_val,
                        enabled_val,
                        cfg.updated_by,
                    ],
                ).map_err(|e| e.to_string())?;
            }
            "org" => {
                conn.execute(
                    "INSERT INTO org_cli (org_id, cli, user_id, label, model, effort, command, prompt_args, resume_args, fork_args, prompt_transport, hooks_enabled, extra_env, custom_args, order_index, is_enabled, updated_by, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, datetime('now'))
                     ON CONFLICT(org_id, cli) DO UPDATE SET
                        user_id = excluded.user_id,
                        label = excluded.label,
                        model = excluded.model,
                        effort = excluded.effort,
                        command = excluded.command,
                        prompt_args = excluded.prompt_args,
                        resume_args = excluded.resume_args,
                        fork_args = excluded.fork_args,
                        prompt_transport = excluded.prompt_transport,
                        hooks_enabled = excluded.hooks_enabled,
                        extra_env = excluded.extra_env,
                        custom_args = excluded.custom_args,
                        order_index = excluded.order_index,
                        is_enabled = excluded.is_enabled,
                        updated_by = excluded.updated_by,
                        updated_at = datetime('now')",
                    rusqlite::params![
                        scope_id,
                        cfg.cli,
                        cfg.user_id,
                        cfg.label,
                        cfg.model,
                        cfg.effort,
                        cfg.command,
                        cfg.prompt_args,
                        cfg.resume_args,
                        cfg.fork_args,
                        transport,
                        hooks_val,
                        enc_extra_env,
                        cfg.custom_args,
                        order_val,
                        enabled_val,
                        cfg.updated_by,
                    ],
                ).map_err(|e| e.to_string())?;
            }
            "account" => {
                conn.execute(
                    "INSERT INTO account_cli (user_id, cli, label, model, effort, command, prompt_args, resume_args, fork_args, prompt_transport, hooks_enabled, extra_env, custom_args, order_index, is_enabled, updated_by, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, datetime('now'))
                     ON CONFLICT(user_id, cli) DO UPDATE SET
                        label = excluded.label,
                        model = excluded.model,
                        effort = excluded.effort,
                        command = excluded.command,
                        prompt_args = excluded.prompt_args,
                        resume_args = excluded.resume_args,
                        fork_args = excluded.fork_args,
                        prompt_transport = excluded.prompt_transport,
                        hooks_enabled = excluded.hooks_enabled,
                        extra_env = excluded.extra_env,
                        custom_args = excluded.custom_args,
                        order_index = excluded.order_index,
                        is_enabled = excluded.is_enabled,
                        updated_by = excluded.updated_by,
                        updated_at = datetime('now')",
                    rusqlite::params![
                        scope_id,
                        cfg.cli,
                        cfg.label,
                        cfg.model,
                        cfg.effort,
                        cfg.command,
                        cfg.prompt_args,
                        cfg.resume_args,
                        cfg.fork_args,
                        transport,
                        hooks_val,
                        enc_extra_env,
                        cfg.custom_args,
                        order_val,
                        enabled_val,
                        cfg.updated_by,
                    ],
                ).map_err(|e| e.to_string())?;
            }
            _ => return Err(format!("Invalid scope: {}", scope)),
        }
        Ok(())
    }

    pub fn delete_cli_runner_config(&self, scope: &str, scope_id: &str, cli: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        match scope {
            "project" => {
                conn.execute("DELETE FROM project_cli WHERE project_id = ?1 AND LOWER(cli) = LOWER(?2)", [scope_id, cli])
                    .map_err(|e| e.to_string())?;
            }
            "org" => {
                conn.execute("DELETE FROM org_cli WHERE org_id = ?1 AND LOWER(cli) = LOWER(?2)", [scope_id, cli])
                    .map_err(|e| e.to_string())?;
            }
            "account" => {
                conn.execute("DELETE FROM account_cli WHERE user_id = ?1 AND LOWER(cli) = LOWER(?2)", [scope_id, cli])
                    .map_err(|e| e.to_string())?;
            }
            _ => return Err(format!("Invalid scope: {}", scope)),
        }
        Ok(())
    }

    pub fn resolve_cli_runner_config(&self, workspace_id: i64, cli: &str) -> CliRunnerConfig {
        let conn = self.0.lock().unwrap();
        let (project_id, ws_org_id): (Option<String>, Option<String>) = conn
            .query_row(
                "SELECT project_id, org_id FROM workspaces WHERE id = ?1",
                [workspace_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap_or((None, None));

        let org_id: Option<String> = ws_org_id
            .filter(|o| !o.trim().is_empty())
            .or_else(|| {
                project_id.as_deref().and_then(|pid| {
                    conn.query_row(
                        "SELECT org_id FROM project_org_cache WHERE project_id = ?1",
                        [pid],
                        |r| r.get(0),
                    )
                    .ok()
                })
            });

        let user_id = Self::current_user_id_from_conn(&conn);

        let mut project_cfg = None;
        if let Some(ref pid) = project_id {
            if let Ok(mut stmt) = conn.prepare(
                "SELECT cli, user_id, label, model, effort, command, prompt_args, resume_args, fork_args, prompt_transport, hooks_enabled, extra_env, custom_args, order_index, is_enabled, updated_by, updated_at
                 FROM project_cli WHERE project_id = ?1 AND LOWER(cli) = LOWER(?2)"
            ) {
                project_cfg = stmt.query_row(rusqlite::params![pid, cli], |r| {
                    let row_cli: String = r.get(0)?;
                    let raw_extra: Option<String> = r.get(11)?;
                    let extra_env = Self::decrypt_cli_extra_env(raw_extra, "project", pid, &row_cli);
                    Ok(CliRunnerConfig {
                        cli: row_cli,
                        user_id: r.get(1)?,
                        label: r.get(2)?,
                        model: r.get(3)?,
                        effort: r.get(4)?,
                        command: r.get(5)?,
                        prompt_args: r.get(6)?,
                        resume_args: r.get(7)?,
                        fork_args: r.get(8)?,
                        prompt_transport: r.get(9)?,
                        hooks_enabled: r.get::<_, Option<i32>>(10)?.map(|v| v != 0),
                        extra_env,
                        custom_args: r.get(12)?,
                        order_index: r.get(13)?,
                        is_enabled: r.get::<_, Option<i32>>(14)?.map(|v| v != 0),
                        updated_by: r.get(15)?,
                        updated_at: r.get(16)?,
                    })
                }).ok();
            }
        }

        let mut org_cfg = None;
        if let Some(ref oid) = org_id {
            if let Ok(mut stmt) = conn.prepare(
                "SELECT cli, user_id, label, model, effort, command, prompt_args, resume_args, fork_args, prompt_transport, hooks_enabled, extra_env, custom_args, order_index, is_enabled, updated_by, updated_at
                 FROM org_cli WHERE org_id = ?1 AND LOWER(cli) = LOWER(?2)"
            ) {
                org_cfg = stmt.query_row(rusqlite::params![oid, cli], |r| {
                    let row_cli: String = r.get(0)?;
                    let raw_extra: Option<String> = r.get(11)?;
                    let extra_env = Self::decrypt_cli_extra_env(raw_extra, "org", oid, &row_cli);
                    Ok(CliRunnerConfig {
                        cli: row_cli,
                        user_id: r.get(1)?,
                        label: r.get(2)?,
                        model: r.get(3)?,
                        effort: r.get(4)?,
                        command: r.get(5)?,
                        prompt_args: r.get(6)?,
                        resume_args: r.get(7)?,
                        fork_args: r.get(8)?,
                        prompt_transport: r.get(9)?,
                        hooks_enabled: r.get::<_, Option<i32>>(10)?.map(|v| v != 0),
                        extra_env,
                        custom_args: r.get(12)?,
                        order_index: r.get(13)?,
                        is_enabled: r.get::<_, Option<i32>>(14)?.map(|v| v != 0),
                        updated_by: r.get(15)?,
                        updated_at: r.get(16)?,
                    })
                }).ok();
            }
        }

        let mut account_cfg = None;
        if let Some(ref uid) = user_id {
            if let Ok(mut stmt) = conn.prepare(
                "SELECT cli, user_id, label, model, effort, command, prompt_args, resume_args, fork_args, prompt_transport, hooks_enabled, extra_env, custom_args, order_index, is_enabled, updated_by, updated_at
                 FROM account_cli WHERE user_id = ?1 AND LOWER(cli) = LOWER(?2)"
            ) {
                account_cfg = stmt.query_row(rusqlite::params![uid, cli], |r| {
                    let row_cli: String = r.get(0)?;
                    let raw_extra: Option<String> = r.get(11)?;
                    let extra_env = Self::decrypt_cli_extra_env(raw_extra, "account", uid, &row_cli);
                    Ok(CliRunnerConfig {
                        cli: row_cli,
                        user_id: r.get(1)?,
                        label: r.get(2)?,
                        model: r.get(3)?,
                        effort: r.get(4)?,
                        command: r.get(5)?,
                        prompt_args: r.get(6)?,
                        resume_args: r.get(7)?,
                        fork_args: r.get(8)?,
                        prompt_transport: r.get(9)?,
                        hooks_enabled: r.get::<_, Option<i32>>(10)?.map(|v| v != 0),
                        extra_env,
                        custom_args: r.get(12)?,
                        order_index: r.get(13)?,
                        is_enabled: r.get::<_, Option<i32>>(14)?.map(|v| v != 0),
                        updated_by: r.get(15)?,
                        updated_at: r.get(16)?,
                    })
                }).ok();
            }
        }

        // Cascading fallback merge: Project -> Org -> Account -> Default
        let model = project_cfg.as_ref().and_then(|c| c.model.clone())
            .or_else(|| org_cfg.as_ref().and_then(|c| c.model.clone()))
            .or_else(|| account_cfg.as_ref().and_then(|c| c.model.clone()));

        let effort = project_cfg.as_ref().and_then(|c| c.effort.clone())
            .or_else(|| org_cfg.as_ref().and_then(|c| c.effort.clone()))
            .or_else(|| account_cfg.as_ref().and_then(|c| c.effort.clone()));

        let command = project_cfg.as_ref().and_then(|c| c.command.clone())
            .or_else(|| org_cfg.as_ref().and_then(|c| c.command.clone()))
            .or_else(|| account_cfg.as_ref().and_then(|c| c.command.clone()));

        let prompt_args = project_cfg.as_ref().and_then(|c| c.prompt_args.clone())
            .or_else(|| org_cfg.as_ref().and_then(|c| c.prompt_args.clone()))
            .or_else(|| account_cfg.as_ref().and_then(|c| c.prompt_args.clone()));

        let resume_args = project_cfg.as_ref().and_then(|c| c.resume_args.clone())
            .or_else(|| org_cfg.as_ref().and_then(|c| c.resume_args.clone()))
            .or_else(|| account_cfg.as_ref().and_then(|c| c.resume_args.clone()));

        let fork_args = project_cfg.as_ref().and_then(|c| c.fork_args.clone())
            .or_else(|| org_cfg.as_ref().and_then(|c| c.fork_args.clone()))
            .or_else(|| account_cfg.as_ref().and_then(|c| c.fork_args.clone()));

        let prompt_transport = project_cfg.as_ref().and_then(|c| c.prompt_transport.clone())
            .or_else(|| org_cfg.as_ref().and_then(|c| c.prompt_transport.clone()))
            .or_else(|| account_cfg.as_ref().and_then(|c| c.prompt_transport.clone()))
            .unwrap_or_else(|| "argv".to_string());

        let hooks_enabled = project_cfg.as_ref().and_then(|c| c.hooks_enabled)
            .or_else(|| org_cfg.as_ref().and_then(|c| c.hooks_enabled))
            .or_else(|| account_cfg.as_ref().and_then(|c| c.hooks_enabled))
            .unwrap_or(true);

        let order_index = project_cfg.as_ref().and_then(|c| c.order_index)
            .or_else(|| org_cfg.as_ref().and_then(|c| c.order_index))
            .or_else(|| account_cfg.as_ref().and_then(|c| c.order_index));

        let is_enabled = project_cfg.as_ref().and_then(|c| c.is_enabled)
            .or_else(|| org_cfg.as_ref().and_then(|c| c.is_enabled))
            .or_else(|| account_cfg.as_ref().and_then(|c| c.is_enabled))
            .unwrap_or(true);

        let extra_env = project_cfg.as_ref().and_then(|c| c.extra_env.clone())
            .or_else(|| org_cfg.as_ref().and_then(|c| c.extra_env.clone()))
            .or_else(|| account_cfg.as_ref().and_then(|c| c.extra_env.clone()));

        CliRunnerConfig {
            cli: cli.to_string(),
            user_id,
            label: project_cfg.as_ref().and_then(|c| c.label.clone())
                .or_else(|| org_cfg.as_ref().and_then(|c| c.label.clone()))
                .or_else(|| account_cfg.as_ref().and_then(|c| c.label.clone())),
            model,
            effort,
            command,
            prompt_args,
            resume_args,
            fork_args,
            prompt_transport: Some(prompt_transport),
            hooks_enabled: Some(hooks_enabled),
            extra_env,
            custom_args: project_cfg.as_ref().and_then(|c| c.custom_args.clone())
                .or_else(|| org_cfg.as_ref().and_then(|c| c.custom_args.clone()))
                .or_else(|| account_cfg.as_ref().and_then(|c| c.custom_args.clone())),
            order_index,
            is_enabled: Some(is_enabled),
            updated_by: project_cfg.as_ref().and_then(|c| c.updated_by.clone())
                .or_else(|| org_cfg.as_ref().and_then(|c| c.updated_by.clone()))
                .or_else(|| account_cfg.as_ref().and_then(|c| c.updated_by.clone())),
            updated_at: None,
        }
    }

    pub fn replace_cached_connectors(
        &self,
        scope: &str,
        scope_id: &str,
        connectors: &[CachedConnector],
        synced_at: &str,
    ) -> Result<(), String> {
        let mut conn = self.0.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;

        match scope {
            "project" => {
                let mut existing_creds: std::collections::HashMap<String, Option<String>> = std::collections::HashMap::new();
                if let Ok(mut stmt) = tx.prepare("SELECT service, credentials_encrypted FROM project_connectors WHERE project_id = ?1") {
                    if let Ok(rows) = stmt.query_map([scope_id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))) {
                        for item in rows.flatten() {
                            existing_creds.insert(item.0, item.1);
                        }
                    }
                }
                let _ = tx.execute("DELETE FROM project_connectors WHERE project_id = ?1", [scope_id]);
                for c in connectors {
                    let creds = c.credentials_encrypted.clone().or_else(|| existing_creds.get(&c.service).cloned().flatten());
                    let _ = tx.execute(
                        "INSERT INTO project_connectors (project_id, service, status, credentials_encrypted, synced_at)
                         VALUES (?1, ?2, ?3, ?4, ?5)",
                        rusqlite::params![scope_id, c.service, c.status.as_deref().unwrap_or("configured"), creds, synced_at],
                    );
                }
            }
            "org" => {
                let mut existing_creds: std::collections::HashMap<String, Option<String>> = std::collections::HashMap::new();
                if let Ok(mut stmt) = tx.prepare("SELECT service, credentials_encrypted FROM org_connectors WHERE org_id = ?1") {
                    if let Ok(rows) = stmt.query_map([scope_id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))) {
                        for item in rows.flatten() {
                            existing_creds.insert(item.0, item.1);
                        }
                    }
                }
                let _ = tx.execute("DELETE FROM org_connectors WHERE org_id = ?1", [scope_id]);
                for c in connectors {
                    let creds = c.credentials_encrypted.clone().or_else(|| existing_creds.get(&c.service).cloned().flatten());
                    let _ = tx.execute(
                        "INSERT INTO org_connectors (org_id, service, status, credentials_encrypted, synced_at)
                         VALUES (?1, ?2, ?3, ?4, ?5)",
                        rusqlite::params![scope_id, c.service, c.status.as_deref().unwrap_or("configured"), creds, synced_at],
                    );
                }
            }
            "account" => {
                let mut existing_creds: std::collections::HashMap<String, Option<String>> = std::collections::HashMap::new();
                if let Ok(mut stmt) = tx.prepare("SELECT service, credentials_encrypted FROM account_connectors WHERE user_id = ?1") {
                    if let Ok(rows) = stmt.query_map([scope_id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))) {
                        for item in rows.flatten() {
                            existing_creds.insert(item.0, item.1);
                        }
                    }
                }
                let _ = tx.execute("DELETE FROM account_connectors WHERE user_id = ?1", [scope_id]);
                for c in connectors {
                    let creds = c.credentials_encrypted.clone().or_else(|| existing_creds.get(&c.service).cloned().flatten());
                    let _ = tx.execute(
                        "INSERT INTO account_connectors (user_id, service, status, credentials_encrypted, synced_at)
                         VALUES (?1, ?2, ?3, ?4, ?5)",
                        rusqlite::params![scope_id, c.service, c.status.as_deref().unwrap_or("configured"), creds, synced_at],
                    );
                }
            }
            _ => {}
        }

        tx.commit().map_err(|e| e.to_string())
    }

    pub fn get_cached_connectors(&self, scope: &str, scope_id: &str) -> Vec<CachedConnector> {
        let conn = self.0.lock().unwrap();
        let query_res: rusqlite::Result<Vec<CachedConnector>> = match scope {
            "project" => {
                if let Ok(mut stmt) = conn.prepare(
                    "SELECT service, status, credentials_encrypted
                     FROM project_connectors WHERE project_id = ?1 ORDER BY service",
                ) {
                    stmt.query_map([scope_id], |r| {
                        Ok(CachedConnector {
                            service: r.get(0)?,
                            status: r.get(1)?,
                            credentials_encrypted: r.get(2)?,
                        })
                    }).map(|iter| iter.flatten().collect())
                } else {
                    Ok(Vec::new())
                }
            }
            "org" => {
                if let Ok(mut stmt) = conn.prepare(
                    "SELECT service, status, credentials_encrypted
                     FROM org_connectors WHERE org_id = ?1 ORDER BY service",
                ) {
                    stmt.query_map([scope_id], |r| {
                        Ok(CachedConnector {
                            service: r.get(0)?,
                            status: r.get(1)?,
                            credentials_encrypted: r.get(2)?,
                        })
                    }).map(|iter| iter.flatten().collect())
                } else {
                    Ok(Vec::new())
                }
            }
            "account" => {
                if let Ok(mut stmt) = conn.prepare(
                    "SELECT service, status, credentials_encrypted
                     FROM account_connectors WHERE user_id = ?1 ORDER BY service",
                ) {
                    stmt.query_map([scope_id], |r| {
                        Ok(CachedConnector {
                            service: r.get(0)?,
                            status: r.get(1)?,
                            credentials_encrypted: r.get(2)?,
                        })
                    }).map(|iter| iter.flatten().collect())
                } else {
                    Ok(Vec::new())
                }
            }
            _ => Ok(Vec::new()),
        };

        query_res.unwrap_or_default()
    }

    /// Upsert a single connector entry into the local database.
    pub fn upsert_connector_cache(
        &self,
        scope: &str,
        scope_id: &str,
        service: &str,
        credentials_encrypted: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let ts = chrono::Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string();
        match scope {
            "project" => {
                let _ = conn.execute(
                    "INSERT INTO project_connectors
                         (project_id, service, status, credentials_encrypted, synced_at)
                     VALUES (?1, ?2, 'local', ?3, ?4)
                     ON CONFLICT(project_id, service) DO UPDATE SET
                         status = 'local',
                         credentials_encrypted = excluded.credentials_encrypted,
                         synced_at = excluded.synced_at",
                    rusqlite::params![scope_id, service, credentials_encrypted, ts],
                );
            }
            "org" => {
                let _ = conn.execute(
                    "INSERT INTO org_connectors
                         (org_id, service, status, credentials_encrypted, synced_at)
                     VALUES (?1, ?2, 'local', ?3, ?4)
                     ON CONFLICT(org_id, service) DO UPDATE SET
                         status = 'local',
                         credentials_encrypted = excluded.credentials_encrypted,
                         synced_at = excluded.synced_at",
                    rusqlite::params![scope_id, service, credentials_encrypted, ts],
                );
            }
            "account" => {
                let _ = conn.execute(
                    "INSERT INTO account_connectors
                         (user_id, service, status, credentials_encrypted, synced_at)
                     VALUES (?1, ?2, 'local', ?3, ?4)
                     ON CONFLICT(user_id, service) DO UPDATE SET
                         status = 'local',
                         credentials_encrypted = excluded.credentials_encrypted,
                         synced_at = excluded.synced_at",
                    rusqlite::params![scope_id, service, credentials_encrypted, ts],
                );
            }
            _ => {}
        }
        Ok(())
    }

    pub fn delete_cached_connector(
        &self,
        scope: &str,
        scope_id: &str,
        service: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        match scope {
            "project" => {
                let _ = conn.execute(
                    "DELETE FROM project_connectors WHERE project_id = ?1 AND service = ?2",
                    rusqlite::params![scope_id, service],
                );
            }
            "org" => {
                let _ = conn.execute(
                    "DELETE FROM org_connectors WHERE org_id = ?1 AND service = ?2",
                    rusqlite::params![scope_id, service],
                );
            }
            "account" => {
                let _ = conn.execute(
                    "DELETE FROM account_connectors WHERE user_id = ?1 AND service = ?2",
                    rusqlite::params![scope_id, service],
                );
            }
            _ => {}
        }
        Ok(())
    }

    pub fn set_project_org(
        &self,
        project_id: &str,
        org_id: &str,
        synced_at: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO project_org_cache (project_id, org_id, synced_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(project_id) DO UPDATE SET org_id = excluded.org_id, synced_at = excluded.synced_at",
            (project_id, org_id, synced_at),
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_project_org(&self, project_id: &str) -> Option<String> {
        let conn = self.0.lock().unwrap();
        conn.query_row(
            "SELECT org_id FROM project_org_cache WHERE project_id = ?1",
            [project_id],
            |r| r.get(0),
        )
        .ok()
    }

    pub fn get_project_name(&self, project_id: &str) -> Option<String> {
        let conn = self.0.lock().unwrap();
        conn.query_row(
            "SELECT name FROM workspaces WHERE project_id = ?1",
            [project_id],
            |r| r.get(0),
        )
        .ok()
    }

    pub fn get_workspace(&self, id: i64) -> Result<Workspace, String> {
        let conn = self.0.lock().unwrap();
        let query = format!("SELECT {} FROM workspaces WHERE id = ?1", Self::WORKSPACE_SELECT_COLS);
        conn.query_row(
            &query,
            [id],
            Self::workspace_from_row,
        )
        .map_err(|e| e.to_string())
    }

    pub fn update_workspace_flags(
        &self,
        id: i64,
        is_active: Option<bool>,
        is_public: Option<bool>,
        show_usage: Option<bool>,
        show_team: Option<bool>,
    ) -> Result<Workspace, String> {
        let conn = self.0.lock().unwrap();
        if let Some(active) = is_active {
            conn.execute(
                "UPDATE workspaces SET is_active = ?1 WHERE id = ?2",
                rusqlite::params![active as i64, id],
            )
            .map_err(|e| e.to_string())?;
        }
        if let Some(public) = is_public {
            conn.execute(
                "UPDATE workspaces SET is_public = ?1 WHERE id = ?2",
                rusqlite::params![public as i64, id],
            )
            .map_err(|e| e.to_string())?;
        }
        if let Some(usage) = show_usage {
            conn.execute(
                "UPDATE workspaces SET show_usage = ?1 WHERE id = ?2",
                rusqlite::params![usage as i64, id],
            )
            .map_err(|e| e.to_string())?;
        }
        if let Some(team) = show_team {
            conn.execute(
                "UPDATE workspaces SET show_team = ?1 WHERE id = ?2",
                rusqlite::params![team as i64, id],
            )
            .map_err(|e| e.to_string())?;
        }

        let query = format!("SELECT {} FROM workspaces WHERE id = ?1", Self::WORKSPACE_SELECT_COLS);
        conn.query_row(
            &query,
            [id],
            Self::workspace_from_row,
        )
        .map_err(|e| e.to_string())
    }

    // --- Phase 18: skills (local working index) ---

    pub fn list_skill_index(&self, workspace_id: i64) -> Vec<SkillIndexRow> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT name, description, tags, scope, active, author FROM project_skills
             WHERE workspace_id = ?1 ORDER BY name",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map([workspace_id], |r| {
            Ok(SkillIndexRow {
                name: r.get(0)?,
                description: r.get(1)?,
                tags: r.get(2)?,
                scope: r.get(3)?,
                active: r.get::<_, i64>(4)? != 0,
                author: r.get(5)?,
            })
        });
        match rows {
            Ok(iter) => iter.flatten().collect(),
            Err(_) => Vec::new(),
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn upsert_skill_index(
        &self,
        workspace_id: i64,
        name: &str,
        description: &str,
        tags: &str,
        file_path: &str,
        scope: &str,
        auto: bool,
        version: u32,
        source: &str,
        active: bool,
        author: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO project_skills
                (workspace_id, name, description, tags, file_path, scope, active, auto, version, source, author, skill_catalog_id, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, datetime('now'))
             ON CONFLICT(workspace_id, name) DO UPDATE SET
                description = excluded.description, tags = excluded.tags,
                file_path = excluded.file_path, scope = excluded.scope,
                auto = excluded.auto, version = excluded.version,
                source = excluded.source, author = CASE WHEN excluded.author = '' THEN project_skills.author ELSE excluded.author END, skill_catalog_id = COALESCE(excluded.skill_catalog_id, project_skills.skill_catalog_id), updated_at = excluded.updated_at",
            rusqlite::params![
                workspace_id,
                name,
                description,
                tags,
                file_path,
                scope,
                active as i64,
                auto as i64,
                version,
                source,
                author,
                None::<String>, /* TODO: pass skill_catalog_id from skills */
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_skill_active(&self, workspace_id: i64, name: &str) -> Option<bool> {
        let conn = self.0.lock().unwrap();
        conn.query_row(
            "SELECT active FROM project_skills WHERE workspace_id = ?1 AND name = ?2",
            (workspace_id, name),
            |r| r.get::<_, i64>(0),
        )
        .ok()
        .map(|v| v != 0)
    }

    pub fn set_skill_active(
        &self,
        workspace_id: i64,
        name: &str,
        active: bool,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE project_skills SET active = ?1, updated_at = datetime('now')
             WHERE workspace_id = ?2 AND name = ?3",
            (active as i64, workspace_id, name),
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_skill_index(&self, workspace_id: i64, name: &str) -> Result<(), String> {
        let pid = self.get_workspace_project_id(workspace_id);
        let conn = self.0.lock().unwrap();
        conn.execute(
            "DELETE FROM project_skills WHERE workspace_id = ?1 AND name = ?2",
            (workspace_id, name),
        )
        .map_err(|e| e.to_string())?;
        if let Some(pid) = pid {
            let _ = conn.execute(
                "DELETE FROM skill_index_cache WHERE project_id = ?1 AND skill_name = ?2",
                (pid, name),
            );
        }
        Ok(())
    }

    // --- Phase 18: skills (project and org level) ---

    #[allow(dead_code)]
    pub fn replace_cached_skills(
        &self,
        project_id: &str,
        skills: &[CachedSkill],
        synced_at: &str,
    ) -> Result<(), String> {
        let mut conn = self.0.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        tx.execute(
            "DELETE FROM project_skills WHERE project_id = ?1",
            [project_id],
        )
        .map_err(|e| e.to_string())?;
        for s in skills {
            tx.execute(
                "INSERT INTO project_skills (workspace_id, name, tags, scope, active, project_id, updated_at)
                 VALUES ((SELECT id FROM workspaces WHERE project_id = ?1 LIMIT 1), ?2, ?3, ?4, ?5, ?1, ?6)",
                rusqlite::params![project_id, s.skill_name, s.tags, s.scope, s.active as i64, synced_at],
            )
            .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())
    }

    pub fn get_cached_skills(&self, project_id: &str) -> Vec<CachedSkill> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT name, tags, scope, active FROM project_skills
             WHERE project_id = ?1 ORDER BY name",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map([project_id], |r| {
            Ok(CachedSkill {
                skill_name: r.get(0)?,
                tags: r.get(1)?,
                scope: r.get(2)?,
                active: r.get::<_, i64>(3)? != 0,
            })
        });
        match rows {
            Ok(iter) => iter.flatten().collect(),
            Err(_) => Vec::new(),
        }
    }

    #[allow(dead_code)]
    pub fn replace_cached_org_skills(
        &self,
        org_id: &str,
        skills: &[CachedOrgSkill],
        synced_at: &str,
    ) -> Result<(), String> {
        let mut conn = self.0.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM org_skills WHERE org_id = ?1", [org_id])
            .map_err(|e| e.to_string())?;
        for s in skills {
            tx.execute(
                "INSERT INTO org_skills (org_id, skill_name, tags, skill_catalog_id, author, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                rusqlite::params![org_id, s.skill_name, s.tags, s.skill_catalog_id, s.author, synced_at],
            )
            .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())
    }

    pub fn get_cached_org_skills(&self, org_id: &str) -> Vec<CachedOrgSkill> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT skill_name, tags, skill_catalog_id, author FROM org_skills WHERE org_id = ?1 ORDER BY skill_name",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map([org_id], |r| {
            Ok(CachedOrgSkill {
                skill_name: r.get(0)?,
                tags: r.get(1)?,
                skill_catalog_id: r.get(2)?,
                author: r.get(3)?,
            })
        });
        match rows {
            Ok(iter) => iter.flatten().collect(),
            Err(_) => Vec::new(),
        }
    }

    // --- Phase 19: memory index (local metadata over .superconsole/memory) ---

    #[allow(clippy::too_many_arguments)]
    pub fn upsert_memory_entry(
        &self,
        workspace_id: i64,
        category: &str,
        slug: &str,
        title: &str,
        summary: &str,
        tags: &str,
        file_path: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO project_memory
                (workspace_id, category, slug, title, summary, tags, file_path, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, datetime('now'))
             ON CONFLICT(workspace_id, category, slug) DO UPDATE SET
                title = excluded.title, summary = excluded.summary, tags = excluded.tags,
                file_path = excluded.file_path, updated_at = excluded.updated_at",
            rusqlite::params![
                workspace_id,
                category,
                slug,
                title,
                summary,
                tags,
                file_path
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_memory_entries(&self, workspace_id: i64) -> Vec<MemoryEntryRow> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT category, slug, title, summary, tags, file_path, updated_at
             FROM project_memory WHERE workspace_id = ?1 ORDER BY category, slug",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map([workspace_id], |r| {
            Ok(MemoryEntryRow {
                category: r.get(0)?,
                slug: r.get(1)?,
                title: r.get(2)?,
                summary: r.get(3)?,
                tags: r.get(4)?,
                file_path: r.get(5)?,
                updated_at: r.get(6)?,
            })
        });
        match rows {
            Ok(iter) => iter.flatten().collect(),
            Err(_) => Vec::new(),
        }
    }

    pub fn delete_memory_entry(
        &self,
        workspace_id: i64,
        category: &str,
        slug: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "DELETE FROM project_memory WHERE workspace_id = ?1 AND category = ?2 AND slug = ?3",
            (workspace_id, category, slug),
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_memory_category(&self, workspace_id: i64, category: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "DELETE FROM project_memory WHERE workspace_id = ?1 AND category = ?2",
            (workspace_id, category),
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    #[allow(dead_code)]
    pub fn replace_cached_memory(
        &self,
        project_id: &str,
        entries: &[CachedMemory],
        synced_at: &str,
    ) -> Result<(), String> {
        let mut conn = self.0.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        tx.execute(
            "DELETE FROM project_memory WHERE project_id = ?1",
            [project_id],
        )
        .map_err(|e| e.to_string())?;
        for m in entries {
            tx.execute(
                "INSERT INTO project_memory
                    (workspace_id, project_id, category, slug, title, summary, tags, updated_at)
                 VALUES ((SELECT id FROM workspaces WHERE project_id = ?1 LIMIT 1), ?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                rusqlite::params![
                    project_id, m.category, m.slug, m.title, m.summary, m.tags, synced_at
                ],
            )
            .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())
    }

    pub fn get_cached_memory(&self, project_id: &str) -> Vec<CachedMemory> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT category, slug, title, summary, tags FROM project_memory
             WHERE project_id = ?1 ORDER BY category, slug",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map([project_id], |r| {
            Ok(CachedMemory {
                category: r.get(0)?,
                slug: r.get(1)?,
                title: r.get(2)?,
                summary: r.get(3)?,
                tags: r.get::<_, Option<String>>(4)?.unwrap_or_default(),
            })
        });
        match rows {
            Ok(iter) => iter.flatten().collect(),
            Err(_) => Vec::new(),
        }
    }

    #[allow(dead_code)]
    pub fn replace_cached_org_memory(
        &self,
        org_id: &str,
        entries: &[CachedOrgMemory],
        synced_at: &str,
    ) -> Result<(), String> {
        let mut conn = self.0.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM org_memory WHERE org_id = ?1", [org_id])
            .map_err(|e| e.to_string())?;
        for m in entries {
            tx.execute(
                "INSERT INTO org_memory (org_id, slug, title, body, tags, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                rusqlite::params![org_id, m.slug, m.title, m.body, m.tags, synced_at],
            )
            .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())
    }

    pub fn get_cached_org_memory(&self, org_id: &str) -> Vec<CachedOrgMemory> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT slug, title, body, tags FROM org_memory WHERE org_id = ?1 ORDER BY slug",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map([org_id], |r| {
            Ok(CachedOrgMemory {
                slug: r.get(0)?,
                title: r.get(1)?,
                body: r.get(2)?,
                tags: r.get::<_, Option<String>>(3)?.unwrap_or_default(),
            })
        });
        match rows {
            Ok(iter) => iter.flatten().collect(),
            Err(_) => Vec::new(),
        }
    }

    // --- Phase 20: wiki index (local metadata over .superconsole/wiki) ---

    pub fn upsert_wiki_page(
        &self,
        workspace_id: i64,
        slug: &str,
        title: &str,
        summary: &str,
        tags: &str,
        file_path: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO project_wiki
                (workspace_id, slug, title, summary, tags, file_path, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, datetime('now'))
             ON CONFLICT(workspace_id, slug) DO UPDATE SET
                title = excluded.title, summary = excluded.summary, tags = excluded.tags,
                file_path = excluded.file_path, updated_at = excluded.updated_at",
            rusqlite::params![workspace_id, slug, title, summary, tags, file_path],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_wiki_pages(&self, workspace_id: i64) -> Vec<WikiPageRow> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT slug, title, summary, tags, file_path, updated_at
             FROM project_wiki WHERE workspace_id = ?1 ORDER BY title",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map([workspace_id], |r| {
            Ok(WikiPageRow {
                slug: r.get(0)?,
                title: r.get(1)?,
                summary: r.get(2)?,
                tags: r.get(3)?,
                file_path: r.get(4)?,
                updated_at: r.get(5)?,
            })
        });
        match rows {
            Ok(iter) => iter.flatten().collect(),
            Err(_) => Vec::new(),
        }
    }

    pub fn delete_wiki_page(&self, workspace_id: i64, slug: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "DELETE FROM project_wiki WHERE workspace_id = ?1 AND slug = ?2",
            (workspace_id, slug),
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    #[allow(dead_code)]
    pub fn replace_cached_wiki(
        &self,
        project_id: &str,
        pages: &[CachedWiki],
        synced_at: &str,
    ) -> Result<(), String> {
        let mut conn = self.0.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        tx.execute(
            "DELETE FROM project_wiki WHERE project_id = ?1",
            [project_id],
        )
        .map_err(|e| e.to_string())?;
        for p in pages {
            tx.execute(
                "INSERT INTO project_wiki
                    (workspace_id, project_id, slug, title, summary, tags, updated_at)
                 VALUES ((SELECT id FROM workspaces WHERE project_id = ?1 LIMIT 1), ?1, ?2, ?3, ?4, ?5, ?6)",
                rusqlite::params![
                    project_id, p.slug, p.title, p.summary, p.tags, synced_at
                ],
            )
            .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())
    }

    pub fn get_cached_wiki(&self, project_id: &str) -> Vec<CachedWiki> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT slug, title, summary, tags FROM project_wiki
             WHERE project_id = ?1 ORDER BY title",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map([project_id], |r| {
            Ok(CachedWiki {
                slug: r.get(0)?,
                title: r.get(1)?,
                summary: r.get(2)?,
                tags: r.get::<_, Option<String>>(3)?.unwrap_or_default(),
                content: String::new(),
            })
        });
        match rows {
            Ok(iter) => iter.flatten().collect(),
            Err(_) => Vec::new(),
        }
    }

    // ── Skill catalog cache (Phase C) ─────────────────────────────────────────

    pub fn upsert_skill_catalog_cache(&self, entry: &CatalogSkillEntry) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO skill_catalog
               (id, name, description, category, tags, github_url, readme, author, stars, synced_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)
             ON CONFLICT(name) DO UPDATE SET
               id=excluded.id, description=excluded.description,
               category=excluded.category, tags=excluded.tags,
               github_url=excluded.github_url, readme=excluded.readme,
               author=excluded.author, stars=excluded.stars,
               synced_at=excluded.synced_at",
            rusqlite::params![
                entry.id,
                entry.name,
                entry.description,
                entry.category,
                entry.tags,
                entry.github_url,
                entry.readme,
                entry.author,
                entry.stars,
                entry.synced_at
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_skill_catalog_cache(&self) -> Vec<CatalogSkillEntry> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT id, name, description, category, tags, github_url, readme, author, stars, synced_at
             FROM skill_catalog ORDER BY name",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map([], |r| {
            Ok(CatalogSkillEntry {
                id: r.get(0)?,
                name: r.get(1)?,
                description: r.get(2)?,
                category: r.get(3)?,
                tags: r.get(4)?,
                github_url: r.get(5)?,
                readme: r.get(6)?,
                author: r.get(7)?,
                stars: r.get(8)?,
                synced_at: r.get(9)?,
            })
        });
        match rows {
            Ok(iter) => iter.flatten().collect(),
            Err(_) => Vec::new(),
        }
    }

    pub fn clear_skill_catalog_cache(&self) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute("DELETE FROM skill_catalog", [])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    // --- Phase Plugins (Installations) ---

    pub fn record_installed_plugin(
        &self,
        scope: &str,
        scope_id: &str,
        entry: &PluginCacheEntry,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        let id = ulid::Ulid::new().to_string();

        let _ = conn.execute(
            "DELETE FROM installed_plugins WHERE scope = ?1 AND scope_id = ?2 AND plugin_id = ?3",
            rusqlite::params![scope, scope_id, &entry.id],
        );

        conn.execute(
            "INSERT INTO installed_plugins (
                id, scope, scope_id, plugin_id, version,
                skill_ids, agent_ids, mcp_ids, command_ids, hook_ids, rule_ids, connector_ids,
                skills_url, agents_url, mcp_url, commands_url, hooks_url, rules_url
            ) VALUES (
                ?1, ?2, ?3, ?4, ?5,
                ?6, ?7, ?8, ?9, ?10, ?11, ?12,
                ?13, ?14, ?15, ?16, ?17, ?18
            )",
            rusqlite::params![
                id,
                scope,
                scope_id,
                &entry.id,
                &entry.version,
                &entry.skill_ids,
                &entry.agent_ids,
                &entry.mcp_ids,
                &entry.command_ids,
                &entry.hook_ids,
                &entry.rule_ids,
                &entry.connector_ids,
                &entry.skills_url.clone().unwrap_or_else(|| "[]".into()),
                &entry.agents_url.clone().unwrap_or_else(|| "[]".into()),
                &entry.mcp_url.clone().unwrap_or_else(|| "[]".into()),
                &entry.commands_url.clone().unwrap_or_else(|| "[]".into()),
                &entry.hooks_url.clone().unwrap_or_else(|| "[]".into()),
                &entry.rules_url
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_installed_plugins(&self, scope: &str, scope_id: &str) -> Vec<WorkspacePlugin> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT id, scope, scope_id, plugin_id, installed_at, version, skill_ids, agent_ids, mcp_ids, command_ids, hook_ids, rule_ids, connector_ids
             FROM installed_plugins WHERE scope = ?1 AND scope_id = ?2 ORDER BY installed_at DESC",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map(rusqlite::params![scope, scope_id], |r| {
            Ok(WorkspacePlugin {
                id: r.get(0)?,
                scope: r.get(1)?,
                scope_id: r.get(2)?,
                plugin_id: r.get(3)?,
                installed_at: r.get(4)?,
                version: r.get(5)?,
                skill_ids: r.get(6)?,
                agent_ids: r.get(7)?,
                mcp_ids: r.get(8)?,
                command_ids: r.get(9)?,
                hook_ids: r.get(10)?,
                rule_ids: r.get(11)?,
                connector_ids: r.get(12)?,
            })
        });
        match rows {
            Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
            Err(_) => Vec::new(),
        }
    }

    pub fn remove_installed_plugin(
        &self,
        scope: &str,
        scope_id: &str,
        plugin_id: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "DELETE FROM installed_plugins WHERE scope = ?1 AND scope_id = ?2 AND plugin_id = ?3",
            rusqlite::params![scope, scope_id, plugin_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn is_plugin_installed(&self, scope: &str, scope_id: &str, plugin_id: &str) -> bool {
        let conn = self.0.lock().unwrap();
        let count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM installed_plugins WHERE scope = ?1 AND scope_id = ?2 AND plugin_id = ?3",
                rusqlite::params![scope, scope_id, plugin_id],
                |r| r.get(0),
            )
            .unwrap_or(0);
        count > 0
    }
    pub fn upsert_plugin_cache(&self, e: &PluginCacheEntry) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO plugins (id, name, description, author, version, icon_url, docs_url, github_url, category, scope, skill_ids, agent_ids, agents_url, mcp_ids, command_ids, hook_ids, connector_ids, skills_url, commands_url, hooks_url, mcp_url, rules_url, rule_ids, connector_auth, featured, synced_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24,?25,?26)
             ON CONFLICT(id) DO UPDATE SET
               name=excluded.name, description=excluded.description, author=excluded.author, version=excluded.version,
               icon_url=excluded.icon_url, docs_url=excluded.docs_url, github_url=excluded.github_url, category=excluded.category,
               scope=excluded.scope, skill_ids=excluded.skill_ids, agent_ids=excluded.agent_ids, agents_url=excluded.agents_url, mcp_ids=excluded.mcp_ids,
               command_ids=excluded.command_ids, hook_ids=excluded.hook_ids, connector_ids=excluded.connector_ids,
               skills_url=excluded.skills_url, commands_url=excluded.commands_url, hooks_url=excluded.hooks_url, mcp_url=excluded.mcp_url,
               rules_url=excluded.rules_url, rule_ids=excluded.rule_ids, connector_auth=excluded.connector_auth, featured=excluded.featured, synced_at=excluded.synced_at",
            rusqlite::params![
                e.id, e.name, e.description, e.author, e.version, e.icon_url, e.docs_url, e.github_url, e.category, e.scope, e.skill_ids, e.agent_ids, e.agents_url, e.mcp_ids, e.command_ids, e.hook_ids, e.connector_ids, e.skills_url, e.commands_url, e.hooks_url, e.mcp_url, e.rules_url, e.rule_ids, e.connector_auth, e.featured as i64, e.synced_at
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_plugins_cache(&self, category: Option<&str>) -> Vec<PluginCacheEntry> {
        let Ok(conn) = self.0.lock() else { return vec![]; };
        let sql = if category.is_some() {
            "SELECT id, name, description, author, version, icon_url, docs_url, github_url, category, scope, skill_ids, agent_ids, agents_url, mcp_ids, command_ids, hook_ids, connector_ids, skills_url, commands_url, hooks_url, mcp_url, connector_auth, featured, synced_at, rules_url, rule_ids FROM plugins WHERE category = ? ORDER BY name"
        } else {
            "SELECT id, name, description, author, version, icon_url, docs_url, github_url, category, scope, skill_ids, agent_ids, agents_url, mcp_ids, command_ids, hook_ids, connector_ids, skills_url, commands_url, hooks_url, mcp_url, connector_auth, featured, synced_at, rules_url, rule_ids FROM plugins ORDER BY name"
        };
        let Ok(mut stmt) = conn.prepare(sql) else { return vec![]; };
        let iter = if let Some(c) = category {
            stmt.query_map([c], Self::map_plugin_cache)
        } else {
            stmt.query_map([], Self::map_plugin_cache)
        };
        let Ok(rows) = iter else { return vec![]; };
        rows.filter_map(|r| r.ok()).collect()
    }

    pub fn get_plugin_cache(&self, id: &str) -> Option<PluginCacheEntry> {
        let Ok(conn) = self.0.lock() else { return None; };
        conn.query_row(
            "SELECT id, name, description, author, version, icon_url, docs_url, github_url, category, scope, skill_ids, agent_ids, agents_url, mcp_ids, command_ids, hook_ids, connector_ids, skills_url, commands_url, hooks_url, mcp_url, connector_auth, featured, synced_at, rules_url, rule_ids FROM plugins WHERE id = ?1",
            [id],
            Self::map_plugin_cache,
        ).ok()
    }

    pub fn search_plugins_cache(&self, query: &str) -> Vec<PluginCacheEntry> {
        let Ok(conn) = self.0.lock() else { return vec![]; };
        let Ok(mut stmt) = conn.prepare("SELECT id, name, description, author, version, icon_url, docs_url, github_url, category, scope, skill_ids, agent_ids, agents_url, mcp_ids, command_ids, hook_ids, connector_ids, skills_url, commands_url, hooks_url, mcp_url, connector_auth, featured, synced_at, rules_url, rule_ids FROM plugins WHERE name LIKE ?1 OR description LIKE ?1 ORDER BY name") else { return vec![]; };
        let q = format!("%{}%", query);
        let Ok(rows) = stmt.query_map([&q], Self::map_plugin_cache) else { return vec![]; };
        rows.filter_map(|r| r.ok()).collect()
    }

    fn map_plugin_cache(row: &rusqlite::Row) -> rusqlite::Result<PluginCacheEntry> {
        Ok(PluginCacheEntry {
            id: row.get(0)?,
            name: row.get(1)?,
            description: row.get(2)?,
            author: row.get(3)?,
            version: row.get(4)?,
            icon_url: row.get(5)?,
            docs_url: row.get(6)?,
            github_url: row.get(7)?,
            category: row.get(8)?,
            scope: row.get(9)?,
            skill_ids: row.get(10)?,
            agent_ids: row.get(11)?,
            agents_url: row.get(12)?,
            mcp_ids: row.get(13)?,
            command_ids: row.get(14)?,
            hook_ids: row.get(15)?,
            connector_ids: row.get(16)?,
            skills_url: row.get(17)?,
            commands_url: row.get(18)?,
            hooks_url: row.get(19)?,
            mcp_url: row.get(20)?,
            connector_auth: row.get(21)?,
            featured: row.get::<_, i64>(22)? != 0,
            synced_at: row.get(23)?,
            rules_url: row.get(24)?,
            rule_ids: row.get(25)?,
        })
    }

    pub fn upsert_connector_catalog(&self, e: &ConnectorCatalogEntry) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO connector_catalog (id, name, description, category, auth_type, oauth_url, api_key_fields, docs_url, icon_url, scope, install_count) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11) ON CONFLICT(id) DO UPDATE SET name=excluded.name, description=excluded.description, category=excluded.category, auth_type=excluded.auth_type, oauth_url=excluded.oauth_url, api_key_fields=excluded.api_key_fields, docs_url=excluded.docs_url, icon_url=excluded.icon_url, scope=excluded.scope, install_count=excluded.install_count",
            rusqlite::params![e.id, e.name, e.description, e.category, e.auth_type, e.oauth_url, e.api_key_fields, e.docs_url, e.icon_url, e.scope, e.install_count],
        ).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_connector_catalog(&self) -> Vec<ConnectorCatalogEntry> {
        let Ok(conn) = self.0.lock() else { return vec![]; };
        let Ok(mut stmt) = conn.prepare("SELECT id, name, description, category, auth_type, oauth_url, api_key_fields, docs_url, icon_url, scope, install_count FROM connector_catalog ORDER BY name") else { return vec![]; };
        let Ok(rows) = stmt.query_map([], |r| {
            Ok(ConnectorCatalogEntry {
                id: r.get(0)?,
                name: r.get(1)?,
                description: r.get(2)?,
                category: r.get(3)?,
                auth_type: r.get(4)?,
                oauth_url: r.get(5)?,
                api_key_fields: r.get(6)?,
                docs_url: r.get(7)?,
                icon_url: r.get(8)?,
                scope: r.get(9)?,
                install_count: r.get(10)?,
                synced_at: None,
                created_at: None,
            })
        }) else { return vec![]; };
        rows.filter_map(|r| r.ok()).collect()
    }

    pub fn upsert_mcp_catalog(&self, e: &McpCatalogEntry) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO mcp_catalog (id, name, description, author, category, type, url, command, args, env, required_env_vars, github_url, icon_url, docs_url, install_count) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15) ON CONFLICT(id) DO UPDATE SET name=excluded.name, description=excluded.description, author=excluded.author, category=excluded.category, type=excluded.type, url=excluded.url, command=excluded.command, args=excluded.args, env=excluded.env, required_env_vars=excluded.required_env_vars, github_url=excluded.github_url, icon_url=excluded.icon_url, docs_url=excluded.docs_url, install_count=excluded.install_count",
            rusqlite::params![e.id, e.name, e.description, e.author, e.category, e.r#type, e.url, e.command, e.args, e.env, e.required_env_vars, e.github_url, e.icon_url, e.docs_url, e.install_count],
        ).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_mcp_catalog(&self, category: Option<&str>) -> Vec<McpCatalogEntry> {
        let Ok(conn) = self.0.lock() else { return vec![]; };
        let sql = if category.is_some() {
            "SELECT id, name, description, author, category, type, url, command, args, env, required_env_vars, github_url, icon_url, docs_url, install_count FROM mcp_catalog WHERE category = ? ORDER BY name"
        } else {
            "SELECT id, name, description, author, category, type, url, command, args, env, required_env_vars, github_url, icon_url, docs_url, install_count FROM mcp_catalog ORDER BY name"
        };
        let Ok(mut stmt) = conn.prepare(sql) else { return vec![]; };
        let iter = if let Some(c) = category {
            stmt.query_map([c], Self::map_mcp)
        } else {
            stmt.query_map([], Self::map_mcp)
        };
        let Ok(rows) = iter else { return vec![]; };
        rows.filter_map(|r| r.ok()).collect()
    }

    fn map_mcp(r: &rusqlite::Row) -> rusqlite::Result<McpCatalogEntry> {
        Ok(McpCatalogEntry {
            id: r.get(0)?,
            name: r.get(1)?,
            description: r.get(2)?,
            author: r.get(3)?,
            category: r.get(4)?,
            r#type: r.get(5)?,
            url: r.get(6)?,
            command: r.get(7)?,
            args: r.get(8)?,
            env: r.get(9)?,
            required_env_vars: r.get(10)?,
            github_url: r.get(11)?,
            icon_url: r.get(12)?,
            docs_url: r.get(13)?,
            install_count: r.get(14)?,
            synced_at: None,
            created_at: None,
        })
    }

    pub fn upsert_commands_catalog(&self, e: &CommandsCatalogEntry) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO commands_catalog (id, name, slash, description, author, category, github_url, content, icon_url, install_count) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10) ON CONFLICT(id) DO UPDATE SET name=excluded.name, slash=excluded.slash, description=excluded.description, author=excluded.author, category=excluded.category, github_url=excluded.github_url, content=excluded.content, icon_url=excluded.icon_url, install_count=excluded.install_count",
            rusqlite::params![e.id, e.name, e.slash, e.description, e.author, e.category, e.github_url, e.content, e.icon_url, e.install_count],
        ).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_commands_catalog(&self) -> Vec<CommandsCatalogEntry> {
        let Ok(conn) = self.0.lock() else { return vec![]; };
        let Ok(mut stmt) = conn.prepare("SELECT id, name, slash, description, author, category, github_url, content, icon_url, install_count FROM commands_catalog ORDER BY name") else { return vec![]; };
        let Ok(rows) = stmt.query_map([], |r| {
            Ok(CommandsCatalogEntry {
                id: r.get(0)?,
                name: r.get(1)?,
                slash: r.get(2)?,
                description: r.get(3)?,
                author: r.get(4)?,
                category: r.get(5)?,
                github_url: r.get(6)?,
                content: r.get(7)?,
                icon_url: r.get(8)?,
                install_count: r.get(9)?,
                synced_at: None,
                created_at: None,
            })
        }) else { return vec![]; };
        rows.filter_map(|r| r.ok()).collect()
    }

    pub fn upsert_hooks_catalog(&self, e: &HooksCatalogEntry) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO hooks_catalog (id, name, description, author, hook_type, github_url, content, icon_url, install_count) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9) ON CONFLICT(id) DO UPDATE SET name=excluded.name, description=excluded.description, author=excluded.author, hook_type=excluded.hook_type, github_url=excluded.github_url, content=excluded.content, icon_url=excluded.icon_url, install_count=excluded.install_count",
            rusqlite::params![e.id, e.name, e.description, e.author, e.hook_type, e.github_url, e.content, e.icon_url, e.install_count],
        ).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_hooks_catalog(&self, hook_type: Option<&str>) -> Vec<HooksCatalogEntry> {
        let Ok(conn) = self.0.lock() else { return vec![]; };
        let sql = if hook_type.is_some() {
            "SELECT id, name, description, author, hook_type, github_url, content, icon_url, install_count FROM hooks_catalog WHERE hook_type = ? ORDER BY name"
        } else {
            "SELECT id, name, description, author, hook_type, github_url, content, icon_url, install_count FROM hooks_catalog ORDER BY name"
        };
        let Ok(mut stmt) = conn.prepare(sql) else { return vec![]; };
        let iter = if let Some(t) = hook_type {
            stmt.query_map([t], Self::map_hooks)
        } else {
            stmt.query_map([], Self::map_hooks)
        };
        let Ok(rows) = iter else { return vec![]; };
        rows.filter_map(|r| r.ok()).collect()
    }

    fn map_hooks(r: &rusqlite::Row) -> rusqlite::Result<HooksCatalogEntry> {
        Ok(HooksCatalogEntry {
            id: r.get(0)?,
            name: r.get(1)?,
            description: r.get(2)?,
            author: r.get(3)?,
            hook_type: r.get(4)?,
            github_url: r.get(5)?,
            content: r.get(6)?,
            icon_url: r.get(7)?,
            install_count: r.get(8)?,
            synced_at: None,
            created_at: None,
        })
    }

    pub fn get_or_create_machine_id(&self) -> String {
        self.get_or_create_device_id()
    }

    pub fn get_or_create_device_id(&self) -> String {
        self.get_or_create_device_id_with_hw(Self::compute_hardware_device_id())
    }

    pub fn get_or_create_device_id_with_hw(&self, hw_id_opt: Option<String>) -> String {
        let conn = match self.0.lock() {
            Ok(c) => c,
            Err(_) => return ulid::Ulid::new().to_string(),
        };

        let active_uid = Self::current_user_id_from_conn(&conn);
        let acct_scope_id = active_uid.clone().unwrap_or_else(|| "local".to_string());

        // 1. Fetch stored device_id from env_vars ('device_id' or legacy 'machine_id')
        let stored_setting: Option<String> = conn
            .query_row(
                "SELECT scope_id, value FROM env_vars WHERE scope = 'account' AND key = 'device_id' ORDER BY id DESC LIMIT 1",
                [],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
            )
            .optional()
            .unwrap_or(None)
            .or_else(|| {
                conn.query_row(
                    "SELECT scope_id, value FROM env_vars WHERE scope = 'account' AND key = 'machine_id' ORDER BY id DESC LIMIT 1",
                    [],
                    |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
                )
                .optional()
                .unwrap_or(None)
            })
            .map(|(sid, v): (String, String)| {
                if crate::crypto::is_encrypted_env_value(&v) {
                    crate::crypto::decrypt_env_var(&v, "account", &sid, "device_id")
                        .or_else(|_| crate::crypto::decrypt_env_var(&v, "account", &sid, "machine_id"))
                        .or_else(|_| crate::crypto::decrypt_env_var(&v, "account", "local", "device_id"))
                        .or_else(|_| crate::crypto::decrypt_env_var(&v, "account", "local", "machine_id"))
                        .unwrap_or(v)
                } else {
                    v
                }
            })
            .filter(|v| !crate::crypto::is_encrypted_env_value(v));

        let stored_device_row: Option<String> = conn
            .query_row(
                "SELECT id FROM devices WHERE is_current_machine = 1 AND id NOT LIKE 'enc:%' LIMIT 1",
                [],
                |r| r.get(0),
            )
            .optional()
            .unwrap_or(None);

        let stored_id = stored_setting.or(stored_device_row);

        // 2. Fetch stored scheme tag ("hw1" or "legacy")
        let stored_scheme: Option<String> = conn
            .query_row(
                "SELECT scope_id, value FROM env_vars WHERE scope = 'account' AND key = 'device_id_scheme' ORDER BY id DESC LIMIT 1",
                [],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
            )
            .optional()
            .unwrap_or(None)
            .map(|(sid, v): (String, String)| {
                if crate::crypto::is_encrypted_env_value(&v) {
                    crate::crypto::decrypt_env_var(&v, "account", &sid, "device_id_scheme")
                        .or_else(|_| crate::crypto::decrypt_env_var(&v, "account", "local", "device_id_scheme"))
                        .unwrap_or(v)
                } else {
                    v
                }
            })
            .filter(|v| !crate::crypto::is_encrypted_env_value(v));

        let target_scheme = if hw_id_opt.is_some() { "hw1" } else { "legacy" };

        // 3. Determine target effective_id
        let effective_id = match hw_id_opt {
            Some(hw_id) => hw_id,
            None => {
                // OS machine id unreadable: stable fallback to stored id if available, or generate a random ULID once
                stored_id.clone().unwrap_or_else(|| ulid::Ulid::new().to_string())
            }
        };

        // 4. If stored_id differs from effective_id (copied DB, new hardware, or initial upgrade)
        if stored_id.as_deref() != Some(&effective_id) {
            let is_copied_hw1 = stored_scheme.as_deref() == Some("hw1") && stored_id.is_some();

            let res = (|| -> Result<(), rusqlite::Error> {
                let tx = conn.unchecked_transaction()?;

                if is_copied_hw1 {
                    // Item 8: "hw1" id that no longer matches the hardware (database copied):
                    // create a NEW device with a new id and devices row, and do NOT rewrite jobs.device_id,
                    // devices.id of the original, or any other row. Jobs copied over stay owned by the
                    // original device and are inert until "Run here".
                    let _ = tx.execute(
                        "INSERT OR IGNORE INTO devices (id, org_id, user_id, name, os, arch, is_online, is_current_machine) \
                         VALUES (?1, 'org_default', 'local_user', 'New Device', 'macos', 'arm64', 1, 1)",
                        [&effective_id],
                    );
                    let _ = tx.execute(
                        "UPDATE devices SET is_current_machine = CASE WHEN id = ?1 THEN 1 ELSE 0 END",
                        [&effective_id],
                    );
                    let _ = tx.execute(
                        "UPDATE sync_state SET device_id = ?1",
                        [&effective_id],
                    );
                } else {
                    // Legacy id -> hardware id (same machine upgrading): rewrite everywhere
                    if let Some(ref old_id) = stored_id {
                        let target_exists: bool = tx
                            .query_row(
                                "SELECT 1 FROM devices WHERE id = ?1",
                                [&effective_id],
                                |_| Ok(true),
                            )
                            .optional()?
                            .unwrap_or(false);

                        if target_exists {
                            let _ = tx.execute("DELETE FROM devices WHERE id = ?1", [old_id]);
                        } else {
                            let _ = tx.execute(
                                "UPDATE devices SET id = ?1 WHERE id = ?2",
                                [&effective_id, old_id],
                            );
                        }

                        // Rewrite across all referenced tables
                        let _ = tx.execute(
                            "UPDATE session_history SET device_id = ?1 WHERE device_id = ?2",
                            [&effective_id, old_id],
                        );
                        let _ = tx.execute(
                            "UPDATE bot_approvals SET device_id = ?1 WHERE device_id = ?2",
                            [&effective_id, old_id],
                        );
                        let _ = tx.execute(
                            "UPDATE jobs SET device_id = ?1 WHERE device_id = ?2",
                            [&effective_id, old_id],
                        );
                        let _ = tx.execute(
                            "UPDATE sync_state SET device_id = ?1 WHERE device_id = ?2",
                            [&effective_id, old_id],
                        );
                    }

                    // Backfill any unassigned jobs where device_id is NULL or empty
                    let _ = tx.execute(
                        "UPDATE jobs SET device_id = ?1 WHERE device_id IS NULL OR device_id = ''",
                        [&effective_id],
                    );

                    let _ = tx.execute(
                        "UPDATE devices SET is_current_machine = CASE WHEN id = ?1 THEN 1 ELSE 0 END",
                        [&effective_id],
                    );
                }

                // Write to env_vars (canonical) — encrypted before insert (P1-07: never plaintext)
                let row_uid = active_uid.as_deref().unwrap_or("system");
                if let (Ok(enc_dev_id), Ok(enc_scheme)) = (
                    crate::crypto::encrypt_env_var_or_local(&effective_id, "account", &acct_scope_id, "device_id"),
                    crate::crypto::encrypt_env_var_or_local(target_scheme, "account", &acct_scope_id, "device_id_scheme"),
                ) {
                    if acct_scope_id != "local" {
                        let _ = tx.execute(
                            "DELETE FROM env_vars WHERE scope = 'account' AND scope_id = 'local' AND key IN ('device_id', 'device_id_scheme')",
                            [],
                        );
                    }
                    let _ = tx.execute(
                        "INSERT INTO env_vars (scope, scope_id, key, value, is_secret, user_id, updated_by) \
                         VALUES ('account', ?1, 'device_id', ?2, 0, ?3, ?3) \
                         ON CONFLICT(scope, scope_id, key) DO UPDATE SET value = excluded.value, user_id = excluded.user_id, updated_by = excluded.updated_by, updated_at = datetime('now')",
                        rusqlite::params![&acct_scope_id, &enc_dev_id, row_uid],
                    );
                    let _ = tx.execute(
                        "INSERT INTO env_vars (scope, scope_id, key, value, is_secret, user_id, updated_by) \
                         VALUES ('account', ?1, 'device_id_scheme', ?2, 0, ?3, ?3) \
                         ON CONFLICT(scope, scope_id, key) DO UPDATE SET value = excluded.value, user_id = excluded.user_id, updated_by = excluded.updated_by, updated_at = datetime('now')",
                        rusqlite::params![&acct_scope_id, &enc_scheme, row_uid],
                    );
                }
                let _ = tx.execute("DELETE FROM env_vars WHERE scope = 'account' AND key = 'machine_id'", []);

                tx.commit()?;
                Ok(())
            })();
            if let Err(e) = res {
                eprintln!("Failed to rewrite device_id across tables: {e}");
            }
        } else {
            // Already matches — upsert to ensure env_vars is current (encrypted, P1-07)
            let row_uid = active_uid.as_deref().unwrap_or("system");
            if let (Ok(enc_dev_id), Ok(enc_scheme)) = (
                crate::crypto::encrypt_env_var_or_local(&effective_id, "account", &acct_scope_id, "device_id"),
                crate::crypto::encrypt_env_var_or_local(target_scheme, "account", &acct_scope_id, "device_id_scheme"),
            ) {
                if acct_scope_id != "local" {
                    let _ = conn.execute(
                        "DELETE FROM env_vars WHERE scope = 'account' AND scope_id = 'local' AND key IN ('device_id', 'device_id_scheme')",
                        [],
                    );
                }
                let _ = conn.execute(
                    "INSERT INTO env_vars (scope, scope_id, key, value, is_secret, user_id, updated_by) \
                     VALUES ('account', ?1, 'device_id', ?2, 0, ?3, ?3) \
                     ON CONFLICT(scope, scope_id, key) DO UPDATE SET value = excluded.value, user_id = excluded.user_id, updated_by = excluded.updated_by, updated_at = datetime('now')",
                    rusqlite::params![&acct_scope_id, &enc_dev_id, row_uid],
                );
                let _ = conn.execute(
                    "INSERT INTO env_vars (scope, scope_id, key, value, is_secret, user_id, updated_by) \
                     VALUES ('account', ?1, 'device_id_scheme', ?2, 0, ?3, ?3) \
                     ON CONFLICT(scope, scope_id, key) DO UPDATE SET value = excluded.value, user_id = excluded.user_id, updated_by = excluded.updated_by, updated_at = datetime('now')",
                    rusqlite::params![&acct_scope_id, &enc_scheme, row_uid],
                );
            }
            let _ = conn.execute("DELETE FROM env_vars WHERE scope = 'account' AND key = 'machine_id'", []);
            let _ = conn.execute(
                "UPDATE devices SET is_current_machine = CASE WHEN id = ?1 THEN 1 ELSE 0 END",
                [&effective_id],
            );
        }

        effective_id
    }

/// Derives the hardware device ID: first 32 hex chars of SHA-256("superconsole:" + OS machine id).
/// Never stores or transmits the raw OS machine ID (Item 2c).
pub fn compute_hardware_device_id() -> Option<String> {
    let raw = Self::get_raw_os_machine_id()?;
    let raw_trimmed = raw.trim();
    if raw_trimmed.is_empty() {
        return None;
    }
    use sha2::{Digest, Sha256};
    let mut hasher = Sha256::new();
    hasher.update(b"superconsole:");
    hasher.update(raw_trimmed.as_bytes());
    let hex = format!("{:x}", hasher.finalize());
    Some(hex[..32].to_string())
}

/// Retrieves the raw hardware ID from the operating system (macOS IOPlatformUUID, Linux machine-id, Windows MachineGuid).
pub fn get_raw_os_machine_id() -> Option<String> {
    #[cfg(target_os = "macos")]
    {
        if let Ok(output) = std::process::Command::new("ioreg")
            .args(["-rd1", "-c", "IOPlatformExpertDevice"])
            .output()
        {
            if output.status.success() {
                let text = String::from_utf8_lossy(&output.stdout);
                for line in text.lines() {
                    if line.contains("\"IOPlatformUUID\"") {
                        if let Some(pos) = line.find('=') {
                            let val = line[pos + 1..].trim().trim_matches('"').trim();
                            if !val.is_empty() {
                                return Some(val.to_string());
                            }
                        }
                    }
                }
            }
        }
    }

    #[cfg(target_os = "linux")]
    {
        if let Ok(id) = std::fs::read_to_string("/etc/machine-id")
            .or_else(|_| std::fs::read_to_string("/var/lib/dbus/machine-id"))
        {
            let id = id.trim().to_string();
            if !id.is_empty() {
                return Some(id);
            }
        }
    }

    #[cfg(target_os = "windows")]
    {
        if let Ok(output) = std::process::Command::new("reg")
            .args(["query", r"HKLM\SOFTWARE\Microsoft\Cryptography", "/v", "MachineGuid"])
            .output()
        {
            if output.status.success() {
                let text = String::from_utf8_lossy(&output.stdout);
                for line in text.lines() {
                    if line.contains("MachineGuid") {
                        let parts: Vec<&str> = line.split_whitespace().collect();
                        if let Some(last) = parts.last() {
                            if !last.is_empty() && *last != "MachineGuid" {
                                return Some(last.to_string());
                            }
                        }
                    }
                }
            }
        }
    }

    #[cfg(target_os = "ios")]
    {
        let data_dir = crate::device_sync::resolve_app_data_dir();
        let id_file = data_dir.join("ios_device_id.txt");
        if let Ok(existing) = std::fs::read_to_string(&id_file) {
            let trimmed = existing.trim().to_string();
            if !trimmed.is_empty() {
                return Some(trimmed);
            }
        }
        let new_id = ulid::Ulid::new().to_string();
        let _ = std::fs::create_dir_all(&data_dir);
        let _ = std::fs::write(&id_file, &new_id);
        Some(new_id)
    }

    #[cfg(not(target_os = "ios"))]
    None
}

    #[allow(dead_code)]
    pub fn get_machine_hostname(&self) -> String {
        #[cfg(target_os = "ios")]
        {
            "iPad".to_string()
        }
        #[cfg(not(target_os = "ios"))]
        {
            #[cfg(target_os = "macos")]
            {
                if let Ok(output) = std::process::Command::new("scutil").arg("--get").arg("ComputerName").output() {
                    if output.status.success() {
                        let name = String::from_utf8_lossy(&output.stdout).trim().to_string();
                        if !name.is_empty() {
                            return name;
                        }
                    }
                }
            }

            std::process::Command::new("hostname")
                .output()
                .ok()
                .and_then(|o| String::from_utf8(o.stdout).ok())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| {
                    std::env::var("HOSTNAME")
                        .or_else(|_| std::env::var("COMPUTERNAME"))
                        .unwrap_or_else(|_| "MacBook Air".to_string())
                })
        }
    }

    #[allow(dead_code)]
    pub fn register_or_heartbeat_device(&self, org_id: &str) -> Result<Device, String> {
        let device_id = self.get_or_create_device_id();
        let user_id = self.current_user_id().unwrap_or_else(|| "local".to_string());
        let name = self.get_machine_hostname();
        let os = std::env::consts::OS.to_string();
        let arch = std::env::consts::ARCH.to_string();
        let port: i64 = self
            .get_setting("http_port")
            .and_then(|p| p.parse().ok())
            .unwrap_or(4665);

        let conn = self.0.lock().unwrap();
        let _ = conn.execute(
            "UPDATE devices SET is_current_machine = 0 WHERE id != ?1",
            [&device_id],
        );
        let local_ip = crate::remote::get_local_ip();
        conn.execute(
            "INSERT INTO devices (id, org_id, user_id, name, os, arch, ip_address, port, is_online, is_current_machine, last_seen_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1, 1, datetime('now'), datetime('now'))
             ON CONFLICT(id) DO UPDATE SET
                org_id = excluded.org_id,
                user_id = excluded.user_id,
                name = excluded.name,
                os = excluded.os,
                arch = excluded.arch,
                ip_address = COALESCE(excluded.ip_address, devices.ip_address),
                port = excluded.port,
                is_online = 1,
                is_current_machine = 1,
                last_seen_at = datetime('now'),
                updated_at = datetime('now')",
            rusqlite::params![device_id, org_id, user_id, name, os, arch, local_ip, port],
        )
        .map_err(|e| e.to_string())?;

        conn.query_row(
            "SELECT id, org_id, user_id, name, os, arch, ip_address, port, is_online, is_current_machine, last_seen_at, created_at, updated_at
             FROM devices WHERE id = ?1",
            [&device_id],
            |r| {
                Ok(Device {
                    id: r.get(0)?,
                    org_id: r.get(1)?,
                    user_id: r.get(2)?,
                    name: r.get(3)?,
                    os: r.get(4)?,
                    arch: r.get(5)?,
                    ip_address: r.get(6)?,
                    port: r.get(7)?,
                    is_online: r.get::<_, i64>(8)? != 0,
                    is_current_machine: r.get::<_, i64>(9)? != 0,
                    last_seen_at: r.get(10)?,
                    created_at: r.get(11)?,
                    updated_at: r.get(12)?,
                })
            },
        )
        .map_err(|e| e.to_string())
    }

    #[allow(dead_code)]
    pub fn list_devices(&self, org_id: &str) -> Vec<Device> {
        let Ok(conn) = self.0.lock() else { return Vec::new(); };
        let user_id = Self::current_user_id_from_conn(&conn).unwrap_or_else(|| "local".to_string());
        
        let should_show_all = org_id.is_empty()
            || org_id == "org_default"
            || org_id == "personal"
            || org_id == "org-personal"
            || user_id == "local";

        let (sql, use_params) = if should_show_all {
            (
                "SELECT id, org_id, user_id, name, os, arch, ip_address, port, is_online, is_current_machine, last_seen_at, created_at, updated_at
                 FROM devices
                 WHERE id NOT LIKE 'enc:%'
                 ORDER BY is_current_machine DESC, is_online DESC, last_seen_at DESC",
                false,
            )
        } else {
            (
                "SELECT id, org_id, user_id, name, os, arch, ip_address, port, is_online, is_current_machine, last_seen_at, created_at, updated_at
                 FROM devices
                 WHERE (user_id = ?1 OR org_id = ?2 OR is_current_machine = 1 OR org_id = 'personal' OR org_id = 'org-personal' OR org_id = 'org_default' OR user_id = '' OR user_id = 'local')
                   AND id NOT LIKE 'enc:%'
                 ORDER BY is_current_machine DESC, is_online DESC, last_seen_at DESC",
                true,
            )
        };

        let Ok(mut stmt) = conn.prepare(sql) else {
            return Vec::new();
        };

        let mapper = |r: &rusqlite::Row| {
            Ok(Device {
                id: r.get(0)?,
                org_id: r.get(1)?,
                user_id: r.get(2)?,
                name: r.get(3)?,
                os: r.get(4)?,
                arch: r.get(5)?,
                ip_address: r.get(6)?,
                port: r.get(7)?,
                is_online: r.get::<_, i64>(8)? != 0,
                is_current_machine: r.get::<_, i64>(9)? != 0,
                last_seen_at: r.get(10)?,
                created_at: r.get(11)?,
                updated_at: r.get(12)?,
            })
        };

        if use_params {
            stmt.query_map(rusqlite::params![user_id, org_id], mapper)
                .map(|rows| rows.filter_map(Result::ok).collect())
                .unwrap_or_default()
        } else {
            stmt.query_map([], mapper)
                .map(|rows| rows.filter_map(Result::ok).collect())
                .unwrap_or_default()
        }
    }

    #[allow(dead_code)]
    pub fn set_device_offline(&self) -> Result<(), String> {
        let device_id = self.get_or_create_device_id();
        let conn = self.0.lock().unwrap();
        let _ = conn.execute(
            "UPDATE devices SET is_online = 0, updated_at = datetime('now') WHERE id = ?1",
            [&device_id],
        );
        Ok(())
    }

    pub fn list_api_tokens(&self) -> Result<Vec<ApiTokenRecord>, String> {
        let conn = self.0.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, name, token, token_masked, description, device_id, device_name, expires_at, revoked_at, created_at, last_used_at
                 FROM api_tokens
                 ORDER BY id DESC",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map([], |r| {
                let raw_token: String = r.get(2)?;
                let stored_masked: String = r.get::<_, String>(3).unwrap_or_default();
                let masked = if !stored_masked.is_empty() {
                    stored_masked
                } else if raw_token.starts_with("sha256:") {
                    "sha256••••••••".to_string()
                } else {
                    crate::db::mask_api_token(&raw_token)
                };

                Ok(ApiTokenRecord {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    token_masked: masked,
                    description: r.get(4)?,
                    device_id: r.get(5)?,
                    device_name: r.get(6)?,
                    expires_at: r.get(7)?,
                    revoked_at: r.get(8)?,
                    created_at: r.get(9)?,
                    last_used_at: r.get(10)?,
                })
            })
            .map_err(|e| e.to_string())?;

        Ok(rows.filter_map(|r| r.ok()).collect())
    }

    pub fn create_api_token(
        &self,
        name: &str,
        description: &str,
    ) -> Result<ApiTokenCreated, String> {
        use rand::Rng;
        let conn = self.0.lock().map_err(|e| e.to_string())?;
        let rand_part: String = rand::thread_rng()
            .sample_iter(&rand::distributions::Alphanumeric)
            .take(32)
            .map(char::from)
            .collect();
        let token = format!("sc_live_{}", rand_part);
        let hashed = crate::db::hash_api_token(&token);
        let masked = crate::db::mask_api_token(&token);
        let created_at = chrono::Utc::now().to_rfc3339();

        conn.execute(
            "INSERT INTO api_tokens (name, token, token_masked, description) VALUES (?1, ?2, ?3, ?4)",
            rusqlite::params![name, &hashed, &masked, description],
        )
        .map_err(|e| format!("Failed to create API token: {e}"))?;

        let id = conn.last_insert_rowid();

        Ok(ApiTokenCreated {
            id,
            name: name.to_string(),
            token,
            description: description.to_string(),
            device_id: None,
            device_name: None,
            expires_at: None,
            created_at,
        })
    }

    /// Issue a per-device companion gateway token with explicit TTL (`ttl_days` clamped to 1..=365).
    /// Stored hashed at rest in `api_tokens` and revocable from Device Manager.
    pub fn create_companion_token(
        &self,
        device_name: &str,
        device_id: Option<&str>,
        ttl_days: i64,
    ) -> Result<ApiTokenCreated, String> {
        use rand::Rng;
        let clean_name = device_name.trim();
        if clean_name.is_empty() {
            return Err("Device name is required".to_string());
        }
        let ttl = ttl_days.clamp(1, 365);
        let now = chrono::Utc::now();
        let expires_at = (now + chrono::Duration::days(ttl)).to_rfc3339();
        let created_at = now.to_rfc3339();
        let dev_id = device_id
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| format!("comp_{}", ulid::Ulid::new()));
        let token_name = format!("companion_{}", ulid::Ulid::new());

        let rand_part: String = rand::thread_rng()
            .sample_iter(&rand::distributions::Alphanumeric)
            .take(38)
            .map(char::from)
            .collect();
        let token = format!("ct{}", rand_part);
        let hashed = crate::db::hash_api_token(&token);
        let masked = crate::db::mask_api_token(&token);
        let description = format!("Companion token for {}", clean_name);

        let conn = self.0.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO api_tokens (name, token, token_masked, description, device_id, device_name, expires_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            rusqlite::params![&token_name, &hashed, &masked, &description, &dev_id, clean_name, &expires_at],
        )
        .map_err(|e| format!("Failed to create companion token: {e}"))?;

        let id = conn.last_insert_rowid();
        Ok(ApiTokenCreated {
            id,
            name: token_name,
            token,
            description,
            device_id: Some(dev_id),
            device_name: Some(clean_name.to_string()),
            expires_at: Some(expires_at),
            created_at,
        })
    }

    pub fn revoke_api_token(&self, id: i64) -> Result<Option<String>, String> {
        let conn = self.0.lock().map_err(|e| e.to_string())?;
        let stored_hash: Option<String> = conn
            .query_row("SELECT token FROM api_tokens WHERE id = ?1", [id], |r| r.get(0))
            .ok();
        conn.execute(
            "UPDATE api_tokens SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?1",
            [id],
        )
        .map_err(|e| e.to_string())?;
        Ok(stored_hash)
    }

    /// Constant-time verification of a candidate bearer/header token against stored SHA-256 hashes in `api_tokens`.
    /// Enforces `revoked_at IS NULL` and `expires_at > now`.
    pub fn verify_api_token(&self, candidate: &str) -> bool {
        if candidate.is_empty() {
            return false;
        }
        let candidate_hash = crate::db::hash_api_token(candidate);
        let conn = match self.0.lock() {
            Ok(c) => c,
            Err(_) => return false,
        };
        let Ok(mut stmt) = conn.prepare(
            "SELECT id, token, expires_at, revoked_at FROM api_tokens WHERE token != ''",
        ) else {
            return false;
        };
        let rows: Vec<(i64, String, Option<String>, Option<String>)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
            .map(|it| it.flatten().collect())
            .unwrap_or_default();
        drop(stmt);

        let now = chrono::Utc::now();
        let mut matched_id: Option<i64> = None;
        for (id, stored, expires_at, revoked_at) in rows {
            if revoked_at.as_deref().map(|s| !s.trim().is_empty()).unwrap_or(false) {
                continue;
            }
            if let Some(ref exp_str) = expires_at {
                let parsed_exp = chrono::DateTime::parse_from_rfc3339(exp_str.trim())
                    .map(|dt| dt.with_timezone(&chrono::Utc))
                    .ok()
                    .or_else(|| {
                        chrono::NaiveDateTime::parse_from_str(exp_str.trim(), "%Y-%m-%d %H:%M:%S")
                            .ok()
                            .map(|ndt| chrono::DateTime::<chrono::Utc>::from_naive_utc_and_offset(ndt, chrono::Utc))
                    });
                match parsed_exp {
                    Some(exp_dt) if exp_dt <= now => continue,
                    None if !exp_str.trim().is_empty() => continue,
                    _ => {}
                }
            }

            let is_match = if stored.starts_with("sha256:") {
                crate::remote::constant_time_compare(&candidate_hash, &stored)
            } else {
                crate::remote::constant_time_compare(candidate, &stored)
            };
            if is_match && matched_id.is_none() {
                matched_id = Some(id);
            }
        }
        if let Some(id) = matched_id {
            let _ = conn.execute(
                "UPDATE api_tokens SET last_used_at = datetime('now') WHERE id = ?1",
                [id],
            );
            true
        } else {
            false
        }
    }

    pub fn delete_api_token(&self, id: i64) -> Result<(), String> {
        let conn = self.0.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM api_tokens WHERE id = ?1", [id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Wipes all user data from the local SQLite database while keeping `_sync_loop_guard` active
    /// so no deletions are queued to `sync_outbox` (leaving remote UserDB untouched).
    pub fn wipe_all_local_data(&self) -> Result<(), String> {
        let conn = self.0.lock().map_err(|e| e.to_string())?;
        let _ = conn.execute("PRAGMA foreign_keys = OFF;", []);
        let _ = conn.execute(
            "CREATE TABLE IF NOT EXISTS _sync_loop_guard (active INTEGER PRIMARY KEY CHECK (active = 1));",
            [],
        );
        let _ = conn.execute("INSERT OR IGNORE INTO _sync_loop_guard (active) VALUES (1);", []);

        let mut stmt = conn
            .prepare(
                "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != '_sync_loop_guard'",
            )
            .map_err(|e| e.to_string())?;
        let tables: Vec<String> = stmt
            .query_map([], |r| r.get(0))
            .map_err(|e| e.to_string())?
            .filter_map(Result::ok)
            .collect();
        drop(stmt);

        for tbl in tables {
            let quoted = tbl.replace('"', "\"\"");
            let _ = conn.execute(&format!("DELETE FROM \"{}\"", quoted), []);
        }

        let _ = conn.execute("DELETE FROM _sync_loop_guard;", []);
        let _ = conn.execute("PRAGMA foreign_keys = ON;", []);
        let _ = conn.execute("VACUUM;", []);
        crate::db::schema::localdb::provision_local_database(&conn)?;
        Ok(())
    }

    pub fn list_all_installed_plugins_raw(&self) -> Vec<UserDbInstalledPluginRow> {
        let conn = self.0.lock().unwrap();
        let Ok(mut stmt) = conn.prepare(
            "SELECT id, plugin_id, scope, scope_id, installed_at, installed_by, version,
                    skills_url, commands_url, agents_url, hooks_url, rules_url, mcp_url,
                    skill_ids, agent_ids, mcp_ids, command_ids, hook_ids, rule_ids, connector_ids
             FROM installed_plugins ORDER BY installed_at DESC",
        ) else {
            return Vec::new();
        };
        let rows = stmt.query_map([], |r| {
            Ok(UserDbInstalledPluginRow {
                id: r.get(0)?,
                plugin_id: r.get(1)?,
                scope: r.get(2)?,
                scope_id: r.get(3)?,
                installed_at: r.get(4)?,
                installed_by: r.get(5)?,
                version: r.get(6)?,
                skills_url: r.get(7)?,
                commands_url: r.get(8)?,
                agents_url: r.get(9)?,
                hooks_url: r.get(10)?,
                rules_url: r.get(11)?,
                mcp_url: r.get(12)?,
                skill_ids: r.get(13)?,
                agent_ids: r.get(14)?,
                mcp_ids: r.get(15)?,
                command_ids: r.get(16)?,
                hook_ids: r.get(17)?,
                rule_ids: r.get(18)?,
                connector_ids: r.get(19)?,
            })
        });
        match rows {
            Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
            Err(_) => Vec::new(),
        }
    }

    pub fn get_userdb_config_row(&self, user_id: &str) -> Option<UserDbConfigRow> {
        let conn = self.0.lock().unwrap();
        if !user_id.is_empty() {
            if let Ok(row) = conn.query_row(
                "SELECT user_id, url, token_encrypted, off_platform, created_at, updated_at FROM userdb WHERE user_id = ?1",
                [user_id],
                |r| {
                    Ok(UserDbConfigRow {
                        user_id: r.get(0)?,
                        url: r.get(1)?,
                        token_encrypted: r.get(2)?,
                        off_platform: r.get(3)?,
                        created_at: r.get(4)?,
                        updated_at: r.get(5)?,
                    })
                },
            ) {
                return Some(row);
            }
        }

        conn.query_row(
            "SELECT user_id, url, token_encrypted, off_platform, created_at, updated_at FROM userdb ORDER BY updated_at DESC LIMIT 1",
            [],
            |r| {
                Ok(UserDbConfigRow {
                    user_id: r.get(0)?,
                    url: r.get(1)?,
                    token_encrypted: r.get(2)?,
                    off_platform: r.get(3)?,
                    created_at: r.get(4)?,
                    updated_at: r.get(5)?,
                })
            },
        ).ok()
    }

    pub fn upsert_userdb_config_row(
        &self,
        user_id: &str,
        url: &str,
        token_encrypted: &str,
        off_platform: i64,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO userdb (user_id, url, token_encrypted, off_platform, updated_at)
             VALUES (?1, ?2, ?3, ?4, datetime('now'))
             ON CONFLICT(user_id) DO UPDATE SET
                url = excluded.url,
                token_encrypted = excluded.token_encrypted,
                off_platform = excluded.off_platform,
                updated_at = excluded.updated_at",
            rusqlite::params![user_id, url, token_encrypted, off_platform],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    // ── Cloud Sync Log ──────────────────────────────────────────────────────────

    /// Record that a sync completed for (device_id, scope, scope_id).
    pub fn record_sync(
        &self,
        device_id: &str,
        scope: &str,
        scope_id: &str,
        sync_type: &str,
    ) {
        let conn = self.0.lock().unwrap();
        let _ = conn.execute(
            "INSERT INTO cloud_sync_log (device_id, scope, scope_id, sync_type, synced_at)
             VALUES (?1, ?2, ?3, ?4, datetime('now'))",
            rusqlite::params![device_id, scope, scope_id, sync_type],
        );
    }

    /// Returns the last synced_at ISO8601 string for (device_id, scope, scope_id), or None.
    pub fn last_synced_at(
        &self,
        device_id: &str,
        scope: &str,
        scope_id: &str,
    ) -> Option<String> {
        let conn = self.0.lock().unwrap();
        conn.query_row(
            "SELECT synced_at FROM cloud_sync_log
             WHERE device_id = ?1 AND scope = ?2 AND scope_id = ?3
             ORDER BY synced_at DESC LIMIT 1",
            rusqlite::params![device_id, scope, scope_id],
            |r| r.get(0),
        ).ok()
    }

    /// Returns true if the scope was synced within the last `seconds` seconds on this device.
    pub fn synced_recently(
        &self,
        device_id: &str,
        scope: &str,
        scope_id: &str,
        seconds: u64,
    ) -> bool {
        let conn = self.0.lock().unwrap();
        let count: i64 = conn.query_row(
            "SELECT count(*) FROM cloud_sync_log
             WHERE device_id = ?1 AND scope = ?2 AND scope_id = ?3
               AND synced_at >= datetime('now', ?4)",
            rusqlite::params![device_id, scope, scope_id, format!("-{seconds} seconds")],
            |r| r.get(0),
        ).unwrap_or(0);
        count > 0
    }

    // ── Local-First Org Members Cache ──────────────────────────────────────────

    pub fn get_cached_org_members(&self, org_id: &str) -> Vec<crate::db::CachedMember> {
        let conn = self.0.lock().unwrap();
        let mut stmt = match conn.prepare(
            "SELECT user_id, email, name, role, status FROM org_members WHERE org_id = ?1 ORDER BY email",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        stmt.query_map([org_id], |r| {
            Ok(crate::db::CachedMember {
                user_id: r.get(0)?,
                email: r.get(1)?,
                name: r.get(2)?,
                role: r.get(3)?,
                status: r.get(4)?,
            })
        })
        .map(|iter| iter.flatten().collect())
        .unwrap_or_default()
    }

    pub fn replace_cached_org_members(
        &self,
        org_id: &str,
        members: &[crate::db::CachedMember],
    ) -> Result<(), String> {
        let mut conn = self.0.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        let _ = tx.execute("DELETE FROM org_members WHERE org_id = ?1", [org_id]);
        for m in members {
            let _ = tx.execute(
                "INSERT INTO org_members (org_id, user_id, email, name, role, status, synced_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, datetime('now'))
                 ON CONFLICT(org_id, email) DO UPDATE SET
                   user_id = excluded.user_id,
                   name = excluded.name,
                   role = excluded.role,
                   status = excluded.status,
                   synced_at = excluded.synced_at",
                rusqlite::params![org_id, m.user_id, m.email, m.name, m.role, m.status],
            );
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn remove_cached_org_member(&self, org_id: &str, user_id: &str) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "DELETE FROM org_members WHERE org_id = ?1 AND user_id = ?2",
            rusqlite::params![org_id, user_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn update_cached_org_member_role(
        &self,
        org_id: &str,
        user_id: &str,
        role: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "UPDATE org_members SET role = ?1 WHERE org_id = ?2 AND user_id = ?3",
            rusqlite::params![role, org_id, user_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    // ── Local-First Project Members Cache ──────────────────────────────────────

    pub fn get_cached_project_members(&self, project_id: &str) -> Vec<crate::db::CachedMember> {
        let conn = self.0.lock().unwrap();
        let mut stmt = match conn.prepare(
            "SELECT user_id, email, name, role, status FROM project_members WHERE project_id = ?1 ORDER BY email",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        stmt.query_map([project_id], |r| {
            Ok(crate::db::CachedMember {
                user_id: r.get(0)?,
                email: r.get(1)?,
                name: r.get(2)?,
                role: r.get(3)?,
                status: r.get(4)?,
            })
        })
        .map(|iter| iter.flatten().collect())
        .unwrap_or_default()
    }

    pub fn replace_cached_project_members(
        &self,
        project_id: &str,
        members: &[crate::db::CachedMember],
    ) -> Result<(), String> {
        let mut conn = self.0.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        let _ = tx.execute("DELETE FROM project_members WHERE project_id = ?1", [project_id]);
        for m in members {
            let _ = tx.execute(
                "INSERT INTO project_members (project_id, user_id, email, name, role, status, synced_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, datetime('now'))
                 ON CONFLICT(project_id, email) DO UPDATE SET
                   user_id = excluded.user_id,
                   name = excluded.name,
                   role = excluded.role,
                   status = excluded.status,
                   synced_at = excluded.synced_at",
                rusqlite::params![project_id, m.user_id, m.email, m.name, m.role, m.status],
            );
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn remove_cached_project_member(
        &self,
        project_id: &str,
        user_id: &str,
    ) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "DELETE FROM project_members WHERE project_id = ?1 AND user_id = ?2",
            rusqlite::params![project_id, user_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }
}
