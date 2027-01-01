---
title: "Submit a Plugin"
subtitle: "Publish your plugin to the catalog"
seo_title: "Submit a Plugin to SuperConsole Catalog | SuperConsole"
slug: submit-a-plugin
description: "Structure a SuperConsole plugin repository with a superconsole.json manifest to share skills, hooks, and MCP servers and request listing in the plugin catalog."
collection: plugins-and-connectors
type: how-to
order: 4
updated: 2026-10-23
status: needs-confirmation
faq:
  - q: "What format does the manifest use?"
    a: "The manifest is a JSON file named superconsole.json or plugin.json at the repository root. It lists the plugin name, description, author, version, category, and URLs for each component directory."
---

To share a plugin publicly or have it listed in the SuperConsole catalog, publish a GitHub repository with a valid manifest at the root.

## Manifest Structure

Create a file named `superconsole.json` (or `plugin.json`) at the repository root:

```json
{
  "name": "My Plugin",
  "description": "Short description of what this plugin does.",
  "author": "your-github-username",
  "version": "1.0.0",
  "category": "productivity",
  "skills_url": "https://raw.githubusercontent.com/owner/repo/main/skills",
  "commands_url": "https://raw.githubusercontent.com/owner/repo/main/commands",
  "hooks_url": "https://raw.githubusercontent.com/owner/repo/main/hooks",
  "mcp_url": "[]",
  "connector_auth": []
}
```

Place skill files in a `skills/` directory, slash command files in `commands/`, and hook scripts in `hooks/`. Each skill is a single `.md` file. Each hook is a `.sh` file named after the event (such as `session-start.sh`).

If your plugin requires connector credentials, list them in `connector_auth`. Each entry names the service, the auth type (`api_key` or `oauth`), and the field names the user must supply.

## Test Before Submitting

Install the plugin in a test workspace using [Install from a GitHub URL](install-from-github-url). Verify that each component appears in the right place and that the installed badge shows in the catalog.

## Submit for Catalog Listing

Once your repository is public and the manifest is correct, contact the SuperConsole team through [Community and Support](community-and-support) to request catalog listing. Catalog entries are reviewed before they appear for all users.

> **Note:** The catalog submission process is not yet self-serve. This page will be updated when a submission form is available.

## Frequently Asked Questions

### What format does the manifest use?

The manifest is a JSON file named `superconsole.json` or `plugin.json` at the repository root. It lists the plugin name, description, author, version, category, and URLs for each component directory.

## Content / CMS HTML Export

```html
<p>To share a plugin publicly or have it listed in the SuperConsole catalog, publish a GitHub repository with a valid manifest at the root.</p>

<h2>Manifest Structure</h2>
<p>Create a file named <code>superconsole.json</code> (or <code>plugin.json</code>) at the repository root:</p>

<pre data-filename="superconsole.json"><code class="language-json">{
  "name": "My Plugin",
  "description": "Short description of what this plugin does.",
  "author": "your-github-username",
  "version": "1.0.0",
  "category": "productivity",
  "skills_url": "https://raw.githubusercontent.com/owner/repo/main/skills",
  "commands_url": "https://raw.githubusercontent.com/owner/repo/main/commands",
  "hooks_url": "https://raw.githubusercontent.com/owner/repo/main/hooks",
  "mcp_url": "[]",
  "connector_auth": []
}</code></pre>

<p>Place skill files in <code>skills/</code>, slash commands in <code>commands/</code>, and hook scripts in <code>hooks/</code>.</p>

<h2>Submit for Catalog Listing</h2>
<div data-type="info-card" class="tech-callout tech-callout--info" role="note">
  <div class="tech-callout__content">
    <p><strong>Note:</strong> The catalog submission process is currently reviewed manually. This page will be updated when a self-serve submission form is available.</p>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">What format does the manifest use?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The manifest is a JSON file named superconsole.json or plugin.json at the repository root. It lists the plugin name, description, author, version, category, and URLs for each component directory.</p>
    </div>
  </div>
</div>
```
