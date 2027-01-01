---
title: "Schedule a Nightly Audit"
subtitle: "Run headless cron jobs while you sleep"
seo_title: "Schedule a Nightly Code Audit Job | SuperConsole"
slug: schedule-nightly-audit
description: "Schedule an automated headless code audit job in SuperConsole using cron expressions. Results land directly in your inbox and can deliver to Telegram."
collection: recipes
type: how-to
order: 2
updated: 2026-10-22
status: verified
faq:
  - q: "Does my Mac need to be awake for the scheduled job to run?"
    a: "Yes. SuperConsole's scheduler runs as a background loop inside the desktop app, so your computer must be powered on with the app open."
  - q: "Where do the audit results appear?"
    a: "Job execution summaries are written to the SuperConsole inbox and can also forward to a configured Telegram topic."
  - q: "What format does the scheduler use for timings?"
    a: "The scheduler accepts standard cron expressions, evaluating pending jobs every 30 seconds."
---

You will create an automated cron job that executes a headless code audit in your workspace every night, delivering the results to your inbox.

## Requirements

- SuperConsole open on macOS.
- An active project workspace.
- A CLI agent or custom script configured to run an audit command.

## Steps

1. Select your workspace in the left sidebar rail.
2. In the workspace navigation header, click the **Jobs** tab.
3. Click **New Job**.
4. In the **Name** field, enter `Nightly Code Audit`.
5. In the **Cron Expression** field, enter `0 2 * * *` (runs daily at 2:00 AM).
6. In the **Command / Prompt** field, provide your audit prompt or CLI instruction (for example, `Review recent git commits for security vulnerabilities and write a summary`).
7. Select your execution mode (**CLI** or **Chat**).
8. If you have Telegram configured, toggle **Send to Telegram** and specify the destination chat or topic.
9. Click **Create Job**.

## Check It Worked

The job appears in your workspace **Jobs** list with its calculated next-run timestamp. You can test it immediately by clicking the **Run now** button on the job card. When execution finishes, open the **Inbox** tab to review the audit summary and token usage.

## Next

- [Trigger a Job from Telegram](/recipes/trigger-job-from-telegram): Run jobs remotely via chat.
- [Scheduled Jobs](/core-features/scheduled-jobs): Learn about scheduler tick loops and device ownership.
- [Put a Weekly Budget on a Bot](/recipes/put-weekly-budget-on-bot): Cap costs on autonomous recurring runs.

## Content / CMS HTML Export

```html
<p>SuperConsole lets you schedule automated headless code audits and maintenance jobs using standard cron expressions, delivering summaries and diffs directly to your inbox or Telegram topic.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole open on macOS.</li>
  <li>An active project workspace.</li>
  <li>A CLI agent or custom script configured to run an audit command.</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Navigate to Jobs</h3>
    <p>Select your workspace in the left sidebar rail and click the <strong>Jobs</strong> tab in the workspace navigation header.</p>
  </div>
  <div data-step="2">
    <h3>Create a New Job</h3>
    <p>Click <strong>New Job</strong> and set the job name to <code>Nightly Code Audit</code>.</p>
  </div>
  <div data-step="3">
    <h3>Set Cron Schedule</h3>
    <p>In the <strong>Cron Expression</strong> field, enter <code>0 2 * * *</code> (runs daily at 2:00 AM).</p>
  </div>
  <div data-step="4">
    <h3>Configure Prompt and Destination</h3>
    <p>In the <strong>Command / Prompt</strong> field, provide your audit prompt or CLI instruction. Select execution mode (CLI or Chat), and optionally toggle <strong>Send to Telegram</strong>.</p>
  </div>
  <div data-step="5">
    <h3>Save Job</h3>
    <p>Click <strong>Create Job</strong> to register the scheduled trigger in your workspace.</p>
  </div>
</div>

<h2>Verification</h2>
<p>The job appears in your workspace <strong>Jobs</strong> list with its calculated next-run timestamp. You can test it immediately by clicking the <strong>Run now</strong> button on the job card. When execution finishes, open the <strong>Inbox</strong> tab to review the audit summary and token usage.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Does my Mac need to be awake for scheduled jobs?" data-open="false">
    <p>Yes. SuperConsole's scheduler runs as a background loop inside the desktop app, so your computer must be powered on with the app open.</p>
  </div>
  <div data-type="accordion-item" data-title="Where do audit results appear?" data-open="false">
    <p>Job execution summaries are written to the SuperConsole inbox and can also forward to a configured Telegram topic.</p>
  </div>
  <div data-type="accordion-item" data-title="What format does the scheduler use for timings?" data-open="false">
    <p>The scheduler accepts standard cron expressions, evaluating pending jobs every 30 seconds.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/recipes/trigger-job-from-telegram">Trigger a Job from Telegram</a>: Run jobs remotely via chat.</li>
  <li><a href="/docs/core-features/scheduled-jobs">Scheduled Jobs</a>: Learn about scheduler tick loops and device ownership.</li>
  <li><a href="/docs/recipes/put-weekly-budget-on-bot">Put a Weekly Budget on a Bot</a>: Cap costs on autonomous recurring runs.</li>
</ul>
```
