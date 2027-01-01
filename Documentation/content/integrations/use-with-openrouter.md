---
title: "Use with OpenRouter"
subtitle: "Access hundreds of models through one key"
seo_title: "Use SuperConsole with OpenRouter API Gateway | SuperConsole"
slug: use-with-openrouter
description: "Set an OpenRouter API key in SuperConsole to access models from Anthropic, OpenAI, Google, and others through a single key at https://openrouter.ai/api/v1."
collection: integrations
type: how-to
order: 3
updated: 2026-10-23
status: verified
faq:
  - q: "Does OpenRouter pricing show in the usage dashboard?"
    a: "Yes. SuperConsole prefers live per-token pricing from OpenRouter's model catalog for any OpenRouter-routed model. The pricing cache is synced from https://openrouter.ai/api/v1/models."
  - q: "Can I use OpenRouter alongside a direct Anthropic key?"
    a: "Yes. Set both at different scopes or for different projects. The provider that is active for a given session depends on which one is configured at project, org, or account scope."
  - q: "Does OpenRouter support tool use?"
    a: "Yes. Tool calls work with OpenRouter the same way as with direct Anthropic and OpenAI keys. SuperConsole's chat layer treats openrouter as a supported provider for tool execution."
---

OpenRouter is an API gateway that routes requests to models from Anthropic, OpenAI, Google, Meta, and others using a single API key. Setting an OpenRouter key in SuperConsole gives any session access to the full OpenRouter model catalog.

## Add Your OpenRouter Key

1. Open **Settings > LLM Keys** in the sidebar.
2. Choose a scope (project, org, or account).
3. Select **openrouter** from the provider list.
4. Paste your key from [openrouter.ai](https://openrouter.ai) into the key field.
5. Click **Save**. SuperConsole verifies the key at `https://openrouter.ai/api/v1/auth/key`.

## What Gets Injected

| Variable | Value |
| --- | --- |
| `OPENROUTER_API_KEY` | Your OpenRouter API key |
| `OPENROUTER_BASE_URL` | Set only when you configure a custom base URL |

CLI agents that are compatible with OpenAI-style APIs pick up `OPENROUTER_API_KEY` and use `https://openrouter.ai/api/v1` as the base endpoint automatically.

## Model IDs

OpenRouter model IDs use the vendor prefix format (such as `anthropic/claude-sonnet-4-5` or `openai/gpt-4o`). SuperConsole's chat layer strips the prefix when calling the native Anthropic or OpenAI API directly but keeps it when routing through OpenRouter. The model picker in native chat shows available OpenRouter models when an OpenRouter key is active.

## Pricing Sync

SuperConsole syncs live pricing from `https://openrouter.ai/api/v1/models` in the background. For OpenRouter-routed models, the usage dashboard prefers these live rates over the static price table.

## Frequently Asked Questions

### Does OpenRouter pricing show in the usage dashboard?
Yes. SuperConsole prefers live per-token pricing from OpenRouter's model catalog for any OpenRouter-routed model. The pricing cache is synced from `https://openrouter.ai/api/v1/models`.

### Can I use OpenRouter alongside a direct Anthropic key?
Yes. Set both at different scopes or for different projects. The provider that is active for a given session depends on which one is configured at project, org, or account scope.

### Does OpenRouter support tool use?
Yes. Tool calls work with OpenRouter the same way as with direct Anthropic and OpenAI keys. SuperConsole's chat layer treats OpenRouter as a supported provider for tool execution.

## Next

- [LLM Providers and API Keys](llm-providers-and-api-keys) for the full provider setup reference.
- [Model Pricing](../usage-and-cost/model-pricing) to understand how per-token costs are calculated.

## Content / CMS HTML Export

```html
<p>OpenRouter is an API gateway that routes requests to models from Anthropic, OpenAI, Google, Meta, and others using a single API key. Setting an OpenRouter key in SuperConsole gives any session access to the full OpenRouter model catalog.</p>

<h2>Add Your OpenRouter Key</h2>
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
      <p>Choose your scope: Project, Org, or Account.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Enter OpenRouter Key</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Select <strong>openrouter</strong> and paste your key from <a href="https://openrouter.ai" target="_blank" rel="noopener noreferrer">openrouter.ai</a>.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 4: Save &amp; Verify</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Save</strong>. SuperConsole validates credentials against <code>https://openrouter.ai/api/v1/auth/key</code>.</p>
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
      <td><code>OPENROUTER_API_KEY</code></td>
      <td>Your OpenRouter API key</td>
    </tr>
    <tr>
      <td><code>OPENROUTER_BASE_URL</code></td>
      <td>Set only when configuring a custom gateway proxy</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Does OpenRouter pricing show in the usage dashboard?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. SuperConsole prefers live per-token pricing from OpenRouter's model catalog for any OpenRouter-routed model. The pricing cache is synced from https://openrouter.ai/api/v1/models.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I use OpenRouter alongside a direct Anthropic key?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Set both at different scopes or for different projects. The provider that is active for a given session depends on which one is configured at project, org, or account scope.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does OpenRouter support tool use?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Tool calls work with OpenRouter the same way as with direct Anthropic and OpenAI keys. SuperConsole's chat layer treats openrouter as a supported provider for tool execution.</p>
    </div>
  </div>
</div>
```
