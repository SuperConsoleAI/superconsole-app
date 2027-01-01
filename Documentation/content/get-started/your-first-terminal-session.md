---
title: "Your First Terminal Session"
subtitle: "Start real PTY sessions with CLI agents"
seo_title: "Launch Your First Terminal Session | SuperConsole"
slug: your-first-terminal-session
description: "Launch your first terminal session in SuperConsole with true PTY streaming, pre-run CLI model selection, reasoning effort chips, and multi-CLI resumes."
collection: get-started
type: how-to
order: 4
updated: 2026-10-22
status: verified
faq:
  - q: "What happens if I close a terminal tab while a command is running?"
    a: "Closing a tab terminates the running child process, stopping it from continuing in the background."
  - q: "How does SuperConsole configure the model for my CLI tool?"
    a: "Before launching the process, SuperConsole updates the tool's native configuration file on your drive, such as ~/.claude/settings.json or ~/.codex/config.toml."
---

Open a terminal tab in SuperConsole to run real pseudo-terminal (PTY) sessions for CLI tools like Claude Code, Codex, Antigravity and Factory Droid with live cost tracking.

## Requirements

You need an active workspace in SuperConsole and the CLI binary installed in your shell path.

## Launch a Terminal Tab

1. Select your workspace in the left sidebar.
2. In the tab strip above the main panel, click the **+** button.
3. Select an agent preset: **Claude Code**, **Codex**, **Antigravity**, **Droid** or **Terminal** (standard shell).
4. SuperConsole spawns a PTY session using `portable-pty` and renders it via xterm.js with the bundled JetBrains Mono Nerd Font.

## Choose Model and Reasoning Effort

Before your CLI session starts executing, you can configure the model and reasoning depth from the status footer:

1. Click the model chip (such as **Claude 3.7 Sonnet**) to open the model picker and select your preferred LLM.
2. Click the reasoning effort chip to choose a depth tier: **Low**, **Medium**, **High**, **Extra High**, **Max**, **Ultra** or **off**.
3. SuperConsole writes these selections directly into the native configuration file on disk (`~/.claude/settings.json`, `~/.codex/config.toml`, `~/.factory/settings.json` or `~/.gemini/antigravity-cli/settings.json`) before running the command.

## Status Footer Indicators

While your terminal session runs, the status footer displays live session metrics:

- Current Git branch name and diff line counters (`+added`, `-deleted`).
- Files button that toggles the file explorer and code editor alongside your terminal.
- Token metrics for input, output and reasoning tokens.
- Cost summaries calculated from the built-in model pricing cache.

## Terminate a Session

To end a running terminal session, type `exit` in the shell or click the close button on the tab. SuperConsole ends the process and cleans up the terminal handle.

## Next

- [Run Multiple CLIs in One Workspace](/recipes/run-multiple-clis-in-one-workspace): Work with multiple CLIs in parallel tabs.
- [Choosing a Model & Reasoning Effort](/cli-agents/choosing-model-reasoning-effort): Learn how reasoning effort tiers map to each provider.
- [Touch Terminal & Accessory Keys](/across-devices/touch-terminal-accessory-keys): Stream active terminal sessions to mobile devices.
