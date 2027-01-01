---
title: "What is SuperConsole?"
subtitle: "What it is and who it's for"
seo_title: "SuperConsole: Local-First Workspace for AI Coding Agents"
slug: what-is-superconsole
description: "SuperConsole is a local-first Mac app for running AI coding CLIs and autonomous SuperBots in separate projects, with your own keys and optional Turso sync."
collection: get-started
type: concept
order: 1
updated: 2026-10-22
status: verified
faq:
  - q: "Does SuperConsole replace my CLI tools?"
    a: "No. It runs your own CLIs, such as Claude Code, Codex, Factory Droid and Antigravity, in real terminal sessions."
  - q: "Does it work without an internet connection?"
    a: "The app does: it runs from a local database, and sign-in and cloud sync are optional. Your agents and chat still need to reach their model provider."
  - q: "Can I run the CLIs on my phone?"
    a: "No. CLI agents run only on your desktop. From a phone you can use native chat, or the mobile shell to reach a terminal running on your desktop."
---

SuperConsole is a Mac app for running AI coding CLIs like Claude Code and Codex in real terminals, grouped by project. It also runs SuperBots, autonomous agents with their own memory and a weekly spend cap.

Your data lives in a local database and syncs to your own Turso database only if you connect one. You bring your own API keys.

## What You Get

Each workspace gets terminal tabs for Claude, Droid, Codex, Antigravity or a plain shell, and you can run several at once. Next to them sit native chat, a code editor, git commit and push, a browser tab, tasks, an inbox and scheduled jobs.

A status footer under each terminal shows the git diff, the branch, and the model and reasoning effort. Token use and cost appear when a session ends.

## What Makes It Different

- Agents, skills, memory, keys and environment variables can live at [project level](/projects-and-scope/project-org-account-scope), with org and account as fallbacks.
- [SuperBots](/superbots/what-are-superbots) have identity files (`agent.md`, `SOUL.md`, `MEMORY.md`), approval gates on sensitive actions, and a weekly budget that pauses them.
- You bring your own LLM keys, and sync goes to your own Turso database or nowhere.
- You can stream a desktop terminal to your phone, type into it, and stop a running agent.

## Who It's For

- You run CLI agents in several repos and want each repo's keys, rules and memory kept apart.
- You want a CLI or chat job to run on a schedule, with the result waiting in your inbox in the morning.
- You want to check on a running agent from your phone, and stop it if it's gone sideways.

## Limits

SuperConsole runs on macOS; Windows isn't available yet. CLI agents run on the desktop only. On other devices you can use native chat, whose chats stay on that device, or the mobile shell, which hands work off to your desktop.

## Next

- [Install (macOS)](/get-started/install-macos): Requirements, download and first launch.
- [The SuperConsole Model](/get-started/superconsole-model): How workspaces, projects and scopes fit together.
- [Choose Your Storage](/get-started/choose-your-storage): Local only, your own Turso, or both.
