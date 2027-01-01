---
title: "Trigger a Job with an HTTP Webhook"
subtitle: "Invoke workspace jobs from curl or CI scripts"
seo_title: "Trigger Workspace Jobs with an HTTP Webhook | SuperConsole"
slug: trigger-job-with-http-webhook
description: "Trigger headless jobs in SuperConsole via local HTTP webhooks. Invoke builds, audits, and agent tasks using curl, GitHub Actions, or local automation tools."
collection: recipes
type: how-to
order: 4
updated: 2026-10-22
status: verified
faq:
  - q: "What host address does the webhook server listen on?"
    a: "By default, the HTTP trigger server binds to 127.0.0.1 on your Mac, preventing unauthorized access from outside your local network."
  - q: "How is the HTTP webhook authenticated?"
    a: "Requests authenticate by passing a bearer token in the Authorization header matching your configured api_token."
  - q: "Can I pass custom runtime parameters in the webhook payload?"
    a: "Yes. The JSON body can include dynamic prompts, environment variables or target branches that override job defaults."
---

You will configure and call a local HTTP webhook endpoint to trigger an automated job inside a SuperConsole workspace using `curl`.

## Requirements

- SuperConsole running on macOS.
- An existing workspace job.
- A terminal or script capable of sending HTTP POST requests.

## Steps

1. In SuperConsole, open **Settings** on the sidebar rail and click the **API Tokens** tab.
2. Click **Generate Token**, name the token (such as `CI Automation`), and copy the generated secret key.
3. Open your workspace and click the **Jobs** tab.
4. Select the job you want to invoke and copy its numeric job ID or slug name (for example, `lint-audit`).
5. Open your terminal and send an authenticated POST request to the local SuperConsole server:
   ```bash
   curl -X POST http://127.0.0.1:4666/api/trigger \
     -H "Authorization: Bearer YOUR_API_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"job_id": "lint-audit"}'
   ```
6. The server returns a JSON response containing an execution receipt and session identifier.

## Check It Worked

The API returns HTTP status `200 OK` with `{"status": "queued", "run_id": "..."}`. In SuperConsole, the active job card updates to show running progress, and upon completion, the generated summary appears in your workspace **Inbox**.

## Next

- [HTTP Trigger API](/reference/http-trigger-api): Complete endpoint parameters and schema reference.
- [Trigger a Job from Telegram](/recipes/trigger-job-from-telegram): Invoke tasks via chat messages.
- [Scheduled Jobs](/core-features/scheduled-jobs): Manage cron jobs and automated schedules.

## Content / CMS HTML Export

```html
<p>SuperConsole lets you invoke automated jobs inside your workspace using local HTTP webhook endpoints, enabling triggers from curl, CI pipelines, and automated scripts.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole running on macOS.</li>
  <li>An existing workspace job.</li>
  <li>A terminal or script capable of sending HTTP POST requests.</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Generate API Token</h3>
    <p>In SuperConsole, open <strong>Settings</strong> on the sidebar rail and click the <strong>API Tokens</strong> tab. Click <strong>Generate Token</strong>, name the token, and copy the secret key.</p>
  </div>
  <div data-step="2">
    <h3>Locate Job Identifier</h3>
    <p>Open your workspace, click the <strong>Jobs</strong> tab, and select the target job to copy its identifier or slug (e.g., <code>lint-audit</code>).</p>
  </div>
  <div data-step="3">
    <h3>Send POST Request</h3>
    <p>Execute an authenticated HTTP POST request to your local SuperConsole trigger endpoint:</p>
    <pre data-filename="terminal"><code>curl -X POST http://127.0.0.1:4666/api/trigger \
  -H "Authorization: Bearer YOUR_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"job_id": "lint-audit"}'</code></pre>
  </div>
  <div data-step="4">
    <h3>Receive Execution Receipt</h3>
    <p>The endpoint responds with an execution receipt and active session identifier.</p>
  </div>
</div>

<h2>Verification</h2>
<p>The API returns HTTP status <code>200 OK</code> with <code>{"status": "queued", "run_id": "..."}</code>. In SuperConsole, the active job card updates to display live progress, and upon completion, the generated summary appears in your workspace <strong>Inbox</strong>.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What host address does the webhook server listen on?" data-open="false">
    <p>By default, the HTTP trigger server binds to 127.0.0.1 on your Mac, preventing unauthorized access from outside your local network.</p>
  </div>
  <div data-type="accordion-item" data-title="How is the HTTP webhook authenticated?" data-open="false">
    <p>Requests authenticate by passing a bearer token in the Authorization header matching your configured API token.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I pass custom parameters in the webhook payload?" data-open="false">
    <p>Yes. The JSON body can include dynamic prompts, environment variables, or target branches that override job defaults.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/reference/http-trigger-api">HTTP Trigger API</a>: Complete endpoint parameters and schema reference.</li>
  <li><a href="/docs/recipes/trigger-job-from-telegram">Trigger a Job from Telegram</a>: Invoke tasks via chat messages.</li>
  <li><a href="/docs/core-features/scheduled-jobs">Scheduled Jobs</a>: Manage cron jobs and automated schedules.</li>
</ul>
```
