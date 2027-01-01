---
title: "Model Pricing"
subtitle: "Configurable rate cards and provider pricing matrices"
seo_title: "Model Pricing and Rate Cards Guide | SuperConsole"
slug: model-pricing
description: "Explore how SuperConsole maintains model pricing matrices: rate cards per 1M tokens, prompt caching rates, reasoning costs, and custom pricing overrides."
collection: usage-and-cost
type: reference
order: 5
updated: 2026-10-22
status: verified
faq:
  - q: "How are model rates defined in SuperConsole?"
    a: "Rates are defined in dollars per 1 million tokens ($/1M) across prompt, cached prompt, completion, and reasoning token categories."
  - q: "Can I set custom pricing for internal or self-hosted models?"
    a: "Yes. For local models on Ollama or corporate proxies, you can set rates to $0.00 or configure custom negotiated rate cards."
  - q: "How frequently are built-in model rate cards updated?"
    a: "SuperConsole replicates updated model rate cards automatically via Mode C central catalogs whenever providers publish price adjustments."
---

SuperConsole calculates session expenditures using structured rate matrices stored in your local database. Each model specification defines separate prices per 1 million tokens ($/1M) across all supported token types.

## Standard Rate Card Structure

Model pricing rows define four distinct pricing dimensions:

| Dimension | Field Name | Description | Typical Industry Ratio |
| :--- | :--- | :--- | :--- |
| **Input / Prompt** | `rate_prompt_per_1m` | Standard input tokens sent to the model. | Base standard price (e.g. $3.00/1M) |
| **Cached Input** | `rate_cached_per_1m` | Tokens served from provider prompt caches. | 75% to 90% discount on input |
| **Output / Completion** | `rate_completion_per_1m` | Generated response and tool invocation tokens. | 3x to 5x higher than input |
| **Reasoning Tokens** | `rate_reasoning_per_1m` | Extended thinking chain-of-thought tokens. | Matches completion rate |

## Built-In Frontier Model Rates

SuperConsole ships with default pricing tables for popular models:

| Provider | Model Identifier | Input ($/1M) | Cached ($/1M) | Output ($/1M) | Reasoning ($/1M) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Anthropic** | `claude-3-7-sonnet` | $3.00 | $0.30 | $15.00 | $15.00 |
| **Anthropic** | `claude-3-5-haiku` | $0.80 | $0.08 | $4.00 | $4.00 |
| **OpenAI** | `o3-mini` | $1.10 | $0.55 | $4.40 | $4.40 |
| **OpenAI** | `gpt-4o` | $2.50 | $1.25 | $10.00 | $10.00 |
| **OpenAI** | `gpt-4o-mini` | $0.15 | $0.075 | $0.60 | $0.60 |
| **Google** | `gemini-2.5-flash` | $0.075 | $0.018 | $0.30 | $0.30 |
| **Google** | `gemini-2.5-pro` | $1.25 | $0.31 | $5.00 | $5.00 |
| **DeepSeek** | `deepseek-chat` | $0.14 | $0.014 | $0.28 | $0.28 |
| **Local (Ollama)** | `ollama/*` | $0.00 | $0.00 | $0.00 | $0.00 |

## Custom Pricing and Self-Hosted Models

If your engineering organization has negotiated enterprise volume discounts or uses self-hosted inference servers:

1. Open **Settings → Keys & Connectors → Models**.
2. Select the target model or add a custom model slug.
3. Update the pricing fields (`rate_prompt_per_1m`, `rate_completion_per_1m`, etc.).
4. Click **Save**.

SuperConsole applies your customized rate card to all subsequent session calculations and dashboard rollups.

## Frequently Asked Questions

### How are model rates defined in SuperConsole?

Rates are defined in dollars per 1 million tokens ($/1M) across prompt, cached prompt, completion, and reasoning token categories.

### Can I set custom pricing for internal or self-hosted models?

Yes. For local models on Ollama or corporate proxies, you can set rates to $0.00 or configure custom negotiated rate cards.

### How frequently are built-in model rate cards updated?

SuperConsole replicates updated model rate cards automatically via Mode C central catalogs whenever providers publish price adjustments.

## Content / CMS HTML Export

```html
<p>SuperConsole calculates session expenditures using structured rate matrices stored in your local database. Each model specification defines separate prices per 1 million tokens ($/1M) across all supported token types.</p>

<h2>Standard Rate Card Structure</h2>
<p>Model pricing rows define four distinct pricing dimensions:</p>

<table>
  <thead>
    <tr>
      <th>Dimension</th>
      <th>Field Name</th>
      <th>Description</th>
      <th>Typical Industry Ratio</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Input / Prompt</strong></td>
      <td><code>rate_prompt_per_1m</code></td>
      <td>Standard input tokens sent to the model.</td>
      <td>Base standard price (e.g. $3.00/1M)</td>
    </tr>
    <tr>
      <td><strong>Cached Input</strong></td>
      <td><code>rate_cached_per_1m</code></td>
      <td>Tokens served from provider prompt caches.</td>
      <td>75% to 90% discount on input</td>
    </tr>
    <tr>
      <td><strong>Output / Completion</strong></td>
      <td><code>rate_completion_per_1m</code></td>
      <td>Generated response and tool invocation tokens.</td>
      <td>3x to 5x higher than input</td>
    </tr>
    <tr>
      <td><strong>Reasoning Tokens</strong></td>
      <td><code>rate_reasoning_per_1m</code></td>
      <td>Extended thinking chain-of-thought tokens.</td>
      <td>Matches completion rate</td>
    </tr>
  </tbody>
</table>

<h2>Built-In Frontier Model Rates</h2>
<p>SuperConsole ships with default pricing tables for popular models:</p>

<table>
  <thead>
    <tr>
      <th>Provider</th>
      <th>Model Identifier</th>
      <th>Input ($/1M)</th>
      <th>Cached ($/1M)</th>
      <th>Output ($/1M)</th>
      <th>Reasoning ($/1M)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Anthropic</strong></td>
      <td><code>claude-3-7-sonnet</code></td>
      <td>$3.00</td>
      <td>$0.30</td>
      <td>$15.00</td>
      <td>$15.00</td>
    </tr>
    <tr>
      <td><strong>Anthropic</strong></td>
      <td><code>claude-3-5-haiku</code></td>
      <td>$0.80</td>
      <td>$0.08</td>
      <td>$4.00</td>
      <td>$4.00</td>
    </tr>
    <tr>
      <td><strong>OpenAI</strong></td>
      <td><code>o3-mini</code></td>
      <td>$1.10</td>
      <td>$0.55</td>
      <td>$4.40</td>
      <td>$4.40</td>
    </tr>
    <tr>
      <td><strong>OpenAI</strong></td>
      <td><code>gpt-4o</code></td>
      <td>$2.50</td>
      <td>$1.25</td>
      <td>$10.00</td>
      <td>$10.00</td>
    </tr>
    <tr>
      <td><strong>OpenAI</strong></td>
      <td><code>gpt-4o-mini</code></td>
      <td>$0.15</td>
      <td>$0.075</td>
      <td>$0.60</td>
      <td>$0.60</td>
    </tr>
    <tr>
      <td><strong>Google</strong></td>
      <td><code>gemini-2.5-flash</code></td>
      <td>$0.075</td>
      <td>$0.018</td>
      <td>$0.30</td>
      <td>$0.30</td>
    </tr>
    <tr>
      <td><strong>Google</strong></td>
      <td><code>gemini-2.5-pro</code></td>
      <td>$1.25</td>
      <td>$0.31</td>
      <td>$5.00</td>
      <td>$5.00</td>
    </tr>
    <tr>
      <td><strong>DeepSeek</strong></td>
      <td><code>deepseek-chat</code></td>
      <td>$0.14</td>
      <td>$0.014</td>
      <td>$0.28</td>
      <td>$0.28</td>
    </tr>
    <tr>
      <td><strong>Local (Ollama)</strong></td>
      <td><code>ollama/*</code></td>
      <td>$0.00</td>
      <td>$0.00</td>
      <td>$0.00</td>
      <td>$0.00</td>
    </tr>
  </tbody>
</table>

<h2>Custom Pricing and Self-Hosted Models</h2>
<p>If your engineering organization has negotiated enterprise volume discounts or uses self-hosted inference servers:</p>

<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Model Settings</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Navigate to <strong>Settings → Keys &amp; Connectors → Models</strong>.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Select Target Model</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Select the target model identifier or create a custom model slug.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Configure Rate Overrides</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Update the pricing fields (<code>rate_prompt_per_1m</code>, <code>rate_completion_per_1m</code>, etc.).</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 4: Save Changes</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Save</strong> to activate the rate card across all future session calculations.</p>
    </div>
  </div>
</div>

<p>SuperConsole applies your customized rate card to all subsequent session calculations and dashboard rollups.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">How are model rates defined in SuperConsole?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Rates are defined in dollars per 1 million tokens ($/1M) across prompt, cached prompt, completion, and reasoning token categories.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I set custom pricing for internal or self-hosted models?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. For local models on Ollama or corporate proxies, you can set rates to $0.00 or configure custom negotiated rate cards.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">How frequently are built-in model rate cards updated?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>SuperConsole replicates updated model rate cards automatically via Mode C central catalogs whenever providers publish price adjustments.</p>
    </div>
  </div>
</div>
```
