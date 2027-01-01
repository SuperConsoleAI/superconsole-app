---
title: "Scheduled Jobs"
subtitle: "Headless cron automation with 30s tick loop"
seo_title: "Scheduled Jobs and Cron Automation | SuperConsole"
slug: scheduled-jobs
description: "Automate recurring developer tasks with SuperConsole scheduled jobs. A background 30-second tick loop executes headless CLI and chat tasks per device."
collection: core-features
type: concept
order: 11
updated: 2026-10-22
status: verified
faq:
  - q: "How frequently does the job scheduler evaluate pending runs?"
    a: "The scheduler engine runs an asynchronous 30-second tick loop in Rust that evaluates cron expressions against the current timestamp."
  - q: "What prevents a synced cron job from executing twice across two machines?"
    a: "Jobs carry a device_id column. Only the designated owner device executes the scheduled task, preventing duplicate runs across synchronized machines."
  - q: "Can I move a job to run on a different computer?"
    a: "Yes. In the job settings, click Run here to transfer device ownership to your current machine."
---

Scheduled Jobs allow developers to automate recurring engineering tasks, code audits, dependency updates and system health checks headlessly in the background.

## Scheduler Architecture

The scheduler runs as an internal async loop inside the SuperConsole Rust backend (`scheduler.rs`):

- **30-Second Tick Loop**: Every 30 seconds, the scheduler checks the `jobs` table for active tasks whose `next_run_at` timestamp has passed.
- **Single Funnel Execution**: All job executions route through a single execution runner (`scheduler::exec_in_workspace`), initializing the sandboxed environment and firing pre-run lifecycle hooks.
- **Headless Execution**: Jobs execute without stealing focus or opening active window tabs, outputting results directly to the inbox and Telegram.

## Cron Expressions

SuperConsole accepts standard 5-field cron syntax (minute, hour, day of month, month, day of week):

- `0 2 * * *`: Runs every morning at 2:00 AM.
- `*/30 * * * *`: Runs every 30 minutes.
- `0 9 * * 1`: Runs every Monday morning at 9:00 AM.

The scheduler computes and persists the next scheduled execution timestamp after each completed run.

## Device Ownership

When you synchronize your workspace across multiple computers using Turso, a cron job must not run on all machines at once:

- Each job records the `device_id` of the machine that created it.
- Only the owning machine initiates the scheduled tick.
- On secondary machines, the job displays as active with a note showing `Runs on <device-name>`.
- You can click **Run here** on any machine to transfer execution ownership immediately.

## Next

- [Schedule a Nightly Audit](/recipes/schedule-nightly-audit): Step-by-step cron job tutorial.
- [Triggers (Cron, HTTP, Telegram, Gmail)](/core-features/triggers): Other trigger mechanisms.
- [Cron Expression Reference](/reference/cron-expression-reference): Complete cron syntax table.

## Content / CMS HTML Export

```html
<p>Scheduled Jobs allow developers to automate recurring engineering tasks, code audits, dependency updates, and health checks headlessly in the background.</p>

<h2>Scheduler Architecture</h2>
<p>The scheduler runs as an internal asynchronous loop inside the SuperConsole Rust backend:</p>
<ul>
  <li><strong>30-Second Tick Loop:</strong> Every 30 seconds, the engine checks the <code>jobs</code> table for active tasks whose scheduled timestamp has arrived.</li>
  <li><strong>Single Funnel Execution:</strong> All jobs route through a unified runner pipeline, initializing the sandboxed environment and firing pre-run hooks.</li>
  <li><strong>Headless Execution:</strong> Jobs execute without opening active window tabs, outputting results directly to the inbox and notification channels.</li>
</ul>

<h2>Cron Expressions</h2>
<p>SuperConsole accepts standard 5-field cron syntax:</p>
<ul>
  <li><code>0 2 * * *</code> &mdash; Runs daily at 2:00 AM.</li>
  <li><code>*/30 * * * *</code> &mdash; Runs every 30 minutes.</li>
  <li><code>0 9 * * 1</code> &mdash; Runs every Monday at 9:00 AM.</li>
</ul>

<h2>Device Ownership</h2>
<p>To prevent duplicate runs across synchronized machines, each job records a <code>device_id</code>. Only the owning device executes the tick. You can click <strong>Run here</strong> on any connected computer to transfer ownership instantly.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="How frequently does the job scheduler evaluate pending runs?" data-open="false">
    <p>The scheduler engine runs an asynchronous 30-second tick loop in Rust that evaluates cron expressions against the current timestamp.</p>
  </div>
  <div data-type="accordion-item" data-title="What prevents a synced cron job from executing twice across two machines?" data-open="false">
    <p>Jobs carry a device_id column. Only the designated owner device executes the scheduled task, preventing duplicate runs across synchronized machines.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I move a job to run on a different computer?" data-open="false">
    <p>Yes. In the job settings, click Run here to transfer device ownership to your current machine.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/recipes/schedule-nightly-audit">Schedule a Nightly Audit</a>: Step-by-step cron job tutorial.</li>
  <li><a href="/docs/core-features/triggers">Triggers</a>: Explore HTTP, Telegram, and Gmail triggers.</li>
  <li><a href="/docs/reference/cron-expression-reference">Cron Expression Reference</a>: Complete syntax guide.</li>
</ul>
```
