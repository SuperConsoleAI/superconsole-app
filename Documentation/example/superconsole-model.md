---
title: "The SuperConsole Model"
subtitle: "How workspaces, projects and scopes fit together"
seo_title: "Workspaces, Projects & Scopes Explained | SuperConsole"
slug: superconsole-model
description: "How SuperConsole organizes work: workspaces, projects, organizations and account scope, which setting wins when they overlap, and where your data lives."
collection: get-started
type: concept
order: 5
updated: 2026-10-22
status: verified
faq:
  - q: "What's the difference between a workspace and a project?"
    a: "A workspace is a folder you've opened in SuperConsole. A project holds that folder's setup: agents, skills, memory, keys and settings."
  - q: "Where does SuperConsole keep my data?"
    a: "In a local SQLite file, `superconsole.db`, in `~/Library/Application Support/com.superconsole.app/`. Syncing to your own Turso database is optional and stays off until you add one."
  - q: "Can two projects share a setting?"
    a: "Yes, through the org or account level. Put the shared key or rule there and leave it out of the projects."
---

A workspace is a folder you open in SuperConsole. A project holds that folder's setup: agents, skills, memory, keys and environment variables. An organization groups projects, and your account sits above both.

## Workspaces

You add a workspace with the folder picker. Each one gets its own terminal tabs, native chat tabs and file editor, and you can keep several open and switch between them in the sidebar.

## Projects

A workspace is linked to a project, and the project is where its setup lives: agents, skills, memory, the wiki, rules, connectors, LLM keys, CLI settings, environment variables and usage totals. That's how two repos can run with different keys, rules and memory.

## Organizations

An organization groups projects. A fresh install has one, called Personal. Each organization opens in its own window with its own workspaces and tabs, so client work and personal work stay apart on screen.

## Which Setting Wins

Most setup can live at three levels: project, org and account. When the same LLM key, connector or environment variable exists at more than one level, SuperConsole uses the project's, then the org's, then your account's, then the workspace's `.env` file. CLI settings follow the same order and end at the bundled defaults.

So put a key you use everywhere at account level, and override it in a project only where that repo needs something different. [Project, Org & Account Scope](/projects-and-scope/project-org-account-scope) goes through each resource.

## The .superconsole/ Folder

SuperConsole creates a `.superconsole/` folder inside a workspace when you add it, and it never overwrites files that are already there. Files for agents, skills, rules, memory, the wiki, context, slash commands, hooks, MCP config and session logs live in folders here.

The content is plain files on disk. The local database only indexes them, so the interface stays quick.

## Where Your Data Lives

SuperConsole keeps its data in a local SQLite file, `superconsole.db`, in `~/Library/Application Support/com.superconsole.app/`. It works fully offline with no cloud setup.

If you connect your own Turso database, SuperConsole can sync across your devices; chat sessions stay on the device that created them. See [Bring Your Own Turso](/your-data/bring-your-own-turso).

## Next

- [Project, Org & Account Scope](/projects-and-scope/project-org-account-scope): How each level is used, resource by resource.
- [The .superconsole/ Directory](/configuration/superconsole-directory): Every folder and what goes in it.
- [Choose Your Storage](/get-started/choose-your-storage): Local only, your own Turso, or both.
