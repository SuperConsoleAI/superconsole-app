---
title: "Connectors Overview"
subtitle: "Connect external services to your agents"
seo_title: "Connect External Services to SuperConsole | SuperConsole"
slug: connectors-overview
description: "Connectors link external services to SuperConsole so CLI agents and SuperBots can call GitHub, Slack, Stripe, and more with credentials stored locally."
collection: plugins-and-connectors
type: concept
order: 5
updated: 2026-10-23
status: verified
faq:
  - q: "Where are connector credentials stored?"
    a: "Credentials are encrypted with AES-256-GCM/HKDF and stored in the local SQLite database by default. They are not sent to any SuperConsole server."
  - q: "Can I set a connector at org scope so all projects share it?"
    a: "Yes. Connectors can be set at project, org, or account scope. The scope cascade goes project first, then org, then account. A project connector overrides the org connector for the same service."
  - q: "Which services does the connector_request tool support?"
    a: "The built-in HTTP profiles cover GitHub, Slack, Stripe, Notion, Shopify, Gmail, Beehiiv, Linear, Airtable, Supabase, Turso, Buffer, ConvertKit, Google Drive, GA4, Telegram, web search (Tavily), and Composio."
  - q: "Does a SuperBot need explicit permission to use a connector?"
    a: "Yes. Each SuperBot has a connectors grant list. A bot can only call connector_request for services listed in its grant. Attempts to access other services are denied at the gate."
---

A connector links a named external service to a workspace by storing credentials and injecting them as environment variables when a CLI session starts. Agents and SuperBots call the service through a built-in `connector_request` tool rather than making raw HTTP calls with embedded keys.

## How It Works

When a CLI agent session opens, SuperConsole reads each connected service's credentials from the local database, decrypts them, and injects them as environment variables (such as `GITHUB_TOKEN` or `STRIPE_API_KEY`) into the PTY session. The `connector_request` tool uses its own HTTP profiles that apply the correct base URL and auth header for each service, so agents don't need to know the API base URL or header format.

## Scope and Cascade

Connectors follow the same cascade as other settings. The project-level connector for a service takes precedence over the org-level connector, which takes precedence over the account-level connector. This lets you set a shared GitHub token at org scope and override it with a different token in a specific project.

## Credentials Stay Local

Credentials are stored as an encrypted JSON blob in the local SQLite database. The key used is the same AES-256-GCM/HKDF key as LLM API keys. If you have userdb (BYODB) connected, credentials can optionally sync to your own Turso database.

## Approval Gate for Writes

`connector_request` calls with a non-GET method (POST, PUT, PATCH, DELETE) are classified as sensitive. If the bot's `approval_mode` is set to `sensitive`, those calls require approval before they execute. Read requests (GET) run without prompting.

## Supported Services

The built-in registry covers services such as GitHub, Slack, Stripe, Notion, Shopify, Gmail, Beehiiv, Linear, Airtable, Supabase, Turso, Buffer, ConvertKit, Google Drive, GA4, Telegram, web search (Tavily), and Composio. Each service has a dedicated page in this collection.

## Frequently Asked Questions

### Where are connector credentials stored?

Credentials are encrypted with AES-256-GCM/HKDF and stored in the local SQLite database by default. They are not sent to any SuperConsole server.

### Can I set a connector at org scope so all projects share it?

Yes. Connectors can be set at project, org, or account scope. The scope cascade goes project first, then org, then account. A project connector overrides the org connector for the same service.

### Which services does the connector_request tool support?

The built-in HTTP profiles cover GitHub, Slack, Stripe, Notion, Shopify, Gmail, Beehiiv, Linear, Airtable, Supabase, Turso, Buffer, ConvertKit, Google Drive, GA4, Telegram, web search (Tavily), and Composio.

### Does a SuperBot need explicit permission to use a connector?

Yes. Each SuperBot has a connectors grant list. A bot can only call `connector_request` for services listed in its grant. Attempts to access other services are denied at the gate.

## Next

- [GitHub](github) to connect repository access.
- [Slack](slack) to send messages from agents.
- [Composio](composio) for 1,000+ additional tools through a single API key.

## Content / CMS HTML Export

```html
<p>A connector links a named external service to a workspace by storing credentials and injecting them as environment variables when a CLI session starts. Agents and SuperBots call the service through a built-in <code>connector_request</code> tool rather than making raw HTTP calls with embedded keys.</p>

<h2>How It Works</h2>
<p>When a CLI agent session opens, SuperConsole reads each connected service's credentials from the local database, decrypts them, and injects them as environment variables (such as <code>GITHUB_TOKEN</code> or <code>STRIPE_API_KEY</code>) into the PTY session. The <code>connector_request</code> tool uses its own HTTP profiles that apply the correct base URL and auth header for each service, so agents don't need to know the API base URL or header format.</p>

<h2>Scope and Cascade</h2>
<p>Connectors follow the same cascade as other settings. The project-level connector for a service takes precedence over the org-level connector, which takes precedence over the account-level connector. This lets you set a shared GitHub token at org scope and override it with a different token in a specific project.</p>

<h2>Credentials Stay Local</h2>
<p>Credentials are stored as an encrypted JSON blob in the local SQLite database. The key used is the same AES-256-GCM/HKDF key as LLM API keys. If you have userdb (BYODB) connected, credentials can optionally sync to your own Turso database.</p>

<h2>Approval Gate for Writes</h2>
<p><code>connector_request</code> calls with a non-GET method (POST, PUT, PATCH, DELETE) are classified as sensitive. If the bot's <code>approval_mode</code> is set to <code>sensitive</code>, those calls require approval before they execute. Read requests (GET) run without prompting.</p>

<h2>Supported Services</h2>
<p>The built-in registry covers services such as GitHub, Slack, Stripe, Notion, Shopify, Gmail, Beehiiv, Linear, Airtable, Supabase, Turso, Buffer, ConvertKit, Google Drive, GA4, Telegram, web search (Tavily), and Composio.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Where are connector credentials stored?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Credentials are encrypted with AES-256-GCM/HKDF and stored in the local SQLite database by default. They are not sent to any SuperConsole server.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I set a connector at org scope so all projects share it?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Connectors can be set at project, org, or account scope. The scope cascade goes project first, then org, then account. A project connector overrides the org connector for the same service.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Which services does the connector_request tool support?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The built-in HTTP profiles cover GitHub, Slack, Stripe, Notion, Shopify, Gmail, Beehiiv, Linear, Airtable, Supabase, Turso, Buffer, ConvertKit, Google Drive, GA4, Telegram, web search (Tavily), and Composio.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does a SuperBot need explicit permission to use a connector?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Each SuperBot has a connectors grant list. A bot can only call connector_request for services listed in its grant. Attempts to access other services are denied at the gate.</p>
    </div>
  </div>
</div>
```
