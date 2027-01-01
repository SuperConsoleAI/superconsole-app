---
title: "Usage Dashboard"
subtitle: "Real-time token analytics and expenditure tracking"
seo_title: "Usage Dashboard in SuperConsole Guide | SuperConsole"
slug: usage-dashboard
description: "Monitor token expenditures across coding agents in SuperConsole: track 24-hour, 7-day, 30-day buckets, 365-day heatmaps, and model provider breakdowns."
collection: usage-and-cost
type: concept
order: 1
updated: 2026-10-22
status: verified
faq:
  - q: "Where can I view the Usage Dashboard in SuperConsole?"
    a: "You can navigate to the Usage Dashboard by clicking the Activity icon in the primary sidebar navigation rail or navigating to /usage."
  - q: "What time horizons are displayed on the usage graphs?"
    a: "The dashboard provides rolling 24-hour, 7-day, 30-day, and 12-month aggregated time buckets alongside a 365-day activity heatmap."
  - q: "Are token costs estimated or exact billing numbers?"
    a: "Costs are calculated using published provider rate cards stored in your local database, serving as accurate estimates for billing attribution."
---

The SuperConsole Usage Dashboard provides visibility into token consumption, prompt cache efficiency, and financial expenditure across your projects, bots, and CLI agents.

## Accessing the Dashboard

To open the dashboard:

1. Click the **Usage** icon in the sidebar rail.
2. The dashboard displays aggregate token metrics, rolling time-series charts, and attribution breakdowns.

```text
┌────────────────────────────────────────────────────────┐
│ TOTAL TOKENS       TOTAL ESTIMATED COST   CACHE HIT RATE│
│ 14,820,400         $34.82                 68%          │
├────────────────────────────────────────────────────────┤
│ TIME HORIZON: [ 24h ] [ 7d ] [ 30d ] [ 12m ]           │
│ ┌────────────────────────────────────────────────────┐ │
│ │  ▂▃▅▆▇██▇▆▅▃▂   Daily Token & Cost Trend Chart     │ │
│ └────────────────────────────────────────────────────┘ │
├────────────────────────────────────────────────────────┤
│ 365-DAY ACTIVITY HEATMAP                               │
│ [Less] ■ ■ ■ ■ ■ [More]                                │
└────────────────────────────────────────────────────────┘
```

## Key Dashboard Metrics

The dashboard summarizes critical operational indicators:

- **Lifetime & Period Tokens**: Total input, output, cached, and reasoning tokens consumed.
- **Estimated Expenditure**: Dollar cost computed against official provider pricing matrices.
- **Session Count**: Total number of interactive chats, terminal runs, and background routines executed.
- **Prompt Cache Hit Rate**: Percentage of prompt tokens served from provider caches, reducing API latency and cost.
- **365-Day Activity Heatmap**: A GitHub-style daily calendar displaying intensity of token consumption throughout the year.

## Multi-Dimensional Breakdowns

Below the primary graphs, SuperConsole partitions usage across multiple dimensions:

- **By Model**: Compare spending between frontier reasoning models (such as `claude-3-7-sonnet`, `o3-mini`, or `gemini-3.8-flash`).
- **By Provider**: Inspect aggregate costs across Anthropic, OpenAI, Google Gemini, and OpenRouter.
- **By CLI Runner**: Distinguish between Claude Code, Factory Droid, Codex, and Antigravity executions.
- **By Project & Organization**: Attribute costs accurately across company repositories and client engagements.

## Frequently Asked Questions

### Where can I view the Usage Dashboard in SuperConsole?
You can navigate to the Usage Dashboard by clicking the Activity icon in the primary sidebar navigation rail or navigating to `/usage`.

### What time horizons are displayed on the usage graphs?
The dashboard provides rolling 24-hour, 7-day, 30-day, and 12-month aggregated time buckets alongside a 365-day activity heatmap.

### Are token costs estimated or exact billing numbers?
Costs are calculated using published provider rate cards stored in your local database, serving as accurate estimates for billing attribution.

## Content / CMS HTML Export

```html
<p>The SuperConsole Usage Dashboard provides visibility into token consumption, prompt cache efficiency, and financial expenditure across your projects, bots, and CLI agents.</p>

<h2>Accessing the Dashboard</h2>
<p>To open the dashboard:</p>

<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Usage View</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click the <strong>Usage</strong> icon in the primary sidebar navigation rail or navigate to <code>/usage</code>.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Inspect Analytics and Attribution</div>
    <div data-type="step-content" class="tech-step__content">
      <p>The dashboard displays aggregate token metrics, rolling time-series charts, and multi-dimensional cost attribution breakdowns.</p>
    </div>
  </div>
</div>

<pre data-filename="usage-dashboard-preview.txt"><code>┌────────────────────────────────────────────────────────┐
│ TOTAL TOKENS       TOTAL ESTIMATED COST   CACHE HIT RATE│
│ 14,820,400         $34.82                 68%          │
├────────────────────────────────────────────────────────┤
│ TIME HORIZON: [ 24h ] [ 7d ] [ 30d ] [ 12m ]           │
│ ┌────────────────────────────────────────────────────┐ │
│ │  ▂▃▅▆▇██▇▆▅▃▂   Daily Token &amp; Cost Trend Chart     │ │
│ └────────────────────────────────────────────────────┘ │
├────────────────────────────────────────────────────────┤
│ 365-DAY ACTIVITY HEATMAP                               │
│ [Less] ■ ■ ■ ■ ■ [More]                                │
└────────────────────────────────────────────────────────┘</code></pre>

<h2>Key Dashboard Metrics</h2>
<p>The dashboard summarizes critical operational indicators:</p>
<ul>
  <li><strong>Lifetime &amp; Period Tokens</strong>: Total input, output, cached, and reasoning tokens consumed.</li>
  <li><strong>Estimated Expenditure</strong>: Dollar cost computed against official provider pricing matrices.</li>
  <li><strong>Session Count</strong>: Total number of interactive chats, terminal runs, and background routines executed.</li>
  <li><strong>Prompt Cache Hit Rate</strong>: Percentage of prompt tokens served from provider caches, reducing API latency and cost.</li>
  <li><strong>365-Day Activity Heatmap</strong>: A GitHub-style daily calendar displaying intensity of token consumption throughout the year.</li>
</ul>

<h2>Multi-Dimensional Breakdowns</h2>
<p>Below the primary graphs, SuperConsole partitions usage across multiple dimensions:</p>
<ul>
  <li><strong>By Model</strong>: Compare spending between frontier reasoning models (such as <code>claude-3-7-sonnet</code>, <code>o3-mini</code>, or <code>gemini-3.8-flash</code>).</li>
  <li><strong>By Provider</strong>: Inspect aggregate costs across Anthropic, OpenAI, Google Gemini, and OpenRouter.</li>
  <li><strong>By CLI Runner</strong>: Distinguish between Claude Code, Factory Droid, Codex, and Antigravity executions.</li>
  <li><strong>By Project &amp; Organization</strong>: Attribute costs accurately across company repositories and client engagements.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Where can I view the Usage Dashboard in SuperConsole?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>You can navigate to the Usage Dashboard by clicking the Activity icon in the primary sidebar navigation rail or navigating to <code>/usage</code>.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">What time horizons are displayed on the usage graphs?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The dashboard provides rolling 24-hour, 7-day, 30-day, and 12-month aggregated time buckets alongside a 365-day activity heatmap.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Are token costs estimated or exact billing numbers?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Costs are calculated using published provider rate cards stored in your local database, serving as accurate estimates for billing attribution.</p>
    </div>
  </div>
</div>
```

