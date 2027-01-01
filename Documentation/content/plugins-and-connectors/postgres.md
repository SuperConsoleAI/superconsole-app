---
title: "Postgres"
subtitle: "Direct database access from agents"
seo_title: "Connect Postgres to SuperConsole Agents | SuperConsole"
slug: postgres
description: "Connect a Postgres database to SuperConsole using the Supabase connector or a direct connection string so agents can query and modify data from the terminal."
collection: plugins-and-connectors
type: how-to
order: 12
updated: 2026-10-23
status: needs-confirmation
faq:
  - q: "Does SuperConsole have a native Postgres connector?"
    a: "The connector registry includes Supabase, which provides a Postgres database with a REST API (PostgREST). For a raw Postgres connection string, agents can read the SUPABASE_URL and related env vars and use a psql or pg client in the terminal."
---

SuperConsole doesn't have a dedicated raw Postgres connector in the current registry, but you can reach a Postgres-backed database through the Supabase connector. Supabase exposes your Postgres database through a PostgREST API and injects the service role key and database URL as environment variables.

## Supabase Connector

The Supabase connector stores two fields:

| Field | Env var | Description |
| --- | --- | --- |
| `service_role_key` | `SUPABASE_SERVICE_ROLE_KEY` | Service role JWT for full database access |
| `url` | `SUPABASE_URL` | Your Supabase project URL |

### Connect

1. Open **Settings > Connectors** in the project sidebar.
2. Find **Supabase** and click **Connect**.
3. Enter your service role key and project URL from the Supabase dashboard under **Project Settings > API**.
4. Click **Save**.

### Using connector_request

```
service: "supabase"
method: "GET"
path: "/rest/v1/orders"
query: { "select": "*" }
```

The tool adds `apikey: YOUR_SERVICE_ROLE_KEY` and `Authorization: Bearer YOUR_SERVICE_ROLE_KEY`, then calls `{SUPABASE_URL}/rest/v1/orders`.

## Direct psql Access

If you need a direct `psql` connection, add the Postgres connection string as an environment variable at project scope. Agents running in the PTY session can then call `psql $DATABASE_URL` directly.

> **Note:** A dedicated raw Postgres connector entry is not yet in the registry. This page will be updated when one is added.

## Next

- [Connectors Overview](connectors-overview) for credential storage details.
- [Environment Variables](../configuration/environment-variables) to set a raw connection string at project scope.

## Frequently Asked Questions

### Does SuperConsole have a native Postgres connector?
The connector registry includes Supabase, which provides a Postgres database with a REST API (PostgREST). For a raw Postgres connection string, agents can read the `SUPABASE_URL` and related environment variables and use a `psql` or `pg` client in the terminal.

## Content / CMS HTML Export

```html
<p>SuperConsole connects to Postgres-backed databases through the Supabase connector. Supabase exposes your Postgres database through a PostgREST API and injects the service role key and database URL as environment variables into your sessions.</p>

<h2>Supabase Connector</h2>
<p>The Supabase connector stores two primary connection parameters:</p>

<table>
  <thead>
    <tr>
      <th>Field</th>
      <th>Environment Variable</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>service_role_key</code></td>
      <td><code>SUPABASE_SERVICE_ROLE_KEY</code></td>
      <td>Service role JWT for administrative database access</td>
    </tr>
    <tr>
      <td><code>url</code></td>
      <td><code>SUPABASE_URL</code></td>
      <td>Your Supabase project URL</td>
    </tr>
  </tbody>
</table>

<h2>Connect</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Connectors Settings</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Open <strong>Settings &gt; Connectors</strong> in the project sidebar.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Enter Supabase Credentials</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Find <strong>Supabase</strong>, click <strong>Connect</strong>, and enter your service role key and project URL from <strong>Project Settings &gt; API</strong> in the Supabase dashboard.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Save</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Save</strong> to encrypt and store the credentials.</p>
    </div>
  </div>
</div>

<h2>Using connector_request</h2>
<pre data-filename="connector_request_postgres.json"><code>service: "supabase"
method: "GET"
path: "/rest/v1/orders"
query: { "select": "*" }</code></pre>

<p>The tool adds <code>apikey: YOUR_SERVICE_ROLE_KEY</code> and <code>Authorization: Bearer YOUR_SERVICE_ROLE_KEY</code>, then calls <code>{SUPABASE_URL}/rest/v1/orders</code>.</p>

<h2>Direct psql Access</h2>
<p>If your workflow requires a direct <code>psql</code> connection, configure the Postgres connection string as an environment variable at project scope. Agents in the terminal can then execute <code>psql $DATABASE_URL</code> directly.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Does SuperConsole have a native Postgres connector?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The connector registry includes Supabase, which provides a Postgres database with a REST API (PostgREST). For a raw Postgres connection string, agents can read the SUPABASE_URL and related env vars and use a psql or pg client in the terminal.</p>
    </div>
  </div>
</div>
```
