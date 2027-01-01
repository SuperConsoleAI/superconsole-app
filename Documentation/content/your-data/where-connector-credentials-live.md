---
title: "Where Connector Credentials Live"
subtitle: "Local credential storage with off-platform opt-in"
seo_title: "Where Connector Credentials Live in App | SuperConsole"
slug: where-connector-credentials-live
description: "Understand where connector credentials live in SuperConsole: encrypted locally by default, with off-platform synchronization to your own Turso database."
collection: your-data
type: concept
order: 5
updated: 2026-10-22
status: verified
faq:
  - q: "Where does SuperConsole store my connector secrets?"
    a: "Secrets are encrypted with AES-256-GCM and stored in your local SQLite database on your Mac. They do not leave your device unless you enable cloud sync."
  - q: "What does off-platform opt-in mean?"
    a: "Off-platform opt-in allows you to synchronize encrypted connector credentials to your own Turso database or team organization rather than keeping them local-only."
  - q: "Are connector tokens visible in notifications and logs?"
    a: "No. Sensitive patterns like Bearer tokens and API keys are automatically masked before appearing in notifications, inbox entries or audit logs."
---

Connectors allow SuperBots and terminal sessions to interact with third-party developer tools, cloud infrastructure and external APIs. SuperConsole stores these credentials locally by default, with opt-in synchronization to your own database.

## Local Storage by Default

When you configure a connector (such as GitHub, Slack, Gmail, Stripe, Notion, Postgres or Composio), your credentials stay on your machine by default:

- Credentials are encrypted on disk using AES-256-GCM.
- Encryption keys are derived in RAM using HKDF-SHA256 based on machine parameters.
- Records are stored in `account_connectors`, `org_connectors` or `project_connectors` tables inside your local `superconsole.db`.

No connector tokens are sent to external telemetry services or hosted cloud proxies.

## Off-Platform Storage Opt-In

If you want your connectors available on secondary computers or shared across a team organization, you can opt in to off-platform storage:

- **Personal Sync (userdb)**: When you connect your own Turso database, connector rows replicate across your registered devices using encrypted replication streams.
- **Team Organizations**: In an organization workspace, connectors can be saved at organization scope so team members share database or deployment credentials.

Because off-platform storage is opt-in, you maintain control over which credentials leave your primary machine.

## Automatic Redaction

When agents call tools or produce session output, SuperConsole applies sensitive pattern redaction (`redact_sensitive_patterns`) to logs and approval prompts:

- Bearer auth tokens, `sk-*` API keys, and `ghp_*` tokens are masked.
- Approval requests display masked values so you can safely verify the action without exposing secrets on screen or in chat summaries.
- Unmasked credentials are injected only into the sandboxed process environment when execution begins.

## Frequently Asked Questions

### Where does SuperConsole store my connector secrets?
Secrets are encrypted with AES-256-GCM and stored in your local SQLite database on your Mac. They do not leave your device unless you enable cloud sync.

### What does off-platform opt-in mean?
Off-platform opt-in allows you to synchronize encrypted connector credentials to your own Turso database or team organization rather than keeping them local-only.

### Are connector tokens visible in notifications and logs?
No. Sensitive patterns like Bearer tokens and API keys are automatically masked before appearing in notifications, inbox entries or audit logs.

## Next

- [Connectors Overview](/plugins-and-connectors/connectors-overview): Full list of available services and tools.
- [Encryption at Rest (AES-256-GCM, No Keychain Prompts)](/your-data/encryption-at-rest): Encryption implementation details.
- [What Syncs and What Never Leaves Your Device](/your-data/what-syncs-and-what-never-leaves): Boundaries between synced and local data.

## Content / CMS HTML Export

```html
<p>Connectors allow SuperBots and terminal sessions to interact with third-party developer tools, cloud infrastructure, and external APIs. SuperConsole stores these credentials locally by default, with opt-in synchronization to your own database.</p>

<h2>Local Storage by Default</h2>
<p>When you configure a connector (such as GitHub, Slack, Gmail, Stripe, Notion, Postgres, or Composio), your credentials stay on your machine by default:</p>
<ul>
  <li>Credentials are encrypted on disk using AES-256-GCM.</li>
  <li>Encryption keys are derived in RAM using HKDF-SHA256 based on machine parameters.</li>
  <li>Records are stored in local credential tables inside your embedded database.</li>
</ul>

<h2>Off-Platform Storage Opt-In</h2>
<p>If you want your connectors available on secondary computers or shared across a team organization, you can opt in to off-platform storage:</p>
<ul>
  <li><strong>Personal Sync (userdb):</strong> When you connect your own Turso database, connector rows replicate across your registered devices using encrypted replication streams.</li>
  <li><strong>Team Organizations:</strong> In an organization workspace, connectors can be saved at organization scope so team members share database or deployment credentials.</li>
</ul>

<h2>Automatic Redaction</h2>
<p>When agents call tools or produce session output, SuperConsole automatically redacts sensitive patterns (Bearer tokens, API keys, and access secrets) from command logs and approval prompts.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Where does SuperConsole store my connector secrets?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Secrets are encrypted with AES-256-GCM and stored in your local SQLite database on your Mac. They do not leave your device unless you enable cloud sync.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">What does off-platform opt-in mean?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Off-platform opt-in allows you to synchronize encrypted connector credentials to your own Turso database or team organization rather than keeping them local-only.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Are connector tokens visible in notifications and logs?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. Sensitive patterns like Bearer tokens and API keys are automatically masked before appearing in notifications, inbox entries or audit logs.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/plugins-and-connectors/connectors-overview">Connectors Overview</a>: Full list of available services and tools.</li>
  <li><a href="/docs/your-data/encryption-at-rest">Encryption at Rest</a>: In-memory key derivation and cipher details.</li>
  <li><a href="/docs/your-data/what-syncs-and-what-never-leaves">What Syncs Privately</a>: Boundaries between synced and local data.</li>
</ul>
```
