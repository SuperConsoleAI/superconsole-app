---
title: "Browse and Install Plugins"
subtitle: "Find and add plugins from the catalog"
seo_title: "Browse and Install SuperConsole Plugins | SuperConsole"
slug: browse-and-install-plugins
description: "Browse the SuperConsole plugin catalog by category or keyword, find what you need, and install skills, MCP servers, hooks, and commands into a workspace."
collection: plugins-and-connectors
type: how-to
order: 2
updated: 2026-10-23
status: verified
faq:
  - q: "Does the catalog need an internet connection?"
    a: "The first load fetches metadata from the central catalog and caches it locally. After that, the cached list is available offline. Featured and recently updated entries may be missing until the next sync."
  - q: "Can I install the same plugin in multiple projects?"
    a: "Yes. Install records are per scope and scope ID, so the same plugin can be installed in several projects independently."
---

The plugin catalog lists all available plugins with their names, categories, and what each one includes (skills, MCP servers, hooks, commands). You can filter by category or search by keyword, then install with one click.

## Requirements

- SuperConsole open on your Mac.
- A project open if you want to install at project scope.

## Browse and Install

1. Open the **Plugins** tab in the sidebar.
2. Choose a scope: **Project** to install into the current workspace, or **Account** to install globally.
3. Browse categories or type a keyword in the search field. The catalog shows each plugin's skill count, MCP count, and hook count.
4. Click a plugin to see its description, author, and what it adds.
5. Click **Install**. SuperConsole fetches the skill, command, and hook files from the URLs listed in the manifest and writes them into the target `.superconsole/` directory. MCP entries are added to `.mcp.json`.
6. If the plugin requires a connector such as Stripe or Notion, a prompt appears asking you to enter credentials. The plugin is marked **installed** regardless, but the connector must be connected before that service is accessible to agents.

## Check It Worked

Open `.superconsole/skills/` in the workspace to see any new skill files. If an MCP server was added, open `.mcp.json` and confirm the entry is present. An installed badge appears on the plugin tile in the catalog.

## Uninstall

Click the plugin tile, then click **Uninstall**. The install record is removed. Files already written to disk are left in place so local edits are not lost.

## Frequently Asked Questions

### Does the catalog need an internet connection?

The first load fetches metadata from the central catalog and caches it locally. After that, the cached list is available offline. Featured and recently updated entries may be missing until the next sync.

### Can I install the same plugin in multiple projects?

Yes. Install records are per scope and scope ID, so the same plugin can be installed in several projects independently.

## Next

- [Install from a GitHub URL](install-from-github-url) for plugins not in the catalog.
- [Connectors Overview](connectors-overview) to connect any service a plugin requires.

## Content / CMS HTML Export

```html
<p>The plugin catalog lists all available plugins with their names, categories, and what each one includes (skills, MCP servers, hooks, commands). You can filter by category or search by keyword, then install with one click.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole open on your Mac.</li>
  <li>A project open if you want to install at project scope.</li>
</ul>

<h2>Browse and Install</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Plugins View</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Open the <strong>Plugins</strong> tab in the sidebar.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Choose Scope</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Choose a scope: <strong>Project</strong> to install into the current workspace, or <strong>Account</strong> to install globally.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Browse and Select</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Browse categories or type a keyword in search, then click a plugin to inspect details.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 4: Install</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Install</strong> to download components and write entries to <code>.superconsole/</code> and <code>.mcp.json</code>.</p>
    </div>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Does the catalog need an internet connection?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The first load fetches metadata from the central catalog and caches it locally. After that, the cached list is available offline. Featured and recently updated entries may be missing until the next sync.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I install the same plugin in multiple projects?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Install records are per scope and scope ID, so the same plugin can be installed in several projects independently.</p>
    </div>
  </div>
</div>
```
