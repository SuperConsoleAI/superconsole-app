---
title: "Privacy and Security"
subtitle: "Local-first storage and AES-256 encryption"
seo_title: "Privacy and Security Architecture Guide | SuperConsole"
slug: privacy-and-security
description: "Learn about SuperConsole's local-first privacy model, AES-256-GCM encryption at rest, zero-keychain design, and secure off-platform sync with Turso userdb."
collection: help
type: concept
order: 3
updated: 2026-10-23
status: verified
faq:
  - q: "Does SuperConsole send my source code to proprietary backend servers?"
    a: "No. SuperConsole does not operate an intermediate data collection server. Requests travel directly between your machine and your chosen model providers."
  - q: "Why doesn't SuperConsole use the macOS Keychain for API keys?"
    a: "SuperConsole avoids intrusive OS Keychain confirmation dialogs by deriving a persistent encryption key via HKDF from your machine identifier and application salt."
  - q: "Are secret environment variables exposed in session logs?"
    a: "No. Values flagged as secrets are masked in UI logs, approval prompts, and mobile notification alerts."
---

SuperConsole is engineered around a local-first security model. Your source code, workspace configuration, conversation history, and credentials reside on your own computer rather than in a hosted multi-tenant cloud service.

When you configure optional synchronization or external integrations, data handling follows cryptographic boundaries that ensure you maintain total ownership of your files.

## Local-First Architecture

By default, SuperConsole communicates only with the services you explicitly configure:

- **Local database:** Configuration settings, token rollups, and workspace references are stored in an embedded SQLite database on your Mac.
- **Direct provider connections:** Prompts and API requests are sent directly from your desktop to model providers (such as Anthropic, OpenAI, or Google) without passing through proxy servers.
- **Zero telemetries:** SuperConsole does not collect usage analytics or upload session transcripts.

## Cryptography and Key Management

Sensitive data (including LLM provider keys, connector OAuth tokens, and secret environment variables) is protected at rest using standard cryptography.

### AES-256-GCM Encryption

All secret values written to the local SQLite database or synced to your cloud database are encrypted using AES-256-GCM authenticated encryption. Each encrypted payload carries a unique initialization vector (IV) to prevent replay attacks and pattern recognition.

### Zero-Keychain Key Derivation

Traditional desktop developer utilities frequently trigger disruptive macOS Keychain permission prompts whenever background daemons or terminal shells request a key.

To avoid repetitive authorization dialogs without sacrificing cryptographic strength, SuperConsole uses HKDF (HMAC-based Extract-and-Expand Key Derivation Function) with SHA-256. The master key derives deterministically from your unique hardware identifier combined with a protected application salt stored in local application support files.

## Secure Cloud Synchronization

When you enable multi-device sync, SuperConsole links directly to your personal Turso database (`userdb`):

- **Encrypted over the wire:** Secret fields remain encrypted with AES-256-GCM before transmission.
- **Direct connection:** Replication occurs directly between your client devices and your Turso database over TLS.
- **No shared infrastructure:** SuperConsole does not maintain a centralized database containing your credentials.

## Approval Gates and Credential Masking

Autonomous agents and background SuperBots operate within defined security constraints:

- **Approval gates:** Destructive tool calls (such as file deletions or arbitrary shell executions) halt until you grant permission.
- **Credential masking:** Secret environment variables are masked in session logs, terminal scrollbacks, and remote push notifications.

## Frequently Asked Questions

### Does SuperConsole send my source code to proprietary backend servers?
No. SuperConsole does not operate an intermediate data collection server. Requests travel directly between your machine and your chosen model providers.

### Why doesn't SuperConsole use the macOS Keychain for API keys?
SuperConsole avoids intrusive OS Keychain confirmation dialogs by deriving a persistent encryption key via HKDF from your machine identifier and application salt.

### Are secret environment variables exposed in session logs?
No. Values flagged as secrets are masked in UI logs, approval prompts, and mobile notification alerts.

## Next- Review cryptographic specifications in [encryption at rest](/your-data/encryption-at-rest).
- Understand credential storage in [where connector credentials live](/your-data/where-connector-credentials-live-local-always-off-platform-opt-in-userdb).
- Inspect database table structures in [database tables](/reference/database-tables).
- Resolve configuration issues in [troubleshooting](/help/troubleshooting).

## Content / CMS HTML Export

```html
<p>SuperConsole is engineered around a local-first security model. Your source code, workspace configuration, conversation history, and credentials reside on your own computer rather than in a hosted multi-tenant cloud service.</p>

<h2>Local-First Architecture</h2>
<ul>
  <li><strong>Local database:</strong> Configuration settings, token rollups, and workspace references are stored in an embedded SQLite database on your Mac.</li>
  <li><strong>Direct provider connections:</strong> Prompts and API requests are sent directly from your desktop to model providers (such as Anthropic, OpenAI, or Google) without passing through proxy servers.</li>
  <li><strong>Zero telemetries:</strong> SuperConsole does not collect usage analytics or upload session transcripts.</li>
</ul>

<h2>Cryptography and Key Management</h2>

<h3>AES-256-GCM Encryption</h3>
<p>All secret values written to the local SQLite database or synced to your cloud database are encrypted using AES-256-GCM authenticated encryption with unique initialization vectors.</p>

<h3>Zero-Keychain Key Derivation</h3>
<p>SuperConsole avoids disruptive OS Keychain permission prompts by deriving encryption keys deterministically via HKDF (SHA-256) from your hardware identifier and a local protected salt.</p>

<h2>Approval Gates and Credential Masking</h2>
<div data-type="info-card" class="tech-callout tech-callout--info" role="note">
  <div class="tech-callout__content">
    <p>Destructive tool calls halt until explicitly approved, and secret environment variables are automatically masked in all terminal scrollbacks, logs, and mobile alerts.</p>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Does SuperConsole send my source code to proprietary backend servers?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. SuperConsole does not operate an intermediate data collection server. Requests travel directly between your machine and your chosen model providers.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Why doesn't SuperConsole use the macOS Keychain for API keys?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>SuperConsole avoids intrusive OS Keychain confirmation dialogs by deriving a persistent encryption key via HKDF from your machine identifier and application salt.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Are secret environment variables exposed in session logs?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. Values flagged as secrets are masked in UI logs, approval prompts, and mobile notification alerts.</p>
    </div>
  </div>
</div>
```
