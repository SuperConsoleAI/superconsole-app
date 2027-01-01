---
title: "Stripe"
subtitle: "Billing and payment API access"
seo_title: "Connect Stripe to SuperConsole Agents | SuperConsole"
slug: stripe
description: "Connect a Stripe secret key to SuperConsole so CLI agents can query charges, subscriptions, and customers through the Stripe API at https://api.stripe.com."
collection: plugins-and-connectors
type: how-to
order: 9
updated: 2026-10-23
status: verified
faq:
  - q: "Should I use a test key or a live key?"
    a: "Use a restricted live key or a test key depending on what your agents need to do. A restricted key limits what the token can access, which is a good idea for automated agent access."
  - q: "Are Stripe write calls subject to approval?"
    a: "Yes. POST and other non-GET requests through connector_request are classified as sensitive writes. If the SuperBot's approval_mode is set to sensitive, those calls wait for your confirmation."
---

The Stripe connector stores a Stripe secret key and makes it available to agents through `STRIPE_API_KEY` and `connector_request` calls to `https://api.stripe.com`.

## Requirements

- A Stripe secret key (`sk_live_...` or `sk_test_...`). Restricted keys are recommended for automated agent access.
- A SuperConsole project open on your Mac.

## Connect

1. Open **Settings > Connectors** in the project sidebar.
2. Find **Stripe** and click **Connect**.
3. Paste your secret key into the `api_key` field.
4. Click **Save**. The key is encrypted with AES-256-GCM and stored in the local database.

## What Gets Injected

| Variable | Value |
| --- | --- |
| `STRIPE_API_KEY` | Your Stripe secret key |

## Using connector_request

```
service: "stripe"
method: "GET"
path: "/v1/customers"
query: { "limit": "10" }
```

The tool adds `Authorization: Bearer YOUR_KEY` and calls `https://api.stripe.com/v1/customers`.

## Next

## Next

- [Connectors Overview](connectors-overview) for credential storage and approval gate details.
- [SuperBots](../superbots/superbots-overview) to set up a bot that monitors Stripe events.

## Frequently Asked Questions

### Should I use a test key or a live key?

Use a restricted live key or a test key depending on what your agents need to do. A restricted key limits what the token can access, which is a good practice for automated agent access.

### Are Stripe write calls subject to approval?

Yes. POST and other non-GET requests through `connector_request` are classified as sensitive writes. If the SuperBot's `approval_mode` is set to sensitive, those calls wait for your confirmation.

## Content / CMS HTML Export

```html
<p>The Stripe connector stores a Stripe secret key and makes it available to agents through <code>STRIPE_API_KEY</code> and <code>connector_request</code> calls to <code>https://api.stripe.com</code>.</p>

<h2>Requirements</h2>
<ul>
  <li>A Stripe secret key (<code>sk_live_...</code> or <code>sk_test_...</code>). Restricted keys are recommended for automated agent access.</li>
  <li>A SuperConsole project open on your Mac.</li>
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
    <div data-type="step-title" class="tech-step__title">Step 2: Enter API Key</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Find <strong>Stripe</strong>, click <strong>Connect</strong>, and paste your secret key into the <code>api_key</code> field.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Save</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Save</strong>. The key is encrypted with AES-256-GCM and stored in the local database.</p>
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
      <td><code>STRIPE_API_KEY</code></td>
      <td>Your Stripe secret key</td>
    </tr>
  </tbody>
</table>

<h2>Using connector_request</h2>
<pre data-filename="connector_request_stripe.json"><code>service: "stripe"
method: "GET"
path: "/v1/customers"
query: { "limit": "10" }</code></pre>

<p>The tool adds <code>Authorization: Bearer YOUR_KEY</code> and calls <code>https://api.stripe.com/v1/customers</code>.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Should I use a test key or a live key?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Use a restricted live key or a test key depending on what your agents need to do. A restricted key limits what the token can access, which is a good idea for automated agent access.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Are Stripe write calls subject to approval?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. POST and other non-GET requests through connector_request are classified as sensitive writes. If the SuperBot's approval_mode is set to sensitive, those calls wait for your confirmation.</p>
    </div>
  </div>
</div>
```
