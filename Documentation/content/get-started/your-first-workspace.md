---
title: "Your First Workspace"
subtitle: "Add a local folder or Git repo"
seo_title: "Create Your First SuperConsole Workspace | SuperConsole"
slug: your-first-workspace
description: "Add your first workspace in SuperConsole by opening a local folder or cloning a Git repository. Scaffold project memory, rules, and isolated agent tools."
collection: get-started
type: how-to
order: 3
updated: 2026-10-22
status: verified
faq:
  - q: "What files does SuperConsole create in my project folder?"
    a: "It creates a .superconsole/ directory containing configuration files, rules, hooks, router agent definitions and markdown memory notes."
  - q: "Can I add an existing Git repository without changing my branch?"
    a: "Yes. You can open an existing folder with the shared checkout mode, or choose worktree mode to isolate tasks on a separate Git branch."
---

Add a workspace to SuperConsole to give your CLI agents, SuperBots and terminal sessions a dedicated folder, configuration scope and memory store.

## Requirements

Before you begin, have a local project folder path or Git repository URL ready.

## Open an Existing Folder

1. Click the **New workspace** button on the left sidebar rail (the folder icon with a plus sign).
2. Keep **Existing folder** selected.
3. Click the folder icon next to the **Folder** field and pick your project directory. SuperConsole fills the **Name** field with the folder name.
4. Pick your **Checkout Mode**: keep **Shared project checkout** for standard directory access, or select **Worktree** and enter a branch name for an isolated checkout.
5. In the **Start with** row, select an initial tool (such as **Claude Code**, **Codex** or **Chat**).
6. Click **Add workspace**.

## Import From a Repository

If your code is hosted remotely:

1. Click the **New workspace** button on the left sidebar rail.
2. Click **Import from repo**.
3. In the **Repository** field, enter the repository URL or `owner/name` shorthand.
4. Set the Git reference (the default is `main`).
5. Choose a parent directory in the **Clone into folder** field.
6. Click **Clone & add**. SuperConsole clones the repository into a subfolder and opens it.

## Scaffolded Project Files

When you add a workspace, SuperConsole scaffolds a `.superconsole/` directory inside your project with default files:

- `agents/`: Default router agent definitions.
- `rules/`: Project instructions and coding guidelines.
- `hooks/`: Lifecycle hook scripts (`session-start`, `session-end`, `before-shell`).
- `MEMORY.md`: Long-term markdown memory notes.

You can check the `.superconsole/` directory into Git so teammates share the same agent setup.

## Next

- [Your First Terminal Session](/get-started/your-first-terminal-session): Launch a CLI agent or shell tab.
- [The SuperConsole Model](/get-started/superconsole-model): Learn how workspaces map to projects and scopes.
- [The .superconsole/ Directory](/configuration/superconsole-directory): Inspect and customize project files.
