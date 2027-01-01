---
title: "Project-Level Usage & Budgets"
subtitle: "Track tokens and costs per codebase"
seo_title: "Project-Level Usage and Spend Budgets | SuperConsole"
slug: project-level-usage-budgets
description: "Monitor token consumption, prompt caching, reasoning effort, and dollar costs per project, with weekly expenditure limits to pause runaway agent runs."
collection: projects-and-scope
type: concept
order: 8
updated: 2026-10-22
status: verified
faq:
  - q: "What metrics are tracked at project level?"
    a: "SuperConsole tracks input tokens, output tokens, reasoning tokens, prompt caching hits, and estimated dollar costs based on live model pricing."
  - q: "Does resuming an earlier session duplicate token counts?"
    a: "No. SuperConsole calculates incremental usage deltas against parent sessions to prevent double-counting upon resumption."
  - q: "What happens when a SuperBot reaches its weekly spend cap?"
    a: "The engine pauses the bot and records the cap limit in the status footer, preventing further autonomous runs until the budget is adjusted or the cycle resets."
---

SuperConsole provides four-tier usage and cost accounting to track token consumption and expenditure across projects, organizations, users and machine accounts.

## Project Usage Tracking

Every terminal session, native chat interaction and autonomous bot execution records consumption metrics linked to its project ID:

- **Input and Output Tokens**: Standard prompt and completion token counts.
- **Reasoning Tokens**: Extended thinking tokens consumed by reasoning models.
- **Prompt Caching**: Cached prompt tokens (`tokens_prompt_cached`) billed at discounted cache read rates.
- **Estimated Cost**: Real-time dollar totals calculated from the built-in pricing cache.

These figures roll up into the `project_usage` table in SQLite and appear in the status footer under each terminal session.

## Incremental Resumed Session Deltas

When you resume an existing CLI session (such as `claude --resume <UUID>` or `codex resume <UUID>`), the tool reports cumulative lifetime tokens for that session.

To avoid double-counting historical tokens, SuperConsole queries the parent session record (`get_previous_session_usage`) and calculates the net delta consumed during the current execution. Only the net increase is added to the project's cumulative usage totals.

## Weekly Bot Budgets

To keep autonomous runs under control, you can define a weekly expenditure cap (`budget_usd_weekly`) on individual SuperBots.

The budget engine aggregates spend across active, archived and deleted bot sessions. When a bot's weekly expenditure reaches its cap, SuperConsole pauses execution and surfaces an alert card in the desktop interface and mobile companion. You can increase the budget limit or wait for the weekly cycle to reset.

## Next

- [Usage Dashboard](/usage-and-cost/usage-dashboard): Explore aggregate token and cost analytics.
- [4-Tier Rollups (Project, Org, User, Account)](/usage-and-cost/4-tier-rollups): How usage aggregates across tiers.
- [Put a Weekly Budget on a Bot](/recipes/put-weekly-budget-on-bot): Step-by-step instructions for bot caps.
