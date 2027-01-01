---
title: "Bring Your Own Keys (BYOK) for LLM Providers"
subtitle: "Direct provider billing with your API keys"
seo_title: "Bring Your Own LLM API Keys (BYOK) | SuperConsole"
slug: byok-llm-providers
description: "Configure your own API keys for Anthropic, OpenAI, Gemini, and OpenRouter in SuperConsole. Keys stay encrypted on your machine with scope fallbacks."
collection: your-data
type: how-to
order: 4
updated: 2026-10-22
status: verified
faq:
  - q: "Does SuperConsole charge a markup on token usage?"
    a: "No. SuperConsole uses a Bring Your Own Key model. You pay your model providers directly with no middleware markups or credit conversions."
  - q: "Where are my LLM keys stored?"
    a: "Keys are stored in your local SQLite database, encrypted with AES-256-GCM. Off-platform sync to your central cloud account is optional."
  - q: "Can I use different keys for different projects?"
    a: "Yes. You can assign API keys at project scope to override account or organization defaults for that repository."
---

SuperConsole operates on a Bring Your Own Keys (BYOK) model. You supply your own API keys for major LLM providers, paying model hosts directly for token usage with no middleware platform fee.

## Supported Providers

SuperConsole natively supports the current flagship models and streaming protocols for:

- **Anthropic**: Claude 3.7 Sonnet, Claude 3.5 Sonnet, Claude 3.5 Haiku, Claude 3 Opus.
- **OpenAI**: GPT-4o, GPT-4o mini, o1, o3-mini.
- **Google Gemini**: Gemini 2.5 Pro, Gemini 2.5 Flash, Gemini 2.0 Flash.
- **OpenRouter**: Unified access to open-source and specialty models (DeepSeek, Llama, Mistral, Qwen) through a single key.

## Add Your Provider Keys

1. Click the **Settings** icon on the sidebar navigation rail.
2. Select the **Models** tab.
3. Choose the scope you want to configure:
   - **Account**: Available as a default across all workspaces on your machine.
   - **Organization**: Shared with team members in that organization.
   - **Project**: Applied specifically to the current repository.
4. Paste your API key into the input field for your chosen provider.
5. Click **Save Key**.

SuperConsole encrypts the key using AES-256-GCM with keys derived in memory, storing the result in the corresponding database table (`account_llm_keys`, `org_llm_keys`, or `project_llm_keys`).

## Precedence and Offline Fallbacks

When an agent or terminal session executes, SuperConsole resolves your keys through this order:

`project → org → account → .env → skip`

If you are away from an internet connection or your cloud database is unreachable, SuperConsole falls back to your locally cached SQLite keys (`db.get_cached_llm_keys`), allowing work to continue without interruption.

## Frequently Asked Questions

### Does SuperConsole charge a markup on token usage?
No. SuperConsole uses a Bring Your Own Key model. You pay your model providers directly with no middleware markups or credit conversions.

### Where are my LLM keys stored?
Keys are stored in your local SQLite database, encrypted with AES-256-GCM. Off-platform sync to your central cloud account is optional.

### Can I use different keys for different projects?
Yes. You can assign API keys at project scope to override account or organization defaults for that repository.

## Next

- [Where Connector Credentials Live](/your-data/where-connector-credentials-live): Local storage and off-platform opt-in.
- [Choosing a Model & Reasoning Effort](/cli-agents/choosing-model-reasoning-effort): Configure reasoning depths.
- [Project-Level LLM Keys](/projects-and-scope/project-level-llm-keys): Repository-scoped credentials.

## Content / CMS HTML Export

```html
<p>SuperConsole operates on a Bring Your Own Keys (BYOK) model. You supply your own API keys for major LLM providers, paying model hosts directly for token usage with no middleware platform fee.</p>

<h2>Supported Providers</h2>
<p>SuperConsole natively supports the current flagship models and streaming protocols for:</p>
<ul>
  <li><strong>Anthropic:</strong> Claude 3.7 Sonnet, Claude 3.5 Sonnet, Claude 3.5 Haiku, Claude 3 Opus.</li>
  <li><strong>OpenAI:</strong> GPT-4o, GPT-4o mini, o1, o3-mini.</li>
  <li><strong>Google Gemini:</strong> Gemini 2.5 Pro, Gemini 2.5 Flash, Gemini 2.0 Flash.</li>
  <li><strong>OpenRouter:</strong> Unified access to open-source and specialty models (DeepSeek, Llama, Mistral, Qwen) through a single key.</li>
</ul>

<h2>Add Your Provider Keys</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Navigate to Models Settings</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click the <strong>Settings</strong> icon on the sidebar navigation rail and select the <strong>Models</strong> tab.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Choose Target Scope</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Choose the scope you want to configure: <strong>Account</strong> (machine-wide default), <strong>Organization</strong> (team-wide), or <strong>Project</strong> (repository-specific).</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Save Key</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Paste your API key into the input field for your chosen provider and click <strong>Save Key</strong>. Keys are encrypted with AES-256-GCM.</p>
    </div>
  </div>
</div>

<h2>Precedence and Offline Fallbacks</h2>
<p>When an agent or terminal session executes, SuperConsole resolves your keys through this order:</p>
<pre data-filename="precedence"><code>project  &rarr;  org  &rarr;  account  &rarr;  .env  &rarr;  skip</code></pre>
<p>If you are away from an internet connection or your cloud database is unreachable, SuperConsole falls back to your locally cached SQLite keys, allowing work to continue without interruption.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Does SuperConsole charge a markup on token usage?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. SuperConsole uses a Bring Your Own Key model. You pay your model providers directly with no middleware markups or credit conversions.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Where are my LLM keys stored?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Keys are stored in your local SQLite database, encrypted with AES-256-GCM. Off-platform sync to your central cloud account is optional.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I use different keys for different projects?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. You can assign API keys at project scope to override account or organization defaults for that repository.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/your-data/where-connector-credentials-live">Connector Credentials Storage</a>: Local storage and off-platform opt-in.</li>
  <li><a href="/docs/cli-agents/choosing-model-reasoning-effort">Choosing a Model &amp; Reasoning Effort</a>: Configure reasoning depths.</li>
  <li><a href="/docs/projects-scope/project-level-llm-keys">Project-Level LLM Keys</a>: Repository-scoped credentials.</li>
</ul>
```
