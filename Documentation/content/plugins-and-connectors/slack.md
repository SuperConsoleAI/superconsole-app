---
title: "Slack"
subtitle: "Send messages from agents to channels"
seo_title: "Connect Slack to SuperConsole Agents | SuperConsole"
slug: slack
description: "Connect a Slack bot token to SuperConsole so agents and SuperBots can post messages, list channels, and interact with the Slack API at https://slack.com/api."
collection: plugins-and-connectors
type: how-to
order: 8
updated: 2026-10-23
status: verified
faq:
  - q: "What Slack token does the connector need?"
    a: "A bot token (xoxb-...) from a Slack app installed in your workspace. The bot needs the OAuth scopes for the actions your agents will perform, such as chat:write to send messages."
  - q: "Is posting a Slack message subject to approval?"
    a: "POST calls through connector_request are classified as sensitive writes. If the bot's approval_mode is sensitive, the action waits for approval before sending."
---

The Slack connector stores a Slack bot token and makes it available to agents through `SLACK_BOT_TOKEN` and `connector_request` calls to `https://slack.com/api`.

## Requirements

- A Slack app with a bot token (`xoxb-...`) installed in your workspace.
- The bot token must have the OAuth scopes for what your agents will do. Common ones include `chat:write`, `channels:read`, and `files:upload`.

## Connect

1. Open **Settings > Connectors** in the project sidebar.
2. Find **Slack** and click **Connect**.
3. Paste your bot token (`xoxb-...`) into the `bot_token` field.
4. Click **Save**.

## What Gets Injected

| Variable | Value |
| --- | --- |
| `SLACK_BOT_TOKEN` | Your Slack bot token |

## Using connector_request

```
service: "slack"
method: "POST"
path: "/chat.postMessage"
body: { "channel": "C0123456", "text": "Agent task complete." }
```

The tool adds `Authorization: Bearer YOUR_BOT_TOKEN` and calls `https://slack.com/api/chat.postMessage`.

## Next

## Next

- [Connectors Overview](connectors-overview) for the approval gate and scope cascade.
- [Hooks](hooks) to post a Slack message automatically when a session ends.

## Frequently Asked Questions

### What Slack token does the connector need?

A bot token (`xoxb-...`) from a Slack app installed in your workspace. The bot needs the OAuth scopes for the actions your agents will perform, such as `chat:write` to send messages.

### Is posting a Slack message subject to approval?

POST calls through `connector_request` are classified as sensitive writes. If the bot's `approval_mode` is sensitive, the action waits for approval before sending.

## Content / CMS HTML Export

```html
<p>The Slack connector stores a Slack bot token and makes it available to agents through <code>SLACK_BOT_TOKEN</code> and <code>connector_request</code> calls to <code>https://slack.com/api</code>.</p>

<h2>Requirements</h2>
<ul>
  <li>A Slack app with a bot token (<code>xoxb-...</code>) installed in your workspace.</li>
  <li>The bot token must have the OAuth scopes for what your agents will do (such as <code>chat:write</code>, <code>channels:read</code>, and <code>files:upload</code>).</li>
</ul>

<h2>Connect</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Connectors Settings</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Open <strong>Settings &gt; Connectors</strong> in the project sidebar.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Connect Slack</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Find <strong>Slack</strong>, click <strong>Connect</strong>, and paste your bot token (<code>xoxb-...</code>) into the <code>bot_token</code> field.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Save Credentials</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Save</strong> to encrypt and store the token locally.</p>
    </div>
  </div>
</div>

<h2>What Gets Injected</h2>
<table>
  <thead>
    <tr>
      <th>Variable</th>
      <th>Value</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>SLACK_BOT_TOKEN</code></td>
      <td>Your Slack bot token</td>
    </tr>
  </tbody>
</table>

<h2>Using connector_request</h2>
<pre data-filename="connector_request_slack.json"><code>service: "slack"
method: "POST"
path: "/chat.postMessage"
body: { "channel": "C0123456", "text": "Agent task complete." }</code></pre>

<p>The tool adds <code>Authorization: Bearer YOUR_BOT_TOKEN</code> and calls <code>https://slack.com/api/chat.postMessage</code>.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">What Slack token does the connector need?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>A bot token (xoxb-...) from a Slack app installed in your workspace. The bot needs the OAuth scopes for the actions your agents will perform, such as chat:write to send messages.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Is posting a Slack message subject to approval?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>POST calls through connector_request are classified as sensitive writes. If the bot's approval_mode is sensitive, the action waits for approval before sending.</p>
    </div>
  </div>
</div>
```
