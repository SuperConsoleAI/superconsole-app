---
title: "Share a Project with Your Team"
subtitle: "Sync settings, memory and rules across members"
seo_title: "Share a SuperConsole Project with Team | SuperConsole"
slug: share-project-with-team
description: "Share a SuperConsole project with your team by checking the .superconsole directory into Git and syncing project configuration through Turso cloud."
collection: projects-and-scope
type: how-to
order: 9
updated: 2026-10-22
status: verified
faq:
  - q: "What is the simplest way to share agent configurations with my team?"
    a: "Commit the .superconsole/ directory (containing agents, skills, rules and hooks) to your Git repository. Teammates who clone the repository receive the setup automatically."
  - q: "Can my team share project environment variables without putting them in Git?"
    a: "Yes. Connecting your organization to a shared Turso cloud database synchronizes project environment variables across authorized team devices without committing secrets to Git."
  - q: "Do chat session histories sync to team members?"
    a: "No. Chat sessions remain local to the device that created them. Only structured files, skills, rules and shared configurations synchronize."
---

Share a SuperConsole project with your team to give every contributor access to the same agent definitions, coding rules, lifecycle hooks and environment variables.

## Requirements

You need an existing workspace in SuperConsole, a shared Git repository or an organization connected to a Turso cloud database.

## Method 1: Share Through Git

The most direct way to share project setup is through version control:

1. Open your project workspace in SuperConsole to ensure `.superconsole/` has been scaffolded.
2. Review the files inside `.superconsole/`:
   - `agents/`: Markdown bot identities (`agent.md`, `SOUL.md`).
   - `skills/`: Project-specific tool capabilities.
   - `rules/`: Coding guidelines and architecture rules.
   - `hooks/`: Shell scripts for lifecycle triggers (`session-start`, `before-shell`).
3. Add the `.superconsole/` folder to your Git tracking:
   ```bash
   git add .superconsole/
   git commit -m "Add SuperConsole project configuration and agent definitions"
   git push origin main
   ```
4. When teammates pull the repository and open it as a workspace in SuperConsole, the app detects `.superconsole/` and registers the bots, skills and rules.

## Method 2: Share Through Cloud Sync

If your team uses an organization connected to a Turso database (`userdb`):

1. Click the organization switcher at the top of the sidebar and select your team organization.
2. In **Settings > Organization**, invite team members using their email address.
3. Add project environment variables or shared LLM provider keys at organization or project scope.
4. When team members sign in to SuperConsole on their machines and switch to that organization, the replication engine pulls the shared project records into their local SQLite database.

## Keeping Secrets Private

If certain API keys or environment variables belong to individual developers, store them at **Account** scope on their local machines. Account-level values are not shared with the team and serve as personal fallbacks for individual runs.

## Next

- [Teams, Orgs & Projects](/cloud-and-sync/teams-orgs-projects): Manage team memberships and organizations.
- [Project Environment Variables & .env Sync](/projects-and-scope/project-env-vars-and-env-sync): Dual-syncing project variables.
- [The .superconsole/ Directory](/configuration/superconsole-directory): Reference for project configuration files.
