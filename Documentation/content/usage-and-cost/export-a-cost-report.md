---
title: "Export a Cost Report"
subtitle: "Generate and download AI expenditure summaries"
seo_title: "Export a Cost Report in SuperConsole | SuperConsole"
slug: export-a-cost-report
description: "Learn how to generate and export AI usage and cost reports in SuperConsole as markdown summaries or query raw token records via LocalDB Studio for CSV export."
collection: usage-and-cost
type: how-to
order: 6
updated: 2026-10-22
status: needs-confirmation
faq:
  - q: "What file format does the Usage Dashboard export?"
    a: "The Usage Dashboard exports a structured Markdown report (.md) detailing total tokens, costs, cache hit rates, and model breakdowns."
  - q: "Can I export raw token usage data to CSV?"
    a: "Yes. You can use LocalDB Studio to query the usage and session tables directly and export the result set to CSV or JSON."
  - q: "Can I filter the exported report to a specific project or time period?"
    a: "Yes. The exported report reflects your currently selected scope tier (Project, Organization, Account) and time period filter."
---

SuperConsole allows engineering leads and developers to export comprehensive AI expenditure reports for financial auditing, team billing attribution, and ROI analysis.

> [!NOTE]
> The Usage view currently exports formatted Markdown summary reports (`.md`) containing token tallies, cache rates, and model breakdowns. Direct CSV and PDF export options from the dashboard toolbar are in roadmap development. Raw data can be exported to CSV anytime via LocalDB Studio.

## Generating a Markdown Cost Report

To export an AI usage report from the dashboard:

1. Open **Usage & Cost** (`/usage`) from the sidebar rail.
2. Select your desired scope tier in the top navigation bar:
   - **Project**: Limits the report to a specific repository.
   - **Organization**: Aggregates usage across all team projects.
   - **Account**: Encompasses your global developer spend.
3. Select the time period filter (**This Month**, **Year**, or **All Time**).
4. Click the **Export Report** button in the upper toolbar.

SuperConsole compiles the active analytics data and downloads a file named:

```text
usage-<scope-label>-<period-label>.md
```

## Structure of the Exported Report

The downloaded Markdown report provides an executive breakdown:

```markdown
# AI Usage Report - Acme Backend API
Level: project
Period: This month
Generated: 2026-10-22

## Summary
Total tokens: 14,820,400
Estimated cost: $34.82
Sessions: 142
Cache hit rate: 68%

## By Model
| Model | Provider | Sessions | Tokens | Cost |
|---|---|---|---|---|
| claude-3-7-sonnet | anthropic | 86 | 9,450,000 | $26.15 |
| o3-mini | openai | 42 | 4,120,000 | $6.40 |
| gemini-2.5-flash | google | 14 | 1,250,400 | $2.27 |

Note: Costs are estimates based on published pricing. Actual charges may vary.
```

## Exporting Raw Usage to CSV via LocalDB Studio

If your finance team requires tabular spreadsheets:

1. Navigate to **Settings → LocalDB Studio**.
2. Run a query against the session usage records:

   ```sql
   SELECT id, project_id, model, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, created_at
   FROM chat_sessions
   WHERE created_at >= '2026-10-01'
   ORDER BY created_at DESC;
   ```

3. Click **Export CSV** to download the raw dataset into your spreadsheet application.

## Frequently Asked Questions

### What file format does the Usage Dashboard export?

The Usage Dashboard exports a structured Markdown report (`.md`) detailing total tokens, costs, cache hit rates, and model breakdowns.

### Can I export raw token usage data to CSV?

Yes. You can use LocalDB Studio to query the usage and session tables directly and export the result set to CSV or JSON.

### Can I filter the exported report to a specific project or time period?

Yes. The exported report reflects your currently selected scope tier (Project, Organization, Account) and time period filter.

## Content / CMS HTML Export

```html
<p>SuperConsole allows engineering leads and developers to export comprehensive AI expenditure reports for financial auditing, team billing attribution, and ROI analysis.</p>

<div data-type="info-card" class="tech-callout tech-callout--info" role="note">
  <div class="tech-callout__content">
    <p><strong>Note:</strong> The Usage view currently exports formatted Markdown summary reports (<code>.md</code>) containing token tallies, cache rates, and model breakdowns. Direct CSV and PDF export options from the dashboard toolbar are in roadmap development. Raw data can be exported to CSV anytime via LocalDB Studio.</p>
  </div>
</div>

<h2>Generating a Markdown Cost Report</h2>
<p>To export an AI usage report from the dashboard:</p>

<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Usage View</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Open <strong>Usage &amp; Cost</strong> (<code>/usage</code>) from the sidebar rail.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Select Scope Tier</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Select your desired scope tier in the top navigation bar: <strong>Project</strong> (repository level), <strong>Organization</strong> (team level), or <strong>Account</strong> (personal spend).</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Choose Time Horizon</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Select the time period filter (<strong>This Month</strong>, <strong>Year</strong>, or <strong>All Time</strong>).</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 4: Download Report</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click the <strong>Export Report</strong> button in the upper toolbar to download <code>usage-&lt;scope-label&gt;-&lt;period-label&gt;.md</code>.</p>
    </div>
  </div>
</div>

<h2>Structure of the Exported Report</h2>
<p>The downloaded Markdown report provides an executive breakdown:</p>

<pre data-filename="exported-report-sample.md"><code># AI Usage Report - Acme Backend API
Level: project
Period: This month
Generated: 2026-10-22

## Summary
Total tokens: 14,820,400
Estimated cost: $34.82
Sessions: 142
Cache hit rate: 68%

## By Model
| Model | Provider | Sessions | Tokens | Cost |
|---|---|---|---|---|
| claude-3-7-sonnet | anthropic | 86 | 9,450,000 | $26.15 |
| o3-mini | openai | 42 | 4,120,000 | $6.40 |
| gemini-2.5-flash | google | 14 | 1,250,400 | $2.27 |

Note: Costs are estimates based on published pricing. Actual charges may vary.</code></pre>

<h2>Exporting Raw Usage to CSV via LocalDB Studio</h2>
<p>If your finance team requires tabular spreadsheets:</p>

<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open LocalDB Studio</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Navigate to <strong>Settings → LocalDB Studio</strong>.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Query Usage Records</div>
    <div data-type="step-content" class="tech-step__content">
      <pre data-filename="query-usage.sql"><code>SELECT id, project_id, model, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, created_at
FROM chat_sessions
WHERE created_at &gt;= '2026-10-01'
ORDER BY created_at DESC;</code></pre>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Export CSV</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Export CSV</strong> to download the raw dataset into your spreadsheet application.</p>
    </div>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">What file format does the Usage Dashboard export?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The Usage Dashboard exports a structured Markdown report (.md) detailing total tokens, costs, cache hit rates, and model breakdowns.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I export raw token usage data to CSV?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. You can use LocalDB Studio to query the usage and session tables directly and export the result set to CSV or JSON.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I filter the exported report to a specific project or time period?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. The exported report reflects your currently selected scope tier (Project, Organization, Account) and time period filter.</p>
    </div>
  </div>
</div>
```
