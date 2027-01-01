---
title: "Plugins Overview"
subtitle: "Bundles that extend your workspace"
seo_title: "SuperConsole Plugins: Skills, Hooks and MCP | SuperConsole"
slug: plugins-overview
description: "A SuperConsole plugin is a bundle that adds skills, slash commands, hooks, MCP server entries, or connector credential prompts to a workspace in one step."
collection: plugins-and-connectors
type: concept
order: 1
updated: 2026-10-23
status: verified
faq:
  - q: "Do plugins run any code on install?"
    a: "No code executes at install time. The installer writes skill and hook files to .superconsole/ and adds MCP entries to .mcp.json. Connectors require a separate credential step before they can be used."
  - q: "Can I install a plugin at the org scope?"
    a: "Plugins install at a scope you choose. Project scope puts the files inside that workspace's .superconsole/ directory. Other scopes place them in the app data directory instead."
  - q: "What happens when I uninstall a plugin?"
    a: "The install record is removed. Skill and hook files written to disk are left in place so you don't lose any local edits."
---

A plugin is a bundle that installs one or more of the following into a workspace: skills (`.superconsole/skills/`), slash commands (`.superconsole/commands/`), hooks (`.superconsole/hooks/`), MCP server entries (`.mcp.json`), and connector prompts. Installing a plugin from the catalog or from a GitHub URL runs a single operation that writes each component to the right place.

## What a Plugin Can Include

Each plugin declares what it contains in a manifest (`superconsole.json` or `plugin.json` at the repository root). The manifest lists URLs for each component type. During install, SuperConsole fetches the files and writes them locally. MCP entries are added to the workspace `.mcp.json`.

Connectors are not silently configured. If a plugin requires a connector such as GitHub or Notion, the interface shows a "requires auth" prompt after install so you can enter credentials yourself.

## Scopes

You install a plugin at a scope: project or account. At project scope the files go into that workspace's `.superconsole/` directory. At account scope they go in the app data directory. The catalog shows which plugins are already installed for the current scope.

## Install Record

Installs are tracked in the local SQLite database in a `workspace_plugins` table, so the catalog can show an installed badge. Metadata from the central catalog is cached locally in `plugins_cache`, which means the catalog is available offline after a first sync.

## Frequently Asked Questions

### Do plugins run any code on install?

No code executes at install time. The installer writes skill and hook files to `.superconsole/` and adds MCP entries to `.mcp.json`. Connectors require a separate credential step before they can be used.

### Can I install a plugin at the org scope?

Plugins install at a scope you choose. Project scope puts the files inside that workspace's `.superconsole/` directory. Other scopes place them in the app data directory instead.

### What happens when I uninstall a plugin?

The install record is removed. Skill and hook files written to disk are left in place so you don't lose any local edits.

## Next

- [Browse and Install Plugins](browse-and-install-plugins) to find and add plugins from the catalog.
- [Install from a GitHub URL](install-from-github-url) to use a plugin not listed in the catalog.
- [Connectors Overview](connectors-overview) to understand how credentials are stored and used.

## Content / CMS HTML Export

```html
<p>A plugin is a bundle that installs one or more of the following into a workspace: skills (<code>.superconsole/skills/</code>), slash commands (<code>.superconsole/commands/</code>), hooks (<code>.superconsole/hooks/</code>), MCP server entries (<code>.mcp.json</code>), and connector prompts. Installing a plugin from the catalog or from a GitHub URL runs a single operation that writes each component to the right place.</p>

<h2>What a Plugin Can Include</h2>
<p>Each plugin declares what it contains in a manifest (<code>superconsole.json</code> or <code>plugin.json</code> at the repository root). The manifest lists URLs for each component type. During install, SuperConsole fetches the files and writes them locally. MCP entries are added to the workspace <code>.mcp.json</code>.</p>
<p>Connectors are not silently configured. If a plugin requires a connector such as GitHub or Notion, the interface shows a "requires auth" prompt after install so you can enter credentials yourself.</p>

<h2>Scopes</h2>
<p>You install a plugin at a scope: project or account. At project scope the files go into that workspace's <code>.superconsole/</code> directory. At account scope they go in the app data directory. The catalog shows which plugins are already installed for the current scope.</p>

<h2>Install Record</h2>
<p>Installs are tracked in the local SQLite database in a <code>workspace_plugins</code> table, so the catalog can show an installed badge. Metadata from the central catalog is cached locally in <code>plugins_cache</code>, which means the catalog is available offline after a first sync.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Do plugins run any code on install?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No code executes at install time. The installer writes skill and hook files to .superconsole/ and adds MCP entries to .mcp.json. Connectors require a separate credential step before they can be used.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I install a plugin at the org scope?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Plugins install at a scope you choose. Project scope puts the files inside that workspace's .superconsole/ directory. Other scopes place them in the app data directory instead.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">What happens when I uninstall a plugin?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The install record is removed. Skill and hook files written to disk are left in place so you don't lose any local edits.</p>
    </div>
  </div>
</div>
```
