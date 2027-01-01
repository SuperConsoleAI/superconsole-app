---
title: "Trigger a Job from Telegram"
subtitle: "Start workspace tasks remotely from your phone"
seo_title: "Trigger a SuperConsole Job from Telegram | SuperConsole"
slug: trigger-job-from-telegram
description: "Trigger headless jobs and agent workflows in SuperConsole from Telegram. Send commands from your phone and receive completion summaries in your chat topic."
collection: recipes
type: how-to
order: 3
updated: 2026-10-22
status: verified
faq:
  - q: "Do I need to expose local ports on my router for Telegram triggers?"
    a: "No. SuperConsole uses outbound long-polling to the Telegram Bot API, so you do not need public IP addresses or port forwarding."
  - q: "Can two computers share the same Telegram bot token?"
    a: "No. If two running machines poll the same Telegram bot token, they will conflict with HTTP 409 errors. Each machine should use a distinct bot token."
  - q: "Can I approve pending bot actions from Telegram?"
    a: "Yes. When a gated tool requires approval, the bot sends an inline message with Approve and Deny buttons directly to your Telegram chat."
---

You will configure a Telegram bot in SuperConsole so you can start workspace jobs and receive completion summaries from your phone.

## Requirements

- SuperConsole running on macOS.
- A Telegram account and a bot token obtained from `@BotFather`.
- A configured job in your workspace.

## Steps

1. In Telegram, message `@BotFather`, send `/newbot`, and copy your bot API token.
2. In SuperConsole, open **Settings** on the left sidebar rail and select the **Integrations** tab.
3. In the **Telegram Bot Token** field, paste your bot token.
4. Click **Save & Connect**. SuperConsole starts an outbound long-polling listener in the background.
5. In your Telegram app, start a chat with your newly created bot and send `/start`. The bot responds with your chat ID.
6. Copy that chat ID into the **Telegram Chat ID** field in SuperConsole and save.
7. Open your workspace **Jobs** view, select your target job, and note its trigger slug (for example, `deploy-staging`).
8. In Telegram, send the command `/run deploy-staging` to your bot.

## Check It Worked

The bot acknowledges your message with a status update indicating the job has started on your desktop. When the command finishes, the bot replies with the output summary, duration and token spend.

## Next

- [Trigger a Job with an HTTP Webhook](/recipes/trigger-job-with-http-webhook): Trigger jobs from CI/CD pipelines.
- [Approve a Bot Action from Your Phone](/recipes/approve-bot-action-from-phone): Manage approvals via Telegram buttons.
- [Telegram Bot Setup](/integrations/telegram-bot-setup): Complete integration reference.

## Content / CMS HTML Export

```html
<p>SuperConsole connects with Telegram so you can start workspace jobs, trigger agent workflows, and receive completion summaries directly on your mobile device.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole running on macOS.</li>
  <li>A Telegram account and a bot token obtained from BotFather.</li>
  <li>A configured job in your workspace.</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Obtain Bot Token</h3>
    <p>In Telegram, message <code>@BotFather</code>, send <code>/newbot</code>, and copy your bot API token.</p>
  </div>
  <div data-step="2">
    <h3>Configure Integrations in SuperConsole</h3>
    <p>In SuperConsole, open <strong>Settings</strong> on the left sidebar rail, select <strong>Integrations</strong>, and paste your token in the <strong>Telegram Bot Token</strong> field.</p>
  </div>
  <div data-step="3">
    <h3>Connect and Verify Chat ID</h3>
    <p>Click <strong>Save &amp; Connect</strong>. Message <code>/start</code> to your bot in Telegram, copy your reported Chat ID, and save it in SuperConsole settings.</p>
  </div>
  <div data-step="4">
    <h3>Trigger Job Remotely</h3>
    <p>Note your job trigger slug (e.g., <code>deploy-staging</code>). In Telegram, send <code>/run deploy-staging</code> to your bot.</p>
  </div>
</div>

<h2>Verification</h2>
<p>The bot acknowledges your message with a status update indicating the job has started on your desktop. When the command finishes, the bot replies with the output summary, duration, and token spend.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Do I need to expose local ports on my router?" data-open="false">
    <p>No. SuperConsole uses outbound long-polling to the Telegram Bot API, so you do not need public IP addresses or port forwarding.</p>
  </div>
  <div data-type="accordion-item" data-title="Can two computers share the same Telegram bot token?" data-open="false">
    <p>No. If two running machines poll the same Telegram bot token, they will conflict with HTTP 409 errors. Each machine should use a distinct bot token.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I approve pending bot actions from Telegram?" data-open="false">
    <p>Yes. When a gated tool requires approval, the bot sends an inline message with Approve and Deny buttons directly to your Telegram chat.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/recipes/trigger-job-with-http-webhook">Trigger a Job with an HTTP Webhook</a>: Trigger jobs from CI/CD pipelines.</li>
  <li><a href="/docs/recipes/approve-bot-action-from-phone">Approve a Bot Action from Your Phone</a>: Manage approvals via Telegram buttons.</li>
  <li><a href="/docs/integrations/telegram-bot-setup">Telegram Bot Setup</a>: Complete integration reference.</li>
</ul>
```
