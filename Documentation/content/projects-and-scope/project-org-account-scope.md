---
title: "Project, Org & Account Scope"
subtitle: "How settings resolve across scope tiers"
seo_title: "Project Org & Account Scope Resolution | SuperConsole"
slug: project-org-account-scope
description: "Learn how SuperConsole resolves settings across project, organization, and account tiers, following a project to org to account precedence hierarchy."
collection: projects-and-scope
type: concept
order: 2
updated: 2026-10-22
status: verified
faq:
  - q: "What is the order of precedence for settings?"
    a: "SuperConsole checks project scope first, then organization scope, then account scope, and finally the workspace .env file."
  - q: "Can an account-level setting be used in all projects?"
    a: "Yes. Settings defined at account scope serve as defaults across your projects unless an organization or project explicitly overrides them."
  - q: "Do project environment variables update the local .env file?"
    a: "Yes. Only project-scoped environment variables dual-sync with the workspace .env file on disk."
---

SuperConsole organizes configuration into three tiers: project, organization and account. When an agent or terminal session requests a setting, SuperConsole uses a defined resolution hierarchy to pick the active value.

## Resolution Precedence

Settings resolve in this order:

`project → org → account → .env → skip`

If a value exists at project level, SuperConsole uses it. If not, it falls back to organization scope, then account scope, and finally checks the local `.env` file in the workspace directory. If none of these sources provide a value, the setting is skipped.

CLI configuration follows a matching hierarchy:

`Project Config → Org Config → Account Config → Bundled Defaults`

## Account Scope

Account scope contains machine-level defaults stored in your local SQLite database. Keys, skills and environment variables placed here are available to every workspace on your computer.

Use account scope for personal API keys and universal tools that you want available across all work.

## Organization Scope

Organization scope groups projects under a team or client entity. A default install has one organization called Personal.

Each organization opens in its own window (`org-<id>`), separating active workspaces, tabs and processes. Shared connectors, team keys and policy rules defined at organization level apply to all projects in that organization.

## Project Scope

Project scope holds settings specific to a single repository. Project-level values override organization and account defaults.

Use project scope when a repository requires specific LLM providers, isolated memory notes, or dedicated connector credentials. In addition, environment variables created at project scope dual-sync directly with the `.env` file in that workspace directory.

## Next

- [What is a Project?](/projects-and-scope/what-is-a-project): Understand project boundaries.
- [Project Environment Variables & .env Sync](/projects-and-scope/project-env-vars-and-env-sync): Dual-syncing project variables.
- [Project-Level CLI Config](/projects-and-scope/project-level-cli-config): Configure CLI runners per project.
