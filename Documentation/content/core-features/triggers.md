---
title: "Triggers (Cron, HTTP, Telegram, Gmail)"
subtitle: "Four ways to invoke workspace automations"
seo_title: "Automation Triggers in SuperConsole Workspace | SuperConsole"
slug: triggers
description: "Trigger automated tasks in SuperConsole using scheduled cron expressions, local HTTP webhooks, Telegram bot messages, or incoming Gmail search filters."
collection: core-features
type: concept
order: 12
updated: 2026-10-22
status: verified
faq:
  - q: "What trigger mechanisms does SuperConsole support?"
    a: "SuperConsole supports four trigger types: recurring cron schedules, local HTTP webhook endpoints, Telegram chat commands, and Gmail polling filters."
  - q: "Can I trigger jobs while away from my computer?"
    a: "Yes. Telegram commands and email triggers communicate over outbound polling loops, allowing you to trigger runs without port forwarding."
  - q: "Do all triggers execute through the same execution engine?"
    a: "Yes. All triggers route through a single execution runner in the Rust backend, ensuring identical environment variables and hooks."
---

SuperConsole provides four distinct trigger methods to start workspace jobs, whether on a fixed schedule, via remote chat, through incoming emails or from external scripts.

## Supported Trigger Methods

You can configure any workspace job to execute using one of four trigger mechanisms:

1. **Cron Schedules**: Time-based triggers evaluated every 30 seconds by the background tick loop. Ideal for routine code audits, nightly test suites and backup scripts.
2. **HTTP Webhooks**: Local HTTP POST endpoints running on `127.0.0.1:4666`. Allows external scripts, git hooks, CI/CD pipelines or Alfred/Raycast shortcuts to invoke tasks with custom payloads.
3. **Telegram Commands**: Direct commands sent to your configured Telegram bot (such as `/run <job-name>`). Enables remote execution from your phone without opening ports on your router.
4. **Gmail Filters**: Continuous polling that monitors incoming emails matching search queries (such as `subject:"Deploy"` or `from:alerts@`). Automatically extracts email body content and kicks off corresponding workflows.

## Unified Execution Funnel

Regardless of which trigger starts an action, SuperConsole routes execution through a unified runner pipeline (`scheduler::exec_in_workspace`):

- Decrypts and injects scoped project credentials and environment variables.
- Fires pre-run lifecycle hooks (`before-shell`, `before-prompt`).
- Enforces weekly SuperBot budget caps and tool approval gates.
- Records token consumption and routes completion reports into the workspace inbox.

## Next

- [Trigger a Job from Telegram](/recipes/trigger-job-from-telegram): Step-by-step Telegram setup.
- [Trigger a Job with an HTTP Webhook](/recipes/trigger-job-with-http-webhook): Invoke jobs with curl.
- [Run a Job When a Gmail Arrives](/recipes/run-job-when-gmail-arrives): Automated email workflows.

## Content / CMS HTML Export

```html
<p>SuperConsole provides four distinct trigger methods to start workspace automations: scheduled cron expressions, local HTTP webhooks, Telegram bot commands, and Gmail polling filters.</p>

<h2>Supported Trigger Mechanisms</h2>
<ul>
  <li><strong>Cron Schedules:</strong> Time-based triggers evaluated every 30 seconds by the background tick loop. Ideal for routine audits and backup scripts.</li>
  <li><strong>HTTP Webhooks:</strong> Local HTTP POST endpoints on <code>127.0.0.1:4666</code>, allowing external scripts, CI/CD pipelines, and shell shortcuts to invoke jobs.</li>
  <li><strong>Telegram Commands:</strong> Direct messages sent to your Telegram bot (e.g., <code>/run &lt;job-name&gt;</code>) for remote execution without port forwarding.</li>
  <li><strong>Gmail Filters:</strong> Continuous polling that monitors incoming emails matching query filters to trigger corresponding agent workflows.</li>
</ul>

<h2>Unified Execution Pipeline</h2>
<p>Regardless of trigger source, SuperConsole routes execution through a single runner pipeline that injects scoped credentials, enforces weekly budget caps, and routes completion summaries to your inbox.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What trigger mechanisms does SuperConsole support?" data-open="false">
    <p>SuperConsole supports four trigger types: recurring cron schedules, local HTTP webhook endpoints, Telegram chat commands, and Gmail polling filters.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I trigger jobs while away from my computer?" data-open="false">
    <p>Yes. Telegram commands and email triggers communicate over outbound polling loops, allowing you to trigger runs without port forwarding.</p>
  </div>
  <div data-type="accordion-item" data-title="Do all triggers execute through the same execution engine?" data-open="false">
    <p>Yes. All triggers route through a single execution runner in the Rust backend, ensuring identical environment variables and hooks.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/recipes/trigger-job-from-telegram">Trigger a Job from Telegram</a>: Step-by-step setup.</li>
  <li><a href="/docs/recipes/trigger-job-with-http-webhook">Trigger a Job with an HTTP Webhook</a>: Local webhook integration.</li>
  <li><a href="/docs/recipes/run-job-when-gmail-arrives">Run a Job When Gmail Arrives</a>: Automated email triggers.</li>
</ul>
```
