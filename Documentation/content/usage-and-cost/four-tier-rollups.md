---
title: "4-Tier Rollups (Project, Org, User, Account)"
subtitle: "Hierarchical cost aggregation and team attribution"
seo_title: "Four-Tier Usage Rollups in SuperConsole | SuperConsole"
slug: four-tier-rollups
description: "Understand how SuperConsole rolls up token consumption across Project, Organization, User, and Account tiers for granular engineering cost attribution."
collection: usage-and-cost
type: concept
order: 2
updated: 2026-10-22
status: verified
faq:
  - q: "What are the four primary usage rollup tiers in SuperConsole?"
    a: "The four tiers are Project (repository level), Organization (team level), User (individual engineer level), and Account (global developer identity)."
  - q: "Does SuperConsole use the same data structure across all rollup tiers?"
    a: "Yes. SuperConsole uses a single canonical aggregate shape (UsageRow) at all tiers, ensuring consistent analytics and reporting everywhere."
  - q: "How do session token deltas propagate through the hierarchy?"
    a: "When a session records token usage, the delta increments the active project total, then cascades upward to the organization, user, and account."
---

SuperConsole implements a hierarchical four-tier rollup model for token accounting. This architecture enables engineering organizations to track macro-level budgets while maintaining granular visibility down to specific repositories and individual team members.

## The 4-Tier Hierarchy

Whenever an agent runs a command, answers a chat question, or executes a background routine, token consumption cascades through four analytical scopes:

```text
┌────────────────────────────────────────────────────────┐
│ ACCOUNT TIER (Global Personal Identity)                │
│ • Aggregates all developer activity across all orgs    │
└────────────────────────────────────────────────────────┘
                           ▲
                           │ Cascades upward
                           │
┌────────────────────────────────────────────────────────┐
│ ORGANIZATION TIER (Company / Team Boundary)            │
│ • Aggregates all projects and team members in the org  │
│ • Governs organization monthly billing quotas          │
└────────────────────────────────────────────────────────┘
                           ▲
                           │ Cascades upward
                           │
┌────────────────────────────────────────────────────────┐
│ USER / MEMBER TIER (Individual Contributor)            │
│ • Tracks token expenditure per developer               │
└────────────────────────────────────────────────────────┘
                           ▲
                           │ Cascades upward
                           │
┌────────────────────────────────────────────────────────┐
│ PROJECT TIER (Specific Workspace Repository)           │
│ • Scoped to a single repository or worktree            │
│ • Granular breakdown by SuperBot, CLI, and model       │
└────────────────────────────────────────────────────────┘
```

## The Canonical Aggregate Shape (`UsageRow`)

SuperConsole reuses a single, highly optimized data contract across all tiers:

- **Lifetime Counters**: Cumulative prompt, cached, completion, and reasoning tokens.
- **Rolling Windows**: Standardized time buckets for the last 24 hours (hourly), 7 days (daily), 30 days (daily), and 12 months.
- **Categorical Maps**: Breakdowns by model, provider, CLI runner, team member, and project.
- **Calendar Heatmaps**: 365-day activity records.

Because the underlying data structure is identical, the UI can switch between viewing an entire organization's spend, a specific project's cost, or an individual engineer's consumption without switching dashboards.

## How Delta Propagation Works

When a session concludes or streams usage updates:

1. The raw token count is recorded against the local session row in SQLite.
2. The calculated delta updates the **Project** aggregate row.
3. The delta propagates to the **Organization** aggregate, updating shared team totals.
4. The delta updates the **User** aggregate, attributing spend to the active contributor.
5. Finally, the developer's global **Account** row receives the update.

This ensures that team leads can answer both high-level questions (*"How much did our organization spend on frontier models this month?"*) and micro-level questions (*"Which bot consumed the most reasoning tokens in the backend repository?"*).

## Frequently Asked Questions

### What are the four primary usage rollup tiers in SuperConsole?

The four tiers are Project (repository level), Organization (team level), User (individual engineer level), and Account (global developer identity).

### Does SuperConsole use the same data structure across all rollup tiers?

Yes. SuperConsole uses a single canonical aggregate shape (`UsageRow`) at all tiers, ensuring consistent analytics and reporting everywhere.

### How do session token deltas propagate through the hierarchy?

When a session records token usage, the delta increments the active project total, then cascades upward to the organization, user, and account.

## Content / CMS HTML Export

```html
<p>SuperConsole implements a hierarchical four-tier rollup model for token accounting. This architecture enables engineering organizations to track macro-level budgets while maintaining granular visibility down to specific repositories and individual team members.</p>

<h2>The 4-Tier Hierarchy</h2>
<p>Whenever an agent runs a command, answers a chat question, or executes a background routine, token consumption cascades through four analytical scopes:</p>

<pre data-filename="rollup-hierarchy-ascii.txt"><code>┌────────────────────────────────────────────────────────┐
│ ACCOUNT TIER (Global Personal Identity)                │
│ • Aggregates all developer activity across all orgs    │
└────────────────────────────────────────────────────────┘
                           ▲
                           │ Cascades upward
                           │
┌────────────────────────────────────────────────────────┐
│ ORGANIZATION TIER (Company / Team Boundary)            │
│ • Aggregates all projects and team members in the org  │
│ • Governs organization monthly billing quotas          │
└────────────────────────────────────────────────────────┘
                           ▲
                           │ Cascades upward
                           │
┌────────────────────────────────────────────────────────┐
│ USER / MEMBER TIER (Individual Contributor)            │
│ • Tracks token expenditure per developer               │
└────────────────────────────────────────────────────────┘
                           ▲
                           │ Cascades upward
                           │
┌────────────────────────────────────────────────────────┐
│ PROJECT TIER (Specific Workspace Repository)           │
│ • Scoped to a single repository or worktree            │
│ • Granular breakdown by SuperBot, CLI, and model       │
└────────────────────────────────────────────────────────┘</code></pre>

<h2>The Canonical Aggregate Shape (<code>UsageRow</code>)</h2>
<p>SuperConsole reuses a single, highly optimized data contract across all tiers:</p>
<ul>
  <li><strong>Lifetime Counters</strong>: Cumulative prompt, cached, completion, and reasoning tokens.</li>
  <li><strong>Rolling Windows</strong>: Standardized time buckets for the last 24 hours (hourly), 7 days (daily), 30 days (daily), and 12 months.</li>
  <li><strong>Categorical Maps</strong>: Breakdowns by model, provider, CLI runner, team member, and project.</li>
  <li><strong>Calendar Heatmaps</strong>: 365-day activity records.</li>
</ul>
<p>Because the underlying data structure is identical, the UI can switch between viewing an entire organization's spend, a specific project's cost, or an individual engineer's consumption without switching dashboards.</p>

<h2>How Delta Propagation Works</h2>
<p>When a session concludes or streams usage updates:</p>

<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Session Recording</div>
    <div data-type="step-content" class="tech-step__content">
      <p>The raw token count is recorded against the local session row in SQLite.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Project Aggregation</div>
    <div data-type="step-content" class="tech-step__content">
      <p>The calculated delta updates the <strong>Project</strong> aggregate row.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Organization Rollup</div>
    <div data-type="step-content" class="tech-step__content">
      <p>The delta propagates to the <strong>Organization</strong> aggregate, updating shared team totals.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 4: User Attribution</div>
    <div data-type="step-content" class="tech-step__content">
      <p>The delta updates the <strong>User</strong> aggregate, attributing spend to the active contributor.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 5: Account Finalization</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Finally, the developer's global <strong>Account</strong> row receives the update.</p>
    </div>
  </div>
</div>

<p>This ensures that team leads can answer both high-level questions (<em>"How much did our organization spend on frontier models this month?"</em>) and micro-level questions (<em>"Which bot consumed the most reasoning tokens in the backend repository?"</em>).</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">What are the four primary usage rollup tiers in SuperConsole?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The four tiers are Project (repository level), Organization (team level), User (individual engineer level), and Account (global developer identity).</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does SuperConsole use the same data structure across all rollup tiers?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. SuperConsole uses a single canonical aggregate shape (UsageRow) at all tiers, ensuring consistent analytics and reporting everywhere.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">How do session token deltas propagate through the hierarchy?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>When a session records token usage, the delta increments the active project total, then cascades upward to the organization, user, and account.</p>
    </div>
  </div>
</div>
```
