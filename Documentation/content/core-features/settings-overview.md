---
title: "Settings Overview"
subtitle: "Multi-tier configuration across models, sync and CLI"
seo_title: "Settings Overview in SuperConsole App | SuperConsole"
slug: settings-overview
description: "Navigate SuperConsole settings across models, environment variables, connectors, sync, CLI runners, and appearance with project, org, and account scoping."
collection: core-features
type: concept
order: 17
updated: 2026-10-22
status: verified
faq:
  - q: "How do I open Settings in SuperConsole?"
    a: "Click the gear icon at the bottom of the left sidebar navigation rail to open the full settings panel."
  - q: "What scopes can I configure in Settings?"
    a: "Settings tabs provide scope selectors for Account (machine-wide), Organization (team-wide) and Project (repository-specific)."
  - q: "Are settings stored locally or in the cloud?"
    a: "Settings are stored in your local SQLite database by default, and synchronize to your Turso database only when sync is configured."
---

SuperConsole provides a centralized Settings panel to configure LLM provider keys, CLI runners, environment variables, external connectors, database sync and appearance.

## Accessing Settings

Click the **Settings** icon (gear symbol) anchored at the bottom of the left sidebar navigation rail. The Settings view opens with a sidebar listing configuration categories.

## Settings Sections

The Settings interface is organized into seven core sections:

- **Models**: Configure API keys for Anthropic, OpenAI, Gemini and OpenRouter. Use the scope selector to set keys at Account, Organization or Project tier.
- **CLI Agents**: Customize runner arguments, prompt transports (`argv` vs `stdin`), default models and pre-run hooks for Claude Code, Codex, Antigravity and Factory Droid.
- **Environment**: Manage environment variables across Account, Org and Project tiers. Project variables automatically dual-sync with your workspace `.env` file.
- **Connectors**: Add third-party developer integrations (GitHub, Slack, Stripe, Notion, Postgres, Gmail, Composio) with encrypted credential storage.
- **Sync**: Connect your personal Turso cloud database (`userdb`) for cross-device sync, inspect replication status and view daily outbox write budgets.
- **API Tokens**: Generate bearer tokens to authenticate incoming HTTP triggers and external webhook calls.
- **Appearance & Themes**: Toggle dark, light and system themes, and inspect bundled Nerd Font configurations.

## Scope Hierarchy

Settings tabs that manage credentials and environment variables include a scope dropdown selector:

`Project → Organization → Account`

Values defined at project scope take precedence during active sessions, with organization and account levels acting as fallbacks.

## Next

- [Project, Org & Account Scope](/projects-and-scope/project-org-account-scope): Review resolution rules across scopes.
- [Bring Your Own Keys (BYOK) for LLM Providers](/your-data/byok-llm-providers): Configure model providers.
- [Bring Your Own Turso (userdb)](/your-data/bring-your-own-turso): Set up cloud database sync.

## Content / CMS HTML Export

```html
<p>SuperConsole provides a centralized Settings panel to configure LLM provider keys, CLI runners, environment variables, external connectors, database sync, and appearance.</p>

<h2>Settings Sections</h2>
<ul>
  <li><strong>Models:</strong> Configure API keys for Anthropic, OpenAI, Gemini, and OpenRouter across Account, Org, or Project tiers.</li>
  <li><strong>CLI Agents:</strong> Customize command arguments, prompt transport modes, default models, and hooks for Claude Code, Codex, Antigravity, and Factory Droid.</li>
  <li><strong>Environment:</strong> Manage scoped environment variables with automatic project <code>.env</code> file synchronization.</li>
  <li><strong>Connectors:</strong> Manage third-party integrations (GitHub, Slack, Stripe, Notion, Postgres, Gmail, Composio) with encrypted credential storage.</li>
  <li><strong>Sync:</strong> Connect your personal Turso database (<code>userdb</code>) for encrypted cross-device replication.</li>
  <li><strong>API Tokens:</strong> Generate bearer tokens for authenticating incoming HTTP triggers and webhooks.</li>
  <li><strong>Appearance &amp; Themes:</strong> Select dark, light, or system themes and configure terminal font settings.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="How do I open Settings in SuperConsole?" data-open="false">
    <p>Click the gear icon at the bottom of the left sidebar navigation rail to open the full settings panel.</p>
  </div>
  <div data-type="accordion-item" data-title="What scopes can I configure in Settings?" data-open="false">
    <p>Settings tabs provide scope selectors for Account (machine-wide), Organization (team-wide), and Project (repository-specific).</p>
  </div>
  <div data-type="accordion-item" data-title="Are settings stored locally or in the cloud?" data-open="false">
    <p>Settings are stored in your local SQLite database by default, and synchronize to your Turso database only when sync is configured.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/projects-and-scope/project-org-account-scope">Project, Org &amp; Account Scope</a>: Resolution hierarchy rules.</li>
  <li><a href="/docs/your-data/byok-llm-providers">BYOK for LLM Providers</a>: Configure provider keys.</li>
  <li><a href="/docs/your-data/bring-your-own-turso">Bring Your Own Turso</a>: Set up cloud database sync.</li>
</ul>
```
