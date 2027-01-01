---
title: "What is SuperConsole?"
subtitle: "What it does and how it runs"
seo_title: "What is SuperConsole AI Agent Workspace | SuperConsole"
slug: what-is-superconsole
description: "SuperConsole is a local-first Mac app for running AI coding CLIs, autonomous SuperBots, and isolated terminal sessions with companion mobile controls."
collection: get-started
type: concept
order: 1
updated: 2026-10-22
status: verified
faq:
  - q: "Does SuperConsole replace my CLI tools?"
    a: "No. It launches the CLI tools you already have installed, such as Claude Code, Codex, Factory Droid and Antigravity, inside dedicated PTY terminals."
  - q: "Does SuperConsole work without an internet connection?"
    a: "The desktop application and its local database run offline. Your CLI agents and chat sessions still need an internet connection to reach their model providers."
  - q: "Can I run CLI agents on my phone?"
    a: "No. CLI agents run only on the desktop. From a phone or tablet, you can use native chat or stream an active desktop terminal through the mobile shell."
---

SuperConsole is a desktop application for running AI coding CLIs and autonomous bots side by side, each inside its own project workspace. It runs locally on your Mac, keeps your records in a local database, and provides mobile controls to check on runs away from your desk.

## How It Works

You add a workspace folder. Inside that workspace, you open terminal tabs that run CLI agents (such as Claude Code, Codex, Factory Droid or Antigravity) through full pseudo-terminal (PTY) sessions. SuperConsole tracks token counts, git diffs and costs in the status footer.

Workspaces also include native streaming chat, a built-in code editor, git commit and push actions, and scheduled cron jobs.

## What Sets It Apart

Four features differentiate SuperConsole from a standard terminal:

- Agents, skills, memory, rules, connector credentials and environment variables can live at project level, so different repositories keep their own setup.
- State is stored in a local SQLite file (`superconsole.db`). Cloud sync to your own Turso database is opt-in.
- SuperBots have file-backed identities (`agent.md`, `SOUL.md`, `MEMORY.md`), approval gates for sensitive actions, and weekly spend caps that pause execution.
- A touch-friendly mobile shell connects over a local gateway for terminal streaming, status checks and stop controls.

## Platform Limits

CLI agents run only on macOS desktops; they do not run directly on mobile devices. Other devices use native chat or the mobile shell to interact with a running desktop workspace. Windows builds are not yet available.

## Next

- [Install (macOS)](/get-started/install-macos): Requirements, download and first launch.
- [The SuperConsole Model](/get-started/superconsole-model): How workspaces, projects and scopes connect.
- [Choose Your Storage](/get-started/choose-your-storage): Run offline or connect your own Turso database.
