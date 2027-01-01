---
title: "HTTP Trigger API"
subtitle: "Local webhook endpoints for jobs and commands"
seo_title: "HTTP Trigger API and Webhook Reference | SuperConsole"
slug: http-trigger-api
description: "Execute SuperConsole workspace commands and automated jobs over HTTP. Authenticate with local API tokens and integrate with external webhooks or scripts."
collection: reference
type: reference
order: 1
updated: 2026-10-23
status: verified
faq:
  - q: "Where do I find my HTTP trigger authorization token?"
    a: "Your token is generated automatically on first run and stored in the api_tokens table under http_trigger. You can copy it directly from your Remote Access settings."
  - q: "Can I trigger jobs using a GET request in my browser?"
    a: "No. The trigger endpoint requires an HTTP POST request carrying either a JSON body or a valid webhook path with an authorization header."
  - q: "Can another device on my local network trigger jobs?"
    a: "Yes. The daemon binds to 0.0.0.0 by default, so any device on your local network that presents a valid Bearer token can reach the trigger endpoint."
---

The HTTP Trigger API lets external scripts, webhooks, and CI runners execute commands inside a SuperConsole workspace or run predefined automation jobs over local HTTP.

The trigger listener runs inside the desktop app daemon on port 7331 by default. You can change this port in Settings under **Remote Access**.

## Authentication

Every trigger request must include your local API token using either the `Authorization` header or the custom `x-superconsole-token` header:

```http
Authorization: Bearer YOUR_TRIGGER_TOKEN
```

or

```http
x-superconsole-token: YOUR_TRIGGER_TOKEN
```

Unauthenticated requests return `401 Unauthorized` with a JSON error payload.

## Endpoints

### Run a Workspace Command

Execute a shell command inside a specified workspace directory:

```http
POST /api/trigger
Content-Type: application/json
Authorization: Bearer YOUR_TRIGGER_TOKEN

{
  "workspace": "my-project",
  "command": "git pull && npm test"
}
```

#### Response

```json
{
  "ok": true,
  "output": "All 42 tests passed."
}
```

If the workspace name does not match any open or saved workspace, the endpoint returns `404 Not Found`. If the command fails to execute, it returns `500 Internal Server Error`.

### Trigger a Scheduled Job

Trigger an existing automation job immediately by ID:

```http
POST /api/trigger
Content-Type: application/json
Authorization: Bearer YOUR_TRIGGER_TOKEN

{
  "job_id": 4
}
```

You can also use the shorthand URL path without a JSON body:

```http
POST /api/webhooks/4
Authorization: Bearer YOUR_TRIGGER_TOKEN
```

#### Response

```json
{
  "ok": true,
  "job_id": 4,
  "message": "Automation triggered successfully"
}
```

If the specified job belongs to a different device and has not been claimed locally, the server returns `403 Forbidden`.

## Frequently Asked Questions

### Where do I find my HTTP trigger authorization token?
Your token is generated automatically on first run and stored in the api_tokens table under http_trigger. You can copy it directly from your Remote Access settings.

### Can I trigger jobs using a GET request in my browser?
No. The trigger endpoint requires an HTTP POST request carrying either a JSON body or a valid webhook path with an authorization header.

### Can another device on my local network trigger jobs?
Yes. The daemon binds to 0.0.0.0 by default, so any device on your local network that presents a valid Bearer token can reach the trigger endpoint.

## Next- Learn how to trigger tasks with curl in [trigger a job with an HTTP webhook](/recipes/trigger-a-job-with-an-http-webhook).
- See other daemon routes in [companion gateway endpoints](/reference/companion-gateway-endpoints).
- Review cron patterns in [cron expression reference](/reference/cron-expression-reference).
- Inspect token schemas in [database tables](/reference/database-tables).

## Content / CMS HTML Export

```html
<p>The HTTP Trigger API lets external scripts, webhooks, and CI runners execute commands inside a SuperConsole workspace or run predefined automation jobs over local HTTP.</p>

<p>The trigger listener runs inside the desktop app daemon on port <code>7331</code> by default. You can change this port in Settings under <strong>Remote Access</strong>.</p>

<h2>Authentication</h2>
<p>Every trigger request must include your local API token using either the <code>Authorization</code> header or the custom <code>x-superconsole-token</code> header:</p>

<pre data-filename="HTTP Headers"><code>Authorization: Bearer YOUR_TRIGGER_TOKEN
x-superconsole-token: YOUR_TRIGGER_TOKEN</code></pre>

<div data-type="info-card" class="tech-callout tech-callout--info" role="note">
  <div class="tech-callout__content">
    <p>Unauthenticated requests return <code>401 Unauthorized</code> with a JSON error payload.</p>
  </div>
</div>

<h2>Endpoints</h2>

<h3>Run a Workspace Command</h3>
<p>Execute a shell command inside a specified workspace directory:</p>

<pre data-filename="POST /api/trigger"><code>POST /api/trigger
Content-Type: application/json
Authorization: Bearer YOUR_TRIGGER_TOKEN

{
  "workspace": "my-project",
  "command": "git pull && npm test"
}</code></pre>

<pre data-filename="Response (200 OK)"><code>{
  "ok": true,
  "output": "All 42 tests passed."
}</code></pre>

<h3>Trigger a Scheduled Job</h3>
<p>Trigger an existing automation job immediately by ID:</p>

<pre data-filename="POST /api/trigger"><code>POST /api/trigger
Content-Type: application/json
Authorization: Bearer YOUR_TRIGGER_TOKEN

{
  "job_id": 4
}</code></pre>

<pre data-filename="Response (200 OK)"><code>{
  "ok": true,
  "job_id": 4,
  "message": "Automation triggered successfully"
}</code></pre>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Where do I find my HTTP trigger authorization token?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Your token is generated automatically on first run and stored in the api_tokens table under http_trigger. You can copy it directly from your Remote Access settings.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I trigger jobs using a GET request in my browser?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. The trigger endpoint requires an HTTP POST request carrying either a JSON body or a valid webhook path with an authorization header.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can another device on my local network trigger jobs?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. The daemon binds to 0.0.0.0 by default, so any device on your local network that presents a valid Bearer token can reach the trigger endpoint.</p>
    </div>
  </div>
</div>
```
