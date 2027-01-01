---
title: "What is a Project?"
subtitle: "The boundary for your agent setup"
seo_title: "What is a Project in SuperConsole Workspace | SuperConsole"
slug: what-is-a-project
description: "Understand how SuperConsole defines projects to scope agents, memory, skills, keys, and environment variables to a specific codebase on your computer."
collection: projects-and-scope
type: concept
order: 1
updated: 2026-10-22
status: verified
faq:
  - q: "Is a project the same thing as a workspace?"
    a: "No. A workspace is an open directory or Git worktree on your disk. A project is the configuration record that holds agents, memory, skills, keys and environment variables for that codebase."
  - q: "Can two workspaces point to the same project?"
    a: "Yes. Multiple checkouts or Git worktrees of the same repository can link to the same project ID, sharing its memory and configuration."
  - q: "What happens if a setting is missing at project level?"
    a: "SuperConsole checks for the setting at organization level, then account level, and finally in the workspace .env file."
---

A project is the configuration boundary in SuperConsole that groups agent definitions, memory vectors, skills, rules, connector credentials and environment variables for a codebase.

## Workspaces and Projects

A workspace is a physical directory or Git worktree opened in the app. A project is the logical record that holds its configuration.

When you add a workspace, SuperConsole assigns or creates a project ID in the local SQLite database. If you open a second checkout or Git worktree of the same repository, it can link to that same project ID, giving both checkouts access to the same episodic memory and rules.

## What Lives in a Project

A project holds the resources your agents need to work in that repository:

- SuperBots and router agents defined in `.superconsole/agents/`.
- Project skills in `.superconsole/skills/` and rules in `.superconsole/rules/`.
- Episodic notes in `MEMORY.md` and semantic vectors in `memory_vectors`.
- Project-specific LLM keys, connectors and environment variables.
- Project-level token and dollar cost totals in `project_usage`.

## Why Isolation Matters

Different repositories often require different tools, model providers and instructions. One project can use Anthropic keys with strict coding guidelines, while another uses OpenAI keys with experimental settings. Keeping this data scoped to the project avoids mixing instructions or sharing credentials across separate codebases.

## Precedence

Project settings take priority over higher tiers. When a tool runs, SuperConsole looks for credentials and settings at project level first. If none are defined, it falls back to organization defaults, then account defaults.

## Next

- [Project, Org & Account Scope](/projects-and-scope/project-org-account-scope): How settings resolve across tiers.
- [Project-Level LLM Keys](/projects-and-scope/project-level-llm-keys): Assign model keys to a project.
- [The SuperConsole Model](/get-started/superconsole-model): How workspaces, projects and scopes connect.
