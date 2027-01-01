---
title: "Mobile Inbox & Approvals"
subtitle: "Review tasks and authorize gates on the go"
seo_title: "Mobile Inbox and Approvals in SuperConsole | SuperConsole"
slug: mobile-inbox-and-approvals
description: "Review completed agent task summaries, unread notifications, and pending tool approval requests directly from your phone using SuperConsole Mobile Inbox."
collection: across-devices
type: how-to
order: 7
updated: 2026-10-22
status: verified
faq:
  - q: "Can I approve a shell command or git push from my phone?"
    a: "Yes. Pending approval requests surface in Mobile Inbox with action summaries, parameter payloads, and one-tap Approve or Reject buttons."
  - q: "How quickly does an approval on mobile reach the desktop?"
    a: "Approvals resolve near-instantly over WebSocket gateway streams or within seconds across your Turso database mirror."
  - q: "Can I dismiss completed routine notifications from mobile?"
    a: "Yes. You can mark individual notification cards as read or tap Clear All to tidy your mobile inbox."
---

The SuperConsole Mobile Inbox (`MobileInboxView`) gives you a unified notification and authorization feed on your mobile device, allowing you to review agent deliverables and authorize sensitive tool calls from anywhere.

## What Appears in the Mobile Inbox

The inbox aggregates three critical types of items:

1. **Pending Approval Gates**: Requests requiring human authorization (such as modifying `SOUL.md`, running shell commands, or executing write operations to third-party APIs).
2. **Completed Task Summaries**: High-level recaps of scheduled cron jobs, nightly vulnerability scans, and webhook-triggered routines.
3. **System and Budget Alerts**: Notices regarding weekly spending caps, git conflicts, or database synchronization warnings.

## Authorizing Approvals on Mobile

When an agent reaches an approval gate while running on your desktop:

1. Open SuperConsole on your phone.
2. Tap the **Inbox** icon in the navigation bar. Unread badge counts indicate pending items.
3. Tap the approval card to expand the full detail view:
   - **Calling Agent**: The specific bot requesting permission (such as `code-reviewer`).
   - **Target Tool**: The invoked tool and method (such as `connector_request: POST /repos/org/api/issues`).
   - **Payload Preview**: Formatted JSON parameters or shell command strings.
4. Tap **Approve** to authorize the action, or tap **Reject** to decline it.

Once approved, your desktop instance immediately unpauses the execution thread and resumes work.

```text
┌────────────────────────────────────────────────────────┐
│ [Approval Required]                     code-reviewer  │
│ connector write: POST /repos/org/api/issues (github)   │
│ Payload: {"title": "Fix buffer pool allocation"}       │
│                                                        │
│ [   Reject   ]                     [    Approve    ]   │
└────────────────────────────────────────────────────────┘
```

## Reviewing Completed Deliverables

Background routines do not require you to read raw terminal scrollback. When a headless task finishes, the bot posts a clean summary card:

- Key findings and discovered issues.
- Links to modified files and git commit hashes.
- Token consumption and total run duration.

Tap the item to read the detailed report, or tap the checkmark to archive it.

## Frequently Asked Questions

### Can I approve a shell command or git push from my phone?
Yes. Pending approval requests surface in Mobile Inbox with action summaries, parameter payloads, and one-tap Approve or Reject buttons.

### How quickly does an approval on mobile reach the desktop?
Approvals resolve near-instantly over WebSocket gateway streams or within seconds across your Turso database mirror.

### Can I dismiss completed routine notifications from mobile?
Yes. You can mark individual notification cards as read or tap Clear All to tidy your mobile inbox.

## Content / CMS HTML Export

```html
<p>The SuperConsole Mobile Inbox provides a centralized triage feed on your phone for reviewing automated job reports, task completions, and pending SuperBot approvals.</p>

<h2>Mobile Triage Features</h2>
<ul>
  <li><strong>Unread Badges:</strong> Real-time indicator badges on the mobile navigation bar alert you to new deliverables.</li>
  <li><strong>Interactive Approval Cards:</strong> Review calling agents, target endpoints, and payload parameters with one-tap <strong>Approve</strong> and <strong>Reject</strong> buttons.</li>
  <li><strong>Execution Summaries:</strong> Clean reports detailing modified files, git commit hashes, token consumption, and duration.</li>
  <li><strong>One-Tap Archival:</strong> Swipe or tap to archive reviewed items and keep your mobile feed clean.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I approve a shell command or git push from my phone?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Pending approval requests surface in Mobile Inbox with action summaries, parameter payloads, and one-tap Approve or Reject buttons.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">How quickly does an approval on mobile reach the desktop?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Approvals resolve near-instantly over WebSocket gateway streams or within seconds across your Turso database mirror.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I dismiss completed routine notifications from mobile?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. You can mark individual notification cards as read or tap Clear All to tidy your mobile inbox.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/recipes/approve-bot-action-from-phone">Approve Bot Actions on Mobile</a>: Step-by-step tutorial.</li>
  <li><a href="/docs/core-features/inbox">Workspace Inbox</a>: Desktop inbox architecture.</li>
  <li><a href="/docs/superbots/approval-gates">Approval Gates</a>: Security boundaries reference.</li>
</ul>
```
