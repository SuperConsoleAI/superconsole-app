---
title: "Web Search (Tavily)"
subtitle: "Live web search inside any agent session"
seo_title: "Web Search with Tavily in SuperConsole | SuperConsole"
slug: web-search-tavily
description: "Connect a Tavily API key to SuperConsole so CLI agents can run live web searches. TAVILY_API_KEY is injected into sessions where the connector is active."
collection: plugins-and-connectors
type: how-to
order: 13
updated: 2026-10-23
status: verified
faq:
  - q: "Does web search work in SuperBots as well as CLI agents?"
    a: "Yes, if the bot has web_search in its connector grant list. The TAVILY_API_KEY is available in the session environment, and a MCP tool or skill can use it to call the Tavily API."
  - q: "Where do I get a Tavily API key?"
    a: "Sign up at tavily.com and generate a key in your account dashboard. Free and paid tiers are available."
---

The web search connector stores a Tavily API key and injects it as `TAVILY_API_KEY` into CLI sessions where the connector is active. Agents can then call the Tavily search API to retrieve live web results.

## Requirements

- A Tavily API key from [tavily.com](https://tavily.com).
- A SuperConsole project open on your Mac.

## Connect

1. Open **Settings > Connectors** in the project sidebar.
2. Find **Web Search (Tavily)** and click **Connect**.
3. Paste your Tavily API key into the `api_key` field.
4. Click **Save**.

## What Gets Injected

| Variable | Value |
| --- | --- |
| `TAVILY_API_KEY` | Your Tavily API key |

## Using connector_request

Although the Tavily connector is registered as `web_search` in the connector registry, calls through `connector_request` require the service name `web_search`. The HTTP profile for this service is not defined in the built-in profiles, so direct use via `connector_request` is not covered. The key is designed to be consumed by agents and MCP tools that call the Tavily API directly using the injected `TAVILY_API_KEY` environment variable.

## Next

- [Connectors Overview](connectors-overview) for how credentials are stored.
- [MCP Servers](mcp-servers) to add a Tavily MCP server to your workspace.

## Frequently Asked Questions

### Does web search work in SuperBots as well as CLI agents?
Yes, if the bot has `web_search` in its connector grant list. The `TAVILY_API_KEY` is available in the session environment, and an MCP tool or skill can use it to call the Tavily API.

### Where do I get a Tavily API key?
Sign up at [tavily.com](https://tavily.com) and generate an API key in your account dashboard. Free and paid tiers are available.

## Content / CMS HTML Export

```html
<p>The web search connector stores a Tavily API key and injects it as <code>TAVILY_API_KEY</code> into CLI sessions where the connector is active. Agents can then call the Tavily search API to retrieve live web results.</p>

<h2>Requirements</h2>
<ul>
  <li>A Tavily API key from <a href="https://tavily.com" target="_blank" rel="noopener noreferrer">tavily.com</a>.</li>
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
    <div data-type="step-title" class="tech-step__title">Step 2: Connect Tavily</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Find <strong>Web Search (Tavily)</strong>, click <strong>Connect</strong>, and paste your Tavily API key into the <code>api_key</code> field.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Save</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Save</strong> to encrypt and store the key in your local database.</p>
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
      <td><code>TAVILY_API_KEY</code></td>
      <td>Your Tavily API key</td>
    </tr>
  </tbody>
</table>

<h2>Using Live Web Search</h2>
<p>The injected <code>TAVILY_API_KEY</code> environment variable is automatically accessible to any agent script or MCP server tool configured in your workspace.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Does web search work in SuperBots as well as CLI agents?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes, if the bot has web_search in its connector grant list. The TAVILY_API_KEY is available in the session environment, and a MCP tool or skill can use it to call the Tavily API.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Where do I get a Tavily API key?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Sign up at tavily.com and generate a key in your account dashboard. Free and paid tiers are available.</p>
    </div>
  </div>
</div>
```
