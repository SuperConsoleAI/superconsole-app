---
title: "Project-Level LLM Keys"
subtitle: "Assign model provider keys per codebase"
seo_title: "Project-Level LLM API Provider Keys | SuperConsole"
slug: project-level-llm-keys
description: "Configure model provider API keys at project level in SuperConsole. Project keys override org and account defaults and are encrypted with AES-256-GCM."
collection: projects-and-scope
type: how-to
order: 5
updated: 2026-10-22
status: verified
faq:
  - q: "Where are project-level LLM keys stored?"
    a: "Project keys are encrypted with AES-256-GCM using keys derived in memory, and stored in the project_llm_keys table in SQLite."
  - q: "Does a project key override account or organization keys?"
    a: "Yes. When an agent or chat session runs in a workspace, the project-scoped key takes precedence over org and account defaults."
  - q: "Can different projects use different model providers?"
    a: "Yes. One repository can be configured with Anthropic keys while another uses OpenAI, Gemini or OpenRouter."
---

Configure LLM provider API keys at project level so each repository uses dedicated credentials and direct provider billing.

## Requirements

You need an open workspace in SuperConsole and an API key from your chosen model host (such as Anthropic, OpenAI, Google Gemini or OpenRouter).

## Add a Project LLM Key

1. Open your workspace and click the **Settings** icon on the left sidebar navigation rail.
2. Select the **Models** tab.
3. Switch the scope selector to **Project**.
4. Locate the provider you want to configure:
   - **Anthropic**: Claude models.
   - **OpenAI**: GPT-4o, o1 and o3-mini models.
   - **Google Gemini**: Gemini 2.5 and 2.0 models.
   - **OpenRouter**: Unified access to open-source and specialty models.
5. Paste your API key into the input field and click **Save**.

SuperConsole encrypts the key using AES-256-GCM before writing it to the `project_llm_keys` table.

## Key Precedence

When a terminal session, native chat or SuperBot runs in this workspace, SuperConsole resolves your provider key in this order:

`project → org → account → .env → skip`

If a project key is set, the session uses it directly. If the field is empty, SuperConsole falls back to organization defaults, then machine account defaults, and finally checks the local `.env` file on disk.

## Offline Fallback

If cloud queries are unreachable or your network disconnects, SuperConsole reads the cached key from local SQLite storage (`db.get_cached_llm_keys`), allowing sessions to continue without interruption.

## Next

- [Project-Level Connectors](/projects-and-scope/project-level-connectors): Configure external tools per repository.
- [Bring Your Own Keys (BYOK) for LLM Providers](/your-data/byok-llm-providers): Overview of provider key management.
- [Project, Org & Account Scope](/projects-and-scope/project-org-account-scope): How scope precedence resolves across the app.
