---
title: "Install from a GitHub URL"
subtitle: "Add any public GitHub plugin repo"
seo_title: "Install SuperConsole Plugin from GitHub URL | SuperConsole"
slug: install-from-github-url
description: "Install a SuperConsole plugin from a public GitHub repo URL. SuperConsole reads the manifest and writes skill, hook, and MCP server files to the workspace."
collection: plugins-and-connectors
type: how-to
order: 3
updated: 2026-10-23
status: verified
faq:
  - q: "What manifest file does SuperConsole look for?"
    a: "SuperConsole checks for superconsole.json first, then plugin.json at the repository root. If neither is present, the install fails with an error."
  - q: "Can I install from a branch or subdirectory?"
    a: "Yes. Paste the full GitHub tree URL, such as https://github.com/owner/repo/tree/main/path, and SuperConsole derives the raw base from it."
  - q: "Does the repo need to be public?"
    a: "The installer fetches files over unauthenticated HTTPS, so the repository needs to be publicly accessible. Private repos are not supported."
---

If a plugin is not listed in the catalog, you can install it by pasting a GitHub repository URL. SuperConsole fetches the manifest from the repo root, reads the component URLs, and runs the same install path as a catalog install.

## Requirements

- SuperConsole open on your Mac.
- The GitHub repository must be public and have a `superconsole.json` or `plugin.json` file at its root (or at the specified tree path).

## Install Steps

1. Open the **Plugins** tab in the sidebar.
2. Click **Install from URL**.
3. Paste the GitHub URL. This can be the repository root (`https://github.com/owner/repo`) or a tree link pointing to a specific branch or subdirectory (`https://github.com/owner/repo/tree/main/my-plugin`).
4. Click **Install**. SuperConsole fetches the manifest, creates an ephemeral plugin record locally, and writes skill, command, and hook files to the workspace.
5. If the manifest lists connector requirements, a credential prompt appears for each.

## What the Manifest Controls

The manifest fields determine what gets installed:

| Field | What it does |
| --- | --- |
| `name` | Plugin display name and install record label |
| `skills_url` | Directory from which `.md` skill files are fetched |
| `commands_url` | Directory from which slash command files are fetched |
| `hooks_url` | Directory from which hook scripts are fetched |
| `mcp_url` | JSON array of MCP entries to add to `.mcp.json` |
| `connector_auth` | List of connector credentials the plugin needs |

If `skills_url` is absent, SuperConsole auto-checks `{raw_base}/skills`. Same for `commands_url` and `hooks_url`.

## Frequently Asked Questions

### What manifest file does SuperConsole look for?

SuperConsole checks for `superconsole.json` first, then `plugin.json` at the repository root. If neither is present, the install fails with an error.

### Can I install from a branch or subdirectory?

Yes. Paste the full GitHub tree URL, such as `https://github.com/owner/repo/tree/main/path`, and SuperConsole derives the raw base from it.

### Does the repo need to be public?

The installer fetches files over unauthenticated HTTPS, so the repository needs to be publicly accessible. Private repos are not supported.

## Next

- [Submit a Plugin](submit-a-plugin) to list your own repo in the catalog.
- [MCP Servers](mcp-servers) to understand how MCP entries are structured.

## Content / CMS HTML Export

```html
<p>If a plugin is not listed in the catalog, you can install it by pasting a GitHub repository URL. SuperConsole fetches the manifest from the repo root, reads the component URLs, and runs the same install path as a catalog install.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole open on your Mac.</li>
  <li>The GitHub repository must be public and have a <code>superconsole.json</code> or <code>plugin.json</code> file at its root.</li>
</ul>

<h2>Install Steps</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Plugins Tab</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Open the <strong>Plugins</strong> tab in the sidebar.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Install from URL</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Install from URL</strong> and paste the GitHub repository URL.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Confirm Installation</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Install</strong>. SuperConsole fetches the manifest, creates an ephemeral record, and writes component files.</p>
    </div>
  </div>
</div>

<h2>What the Manifest Controls</h2>
<table>
  <thead>
    <tr>
      <th>Field</th>
      <th>What it does</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>name</code></td>
      <td>Plugin display name and install record label</td>
    </tr>
    <tr>
      <td><code>skills_url</code></td>
      <td>Directory from which <code>.md</code> skill files are fetched</td>
    </tr>
    <tr>
      <td><code>commands_url</code></td>
      <td>Directory from which slash command files are fetched</td>
    </tr>
    <tr>
      <td><code>hooks_url</code></td>
      <td>Directory from which hook scripts are fetched</td>
    </tr>
    <tr>
      <td><code>mcp_url</code></td>
      <td>JSON array of MCP entries to add to <code>.mcp.json</code></td>
    </tr>
    <tr>
      <td><code>connector_auth</code></td>
      <td>List of connector credentials the plugin needs</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">What manifest file does SuperConsole look for?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>SuperConsole checks for superconsole.json first, then plugin.json at the repository root. If neither is present, the install fails with an error.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I install from a branch or subdirectory?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Paste the full GitHub tree URL, such as https://github.com/owner/repo/tree/main/path, and SuperConsole derives the raw base from it.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does the repo need to be public?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The installer fetches files over unauthenticated HTTPS, so the repository needs to be publicly accessible. Private repos are not supported.</p>
    </div>
  </div>
</div>
```
