---
title: "Gmail"
subtitle: "Read and send email from agents"
seo_title: "Connect Gmail to SuperConsole Agents | SuperConsole"
slug: gmail
description: "Connect Gmail to SuperConsole so CLI agents and SuperBots can read and send email through the Gmail API. Requires a Google API token and your Gmail address."
collection: plugins-and-connectors
type: how-to
order: 6
updated: 2026-10-23
status: verified
faq:
  - q: "What credentials does the Gmail connector need?"
    a: "Two fields: api_key (your Google API bearer token) and email (the Gmail address being accessed). The api_key is stored encrypted; the email address is stored in plaintext."
  - q: "Does a bot need permission to send email?"
    a: "Yes. The bot must have gmail in its connector grant list. POST requests (sending email) are also subject to the approval gate if the bot's approval_mode is set to sensitive."
---

The Gmail connector gives CLI agents and SuperBots access to the Gmail API at `https://gmail.googleapis.com`. It stores two fields: a Google API bearer token and the email address to access.

## Requirements

- A Google API key (OAuth bearer token) with Gmail API scopes enabled in Google Cloud.
- The Gmail address you want the agent to access.
- A SuperConsole project with the connector set up at project, org, or account scope.

## Connect

1. Open **Settings > Connectors** in the project sidebar.
2. Find **Gmail** and click **Connect**.
3. Enter your Google API key in the `api_key` field and your address in the `email` field.
4. Click **Save**. The credentials are encrypted and stored in the local database.

## What Gets Injected

When a CLI session starts, two environment variables are injected into the PTY:

| Variable | Value |
| --- | --- |
| `GMAIL_API_KEY` | Your Google API bearer token |
| `GMAIL_EMAIL` | The Gmail address |

## Using the Connector in an Agent

An agent calls the Gmail API through `connector_request`:

```
service: "gmail"
method: "GET"
path: "/gmail/v1/users/me/messages"
```

The `connector_request` tool prepends `https://gmail.googleapis.com` and adds an `Authorization: Bearer YOUR_KEY` header automatically.

## Next

## Next

- [Connectors Overview](connectors-overview) for how credentials are stored and scoped.
- [SuperBots](../superbots/superbots-overview) to grant a bot access to this connector.

## Frequently Asked Questions

### What credentials does the Gmail connector need?

Two fields: `api_key` (your Google API bearer token) and `email` (the Gmail address being accessed). The `api_key` is stored encrypted; the email address is stored in plaintext.

### Does a bot need permission to send email?

Yes. The bot must have `gmail` in its connector grant list. POST requests (sending email) are also subject to the approval gate if the bot's `approval_mode` is set to sensitive.

## Content / CMS HTML Export

```html
<p>The Gmail connector gives CLI agents and SuperBots access to the Gmail API at <code>https://gmail.googleapis.com</code>. It stores two fields: a Google API bearer token and the email address to access.</p>

<h2>Requirements</h2>
<ul>
  <li>A Google API key (OAuth bearer token) with Gmail API scopes enabled in Google Cloud.</li>
  <li>The Gmail address you want the agent to access.</li>
  <li>A SuperConsole project with the connector set up at project, org, or account scope.</li>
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
    <div data-type="step-title" class="tech-step__title">Step 2: Connect Gmail</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Find <strong>Gmail</strong>, click <strong>Connect</strong>, enter your Google API key in <code>api_key</code> and address in <code>email</code>.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Save</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Save</strong> to encrypt and store credentials in the local database.</p>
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
      <td><code>GMAIL_API_KEY</code></td>
      <td>Your Google API bearer token</td>
    </tr>
    <tr>
      <td><code>GMAIL_EMAIL</code></td>
      <td>The Gmail address</td>
    </tr>
  </tbody>
</table>

<h2>Using the Connector in an Agent</h2>
<p>An agent calls the Gmail API through <code>connector_request</code>:</p>

<pre data-filename="connector_request_gmail.json"><code>service: "gmail"
method: "GET"
path: "/gmail/v1/users/me/messages"</code></pre>

<p>The <code>connector_request</code> tool prepends <code>https://gmail.googleapis.com</code> and adds an <code>Authorization: Bearer YOUR_KEY</code> header automatically.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">What credentials does the Gmail connector need?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Two fields: api_key (your Google API bearer token) and email (the Gmail address being accessed). The api_key is stored encrypted; the email address is stored in plaintext.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does a bot need permission to send email?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. The bot must have gmail in its connector grant list. POST requests (sending email) are also subject to the approval gate if the bot's approval_mode is set to sensitive.</p>
    </div>
  </div>
</div>
```
