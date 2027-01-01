---
title: "Project Environment Variables & .env Sync"
subtitle: "Sync project variables and local .env files"
seo_title: "Project Environment Variables & .env Sync | SuperConsole"
slug: project-env-vars-and-env-sync
description: "Manage project-scoped environment variables in SuperConsole and dual-sync them with your workspace .env file, with multi-tier fallback to org and account."
collection: projects-and-scope
type: how-to
order: 7
updated: 2026-10-22
status: verified
faq:
  - q: "Which environment variable scopes dual-sync with a local .env file?"
    a: "Only project-scoped environment variables dual-sync with the workspace .env file. Account and organization variables remain in the database."
  - q: "What happens when a project environment variable is updated on another machine?"
    a: "The multi-device sync engine applies the change to your local SQLite database and updates the local .env file in that workspace."
  - q: "Does SuperConsole support comments or blank lines in the .env file?"
    a: "Yes. The synchronization parser preserves standard key-value pairings when updating workspace environment variables on disk."
---

SuperConsole manages environment variables across three tiers and provides two-way synchronization between project-level variables and the `.env` file in your workspace directory.

## Variable Scopes

Environment variables are stored in the `env_vars` table across three distinct scopes:

- **Account**: Machine-level variables available to all workspaces.
- **Organization**: Variables shared across projects within an organization.
- **Project**: Variables scoped to a single repository.

Only variables defined at **project** scope synchronize with the physical `.env` file in your project folder.

## Add a Project Environment Variable

1. Open your workspace and click **Settings** on the left sidebar rail.
2. Select the **Environment** tab.
3. Set the scope selector to **Project**.
4. In the **Key** field, enter the variable name (for example, `DATABASE_URL` or `PORT`).
5. In the **Value** field, enter the corresponding string.
6. Click **Add Variable**.

SuperConsole writes the entry to the `env_vars` table with `scope = 'project'` and automatically appends or updates the corresponding line in your workspace `.env` file.

## Two-Way Dual-Sync

The dual-sync engine ensures that changes made in the app or on disk stay aligned:

- **App to Disk**: Adding, editing or deleting a project variable in the SuperConsole settings immediately updates the workspace `.env` file on disk.
- **Remote to Disk**: When another machine updates a project environment variable via Turso sync, SuperConsole receives the change, writes it to local SQLite, and applies the update to your local `.env` file.

## Precedence in Sessions

When you launch a terminal session or execute an agent, environment variables are injected using this order:

`project env_vars → org env_vars → account env_vars → .env file`

Project-scoped values override organization and account variables with the same name.

## Next

- [Project, Org & Account Scope](/projects-and-scope/project-org-account-scope): Review how scopes interact across the application.
- [Share Env Vars Across a Team](/recipes/share-env-vars-across-a-team): Share environment variables with teammates.
- [The .superconsole/ Directory](/configuration/superconsole-directory): Explore workspace configuration files.
