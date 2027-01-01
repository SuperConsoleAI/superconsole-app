---
title: "Project-Level Agents & SuperBots"
subtitle: "Autonomous bots scoped to your repository"
seo_title: "Project-Level Agents and SuperBots | SuperConsole"
slug: project-level-agents-superbots
description: "Configure autonomous SuperBots and agents at project level with file-backed identities, custom run modes, approval gates, and weekly repository spend caps."
collection: projects-and-scope
type: concept
order: 3
updated: 2026-10-22
status: verified
faq:
  - q: "Where are project-level bots stored?"
    a: "Bot identities are stored as plain files in .superconsole/agents/<bot_name>/ inside the workspace, and indexed in the local SQLite database."
  - q: "What run modes do project agents support?"
    a: "Project agents support three run modes: CLI for headless terminal runs, Chat for native streaming, and Auto for router-directed execution."
  - q: "How do budgets work for project bots?"
    a: "Each bot can have a weekly expenditure limit in USD. When total session spend reaches that cap, SuperConsole pauses the bot."
---

SuperBots are autonomous agents configured with file-backed identities, episodic memory and execution safety limits scoped to a specific project.

## Bot Structure

Inside a workspace, each bot lives in `.superconsole/agents/<bot_name>/` and uses three core definition files:

- `agent.md`: The agent description, model selection, run mode and tool permissions.
- `SOUL.md`: Behavior guidelines, communication tone and project instructions.
- `MEMORY.md`: Long-term episodic notes updated as the bot performs work.

Because these files reside inside the project directory, they can be tracked in version control alongside your application code.

## Run Modes

When you invoke a project agent, it can operate in one of three modes:

- **CLI mode**: Runs headless command-line sessions inside an isolated terminal PTY.
- **Chat mode**: Provides real-time token streaming chat directly within the workspace interface.
- **Auto mode**: A router agent reads project memory and the catalog of available agents, choosing the appropriate specialist bot for the task.

## Approval Gates

Project bots can request sensitive operations, such as executing shell commands or calling external connectors. Sensitive actions trigger an approval gate stored in the `bot_approvals` table.

You can review, approve or deny these actions from the desktop interface, the mobile companion inbox, or Telegram. Credentials and API tokens are automatically masked in notifications and audit logs.

## Weekly Budgets

To keep autonomous runs within predictable cost limits, you can set a weekly spending cap (`budget_usd_weekly`) on each bot. SuperConsole aggregates token spend across active, archived and deleted sessions. When a bot reaches its weekly cap, execution pauses until you adjust the budget or the cycle resets.

## Next

- [What are SuperBots?](/superbots/what-are-superbots): Core concepts behind the bot platform.
- [Project-Level Usage & Budgets](/projects-and-scope/project-level-usage-budgets): Token and cost accounting.
- [The .superconsole/ Directory](/configuration/superconsole-directory): Structure of agent definition files.
