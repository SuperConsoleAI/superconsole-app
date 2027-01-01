---
title: "Project-Level Connectors"
subtitle: "Attach external service tools per repository"
seo_title: "Project-Level External Connectors | SuperConsole"
slug: project-level-connectors
description: "Configure external service credentials and tools at project level in SuperConsole. Secrets stay encrypted with AES-256-GCM and scoped to that repository."
collection: projects-and-scope
type: how-to
order: 6
updated: 2026-10-22
status: verified
faq:
  - q: "Where are project connector credentials stored?"
    a: "Credentials are encrypted with AES-256-GCM and stored in the project_connectors table in your local SQLite database."
  - q: "Can project SuperBots call connector tools?"
    a: "Yes. When you configure a connector at project level, its tools become available to SuperBots and chat sessions in that workspace."
  - q: "Are connector tokens displayed in audit logs?"
    a: "No. Sensitive tokens such as API keys and Bearer headers are masked automatically in logs, notifications and approval cards."
---

Configure external service connectors at project level to grant SuperBots and terminal sessions access to repository-specific tools and external APIs.

## Requirements

You need an open workspace in SuperConsole and API credentials or tokens for the third-party services you plan to connect.

## Add a Project Connector

1. Open your workspace and click the **Settings** icon on the sidebar navigation rail.
2. Select the **Connectors** section.
3. In the scope dropdown, choose **Project**.
4. Select the service you want to add from the catalog (such as GitHub, Gmail, Slack, Stripe, Notion, Postgres, Shopify, Tavily or Composio).
5. Enter the required service parameters (such as `COMPOSIO_API_KEY`, API tokens or database connection strings).
6. Click **Connect**.

The connector configuration is encrypted with AES-256-GCM and stored in the `project_connectors` table.

## Using Connectors in Sessions

Once connected at project level:

- **Chat & Composer**: The service tools appear under the `[+]` composer menu in native chat.
- **SuperBots**: Autonomous bots configured in `.superconsole/agents/` can call connector actions directly. Sensitive tool invocations trigger an approval gate card before executing.
- **Terminal Injection**: Credentials are decrypted into process memory and injected as environment variables into active PTY sessions.

## Scoping and Overrides

Connectors resolve through the standard scope hierarchy:

`project → org → account → .env → skip`

A project-level connector overrides organization or account defaults. For example, a customer support repository can use a dedicated Slack workspace token while other projects use a general engineering channel.

## Next

- [Project-Level LLM Keys](/projects-and-scope/project-level-llm-keys): Configure model keys for this project.
- [Connectors Overview](/plugins-and-connectors/connectors-overview): Full list of supported services.
- [Where Connector Credentials Live](/your-data/where-connector-credentials-live): Encryption and storage details.
