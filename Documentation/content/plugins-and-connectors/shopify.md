---
title: "Shopify"
subtitle: "Admin API access for your store"
seo_title: "Connect Shopify to SuperConsole Agents | SuperConsole"
slug: shopify
description: "Connect a Shopify Admin API access token and your shop domain to SuperConsole so agents can read orders, products, and customers through the Admin REST API."
collection: plugins-and-connectors
type: how-to
order: 11
updated: 2026-10-23
status: verified
faq:
  - q: "Where do I get a Shopify Admin API access token?"
    a: "Create a custom app in your Shopify admin under Settings > Apps and sales channels. The app will give you an Admin API access token once you configure its permissions."
  - q: "What API version does the connector use?"
    a: "The base URL is set to https://{shop_domain}/admin/api/2024-01, so requests target the 2024-01 API version."
---

The Shopify connector targets the Admin REST API at `https://{shop_domain}/admin/api/2024-01`. It stores an Admin API access token and your shop domain, and injects both as environment variables.

## Requirements

- A Shopify store.
- An Admin API access token from a custom app. In your Shopify admin, go to **Settings > Apps and sales channels > Develop apps**, create a custom app, and configure the API scopes you need.
- Your shop domain (such as `my-store.myshopify.com`).

## Connect

1. Open **Settings > Connectors** in the project sidebar.
2. Find **Shopify** and click **Connect**.
3. Enter the Admin API access token in the `api_key` field.
4. Enter your store domain (such as `my-store.myshopify.com`) in the `shop_domain` field.
5. Click **Save**.

## What Gets Injected

| Variable | Value |
| --- | --- |
| `SHOPIFY_API_KEY` | Your Admin API access token |
| `SHOPIFY_SHOP_DOMAIN` | Your shop domain |

## Using connector_request

```
service: "shopify"
method: "GET"
path: "/orders.json"
query: { "status": "open" }
```

The tool adds `X-Shopify-Access-Token: YOUR_TOKEN` and calls `https://my-store.myshopify.com/admin/api/2024-01/orders.json`.

## Next

## Next

- [Connectors Overview](connectors-overview) for the scope cascade and approval gate.

## Frequently Asked Questions

### Where do I get a Shopify Admin API access token?

Create a custom app in your Shopify admin under **Settings > Apps and sales channels**. The app will provide an Admin API access token once you configure its permissions.

### What API version does the connector use?

The base URL is set to `https://{shop_domain}/admin/api/2024-01`, targeting the 2024-01 API version.

## Content / CMS HTML Export

```html
<p>The Shopify connector targets the Admin REST API at <code>https://{shop_domain}/admin/api/2024-01</code>. It stores an Admin API access token and your shop domain, and injects both as environment variables.</p>

<h2>Requirements</h2>
<ul>
  <li>A Shopify store.</li>
  <li>An Admin API access token from a custom app (<strong>Settings &gt; Apps and sales channels &gt; Develop apps</strong>).</li>
  <li>Your shop domain (such as <code>my-store.myshopify.com</code>).</li>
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
    <div data-type="step-title" class="tech-step__title">Step 2: Enter Store Credentials</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Find <strong>Shopify</strong>, click <strong>Connect</strong>, enter the Admin API access token in <code>api_key</code> and store domain in <code>shop_domain</code>.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Save</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Save</strong> to encrypt and store the credentials.</p>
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
      <td><code>SHOPIFY_API_KEY</code></td>
      <td>Your Admin API access token</td>
    </tr>
    <tr>
      <td><code>SHOPIFY_SHOP_DOMAIN</code></td>
      <td>Your shop domain</td>
    </tr>
  </tbody>
</table>

<h2>Using connector_request</h2>
<pre data-filename="connector_request_shopify.json"><code>service: "shopify"
method: "GET"
path: "/orders.json"
query: { "status": "open" }</code></pre>

<p>The tool adds <code>X-Shopify-Access-Token: YOUR_TOKEN</code> and calls <code>https://my-store.myshopify.com/admin/api/2024-01/orders.json</code>.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Where do I get a Shopify Admin API access token?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Create a custom app in your Shopify admin under Settings > Apps and sales channels. The app will give you an Admin API access token once you configure its permissions.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">What API version does the connector use?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The base URL is set to https://{shop_domain}/admin/api/2024-01, so requests target the 2024-01 API version.</p>
    </div>
  </div>
</div>
```
