---
title: "The SuperConsole Model"
subtitle: "How workspaces, projects and scopes connect"
seo_title: "The SuperConsole Architecture Model | SuperConsole"
slug: superconsole-model
description: "Understand how SuperConsole organizes work across workspaces, projects, organizations, the .superconsole directory, and local-first SQLite persistence."
collection: get-started
type: concept
order: 5
updated: 2026-10-22
status: verified
faq:
  - q: "What is the difference between a workspace and a project?"
    a: "A workspace is an open folder or Git worktree on your machine. A project is the logical configuration unit that groups agents, memory, skills, keys and environment variables."
  - q: "Where does SuperConsole store application records?"
    a: "In a local SQLite file named superconsole.db inside ~/Library/Application Support/com.superconsole.app/, structured across modular tables."
  - q: "Can two workspaces share configuration?"
    a: "Yes. Workspaces share settings that you define at organization or account scope, which serve as defaults when project-level values are not set."
---

The SuperConsole model organizes your work into five layers: workspaces, projects, organizations, the `.superconsole/` folder and a local SQLite database.

## Workspaces

A workspace is an open directory or Git worktree on your Mac. It holds active terminal sessions, native chat tabs, editor buffers and running processes. You can add multiple workspaces and switch between them in the left sidebar rail.

## Projects

A workspace connects to a project, which serves as the boundary for agent configuration. Skills, vector memory, rules, connector credentials and environment variables attach to a project ID.

This structure allows different repositories to use separate API keys, custom instructions and memory notes without mixing project contexts.

## Organizations

Organizations group projects and team policies. On desktop, switching organizations opens dedicated native windows labeled with `org-<id>`. This keeps workspace tabs and active processes separated between client work and personal tasks.

## The .superconsole/ Folder

Inside each workspace, SuperConsole maintains a `.superconsole/` directory that stores agent definitions and local configurations:

- `agents/`: Bot definitions (`agent.md`, `SOUL.md`, `MEMORY.md`).
- `skills/`: Project-specific skills and tool references.
- `rules/`: Coding guidelines and instructions.
- `mcp/`: Model Context Protocol server configuration files.
- `hooks/`: Lifecycle scripts (`session-start`, `session-end`, `before-shell`).
- `sessions/`: Structured markdown compaction summaries.

These files can be checked into your Git repository so team members share the same agent environment.

## Where Data Lives

SuperConsole stores application records in a local SQLite file (`superconsole.db`) in `~/Library/Application Support/com.superconsole.app/`. All local queries and vector similarity searches run directly against your drive.

If you connect your own Turso cloud database (`userdb`), SuperConsole can sync configurations across devices while chat sessions stay on the device where they started.

## Next

- [Project, Org & Account Scope](/projects-and-scope/project-org-account-scope): How settings resolve across tiers.
- [Choose Your Storage](/get-started/choose-your-storage): Run offline or connect your own Turso database.
- [The .superconsole/ Directory](/configuration/superconsole-directory): Inspect files created inside your project.
