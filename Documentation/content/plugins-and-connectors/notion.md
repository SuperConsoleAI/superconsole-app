---
title: "Notion"
subtitle: "Read and write pages from agents"
seo_title: "Connect Notion to SuperConsole Agents | SuperConsole"
slug: notion
description: "Connect a Notion internal integration token to SuperConsole so agents can read databases, create pages, and call the Notion API at https://api.notion.com."
collection: plugins-and-connectors
type: how-to
order: 10
updated: 2026-10-23
status: verified
faq:
  - q: "What version of the Notion API does the connector use?"
    a: "The connector sends the Notion-Version: 2022-06-28 header on every request, which is the version the HTTP profile targets."
  - q: "Does the integration need to be shared with a page?"
    a: "Yes. In Notion, open the pages or databases you want the agent to access and share them with your integration. The API token alone is not enough if the integration has not been added to those pages."
---

The Notion connector stores an internal integration token and calls the Notion API at `https://api.notion.com`. The `Notion-Version: 2022-06-28` header is added to each request automatically.

## Requirements

- A Notion internal integration token. Create one at [https://www.notion.so/my-integrations](https://www.notion.so/my-integrations).
- The integration shared with the pages or databases your agents will access.

## Connect

1. Open **Settings > Connectors** in the project sidebar.
2. Find **Notion** and click **Connect**.
3. Paste your token into the `api_key` field.
4. Click **Save**.

## What Gets Injected

| Variable | Value |
| --- | --- |
| `NOTION_API_KEY` | Your internal integration token |

## Using connector_request

```
service: "notion"
method: "GET"
path: "/v1/databases/DATABASE_ID/query"
```

The tool adds `Authorization: Bearer YOUR_TOKEN` and `Notion-Version: 2022-06-28` before calling `https://api.notion.com/v1/databases/DATABASE_ID/query`.

## Next

## Next

- [Connectors Overview](connectors-overview) for scope and approval gate details.

## Frequently Asked Questions

### What version of the Notion API does the connector use?

The connector sends the `Notion-Version: 2022-06-28` header on every request, which is the version the HTTP profile targets.

### Does the integration need to be shared with a page?

Yes. In Notion, open the pages or databases you want the agent to access and share them with your integration. The API token alone is not enough if the integration has not been added to those pages.

## Content / CMS HTML Export

```html
<p>The Notion connector stores an internal integration token and calls the Notion API at <code>https://api.notion.com</code>. The <code>Notion-Version: 2022-06-28</code> header is added to each request automatically.</p>

<h2>Requirements</h2>
<ul>
  <li>A Notion internal integration token created at <a href="https://www.notion.so/my-integrations" target="_blank" rel="noopener noreferrer">notion.so/my-integrations</a>.</li>
  <li>The integration shared with the pages or databases your agents will access.</li>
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
    <div data-type="step-title" class="tech-step__title">Step 2: Connect Notion</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Find <strong>Notion</strong>, click <strong>Connect</strong>, and paste your token into the <code>api_key</code> field.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Save</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Save</strong> to securely store your token.</p>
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
      <td><code>NOTION_API_KEY</code></td>
      <td>Your internal integration token</td>
    </tr>
  </tbody>
</table>

<h2>Using connector_request</h2>
<pre data-filename="connector_request_notion.json"><code>service: "notion"
method: "GET"
path: "/v1/databases/DATABASE_ID/query"</code></pre>

<p>The tool adds <code>Authorization: Bearer YOUR_TOKEN</code> and <code>Notion-Version: 2022-06-28</code> before calling <code>https://api.notion.com/v1/databases/DATABASE_ID/query</code>.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">What version of the Notion API does the connector use?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The connector sends the Notion-Version: 2022-06-28 header on every request, which is the version the HTTP profile targets.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does the integration need to be shared with a page?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. In Notion, open the pages or databases you want the agent to access and share them with your integration. The API token alone is not enough if the integration has not been added to those pages.</p>
    </div>
  </div>
</div>
```
