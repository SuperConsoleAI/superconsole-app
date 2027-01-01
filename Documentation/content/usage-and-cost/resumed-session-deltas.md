---
title: "Resumed-Session Deltas"
subtitle: "Accurate token accounting without double counting"
seo_title: "Resumed-Session Deltas in SuperConsole | SuperConsole"
slug: resumed-session-deltas
description: "Learn how SuperConsole tracks incremental token usage when resuming CLI sessions, computing deltas to avoid double counting cumulative conversation tokens."
collection: usage-and-cost
type: concept
order: 4
updated: 2026-10-22
status: verified
faq:
  - q: "Why do resumed CLI sessions risk double counting tokens?"
    a: "Tools like Claude Code and Codex report cumulative lifetime tokens for the entire conversation thread upon each resumption."
  - q: "How does SuperConsole prevent duplicate token charges on resumed sessions?"
    a: "SuperConsole subtracts previously recorded session totals from newly reported numbers, recording only the incremental delta."
  - q: "Does delta calculation apply to session dollar costs as well?"
    a: "Yes. Delta math applies across prompt tokens, completion tokens, reasoning tokens, and cumulative estimated dollar costs."
---

When you disconnect from a terminal and resume work later using `claude --resume` or `codex resume`, external coding CLIs report cumulative token totals for the entire conversation. SuperConsole uses incremental delta tracking so that historical tokens are not billed or counted twice.

## The Double-Counting Problem

Without delta awareness, resuming sessions creates massive accounting inflation:

```text
Turn 1: Initial Session
• Agent generates 5,000 prompt tokens + 1,000 completion tokens.
• Recorded usage: 6,000 tokens ($0.03).
               │
               ▼  User closes terminal & resumes 2 hours later
Turn 2: Resumed Session
• Agent reads prior history and adds 2,000 completion tokens.
• CLI tool reports cumulative total: 8,000 tokens ($0.05).
               │
               ├── Naive Accounting: 6,000 + 8,000 = 14,000 tokens (INFLATED)
               └── SuperConsole Delta: 8,000 - 6,000 = 2,000 tokens (ACCURATE)
```

## The Delta Computation Engine

Whenever a terminal session finishes or emits a usage event, SuperConsole's Rust backend retrieves prior records for that specific conversation UUID:

```rust
// Retrieve prior totals recorded for this conversation UUID
let prev_prompt = db.get_previous_prompt_tokens(&conversation_id);
let prev_completion = db.get_previous_completion_tokens(&conversation_id);
let prev_reasoning = db.get_previous_reasoning_tokens(&conversation_id);
let prev_cost = db.get_previous_cost_usd(&conversation_id);

// Compute non-negative incremental deltas
let delta_prompt = (current_prompt - prev_prompt).max(0);
let delta_completion = (current_completion - prev_completion).max(0);
let delta_reasoning = (current_reasoning - prev_reasoning).max(0);
let delta_cost = (current_cost - prev_cost).max(0.0);
```

## Cascading the Incremental Delta

Only the newly generated incremental delta is forwarded to the analytics engine:

1. **Session Record**: The local session record stores the updated cumulative total for audit integrity.
2. **Project Aggregation**: The delta increments the active project's usage tables.
3. **Organization Quotas**: Only the delta is subtracted from weekly team spending budgets.
4. **Time-Series Buckets**: The delta attributes to the exact hour and day when the resumed work occurred, rather than back-dating to the original session creation date.

This pattern ensures that weekly bot budget limits, organization spending caps, and dashboard metrics remain accurate across complex multi-day workflows.

## Frequently Asked Questions

### Why do resumed CLI sessions risk double counting tokens?

Tools like Claude Code and Codex report cumulative lifetime tokens for the entire conversation thread upon each resumption.

### How does SuperConsole prevent duplicate token charges on resumed sessions?

SuperConsole subtracts previously recorded session totals from newly reported numbers, recording only the incremental delta.

### Does delta calculation apply to session dollar costs as well?

Yes. Delta math applies across prompt tokens, completion tokens, reasoning tokens, and cumulative estimated dollar costs.

## Content / CMS HTML Export

```html
<p>When you disconnect from a terminal and resume work later using <code>claude --resume</code> or <code>codex resume</code>, external coding CLIs report cumulative token totals for the entire conversation. SuperConsole uses incremental delta tracking so that historical tokens are not billed or counted twice.</p>

<h2>The Double-Counting Problem</h2>
<p>Without delta awareness, resuming sessions creates massive accounting inflation:</p>

<pre data-filename="double-counting-comparison.txt"><code>Turn 1: Initial Session
• Agent generates 5,000 prompt tokens + 1,000 completion tokens.
• Recorded usage: 6,000 tokens ($0.03).
               │
               ▼  User closes terminal &amp; resumes 2 hours later
Turn 2: Resumed Session
• Agent reads prior history and adds 2,000 completion tokens.
• CLI tool reports cumulative total: 8,000 tokens ($0.05).
               │
               ├── Naive Accounting: 6,000 + 8,000 = 14,000 tokens (INFLATED)
               └── SuperConsole Delta: 8,000 - 6,000 = 2,000 tokens (ACCURATE)</code></pre>

<h2>The Delta Computation Engine</h2>
<p>Whenever a terminal session finishes or emits a usage event, SuperConsole's Rust backend retrieves prior records for that specific conversation UUID:</p>

<pre data-filename="delta_calculator.rs"><code>// Retrieve prior totals recorded for this conversation UUID
let prev_prompt = db.get_previous_prompt_tokens(&amp;conversation_id);
let prev_completion = db.get_previous_completion_tokens(&amp;conversation_id);
let prev_reasoning = db.get_previous_reasoning_tokens(&amp;conversation_id);
let prev_cost = db.get_previous_cost_usd(&amp;conversation_id);

// Compute non-negative incremental deltas
let delta_prompt = (current_prompt - prev_prompt).max(0);
let delta_completion = (current_completion - prev_completion).max(0);
let delta_reasoning = (current_reasoning - prev_reasoning).max(0);
let delta_cost = (current_cost - prev_cost).max(0.0);</code></pre>

<h2>Cascading the Incremental Delta</h2>
<p>Only the newly generated incremental delta is forwarded to the analytics engine:</p>

<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Session Record Audit</div>
    <div data-type="step-content" class="tech-step__content">
      <p>The local session record stores the updated cumulative total for audit integrity.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Project Aggregation</div>
    <div data-type="step-content" class="tech-step__content">
      <p>The delta increments the active project's usage tables.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Organization Quotas</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Only the delta is subtracted from weekly team spending budgets.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 4: Time-Series Buckets</div>
    <div data-type="step-content" class="tech-step__content">
      <p>The delta attributes to the exact hour and day when the resumed work occurred, rather than back-dating to the original session creation date.</p>
    </div>
  </div>
</div>

<p>This pattern ensures that weekly bot budget limits, organization spending caps, and dashboard metrics remain accurate across complex multi-day workflows.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Why do resumed CLI sessions risk double counting tokens?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Tools like Claude Code and Codex report cumulative lifetime tokens for the entire conversation thread upon each resumption.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">How does SuperConsole prevent duplicate token charges on resumed sessions?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>SuperConsole subtracts previously recorded session totals from newly reported numbers, recording only the incremental delta.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does delta calculation apply to session dollar costs as well?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Delta math applies across prompt tokens, completion tokens, reasoning tokens, and cumulative estimated dollar costs.</p>
    </div>
  </div>
</div>
```
