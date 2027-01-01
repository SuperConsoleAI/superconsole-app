---
title: "LLM Providers and API Keys"
subtitle: "Connect Anthropic, OpenAI, Gemini, OpenRouter"
seo_title: "LLM Provider API Keys in SuperConsole | SuperConsole"
slug: llm-providers-and-api-keys
description: "Add API keys for Anthropic, OpenAI, Gemini, OpenRouter, or a local Ollama instance. Keys are encrypted locally and injected as env vars into each session."
collection: integrations
type: how-to
order: 1
updated: 2026-10-23
status: verified
faq:
  - q: "Can I set different LLM providers for different projects?"
    a: "Yes. Keys can be stored at project, org, or account scope. A project-level key for a provider takes precedence over the org key, which takes precedence over the account key."
  - q: "Does SuperConsole send my API key to its servers?"
    a: "No. Keys are encrypted with AES-256-GCM/HKDF and stored in the local SQLite database. They are decrypted locally and injected as environment variables into the session."
  - q: "Can I use a custom base URL for any provider?"
    a: "Yes. Each provider entry supports an optional base_url field. This lets you point the anthropic or openai provider at a proxy or self-hosted endpoint."
---

LLM provider keys tell SuperConsole which AI models to use in native chat, SuperBots, and CLI agent sessions. Keys are stored encrypted on your Mac and injected as environment variables when a session starts.

## Supported Providers

| Provider | Key env var | Default base URL |
| --- | --- | --- |
| `anthropic` | `ANTHROPIC_API_KEY` | `https://api.anthropic.com` |
| `openai` | `OPENAI_API_KEY` | `https://api.openai.com/v1` |
| `gemini` | `GEMINI_API_KEY`, `GOOGLE_API_KEY` | `https://generativelanguage.googleapis.com/v1beta` |
| `openrouter` | `OPENROUTER_API_KEY` | `https://openrouter.ai/api/v1` |
| `local` | `OPENAI_API_KEY` (optional) | `http://localhost:11434` |

Custom providers inject `{PROVIDER_NAME}_API_KEY`.

## Add a Key

1. Open **Settings > LLM Keys** in the sidebar.
2. Choose a scope: **Project**, **Org**, or **Account**.
3. Select the provider from the list.
4. Paste your API key into the key field.
5. Optionally enter a custom base URL if you're using a proxy or alternate endpoint.
6. Click **Save**. SuperConsole verifies the key against the provider's API and shows a confirmation.

## Verification

On save, SuperConsole calls the provider's API to check the key:

- **Anthropic**: `GET /v1/models` with `x-api-key` header
- **OpenAI**: `GET /v1/models` with bearer auth
- **Gemini**: `GET /v1beta/models?key=YOUR_KEY`
- **OpenRouter**: `GET /api/v1/auth/key` with bearer auth
- **local**: `GET /api/tags` at the configured Ollama URL

If verification fails, the error text from the provider is shown.

## Key Scope and Cascade

Keys resolve project → org → account. A project key for `anthropic` overrides the org and account key for that same provider. Each scope can hold keys for multiple providers simultaneously.

## Extra Env

Each key entry supports an **Extra env** field for additional environment variables in `KEY=value` format (one per line). This is useful for passing model selection overrides or feature flags that a specific CLI agent reads.

## Frequently Asked Questions

### Can I set different LLM providers for different projects?
Yes. Keys can be stored at project, org, or account scope. A project-level key for a provider takes precedence over the org key, which takes precedence over the account key.

### Does SuperConsole send my API key to its servers?
No. Keys are encrypted with AES-256-GCM/HKDF and stored in the local SQLite database. They are decrypted locally and injected as environment variables into the session.

### Can I use a custom base URL for any provider?
Yes. Each provider entry supports an optional `base_url` field. This lets you point the Anthropic or OpenAI provider at a proxy or self-hosted endpoint.

## Next

- [Use with OpenRouter](use-with-openrouter) to access models from multiple providers through a single key.
- [Model Pricing](../usage-and-cost/model-pricing) to see how costs are calculated per provider.

## Content / CMS HTML Export

```html
<p>LLM provider keys tell SuperConsole which AI models to use in native chat, SuperBots, and CLI agent sessions. Keys are stored encrypted on your Mac and injected as environment variables when a session starts.</p>

<h2>Supported Providers</h2>
<table>
  <thead>
    <tr>
      <th>Provider</th>
      <th>Key Environment Variable</th>
      <th>Default Base URL</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>anthropic</code></td>
      <td><code>ANTHROPIC_API_KEY</code></td>
      <td><code>https://api.anthropic.com</code></td>
    </tr>
    <tr>
      <td><code>openai</code></td>
      <td><code>OPENAI_API_KEY</code></td>
      <td><code>https://api.openai.com/v1</code></td>
    </tr>
    <tr>
      <td><code>gemini</code></td>
      <td><code>GEMINI_API_KEY</code>, <code>GOOGLE_API_KEY</code></td>
      <td><code>https://generativelanguage.googleapis.com/v1beta</code></td>
    </tr>
    <tr>
      <td><code>openrouter</code></td>
      <td><code>OPENROUTER_API_KEY</code></td>
      <td><code>https://openrouter.ai/api/v1</code></td>
    </tr>
    <tr>
      <td><code>local</code></td>
      <td><code>OPENAI_API_KEY</code> (optional)</td>
      <td><code>http://localhost:11434</code></td>
    </tr>
  </tbody>
</table>

<h2>Add a Key</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open LLM Keys Settings</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Open <strong>Settings &gt; LLM Keys</strong> in the sidebar.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Choose Scope</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Choose a scope: <strong>Project</strong>, <strong>Org</strong>, or <strong>Account</strong>.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Enter Credentials</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Select your provider from the list and paste your API key into the key field. Optionally configure a custom base URL.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 4: Save &amp; Verify</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Save</strong>. SuperConsole calls the provider API to verify credentials before storing them encrypted locally.</p>
    </div>
  </div>
</div>

<h2>Verification Endpoints</h2>
<p>On save, SuperConsole verifies credentials directly:</p>
<ul>
  <li><strong>Anthropic</strong>: <code>GET /v1/models</code> with <code>x-api-key</code> header</li>
  <li><strong>OpenAI</strong>: <code>GET /v1/models</code> with bearer auth</li>
  <li><strong>Gemini</strong>: <code>GET /v1beta/models?key=YOUR_KEY</code></li>
  <li><strong>OpenRouter</strong>: <code>GET /api/v1/auth/key</code> with bearer auth</li>
  <li><strong>Local (Ollama)</strong>: <code>GET /api/tags</code> at the configured Ollama URL</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I set different LLM providers for different projects?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Keys can be stored at project, org, or account scope. A project-level key for a provider takes precedence over the org key, which takes precedence over the account key.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does SuperConsole send my API key to its servers?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. Keys are encrypted with AES-256-GCM/HKDF and stored in the local SQLite database. They are decrypted locally and injected as environment variables into the session.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I use a custom base URL for any provider?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Each provider entry supports an optional base_url field. This lets you point the anthropic or openai provider at a proxy or self-hosted endpoint.</p>
    </div>
  </div>
</div>
```
