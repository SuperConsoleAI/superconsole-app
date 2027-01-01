---
title: "Share Env Vars Across a Team"
subtitle: "Distribute shared variables through organization scope"
seo_title: "Share Environment Variables Across Team | SuperConsole"
slug: share-env-vars-across-a-team
description: "Share environment variables across engineering teams using SuperConsole organization scope. Push updates to team members without committing secrets to Git."
collection: recipes
type: how-to
order: 14
updated: 2026-10-22
status: verified
faq:
  - q: "Are organization environment variables committed to the project Git repo?"
    a: "No. Organization variables are replicated through the database layer and do not write to the project's physical .env file on disk."
  - q: "What happens if a developer defines a project variable with the same name?"
    a: "The project variable takes precedence for that developer, overriding the organization default for runs in that workspace."
  - q: "Can team members edit shared organization variables?"
    a: "Yes. Authorized members in the organization can view, update or add variables from the Settings menu."
---

You will configure environment variables at organization scope in SuperConsole to distribute shared configuration across your engineering team without committing secrets to Git.

## Requirements

- SuperConsole running on macOS.
- An organization workspace shared with team members via team sync.

## Steps

1. In the left sidebar, click the organization switcher and select your team organization.
2. Click **Settings** on the navigation rail and select the **Environment** tab.
3. In the scope dropdown, choose **Organization**.
4. Click **Add Variable**.
5. In the **Key** field, enter the name of the shared variable (such as `STAGING_API_URL` or `FEATURE_FLAGS_KEY`).
6. In the **Value** field, enter the corresponding configuration value.
7. Click **Save Variable**.

SuperConsole records the row in the `env_vars` table with `scope = 'org'` and `scope_id` set to your organization ID.

## How Team Sync Applies Updates

When team members open SuperConsole and switch to the organization:

- The sync engine pulls the updated `env_vars` rows into their local SQLite database.
- When an agent or terminal session executes in any project under that organization, the variable resolves automatically through the hierarchy:
  `project → org → account → .env`
- Because the variable is scoped to the organization, it does not modify the developer's physical `.env` file on disk, avoiding accidental Git commits of shared secrets.

## Check It Worked

On a team member's machine, open a terminal in any project within that organization and check the environment variable:

```bash
echo $STAGING_API_URL
```

The shell outputs the shared value configured at organization scope.

## Next

- [Project Environment Variables & .env Sync](/projects-and-scope/project-env-vars-and-env-sync): Dual-syncing project-level variables.
- [Share a Project with Your Team](/projects-and-scope/share-project-with-team): Broader workflows for team projects.
- [Teams, Orgs & Projects](/cloud-and-sync/teams-orgs-projects): Manage team organization settings.

## Content / CMS HTML Export

```html
<p>SuperConsole lets you configure environment variables at organization scope, distributing shared configuration securely across your engineering team without committing secrets to Git.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole running on macOS.</li>
  <li>An organization workspace shared with team members via team sync.</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Select Organization</h3>
    <p>In the left sidebar, click the organization switcher and select your team organization.</p>
  </div>
  <div data-step="2">
    <h3>Navigate to Environment Settings</h3>
    <p>Click <strong>Settings</strong> on the navigation rail, select the <strong>Environment</strong> tab, and choose <strong>Organization</strong> in the scope dropdown.</p>
  </div>
  <div data-step="3">
    <h3>Add Variable</h3>
    <p>Click <strong>Add Variable</strong>. Enter the key name (such as <code>STAGING_API_URL</code>) and its corresponding value, then click <strong>Save Variable</strong>.</p>
  </div>
</div>

<h2>Resolution Hierarchy</h2>
<p>When an agent or terminal session executes in any project under that organization, the variable resolves automatically through the hierarchy: <code>project &rarr; org &rarr; account &rarr; .env</code>. Because the variable is scoped to the organization, it does not modify the developer's physical <code>.env</code> file on disk, avoiding accidental Git commits of shared secrets.</p>

<h2>Verification</h2>
<p>On a team member's machine, open a terminal in any project within that organization and verify the variable:</p>
<pre data-filename="terminal"><code>echo $STAGING_API_URL</code></pre>
<p>The shell outputs the shared value configured at organization scope.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Are organization variables committed to Git?" data-open="false">
    <p>No. Organization variables are replicated through the database layer and do not write to the project's physical <code>.env</code> file on disk.</p>
  </div>
  <div data-type="accordion-item" data-title="What if a project variable has the same name?" data-open="false">
    <p>The project variable takes precedence, overriding the organization default for runs in that specific workspace.</p>
  </div>
  <div data-type="accordion-item" data-title="Can team members edit shared variables?" data-open="false">
    <p>Yes. Authorized members in the organization can view, update, or add variables from the Settings menu.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/projects-scope/project-env-vars-and-env-sync">Project Environment Variables &amp; .env Sync</a>: Dual-syncing project-level variables.</li>
  <li><a href="/docs/projects-scope/share-project-with-team">Share a Project with Your Team</a>: Broader workflows for team projects.</li>
  <li><a href="/docs/cloud-and-sync/teams-orgs-projects">Teams, Orgs &amp; Projects</a>: Manage team organization settings.</li>
</ul>
```
