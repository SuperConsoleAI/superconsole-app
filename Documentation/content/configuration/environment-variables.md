---
title: "Environment Variables"
subtitle: "Project, org, and account scope settings"
seo_title: "Manage Environment Variables and Scoping | SuperConsole"
slug: environment-variables
description: "Configure environment variables across account, org, and project scopes in SuperConsole. Project variables automatically sync with your workspace .env file."
collection: configuration
type: concept
order: 2
updated: 2026-10-23
status: verified
faq:
  - q: "Which scope wins if the same variable is set at multiple levels?"
    a: "Project scope wins. Resolution evaluates account first, then org, then project, so a project variable overrides matching org and account values."
  - q: "Do project environment variables edit my .env file?"
    a: "Yes. When you update project variables in SuperConsole, changes write to your workspace .env file, and any new lines in .env automatically import to the database."
  - q: "Are secret environment variables encrypted in the cloud?"
    a: "Yes. Values marked as secret are encrypted locally using AES-256-GCM and HKDF before syncing to your Turso userdb database."
---

Environment variables in SuperConsole let you pass API tokens, URLs, and runtime flags to terminals, CLI agents, and background jobs. Variables are organized across three distinct scopes: account, organization, and project.

When a terminal or agent starts, SuperConsole merges these scopes into the session process environment so your tools have access to necessary credentials without manual exports.

## Scope Hierarchy

SuperConsole resolves variables in a strict order, with narrower scopes overriding broader ones:

```
Account Scope (Local baseline)
       │
       ▼
 Organization Scope (Team defaults)
       │
       ▼
   Project Scope (Workspace overrides)
```

1. **Account scope:** Global variables available across all workspaces on your machine, such as a personal default editor or generic development token.
2. **Organization scope:** Shared variables assigned to an organization. Useful for team-wide endpoints, staging URLs, or shared service credentials.
3. **Project scope:** Workspace-specific variables that apply strictly to the active repository.

If the same key exists in multiple scopes (for example, `DATABASE_URL` defined at both org and project levels), the project-level value takes precedence.

## Disk Synchronization (.env)

Project-scoped variables maintain two-way synchronization with the `.env` file in your workspace root:

- **From disk to database:** When you open a workspace, SuperConsole scans `.env` for keys not yet registered in its local SQLite database and saves them to project scope.
- **From database to disk:** When you add or update a project variable in SuperConsole, or when a change syncs from another device, SuperConsole writes the new entry into `.env`.

Account and organization variables are stored solely in the application database and are never written to individual workspace `.env` files.

## Secret Encryption

When you mark a variable as a secret, SuperConsole conceals the plain text in the user interface and stores the value encrypted on disk. If you link your personal Turso database for cloud synchronization, secret values are encrypted with AES-256-GCM before transmission. Other devices decrypt the values locally using your encryption key.

## Frequently Asked Questions

### Which scope wins if the same variable is set at multiple levels?
Project scope wins. Resolution evaluates account first, then org, then project, so a project variable overrides matching org and account values.

### Do project environment variables edit my .env file?
Yes. When you update project variables in SuperConsole, changes write to your workspace `.env` file, and any new lines in `.env` automatically import to the database.

### Are secret environment variables encrypted in the cloud?
Yes. Values marked as secret are encrypted locally using AES-256-GCM and HKDF before syncing to your Turso `userdb` database.

## Next

- See how two-way file sync functions in [project environment variables](/projects-and-scope/project-environment-variables-and-env-sync).
- Review hierarchy rules in [project, org and account scope](/projects-and-scope/project-org-and-account-scope).
- Connect personal cloud storage in [bring your own Turso](/your-data/bring-your-own-turso).
- Launch interactive commands in [terminal sessions](/core-features/terminal).

## Content / CMS HTML Export

```html
<p>Environment variables in SuperConsole let you pass API tokens, URLs, and runtime flags to terminals, CLI agents, and background jobs. Variables are organized across three distinct scopes: account, organization, and project.</p>

<h2>Scope Hierarchy</h2>
<p>SuperConsole resolves variables in a strict order, with narrower scopes overriding broader ones:</p>

<pre data-filename="env-scope-hierarchy.txt"><code>Account Scope (Local baseline)
       │
       ▼
 Organization Scope (Team defaults)
       │
       ▼
   Project Scope (Workspace overrides)</code></pre>

<ol>
  <li><strong>Account scope</strong>: Global variables available across all workspaces on your machine.</li>
  <li><strong>Organization scope</strong>: Shared variables assigned across team repositories.</li>
  <li><strong>Project scope</strong>: Workspace-specific variables that apply strictly to the active repository.</li>
</ol>

<h2>Disk Synchronization (.env)</h2>
<p>Project-scoped variables maintain automatic two-way synchronization with the <code>.env</code> file in your workspace root:</p>
<ul>
  <li><strong>Disk to Database</strong>: Existing lines in <code>.env</code> automatically register in the local database on project launch.</li>
  <li><strong>Database to Disk</strong>: Modifications in SuperConsole settings instantly flush to the workspace <code>.env</code> file.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Which scope wins if the same variable is set at multiple levels?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Project scope wins. Resolution evaluates account first, then org, then project, so a project variable overrides matching org and account values.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Do project environment variables edit my .env file?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. When you update project variables in SuperConsole, changes write to your workspace .env file, and any new lines in .env automatically import to the database.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Are secret environment variables encrypted in the cloud?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Values marked as secret are encrypted locally using AES-256-GCM and HKDF before syncing to your Turso userdb database.</p>
    </div>
  </div>
</div>
```
