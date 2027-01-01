use super::*;

impl Db {
    pub fn insert_usage_event(&self, ev: &UsageEvent) -> Result<(), String> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT OR REPLACE INTO usage_events
                (id, project_id, org_id, user_id, session_id, model, provider, cli,
                 tokens_prompt, tokens_prompt_cached, tokens_completion, tokens_reasoning,
                 cost_usd, cache_hit_rate, estimated, synced, started_at, ended_at,
                 rate_prompt_per_1m, rate_cached_per_1m, rate_completion_per_1m, rate_reasoning_per_1m, agent_id)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,0,?16,?17,?18,?19,?20,?21,?22)",
            rusqlite::params![
                ev.id,
                ev.project_id,
                ev.org_id,
                ev.user_id,
                ev.session_id,
                ev.model,
                ev.provider,
                ev.cli,
                ev.tokens_prompt,
                ev.tokens_prompt_cached,
                ev.tokens_completion,
                ev.tokens_reasoning,
                ev.cost_usd,
                ev.cache_hit_rate,
                ev.estimated as i64,
                ev.started_at,
                ev.ended_at,
                ev.rate_prompt_per_1m.unwrap_or(0.0),
                ev.rate_cached_per_1m.unwrap_or(0.0),
                ev.rate_completion_per_1m.unwrap_or(0.0),
                ev.rate_reasoning_per_1m.unwrap_or(0.0),
                ev.agent_id,
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn unsynced_usage_events(&self) -> Result<Vec<UsageEvent>, String> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn
            .prepare(
                "SELECT id, project_id, org_id, user_id, session_id, model, provider, cli,
                        tokens_prompt, tokens_prompt_cached, tokens_completion, tokens_reasoning,
                        cost_usd, cache_hit_rate, estimated, started_at, ended_at,
                        rate_prompt_per_1m, rate_cached_per_1m, rate_completion_per_1m, rate_reasoning_per_1m,
                        agent_id
                 FROM usage_events WHERE synced = 0 ORDER BY created_at",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(UsageEvent {
                    id: r.get(0)?,
                    project_id: r.get(1)?,
                    org_id: r.get(2)?,
                    user_id: r.get(3)?,
                    session_id: r.get(4)?,
                    model: r.get(5)?,
                    provider: r.get(6)?,
                    cli: r.get(7)?,
                    tokens_prompt: r.get(8)?,
                    tokens_prompt_cached: r.get(9)?,
                    tokens_completion: r.get(10)?,
                    tokens_reasoning: r.get(11)?,
                    cost_usd: r.get(12)?,
                    cache_hit_rate: r.get(13)?,
                    estimated: r.get::<_, i64>(14)? != 0,
                    started_at: r.get(15)?,
                    ended_at: r.get(16)?,
                    rate_prompt_per_1m: r.get(17).ok(),
                    rate_cached_per_1m: r.get(18).ok(),
                    rate_completion_per_1m: r.get(19).ok(),
                    rate_reasoning_per_1m: r.get(20).ok(),
                    agent_id: r.get(21).ok(),
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }

    pub fn mark_usage_synced(&self, ids: &[String]) -> Result<(), String> {
        if ids.is_empty() {
            return Ok(());
        }
        let mut conn = self.0.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        for id in ids {
            tx.execute("UPDATE usage_events SET synced = 1 WHERE id = ?1", [id])
                .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())
    }

    pub fn list_usage_events_for_level(&self, level: &str, id: &str) -> Vec<UsageEvent> {
        let conn = match self.0.lock() {
            Ok(c) => c,
            Err(_) => return Vec::new(),
        };
        let sql = match level {
            "project" => "SELECT id, project_id, org_id, user_id, session_id, model, provider, cli,
                                tokens_prompt, tokens_prompt_cached, tokens_completion, tokens_reasoning,
                                cost_usd, cache_hit_rate, estimated, started_at, ended_at,
                                rate_prompt_per_1m, rate_cached_per_1m, rate_completion_per_1m, rate_reasoning_per_1m,
                                agent_id
                         FROM usage_events WHERE project_id = ?1 ORDER BY created_at",
            "org" => "SELECT id, project_id, org_id, user_id, session_id, model, provider, cli,
                            tokens_prompt, tokens_prompt_cached, tokens_completion, tokens_reasoning,
                            cost_usd, cache_hit_rate, estimated, started_at, ended_at,
                            rate_prompt_per_1m, rate_cached_per_1m, rate_completion_per_1m, rate_reasoning_per_1m,
                            agent_id
                     FROM usage_events
                     WHERE org_id = ?1
                        OR ( (org_id IS NULL OR org_id = '') AND (
                             project_id IN (SELECT project_id FROM project_org_cache WHERE org_id = ?1)
                             OR project_id IN (SELECT project_id FROM workspaces WHERE organization_id = ?1 OR organization_id IN (SELECT id FROM organizations WHERE id = ?1))
                           )
                        )
                     ORDER BY created_at",
            "user" => "SELECT id, project_id, org_id, user_id, session_id, model, provider, cli,
                                tokens_prompt, tokens_prompt_cached, tokens_completion, tokens_reasoning,
                                cost_usd, cache_hit_rate, estimated, started_at, ended_at,
                                rate_prompt_per_1m, rate_cached_per_1m, rate_completion_per_1m, rate_reasoning_per_1m,
                                agent_id
                         FROM usage_events WHERE (?1 = '' OR user_id = ?1) ORDER BY created_at",
            "account" => "SELECT id, project_id, org_id, user_id, session_id, model, provider, cli,
                                tokens_prompt, tokens_prompt_cached, tokens_completion, tokens_reasoning,
                                cost_usd, cache_hit_rate, estimated, started_at, ended_at,
                                rate_prompt_per_1m, rate_cached_per_1m, rate_completion_per_1m, rate_reasoning_per_1m,
                                agent_id
                         FROM usage_events ORDER BY created_at",
            _ => return Vec::new(),
        };
        let mut stmt = match conn.prepare(sql) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let row_mapper = |r: &rusqlite::Row| -> rusqlite::Result<UsageEvent> {
            Ok(UsageEvent {
                id: r.get(0)?,
                project_id: r.get(1)?,
                org_id: r.get(2)?,
                user_id: r.get(3)?,
                session_id: r.get(4)?,
                model: r.get(5)?,
                provider: r.get(6)?,
                cli: r.get(7)?,
                tokens_prompt: r.get(8)?,
                tokens_prompt_cached: r.get(9)?,
                tokens_completion: r.get(10)?,
                tokens_reasoning: r.get(11)?,
                cost_usd: r.get(12)?,
                cache_hit_rate: r.get(13)?,
                estimated: r.get::<_, i64>(14)? != 0,
                started_at: r.get(15)?,
                ended_at: r.get(16)?,
                rate_prompt_per_1m: r.get(17).ok(),
                rate_cached_per_1m: r.get(18).ok(),
                rate_completion_per_1m: r.get(19).ok(),
                rate_reasoning_per_1m: r.get(20).ok(),
                agent_id: r.get(21).ok(),
            })
        };

        let result = if level == "account" {
            stmt.query_map([], row_mapper)
        } else {
            stmt.query_map([id], row_mapper)
        };

        match result {
            Ok(iter) => iter.flatten().collect(),
            Err(_) => Vec::new(),
        }
    }

    /// Helper function to merge JSON object metric maps by summing numeric counts.
    fn merge_json_metric_map(acc: &mut serde_json::Value, incoming: &serde_json::Value) {
        if let (Some(acc_obj), Some(inc_obj)) = (acc.as_object_mut(), incoming.as_object()) {
            for (k, v) in inc_obj {
                if let Some(inc_num) = v.as_i64() {
                    let cur = acc_obj.get(k).and_then(|x| x.as_i64()).unwrap_or(0);
                    acc_obj.insert(k.clone(), serde_json::json!(cur + inc_num));
                } else if let Some(inc_f) = v.as_f64() {
                    let cur = acc_obj.get(k).and_then(|x| x.as_f64()).unwrap_or(0.0);
                    acc_obj.insert(k.clone(), serde_json::json!(cur + inc_f));
                } else {
                    acc_obj.insert(k.clone(), v.clone());
                }
            }
        }
    }

    /// Read one device's aggregate row for a table and id.
    pub fn get_device_usage_row(&self, table: &str, id: &str, device_id: &str) -> Option<serde_json::Value> {
        if !matches!(table, "project_usage" | "org_usage" | "account_usage" | "user_usage" | "agent_usage") {
            return None;
        }
        let conn = self.0.lock().unwrap();
        let parse = |s: String| serde_json::from_str(&s).unwrap_or(serde_json::json!({}));
        if table == "agent_usage" {
            let sql = "SELECT tokens_prompt_lifetime, tokens_prompt_cached_lifetime,
                              tokens_completion_lifetime, tokens_reasoning_lifetime, cost_lifetime_usd,
                              sessions_lifetime, session_count, cache_hits_lifetime, analytics_lifetime,
                              usage_24h, usage_7d, usage_30d, usage_12m, by_model, by_provider,
                              by_cli, by_member, by_project, by_org, heatmap_365d, updated_at,
                              project_id, agent_id, first_event_at, last_event_at, device_id
                       FROM agent_usage WHERE (id = ?1 OR (project_id = ?2 AND agent_id = ?3) OR agent_id = ?1) AND device_id = ?4";
            let (p_part, a_part) = if let Some((p, a)) = id.split_once(':') {
                (p, a)
            } else {
                ("", id)
            };
            return conn.query_row(sql, rusqlite::params![id, p_part, a_part, device_id], |r| {
                Ok(serde_json::json!({
                    "id": id,
                    "tokens_prompt_lifetime": r.get::<_, i64>(0)?,
                    "tokens_prompt_cached_lifetime": r.get::<_, i64>(1)?,
                    "tokens_completion_lifetime": r.get::<_, i64>(2)?,
                    "tokens_reasoning_lifetime": r.get::<_, i64>(3)?,
                    "cost_lifetime_usd": r.get::<_, f64>(4)?,
                    "sessions_lifetime": r.get::<_, i64>(5)?,
                    "session_count": r.get::<_, i64>(6)?,
                    "cache_hits_lifetime": r.get::<_, i64>(7)?,
                    "analytics_lifetime": parse(r.get(8)?),
                    "usage_24h": parse(r.get(9)?),
                    "usage_7d": parse(r.get(10)?),
                    "usage_30d": parse(r.get(11)?),
                    "usage_12m": parse(r.get(12)?),
                    "by_model": parse(r.get(13)?),
                    "by_provider": parse(r.get(14)?),
                    "by_cli": parse(r.get(15)?),
                    "by_member": parse(r.get(16)?),
                    "by_project": parse(r.get(17)?),
                    "by_org": parse(r.get(18)?),
                    "heatmap_365d": parse(r.get(19)?),
                    "updated_at": r.get::<_, String>(20)?,
                    "project_id": r.get::<_, String>(21)?,
                    "agent_id": r.get::<_, String>(22)?,
                    "first_event_at": r.get::<_, Option<String>>(23)?,
                    "last_event_at": r.get::<_, Option<String>>(24)?,
                    "device_id": r.get::<_, String>(25)?,
                }))
            }).ok();
        }

        let sql = format!(
            "SELECT tokens_prompt_lifetime, tokens_prompt_cached_lifetime,
                    tokens_completion_lifetime, tokens_reasoning_lifetime, cost_lifetime_usd,
                    sessions_lifetime, cache_hits_lifetime, analytics_lifetime,
                    usage_24h, usage_7d, usage_30d, usage_12m, by_model, by_provider,
                    by_cli, by_member, by_project, by_org, heatmap_365d, updated_at, device_id
             FROM {} WHERE id = ?1 AND device_id = ?2",
            table
        );
        conn.query_row(&sql, [id, device_id], |r| {
            Ok(serde_json::json!({
                "id": id,
                "tokens_prompt_lifetime": r.get::<_, i64>(0)?,
                "tokens_prompt_cached_lifetime": r.get::<_, i64>(1)?,
                "tokens_completion_lifetime": r.get::<_, i64>(2)?,
                "tokens_reasoning_lifetime": r.get::<_, i64>(3)?,
                "cost_lifetime_usd": r.get::<_, f64>(4)?,
                "sessions_lifetime": r.get::<_, i64>(5)?,
                "cache_hits_lifetime": r.get::<_, i64>(6)?,
                "analytics_lifetime": parse(r.get(7)?),
                "usage_24h": parse(r.get(8)?),
                "usage_7d": parse(r.get(9)?),
                "usage_30d": parse(r.get(10)?),
                "usage_12m": parse(r.get(11)?),
                "by_model": parse(r.get(12)?),
                "by_provider": parse(r.get(13)?),
                "by_cli": parse(r.get(14)?),
                "by_member": parse(r.get(15)?),
                "by_project": parse(r.get(16)?),
                "by_org": parse(r.get(17)?),
                "heatmap_365d": parse(r.get(18)?),
                "updated_at": r.get::<_, String>(19)?,
                "device_id": r.get::<_, String>(20)?,
            }))
        })
        .ok()
    }

    /// Read one aggregate row as a JSON object summed across all devices (Item 3: mode K rollup).
    /// `table` must be one of project_usage|org_usage|account_usage|user_usage|agent_usage. Returns None if absent.
    pub fn get_usage_row(&self, table: &str, id: &str) -> Option<serde_json::Value> {
        if !matches!(table, "project_usage" | "org_usage" | "account_usage" | "user_usage" | "agent_usage") {
            return None;
        }
        let conn = self.0.lock().unwrap();
        let parse = |s: String| serde_json::from_str(&s).unwrap_or(serde_json::json!({}));

        if table == "agent_usage" {
            let sql = "SELECT tokens_prompt_lifetime, tokens_prompt_cached_lifetime,
                              tokens_completion_lifetime, tokens_reasoning_lifetime, cost_lifetime_usd,
                              sessions_lifetime, session_count, cache_hits_lifetime, analytics_lifetime,
                              usage_24h, usage_7d, usage_30d, usage_12m, by_model, by_provider,
                              by_cli, by_member, by_project, by_org, heatmap_365d, updated_at,
                              project_id, agent_id, first_event_at, last_event_at, device_id
                       FROM agent_usage WHERE id = ?1 OR (project_id = ?2 AND agent_id = ?3) OR agent_id = ?1";
            let (p_part, a_part) = if let Some((p, a)) = id.split_once(':') {
                (p, a)
            } else {
                ("", id)
            };
            let Ok(mut stmt) = conn.prepare(sql) else { return None; };
            let rows: Vec<serde_json::Value> = stmt.query_map(rusqlite::params![id, p_part, a_part], |r| {
                Ok(serde_json::json!({
                    "id": id,
                    "tokens_prompt_lifetime": r.get::<_, i64>(0)?,
                    "tokens_prompt_cached_lifetime": r.get::<_, i64>(1)?,
                    "tokens_completion_lifetime": r.get::<_, i64>(2)?,
                    "tokens_reasoning_lifetime": r.get::<_, i64>(3)?,
                    "cost_lifetime_usd": r.get::<_, f64>(4)?,
                    "sessions_lifetime": r.get::<_, i64>(5)?,
                    "session_count": r.get::<_, i64>(6)?,
                    "cache_hits_lifetime": r.get::<_, i64>(7)?,
                    "analytics_lifetime": parse(r.get(8)?),
                    "usage_24h": parse(r.get(9)?),
                    "usage_7d": parse(r.get(10)?),
                    "usage_30d": parse(r.get(11)?),
                    "usage_12m": parse(r.get(12)?),
                    "by_model": parse(r.get(13)?),
                    "by_provider": parse(r.get(14)?),
                    "by_cli": parse(r.get(15)?),
                    "by_member": parse(r.get(16)?),
                    "by_project": parse(r.get(17)?),
                    "by_org": parse(r.get(18)?),
                    "heatmap_365d": parse(r.get(19)?),
                    "updated_at": r.get::<_, String>(20)?,
                    "project_id": r.get::<_, String>(21)?,
                    "agent_id": r.get::<_, String>(22)?,
                    "first_event_at": r.get::<_, Option<String>>(23)?,
                    "last_event_at": r.get::<_, Option<String>>(24)?,
                    "device_id": r.get::<_, String>(25)?,
                }))
            }).ok()?.flatten().collect();

            if rows.is_empty() {
                return None;
            }
            if rows.len() == 1 {
                return Some(rows.into_iter().next().unwrap());
            }

            // Sum across devices without double counting
            let mut acc = rows[0].clone();
            for next in &rows[1..] {
                acc["tokens_prompt_lifetime"] = serde_json::json!(acc["tokens_prompt_lifetime"].as_i64().unwrap_or(0) + next["tokens_prompt_lifetime"].as_i64().unwrap_or(0));
                acc["tokens_prompt_cached_lifetime"] = serde_json::json!(acc["tokens_prompt_cached_lifetime"].as_i64().unwrap_or(0) + next["tokens_prompt_cached_lifetime"].as_i64().unwrap_or(0));
                acc["tokens_completion_lifetime"] = serde_json::json!(acc["tokens_completion_lifetime"].as_i64().unwrap_or(0) + next["tokens_completion_lifetime"].as_i64().unwrap_or(0));
                acc["tokens_reasoning_lifetime"] = serde_json::json!(acc["tokens_reasoning_lifetime"].as_i64().unwrap_or(0) + next["tokens_reasoning_lifetime"].as_i64().unwrap_or(0));
                acc["cost_lifetime_usd"] = serde_json::json!(acc["cost_lifetime_usd"].as_f64().unwrap_or(0.0) + next["cost_lifetime_usd"].as_f64().unwrap_or(0.0));
                acc["sessions_lifetime"] = serde_json::json!(acc["sessions_lifetime"].as_i64().unwrap_or(0) + next["sessions_lifetime"].as_i64().unwrap_or(0));
                acc["session_count"] = serde_json::json!(acc["session_count"].as_i64().unwrap_or(0) + next["session_count"].as_i64().unwrap_or(0));
                acc["cache_hits_lifetime"] = serde_json::json!(acc["cache_hits_lifetime"].as_i64().unwrap_or(0) + next["cache_hits_lifetime"].as_i64().unwrap_or(0));
                Self::merge_json_metric_map(&mut acc["by_model"], &next["by_model"]);
                Self::merge_json_metric_map(&mut acc["by_provider"], &next["by_provider"]);
                Self::merge_json_metric_map(&mut acc["by_cli"], &next["by_cli"]);
                Self::merge_json_metric_map(&mut acc["by_member"], &next["by_member"]);
                Self::merge_json_metric_map(&mut acc["by_project"], &next["by_project"]);
                Self::merge_json_metric_map(&mut acc["by_org"], &next["by_org"]);
                if next["updated_at"].as_str().unwrap_or("") > acc["updated_at"].as_str().unwrap_or("") {
                    acc["updated_at"] = next["updated_at"].clone();
                }
            }
            return Some(acc);
        }

        let sql = format!(
            "SELECT tokens_prompt_lifetime, tokens_prompt_cached_lifetime,
                    tokens_completion_lifetime, tokens_reasoning_lifetime, cost_lifetime_usd,
                    sessions_lifetime, cache_hits_lifetime, analytics_lifetime,
                    usage_24h, usage_7d, usage_30d, usage_12m, by_model, by_provider,
                    by_cli, by_member, by_project, by_org, heatmap_365d, updated_at, device_id
             FROM {} WHERE id = ?1",
            table
        );
        let Ok(mut stmt) = conn.prepare(&sql) else { return None; };
        let rows: Vec<serde_json::Value> = stmt.query_map([id], |r| {
            Ok(serde_json::json!({
                "id": id,
                "tokens_prompt_lifetime": r.get::<_, i64>(0)?,
                "tokens_prompt_cached_lifetime": r.get::<_, i64>(1)?,
                "tokens_completion_lifetime": r.get::<_, i64>(2)?,
                "tokens_reasoning_lifetime": r.get::<_, i64>(3)?,
                "cost_lifetime_usd": r.get::<_, f64>(4)?,
                "sessions_lifetime": r.get::<_, i64>(5)?,
                "cache_hits_lifetime": r.get::<_, i64>(6)?,
                "analytics_lifetime": parse(r.get(7)?),
                "usage_24h": parse(r.get(8)?),
                "usage_7d": parse(r.get(9)?),
                "usage_30d": parse(r.get(10)?),
                "usage_12m": parse(r.get(11)?),
                "by_model": parse(r.get(12)?),
                "by_provider": parse(r.get(13)?),
                "by_cli": parse(r.get(14)?),
                "by_member": parse(r.get(15)?),
                "by_project": parse(r.get(16)?),
                "by_org": parse(r.get(17)?),
                "heatmap_365d": parse(r.get(18)?),
                "updated_at": r.get::<_, String>(19)?,
                "device_id": r.get::<_, String>(20)?,
            }))
        }).ok()?.flatten().collect();

        if rows.is_empty() {
            return None;
        }
        if rows.len() == 1 {
            return Some(rows.into_iter().next().unwrap());
        }

        // Sum across devices without double counting
        let mut acc = rows[0].clone();
        for next in &rows[1..] {
            acc["tokens_prompt_lifetime"] = serde_json::json!(acc["tokens_prompt_lifetime"].as_i64().unwrap_or(0) + next["tokens_prompt_lifetime"].as_i64().unwrap_or(0));
            acc["tokens_prompt_cached_lifetime"] = serde_json::json!(acc["tokens_prompt_cached_lifetime"].as_i64().unwrap_or(0) + next["tokens_prompt_cached_lifetime"].as_i64().unwrap_or(0));
            acc["tokens_completion_lifetime"] = serde_json::json!(acc["tokens_completion_lifetime"].as_i64().unwrap_or(0) + next["tokens_completion_lifetime"].as_i64().unwrap_or(0));
            acc["tokens_reasoning_lifetime"] = serde_json::json!(acc["tokens_reasoning_lifetime"].as_i64().unwrap_or(0) + next["tokens_reasoning_lifetime"].as_i64().unwrap_or(0));
            acc["cost_lifetime_usd"] = serde_json::json!(acc["cost_lifetime_usd"].as_f64().unwrap_or(0.0) + next["cost_lifetime_usd"].as_f64().unwrap_or(0.0));
            acc["sessions_lifetime"] = serde_json::json!(acc["sessions_lifetime"].as_i64().unwrap_or(0) + next["sessions_lifetime"].as_i64().unwrap_or(0));
            acc["cache_hits_lifetime"] = serde_json::json!(acc["cache_hits_lifetime"].as_i64().unwrap_or(0) + next["cache_hits_lifetime"].as_i64().unwrap_or(0));
            Self::merge_json_metric_map(&mut acc["by_model"], &next["by_model"]);
            Self::merge_json_metric_map(&mut acc["by_provider"], &next["by_provider"]);
            Self::merge_json_metric_map(&mut acc["by_cli"], &next["by_cli"]);
            Self::merge_json_metric_map(&mut acc["by_member"], &next["by_member"]);
            Self::merge_json_metric_map(&mut acc["by_project"], &next["by_project"]);
            Self::merge_json_metric_map(&mut acc["by_org"], &next["by_org"]);
            if next["updated_at"].as_str().unwrap_or("") > acc["updated_at"].as_str().unwrap_or("") {
                acc["updated_at"] = next["updated_at"].clone();
            }
        }
        Some(acc)
    }

    /// Read all aggregate rows for one of project_usage|org_usage|account_usage|user_usage|agent_usage,
    /// summed across all devices per Item 3.
    pub fn list_usage_rows(&self, table: &str) -> Vec<serde_json::Value> {
        if !matches!(table, "project_usage" | "org_usage" | "account_usage" | "user_usage" | "agent_usage") {
            return Vec::new();
        }
        let ids: Vec<String> = {
            let conn = self.0.lock().unwrap();
            let sql = format!("SELECT DISTINCT id FROM {}", table);
            let Ok(mut stmt) = conn.prepare(&sql) else {
                return Vec::new();
            };
            stmt.query_map([], |r| r.get(0)).ok().map(|iter| iter.flatten().collect()).unwrap_or_default()
        };

        ids.into_iter().filter_map(|id| self.get_usage_row(table, &id)).collect()
    }

    /// Upsert one aggregate row from a JSON object (keyed by id and device_id per Mode K).
    pub fn put_usage_row(&self, table: &str, row: &serde_json::Value) -> Result<(), String> {
        if !matches!(table, "project_usage" | "org_usage" | "account_usage" | "user_usage" | "agent_usage") {
            return Err("invalid usage table".into());
        }
        let conn = self.0.lock().unwrap();
        let id = row["id"].as_str().ok_or("usage row missing id")?;
        let device_id = if let Some(d) = row["device_id"].as_str().filter(|s| !s.is_empty()) {
            d.to_string()
        } else {
            Self::current_device_id_from_conn(&conn).unwrap_or_else(|| "local-device".to_string())
        };

        let i = |k: &str| row[k].as_i64().unwrap_or(0);
        let f = |k: &str| row[k].as_f64().unwrap_or(0.0);
        let j = |k: &str| row[k].to_string();

        if table == "agent_usage" {
            let (proj_id, agent_id) = if let Some((p, a)) = id.split_once(':') {
                (row["project_id"].as_str().unwrap_or(p), row["agent_id"].as_str().unwrap_or(a))
            } else {
                (row["project_id"].as_str().unwrap_or(""), row["agent_id"].as_str().unwrap_or(id))
            };
            let first_ev = row["first_event_at"].as_str();
            let last_ev = row["last_event_at"].as_str();
            let sess_count = i("session_count").max(i("sessions_lifetime"));
            let sql = "INSERT OR REPLACE INTO agent_usage (id, project_id, agent_id, device_id,
                tokens_prompt_lifetime, tokens_prompt_cached_lifetime, tokens_completion_lifetime,
                tokens_reasoning_lifetime, cost_lifetime_usd, sessions_lifetime, session_count,
                cache_hits_lifetime, first_event_at, last_event_at, analytics_lifetime, usage_24h,
                usage_7d, usage_30d, usage_12m, by_model, by_provider, by_cli, by_member,
                by_project, by_org, heatmap_365d, last_synced_at, updated_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24,?25,?26,datetime('now'),datetime('now'))";
            conn.execute(sql, rusqlite::params![
                id, proj_id, agent_id, device_id,
                i("tokens_prompt_lifetime"), i("tokens_prompt_cached_lifetime"),
                i("tokens_completion_lifetime"), i("tokens_reasoning_lifetime"),
                f("cost_lifetime_usd"), i("sessions_lifetime"), sess_count,
                i("cache_hits_lifetime"), first_ev, last_ev,
                j("analytics_lifetime"), j("usage_24h"), j("usage_7d"), j("usage_30d"), j("usage_12m"),
                j("by_model"), j("by_provider"), j("by_cli"), j("by_member"), j("by_project"), j("by_org"),
                j("heatmap_365d"),
            ]).map_err(|e| e.to_string())?;
            return Ok(());
        }

        let sql = format!(
            "INSERT OR REPLACE INTO {} (id, device_id, tokens_prompt_lifetime, tokens_prompt_cached_lifetime,
                tokens_completion_lifetime, tokens_reasoning_lifetime, cost_lifetime_usd,
                sessions_lifetime, cache_hits_lifetime, analytics_lifetime, usage_24h, usage_7d,
                usage_30d, usage_12m, by_model, by_provider, by_cli, by_member, by_project,
                by_org, heatmap_365d, last_synced_at, updated_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,
                     datetime('now'), datetime('now'))",
            table
        );
        conn.execute(
            &sql,
            rusqlite::params![
                id,
                device_id,
                i("tokens_prompt_lifetime"),
                i("tokens_prompt_cached_lifetime"),
                i("tokens_completion_lifetime"),
                i("tokens_reasoning_lifetime"),
                f("cost_lifetime_usd"),
                i("sessions_lifetime"),
                i("cache_hits_lifetime"),
                j("analytics_lifetime"),
                j("usage_24h"),
                j("usage_7d"),
                j("usage_30d"),
                j("usage_12m"),
                j("by_model"),
                j("by_provider"),
                j("by_cli"),
                j("by_member"),
                j("by_project"),
                j("by_org"),
                j("heatmap_365d"),
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /// Resolves an agent_id for a given session by checking chat_sessions,
    /// session_history, or bot-session identifier conventions.
    pub fn get_session_agent_id(&self, session_id: &str) -> Option<String> {
        let conn = self.0.lock().ok()?;
        if let Ok(agent) = conn.query_row(
            "SELECT agent_id FROM chat_sessions WHERE id = ?1 AND agent_id IS NOT NULL AND agent_id != ''",
            [session_id],
            |r| r.get::<_, String>(0),
        ) {
            return Some(agent);
        }
        if let Ok(agent) = conn.query_row(
            "SELECT agent_id FROM session_history WHERE (session_id = ?1 OR CAST(id AS TEXT) = ?1) AND agent_id IS NOT NULL AND agent_id != ''",
            [session_id],
            |r| r.get::<_, String>(0),
        ) {
            return Some(agent);
        }
        if let Some(pos) = session_id.find(":bot:") {
            let rem = &session_id[pos + 5..];
            let bot_name = rem.split(':').next().unwrap_or("");
            if !bot_name.is_empty() {
                return Some(bot_name.to_string());
            }
        }
        None
    }

    /// Checks if a session_id already has at least one recorded event in usage_events.
    pub fn has_prior_usage_event_for_session(&self, session_id: &str) -> bool {
        let conn = match self.0.lock() {
            Ok(c) => c,
            Err(_) => return false,
        };
        conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM usage_events WHERE session_id = ?1)",
            [session_id],
            |r| r.get(0),
        )
        .unwrap_or(false)
    }
}
