---
title: "Inbox"
subtitle: "Central triage for job results and approvals"
seo_title: "Inbox Feature in SuperConsole Workspace | SuperConsole"
slug: inbox
description: "Review completed cron job summaries, task resolutions, and pending SuperBot approval requests in SuperConsole's unified project inbox triage center."
collection: core-features
type: concept
order: 10
updated: 2026-10-22
status: verified
faq:
  - q: "What types of items land in the inbox?"
    a: "The inbox receives completed cron job reports, email trigger summaries, agent task notifications, and pending bot approval requests."
  - q: "Can I approve pending bot actions from the inbox?"
    a: "Yes. Pending tool approval requests display inline Approve and Deny buttons with sensitive credentials automatically masked."
  - q: "Does the inbox synchronize across my devices?"
    a: "Yes. When you connect Turso sync, inbox items replicate to your secondary computers and mobile companion shell."
---

The Inbox serves as the central triage center in SuperConsole, collecting automated job results, task completions and pending SuperBot approvals in one place.

## Why the Inbox Exists

When agents and cron jobs execute headlessly, you do not need to keep terminal tabs open or watch processes run. Results, diffs and execution summaries arrive in your inbox for asynchronous review when you are ready.

## Inbox Item Types

The inbox processes four categories of notifications:

- **Job Executions**: Summaries produced by scheduled cron runs (such as nightly security audits or test runs).
- **Trigger Outputs**: Notifications triggered by incoming emails or HTTP webhooks.
- **Approval Requests**: Sensitive actions requiring user confirmation before execution, linked directly to the `bot_approvals` table.
- **Task Updates**: Automated reports when a SuperBot completes an assigned project task.

## Reviewing and Triage

1. In the left sidebar rail, click the **Inbox** icon (displays an unread count badge when new items arrive).
2. Click any inbox item to view its detail card:
   - **Summary Banner**: Displays task status, duration and total tokens consumed.
   - **Markdown Report**: Full markdown output, including formatted code blocks and file changes.
   - **Approval Controls**: For pending gates, click **Approve** or **Deny** to send a decision to the running bot.
3. Once reviewed, click **Mark as read** or **Archive** to remove the item from your active triage queue.

## Credential Redaction

Sensitive patterns (such as Bearer authorization tokens, private keys and database passwords) are automatically masked before items are written to the `inbox` table. You can safely inspect reports without exposing production credentials.

## Next

- [Scheduled Jobs](/core-features/scheduled-jobs): Configure automated jobs that send results to the inbox.
- [Approval Gates](/superbots/approval-gates): Learn how approval gates pause autonomous agents.
- [Mobile Inbox & Approvals](/across-devices/mobile-inbox-approvals): Triage inbox items on your phone.

## Content / CMS HTML Export

```html
<p>The Inbox serves as the central triage center in SuperConsole, collecting automated job results, task completions, and pending SuperBot approvals in one place.</p>

<h2>Why the Inbox Exists</h2>
<p>When autonomous agents and background cron jobs execute headlessly, you do not need to keep terminal tabs open. Results, diffs, and execution summaries arrive asynchronously in your inbox for review.</p>

<h2>Inbox Item Types</h2>
<ul>
  <li><strong>Job Executions:</strong> Detailed execution summaries produced by scheduled cron runs (such as nightly security audits).</li>
  <li><strong>Trigger Outputs:</strong> Notifications triggered by incoming emails or HTTP webhook endpoints.</li>
  <li><strong>Approval Requests:</strong> Sensitive tool actions paused at approval gates, linked directly to the <code>bot_approvals</code> table.</li>
  <li><strong>Task Updates:</strong> Automated status reports when SuperBots complete assigned project engineering tasks.</li>
</ul>

<h2>Reviewing and Triage Workflow</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Inbox</h3>
    <p>In the left sidebar rail, click the <strong>Inbox</strong> icon (displays an unread count badge when new items arrive).</p>
  </div>
  <div data-step="2">
    <h3>Inspect Details</h3>
    <p>Click any item to view its summary banner, token consumption, formatted Markdown report, and file diffs.</p>
  </div>
  <div data-step="3">
    <h3>Authorize or Archive</h3>
    <p>For approval gates, click <strong>Approve</strong> or <strong>Deny</strong>. For informational reports, click <strong>Mark as Read</strong> or <strong>Archive</strong>.</p>
  </div>
</div>

<h2>Credential Redaction</h2>
<p>Sensitive patterns such as Bearer tokens, private keys, and database passwords are automatically masked before items are written to the database, ensuring safe team inspection.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What types of items land in the inbox?" data-open="false">
    <p>The inbox receives completed cron job reports, email trigger summaries, agent task notifications, and pending bot approval requests.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I approve pending bot actions from the inbox?" data-open="false">
    <p>Yes. Pending tool approval requests display inline Approve and Deny buttons with sensitive credentials automatically masked.</p>
  </div>
  <div data-type="accordion-item" data-title="Does the inbox synchronize across my devices?" data-open="false">
    <p>Yes. When you connect Turso sync, inbox items replicate to your secondary computers and mobile companion shell.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/core-features/scheduled-jobs">Scheduled Jobs</a>: Configure automated jobs that send results to the inbox.</li>
  <li><a href="/docs/superbots/approval-gates">Approval Gates</a>: Learn how approval gates pause autonomous agents.</li>
  <li><a href="/docs/across-devices/mobile-inbox-and-approvals">Mobile Inbox &amp; Approvals</a>: Triage inbox items on your phone.</li>
</ul>
```
