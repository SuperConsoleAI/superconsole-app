---
title: "Composio"
subtitle: "1,000-plus tools through one API key"
seo_title: "Connect Composio to SuperConsole Agents | SuperConsole"
slug: composio
description: "Connect a Composio API key to SuperConsole to give agents access to 1,000-plus pre-built tools via COMPOSIO_API_KEY injected into each project session."
collection: plugins-and-connectors
type: how-to
order: 14
updated: 2026-10-23
status: verified
faq:
  - q: "Does Composio work with MCP?"
    a: "Yes. Composio provides its own MCP server that you can add to .mcp.json. The COMPOSIO_API_KEY injected by the connector is what the MCP server uses to authenticate."
  - q: "Which connector registry name does Composio use?"
    a: "The service name in the registry is composio. Use this name when granting a SuperBot access to the connector."
---

Composio is a tool aggregator that exposes over 1,000 pre-built integrations through a single API. The SuperConsole connector stores a Composio API key and injects it as `COMPOSIO_API_KEY` into CLI sessions where the connector is active. Composio's own MCP server then uses that key to authenticate.

## Requirements

- A Composio API key. Sign up at [composio.dev](https://composio.dev) and find your key in the dashboard.
- A SuperConsole project open on your Mac.

## Connect

1. Open **Settings > Connectors** in the project sidebar.
2. Find **Composio** and click **Connect**.
3. Paste your Composio API key into the `api_key` field.
4. Click **Save**.

## What Gets Injected

| Variable | Value |
| --- | --- |
| `COMPOSIO_API_KEY` | Your Composio API key |

The key is injected with the same scope cascade as other connectors: project overrides org, org overrides account.

## Adding the Composio MCP Server

To give agents access to Composio tools through the MCP protocol, add the Composio MCP server to your workspace. Open `.mcp.json` and add an entry following the MCP server format. The server reads `COMPOSIO_API_KEY` from the environment the connector injects.

See [MCP Servers](mcp-servers) for how to structure the `.mcp.json` entry.

## Next

- [Connectors Overview](connectors-overview) for credential storage and scope details.
- [MCP Servers](mcp-servers) to add Composio as an MCP server.

## Frequently Asked Questions

### Does Composio work with MCP?
Yes. Composio provides its own MCP server that you can add to `.mcp.json`. The `COMPOSIO_API_KEY` injected by the connector is what the MCP server uses to authenticate.

### Which connector registry name does Composio use?
The service name in the registry is `composio`. Use this name when granting a SuperBot access to the connector.

## Content / CMS HTML Export

```html
<p>Composio is a tool aggregator that exposes over 1,000 pre-built integrations through a single API. The SuperConsole connector stores a Composio API key and injects it as <code>COMPOSIO_API_KEY</code> into CLI sessions where the connector is active. Composio's own MCP server then uses that key to authenticate.</p>

<h2>Requirements</h2>
<ul>
  <li>A Composio API key from <a href="https://composio.dev" target="_blank" rel="noopener noreferrer">composio.dev</a>.</li>
  <li>A SuperConsole project open on your Mac.</li>
</ul>

<h2>Connect</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Connectors Settings</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Open <strong>Settings &gt; Connectors</strong> in the project sidebar.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Enter Composio Key</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Find <strong>Composio</strong>, click <strong>Connect</strong>, and paste your Composio API key into the <code>api_key</code> field.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Save</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Save</strong> to persist the encrypted key locally.</p>
    </div>
  </div>
</div>

<h2>What Gets Injected</h2>
<table>
  <thead>
    <tr>
      <th>Variable</th>
      <th>Value</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>COMPOSIO_API_KEY</code></td>
      <td>Your Composio API key</td>
    </tr>
  </tbody>
</table>

<h2>Adding the Composio MCP Server</h2>
<p>To give agents access to Composio tools through the MCP protocol, add the Composio MCP server to your workspace's <code>.mcp.json</code> file.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Does Composio work with MCP?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Composio provides its own MCP server that you can add to .mcp.json. The COMPOSIO_API_KEY injected by the connector is what the MCP server uses to authenticate.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Which connector registry name does Composio use?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The service name in the registry is composio. Use this name when granting a SuperBot access to the connector.</p>
    </div>
  </div>
</div>
```
