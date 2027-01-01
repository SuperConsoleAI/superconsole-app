---
title: "Project-Level CLI Config"
subtitle: "Custom CLI flags, models and transports"
seo_title: "Configure Project-Level CLI Agents | SuperConsole"
slug: project-level-cli-config
description: "Configure CLI agent flags, prompt transports, default models, and hooks at project level to customize Claude Code, Codex, and other tools per repository."
collection: projects-and-scope
type: how-to
order: 6
updated: 2026-10-22
status: verified
faq:
  - q: "How does SuperConsole apply CLI configuration to external tools?"
    a: "Before spawning a terminal process, SuperConsole writes your model and flag choices directly to the tool's native configuration file on your drive."
  - q: "What is the difference between argv and stdin prompt transport?"
    a: "Argv passes the prompt as a command-line argument when starting the tool, while stdin pipes the text into the process after launch."
  - q: "Can I set a different default model for each repository?"
    a: "Yes. Setting a default model in project CLI configuration overrides the organization and account defaults for that workspace."
---

Configure CLI runner settings at project level to customize default models, command flags and prompt delivery mechanisms for each repository.

## Requirements

You need an active workspace in SuperConsole and the corresponding CLI tool installed on your computer.

## Configure a Project CLI Agent

1. Open your workspace and click the **Settings** icon on the sidebar rail.
2. Select the **CLI Agents** section.
3. In the scope dropdown, choose **Project**.
4. Select the agent you want to customize (such as **Claude Code**, **Codex**, **Factory Droid** or **Antigravity**).
5. Configure the agent fields:
   - **Default Model**: Choose the preferred model for this repository.
   - **Command Arguments**: Add custom flags passed during startup (such as `--verbose` or `--dangerously-skip-permissions`).
   - **Prompt Transport**: Select whether the tool accepts initial instructions via `argv` (command argument) or `stdin` (piped stream).
   - **Lifecycle Hooks**: Attach scripts from `.superconsole/hooks/` to run before or after sessions.
6. Click **Save**.

The settings are saved to the `project_cli` table in SQLite.

## Pre-Run Configuration Synchronization

When you open a terminal tab or run a CLI agent, SuperConsole synchronizes your project configuration directly with the native configuration file on disk:

- Claude Code: `~/.claude/settings.json`
- Codex: `~/.codex/config.toml`
- Factory Droid: `~/.factory/settings.json`
- Antigravity: `~/.gemini/antigravity-cli/settings.json`

Because configuration is written to disk before execution begins, the CLI binary picks up your project model and reasoning preferences naturally without requiring manual shell exports.

## Cascading Fallbacks

CLI configuration resolves through four layers:

`Project Config → Org Config → Account Config → Bundled Defaults`

If you do not specify custom flags or models in a project, SuperConsole applies the settings defined in your organization or account tier.

## Next

- [Supported CLIs (Claude, Droid, Codex, Antigravity, Shell)](/cli-agents/supported-clis): Detailed reference for each agent.
- [Choosing a Model & Reasoning Effort](/cli-agents/choosing-model-reasoning-effort): Granular reasoning effort controls.
- [Multi-Tier CLI Config (Project → Org → Account → Defaults)](/cli-agents/multi-tier-cli-config): How tiers cascade across the app.
