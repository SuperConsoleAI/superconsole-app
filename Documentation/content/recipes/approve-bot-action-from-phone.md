---
title: "Approve a Bot Action from Your Phone"
subtitle: "Review gated actions via mobile or Telegram"
seo_title: "Approve SuperBot Actions from Your Phone | SuperConsole"
slug: approve-bot-action-from-phone
description: "Approve or deny sensitive SuperBot actions from your phone using the mobile companion inbox or Telegram inline buttons, with credentials masked in alerts."
collection: recipes
type: how-to
order: 8
updated: 2026-10-22
status: verified
faq:
  - q: "Can I approve actions from more than one surface?"
    a: "Yes. You can approve or deny actions from the desktop UI, the mobile companion inbox or Telegram. The first response recorded resolves the gate."
  - q: "Are sensitive API credentials visible in phone notifications?"
    a: "No. SuperConsole redacts API keys, Bearer tokens and connection strings before pushing alerts to your phone."
  - q: "What happens if I deny a pending action?"
    a: "The tool call is cancelled, and the bot receives a rejection signal allowing it to adjust its plan or ask for alternative instructions."
---

You will configure approval gates on a SuperBot and review, approve or reject pending sensitive actions directly from your mobile companion inbox or Telegram.

## Requirements

- SuperConsole running on macOS with an active workspace.
- A SuperBot configured with approval gates enabled.
- The mobile companion shell open on your phone or a connected Telegram bot.

## Steps

1. In SuperConsole, open the **Agents** tab and select your bot.
2. In the bot configuration, set **Approval Mode** to **Ask for sensitive actions** (gating system shell commands, external connectors and edits to `SOUL.md`).
3. Run a prompt that requests a gated action (for example: `Deploy the latest commit to staging using the GitHub connector`).
4. When the bot attempts the tool call, it enters a paused state and writes an approval request to `bot_approvals`.
5. Open your mobile companion browser or Telegram:
   - **Mobile Companion**: Tap the **Inbox** icon in the bottom navigation bar. An **Approval Card** displays the requested tool, parameters and target repository with credentials masked. Tap **Approve** or **Deny**.
   - **Telegram**: The bot posts an alert with inline buttons. Tap the **Approve** or **Deny** button on the message.
6. The desktop engine receives your decision through the first-decision-wins resolution protocol.

## Check It Worked

As soon as you tap **Approve**, the card updates to confirmed across all connected surfaces. On your desktop, the bot unpauses, executes the approved tool call, and completes the workflow.

## Next

- [Hand Off a Desktop Session to Your Phone](/recipes/hand-off-session-to-phone): Stream desktop terminal sessions to mobile.
- [Approval Gates](/superbots/approval-gates): Complete architecture reference for tool gating.
- [Mobile Inbox & Approvals](/across-devices/mobile-inbox-approvals): Mobile companion inbox controls.

## Content / CMS HTML Export

```html
<p>SuperConsole lets you review and approve sensitive SuperBot tool actions from your mobile companion inbox or Telegram, keeping security intact without interrupting autonomous runs.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole running on macOS with an active workspace.</li>
  <li>A SuperBot configured with approval gates enabled.</li>
  <li>The mobile companion shell open on your phone or a connected Telegram bot.</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Enable Approval Gates</h3>
    <p>In SuperConsole, open the <strong>Agents</strong> tab, select your bot, and set <strong>Approval Mode</strong> to <strong>Ask for sensitive actions</strong> (gating shell commands, external connectors, and prompt edits).</p>
  </div>
  <div data-step="2">
    <h3>Trigger Sensitive Action</h3>
    <p>Issue a prompt requesting a gated tool call (e.g., <code>Deploy the latest commit to staging using the GitHub connector</code>). The bot pauses execution and generates an approval request.</p>
  </div>
  <div data-step="3">
    <h3>Review Alert on Mobile</h3>
    <p>Open your mobile companion browser or Telegram:</p>
    <ul>
      <li><strong>Mobile Companion:</strong> Tap the <strong>Inbox</strong> tab to review the approval card with credentials masked. Tap <strong>Approve</strong> or <strong>Deny</strong>.</li>
      <li><strong>Telegram:</strong> The bot posts an alert with inline buttons. Tap <strong>Approve</strong> or <strong>Deny</strong> directly in chat.</li>
    </ul>
  </div>
  <div data-step="4">
    <h3>Resume Execution</h3>
    <p>The desktop engine resolves the gate via first-decision-wins protocol and continues execution.</p>
  </div>
</div>

<h2>Verification</h2>
<p>As soon as you tap <strong>Approve</strong>, the card updates to confirmed across all connected devices. On your desktop, the bot unpauses, executes the approved tool call, and completes the workflow.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Can I approve actions from more than one surface?" data-open="false">
    <p>Yes. You can approve or deny actions from the desktop UI, the mobile companion inbox, or Telegram. The first recorded response resolves the gate.</p>
  </div>
  <div data-type="accordion-item" data-title="Are sensitive API credentials visible in notifications?" data-open="false">
    <p>No. SuperConsole redacts API keys, Bearer tokens, and connection strings before pushing alerts to your phone.</p>
  </div>
  <div data-type="accordion-item" data-title="What happens if I deny a pending action?" data-open="false">
    <p>The tool call is cancelled, and the bot receives a rejection signal allowing it to adjust its plan or request alternative instructions.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/recipes/hand-off-desktop-session-to-phone">Hand Off a Desktop Session to Your Phone</a>: Stream desktop terminal sessions to mobile.</li>
  <li><a href="/docs/superbots/approval-gates">Approval Gates</a>: Complete architecture reference for tool gating.</li>
  <li><a href="/docs/across-devices/mobile-inbox-approvals">Mobile Inbox &amp; Approvals</a>: Mobile companion inbox controls.</li>
</ul>
```
