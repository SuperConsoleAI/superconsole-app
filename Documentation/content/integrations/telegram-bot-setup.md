---
title: "Telegram Bot Setup"
subtitle: "Control agents and get alerts from Telegram"
seo_title: "Telegram Bot Setup for SuperConsole | SuperConsole"
slug: telegram-bot-setup
description: "Connect a Telegram bot token to SuperConsole to receive job alerts, approve bot actions, and run workspace commands from any Telegram chat or group thread."
collection: integrations
type: how-to
order: 2
updated: 2026-10-23
status: verified
faq:
  - q: "Can I restrict which Telegram users can send commands?"
    a: "Yes. The project-level connector has an allowed_user_ids field. Set it to a comma-separated list of Telegram user IDs. Leave it empty to accept messages from anyone the bot can reach."
  - q: "Can I have a separate bot per project?"
    a: "Yes. Set a bot token at project scope (Option B). That bot routes messages directly to that project's workspace without needing the /run command."
  - q: "Does SuperConsole poll Telegram continuously?"
    a: "SuperConsole runs a long-poll loop for each unique bot token. It checks for a new token and starts a loop if one is not already running. The manager runs a refresh check roughly every 30 seconds."
---

The Telegram integration lets SuperConsole receive commands and send notifications through a Telegram bot. You can run workspace commands via Telegram, approve or deny SuperBot actions, and get job completion alerts without being at your desk.

## How It Works

SuperConsole runs a long-poll loop for each bot token it finds. Messages are routed to the right workspace by matching the incoming chat ID and thread ID against the connector configuration. Approvals resolved through Telegram are recorded as `decided_via: telegram`.

Two setup options exist:

- **Org-level bot (Option A):** One bot shared across all projects. Use the `/run <workspace> <command>` syntax to target a specific workspace.
- **Project-level bot (Option B):** A dedicated bot token at project scope routes all messages directly to that workspace, no command prefix needed.

## Requirements

- A Telegram bot created with [@BotFather](https://t.me/BotFather). BotFather gives you a bot token (`XXXXXXXXXX:AAAA...`).
- Your Telegram chat ID. Send a message to your bot and use a tool like `https://api.telegram.org/bot<token>/getUpdates` to retrieve it.

## Connect (Org or Project Level)

1. Open **Settings > Connectors** in the sidebar.
2. Choose the scope: **Org** for a shared bot, **Project** for a per-project bot.
3. Find **Telegram** and click **Connect**.
4. Fill in the fields:

| Field | Description |
| --- | --- |
| `bot_token` | Your bot token from BotFather (secret) |
| `chat_id` | The Telegram chat or group chat ID to send alerts to |
| `thread_id` | Optional topic thread ID for supergroups |
| `allowed_user_ids` | Comma-separated Telegram user IDs allowed to send commands (empty = anyone) |

5. Click **Save**.

## What the Bot Responds To

The global bot (Option A) responds to:

- `/workspaces`: lists all workspaces and their CLI agent
- `/run <workspace> <command>`: runs a shell command in that workspace and replies with the output (truncated to 3,800 characters)

Project bots (Option B) accept commands directly without the `/run` prefix.

## Notifications and Approvals

When a SuperBot action is pending approval, Telegram sends a message with Approve and Reject buttons. The first decision wins. Job completion notifications are sent to the chat ID configured on the connector.

## Frequently Asked Questions

### Can I restrict which Telegram users can send commands?
Yes. The project-level connector has an `allowed_user_ids` field. Set it to a comma-separated list of Telegram user IDs. Leave it empty to accept messages from anyone the bot can reach.

### Can I have a separate bot per project?
Yes. Set a bot token at project scope (Option B). That bot routes messages directly to that project's workspace without needing the `/run` command.

### Does SuperConsole poll Telegram continuously?
SuperConsole runs a long-poll loop for each unique bot token. It checks for a new token and starts a loop if one is not already running. The manager runs a refresh check roughly every 30 seconds.

## Next

- [Connectors Overview](../plugins-and-connectors/connectors-overview) for how the Telegram connector credential is stored.
- [SuperBots](../superbots/superbots-overview) to configure approval gates on a bot.

## Content / CMS HTML Export

```html
<p>The Telegram integration lets SuperConsole receive commands and send notifications through a Telegram bot. You can run workspace commands via Telegram, approve or deny SuperBot actions, and get job completion alerts without being at your desk.</p>

<h2>How It Works</h2>
<p>SuperConsole runs a long-poll loop for each configured bot token. Messages are routed to the right workspace by matching incoming chat IDs and topic threads. Approvals resolved through Telegram are recorded as <code>decided_via: telegram</code>.</p>

<h2>Configuration Options</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Option A: Organization-Level Bot</div>
    <div data-type="step-content" class="tech-step__content">
      <p>One bot shared across all projects. Use <code>/run &lt;workspace&gt; &lt;command&gt;</code> syntax to target a specific workspace.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Option B: Project-Level Bot</div>
    <div data-type="step-content" class="tech-step__content">
      <p>A dedicated bot token at project scope routes all messages directly to that workspace without command prefixes.</p>
    </div>
  </div>
</div>

<h2>Connect</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Connectors Settings</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Open <strong>Settings &gt; Connectors</strong> in the sidebar and select Org or Project scope.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Enter Bot Credentials</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Find <strong>Telegram</strong>, click <strong>Connect</strong>, enter your <code>bot_token</code> from @BotFather, <code>chat_id</code>, and optional <code>allowed_user_ids</code>.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Save</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Save</strong> to start the long-polling background runner.</p>
    </div>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I restrict which Telegram users can send commands?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. The project-level connector has an allowed_user_ids field. Set it to a comma-separated list of Telegram user IDs. Leave it empty to accept messages from anyone the bot can reach.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I have a separate bot per project?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Set a bot token at project scope (Option B). That bot routes messages directly to that project's workspace without needing the /run command.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does SuperConsole poll Telegram continuously?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>SuperConsole runs a long-poll loop for each unique bot token. It checks for a new token and starts a loop if one is not already running. The manager runs a refresh check roughly every 30 seconds.</p>
    </div>
  </div>
</div>
```
