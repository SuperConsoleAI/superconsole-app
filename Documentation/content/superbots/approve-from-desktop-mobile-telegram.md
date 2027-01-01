---
title: "Approve from Desktop, Mobile or Telegram"
subtitle: "Review and resolve bot approval gates anywhere"
seo_title: "Approve Bot Actions from Mobile and Telegram | SuperConsole"
slug: approve-from-desktop-mobile-telegram
description: "Review and authorize SuperBot tool actions from your desktop app, mobile web interface, or Telegram channel with real-time approval cards and one-click actions."
collection: superbots
type: how-to
order: 6
updated: 2026-10-22
status: verified
faq:
  - q: "What happens to the bot while waiting for an approval?"
    a: "The execution thread pauses cleanly. Once you approve or reject, the bot resumes processing with the tool output or error response."
  - q: "Can I provide feedback when rejecting an action?"
    a: "Yes. You can supply an optional rejection note. The bot receives this feedback as tool failure context and can adjust its approach."
  - q: "Do Telegram approval buttons require exposing local ports to the internet?"
    a: "No. The SuperConsole Telegram connector uses long-polling to communicate securely with Telegram without requiring inbound network ports."
---

SuperConsole routes approval gates across multiple notification channels, enabling you to inspect and authorize bot actions whether working at your desk or away from your computer.

## Review Channels

When an approval gate triggers, SuperConsole posts an interactive request card across your configured channels:

```text
Bot Action Gate
     │
     ├── Desktop App ──→ Workspace Inbox notification
     ├── Mobile View ──→ Touch-friendly card with one-tap actions
     └── Telegram    ──→ Bot alert with inline [Approve] / [Reject] buttons
```

## 1. Desktop Application

Inside the SuperConsole desktop app:

1. An indicator badge appears on the **Inbox** icon in the sidebar rail.
2. Click **Inbox** to inspect the pending approval card.
3. Review the execution details:
   - **Calling Bot**: Which agent initiated the action.
   - **Tool & Method**: The tool called (such as `connector_request` or `shell`).
   - **Parameters**: Target API endpoints, payload bodies, or shell command strings.
4. Click **Approve** to execute the action immediately, or click **Reject** to stop the operation.

## 2. Mobile Interface

When accessing SuperConsole on a mobile phone or tablet:

1. Open the mobile navigation bar and tap **Inbox**.
2. Tap the pending approval request to view the parameter preview and target resource.
3. Tap **Approve** to authorize the action or **Reject** to decline it.

The interface confirms the status instantly and updates your desktop instance over your secure database mirror.

## 3. Telegram Integration

When you configure the Telegram connector in **Settings → Keys & Connectors**:

1. SuperConsole sends a real-time message to your authorized chat:
   ```text
   [Approval Required]
   Bot: code-reviewer
   Action: connector write: POST /repos/org/api/issues (github)
   Payload: {"title": "Fix buffer pool allocation in network parser"}
   ```
2. The message includes inline keyboard buttons: `[Approve]` and `[Reject]`.
3. Tap **Approve** on your phone.
4. The Telegram bot confirms the authorization, SuperConsole dispatches the tool call, and the agent continues its workflow.

## Rejection and Feedback Loop

If you reject an approval request, you can provide an optional explanatory message (such as *"Do not open an issue yet, run the test suite first"*). SuperConsole returns this message as a structured tool error, allowing the bot to reconsider its strategy and proceed without crashing.

## Content / CMS HTML Export

```html
<p>SuperConsole routes approval gates across multiple notification channels, enabling you to inspect and authorize bot actions whether working at your desk or away from your computer.</p>

<h2>Review Channels</h2>
<ul>
  <li><strong>Desktop App:</strong> Instant workspace inbox notifications with inline authorization controls.</li>
  <li><strong>Mobile View:</strong> Touch-friendly cards with one-tap Approve and Reject actions.</li>
  <li><strong>Telegram Bot:</strong> Real-time alerts with inline buttons to authorize actions from your phone.</li>
</ul>

<h2>1. Desktop Application</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Inbox</h3>
    <p>An indicator badge appears on the <strong>Inbox</strong> icon in the sidebar rail. Click to inspect pending approval requests.</p>
  </div>
  <div data-step="2">
    <h3>Review Execution Details</h3>
    <p>Inspect the calling bot, tool method (such as <code>connector_request</code> or <code>shell</code>), target endpoints, and payload bodies.</p>
  </div>
  <div data-step="3">
    <h3>Authorize or Reject</h3>
    <p>Click <strong>Approve</strong> to execute the tool immediately, or <strong>Reject</strong> to decline the operation with optional feedback.</p>
  </div>
</div>

<h2>2. Mobile Interface</h2>
<p>When accessing SuperConsole on a mobile device, open the mobile navigation bar and tap <strong>Inbox</strong>. Tap any pending approval to inspect parameters and tap <strong>Approve</strong> or <strong>Reject</strong>. Status syncs immediately across your devices via your secure database mirror.</p>

<h2>3. Telegram Integration</h2>
<p>When you configure the Telegram connector in <strong>Settings &rarr; Keys &amp; Connectors</strong>, SuperConsole delivers real-time approval alerts directly to your private chat with inline <code>[Approve]</code> and <code>[Reject]</code> buttons, communicating over outbound polling loops without requiring inbound router port forwarding.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What happens to the bot while waiting for an approval?" data-open="false">
    <p>The execution thread pauses cleanly. Once you approve or reject, the bot resumes processing with the tool output or error response.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I provide feedback when rejecting an action?" data-open="false">
    <p>Yes. You can supply an optional rejection note. The bot receives this feedback as tool failure context and can adjust its approach.</p>
  </div>
  <div data-type="accordion-item" data-title="Do Telegram approval buttons require exposing local ports?" data-open="false">
    <p>No. The SuperConsole Telegram connector uses long-polling to communicate securely with Telegram without requiring inbound network ports.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/superbots/approval-gates">Approval Gates</a>: Core security boundaries reference.</li>
  <li><a href="/docs/recipes/approve-bot-action-from-phone">Approve Bot Actions on Mobile</a>: Step-by-step tutorial.</li>
  <li><a href="/docs/recipes/trigger-job-from-telegram">Trigger a Job from Telegram</a>: Chat automation setup.</li>
</ul>
```
