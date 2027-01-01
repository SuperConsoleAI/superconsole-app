---
title: "Credential Redaction"
subtitle: "Keeping secrets hidden from model context"
seo_title: "Credential Redaction in SuperConsole | SuperConsole"
slug: credential-redaction
description: "Learn how SuperConsole protects API keys and tokens: proxy injection, context redaction, sanitized audit logs, and secure keychain storage for all tools."
collection: superbots
type: concept
order: 7
updated: 2026-10-22
status: verified
faq:
  - q: "Does an AI model ever see my raw API keys in prompt messages?"
    a: "No. SuperConsole keeps secrets in secure local storage and injects them only at the network transport layer when executing requests."
  - q: "What happens if an API response contains a sensitive token?"
    a: "SuperConsole sanitizes response bodies before passing tool outputs back to the model or writing entries to the audit log."
  - q: "How do SuperBots access third-party services like GitHub or Linear?"
    a: "Bots call the connector_request tool specifying service name and endpoint. SuperConsole proxies the request and adds authorization headers."
---

SuperConsole implements credential redaction so that private API tokens, authentication headers, and database connection strings do not appear in model context or prompt histories.

## The Secret Isolation Architecture

Traditional agent frameworks often supply API keys directly to the language model inside system prompts or environment dumps. SuperConsole isolates secrets using a local proxy architecture:

```text
Language Model (Bot)
     │
     │ 1. Calls connector_request(service="github", path="/issues")
     ▼
SuperConsole Rust Core (Local Machine)
     │
     │ 2. Retrieves decrypted secret from local secure storage
     │ 3. Attaches "Authorization: Bearer <TOKEN>" header
     ▼
External API (api.github.com)
     │
     │ 4. Receives raw response
     ▼
SuperConsole Redaction Engine
     │
     │ 5. Sanitizes auth headers and known secret patterns
     ▼
Language Model (Receives sanitized data payload)
```

## 1. Prompt Context Insulation

When SuperConsole seeds context for a SuperBot, it explicitly communicates which services are available without exposing authentication material:

```text
# Connected tools

Credentials are injected by SuperConsole; you never see them: github, linear, slack.
```

The model knows which capabilities exist and how to formulate requests without handling credentials directly.

## 2. Secure Local Storage

All API keys, provider secrets, and personal access tokens reside in:

- **Operating System Keychain**: Used for sensitive account credentials and encryption keys.
- **Project SQLite Database**: Stored locally on disk in `localdb`, protected by operating system file permissions.
- **Turso User Database**: Encrypted locally before syncing if you connect your personal database mirror.

Credentials remain on your local device and are not uploaded to central telemetry or third-party servers.

## 3. Sanitized Audit Logs and History

When actions run:

- Request headers containing `Authorization`, `Cookie`, or `X-Api-Key` are replaced with `[REDACTED]` prior to logging.
- Session compaction summaries and inbox notification cards display sanitized payloads.
- Bot actions recorded to the project audit trail preserve a verifiable record of activity while keeping your tokens protected.

## Content / CMS HTML Export

```html
<p>SuperConsole automatically intercepts and masks sensitive credentials across LLM prompts, agent context files, and audit records to safeguard your infrastructure.</p>

<h2>Multi-Layer Credential Protection</h2>
<ul>
  <li><strong>Injected Tool Context:</strong> SuperConsole informs agents of available capabilities (such as GitHub, Slack, Linear) while keeping authentication tokens in secure OS storage.</li>
  <li><strong>Automated Masking:</strong> HTTP headers and request parameters matching tokens, cookies, or secrets are replaced with <code>[REDACTED]</code> prior to logging.</li>
  <li><strong>Local-Only Secrets:</strong> Credentials reside exclusively in your operating system Keychain and encrypted local database, never uploaded to third-party telemetry.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Do SuperBots have access to raw API keys?" data-open="false">
    <p>No. SuperConsole injects tool capabilities without exposing raw authentication secrets, executing external API requests on the bot's behalf.</p>
  </div>
  <div data-type="accordion-item" data-title="Where are third-party connector credentials stored?" data-open="false">
    <p>Credentials reside in your system Keychain and encrypted local database tables, protected by OS-level file permissions.</p>
  </div>
  <div data-type="accordion-item" data-title="Are credentials masked in inbox notifications and logs?" data-open="false">
    <p>Yes. Sensitive headers like Authorization, Cookie, and X-Api-Key are automatically scrubbed and replaced with [REDACTED] before display.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/your-data/where-connector-credentials-live">Where Connector Credentials Live</a>: Security architecture.</li>
  <li><a href="/docs/your-data/encryption-at-rest">Encryption at Rest</a>: Data protection guarantees.</li>
  <li><a href="/docs/superbots/approval-gates">Approval Gates</a>: Sensitive action authorization.</li>
</ul>
```
