---
title: "Encryption at Rest (AES-256-GCM, No Keychain Prompts)"
subtitle: "Prompt-free encryption for your credentials"
seo_title: "AES-256-GCM Encryption at Rest in App | SuperConsole"
slug: encryption-at-rest
description: "Learn how SuperConsole secures credentials with AES-256-GCM encryption and in-memory key derivation, running background agent tasks without system popups."
collection: your-data
type: concept
order: 8
updated: 2026-10-22
status: verified
faq:
  - q: "Why doesn't SuperConsole trigger macOS Keychain prompts?"
    a: "SuperConsole derives its encryption keys in memory on launch using HKDF-SHA256, so background cron jobs and agent tasks run without system dialog interruptions."
  - q: "What cipher is used to encrypt my stored API keys?"
    a: "SuperConsole uses authenticated AES-256-GCM encryption for all stored LLM keys, connector secrets and database tokens."
  - q: "Are unencrypted API keys stored on disk?"
    a: "No. Secrets are encrypted before writing to the local database, and decrypted into process memory only when an active session requires them."
---

SuperConsole secures sensitive credentials, API keys and database tokens using authenticated AES-256-GCM encryption. It derives keys in memory, allowing your background jobs and terminal agents to run without macOS system popups.

## How Encryption Works

When you enter an API key, database password or connector token, SuperConsole encrypts the value before saving it to your local SQLite database:

- **Authenticated Cipher**: Secrets are encrypted using **AES-256-GCM**, providing both confidentiality and integrity verification.
- **In-Memory Key Derivation**: On startup, SuperConsole derives an encryption key in RAM using HKDF-SHA256 based on application seeds and machine parameters.
- **Encrypted Tables**: Encrypted ciphertext and unique initialization vectors (IVs) are stored in tables such as `account_llm_keys`, `project_llm_keys` and `cloud_identity`.
- **Runtime Decryption**: Credentials decrypt only when needed: injected into a terminal PTY session environment or passed to an outgoing model request. Unencrypted secrets are not written to cache tables.

## No System Authorization Prompts

Automated agentic workflows often run in the background as scheduled cron jobs, webhook listeners or multi-agent loops.

Desktop applications that rely on system credential dialogs frequently pause execution to ask for password confirmation, stalling background runs when you are away from your desk. By managing authenticated encryption keys in memory, SuperConsole allows your scheduled jobs and autonomous bots to execute smoothly without system interruptions.

## Multi-Device and Companion Security

The key derivation and decryption logic matches across the desktop backend and the companion gateway. When you connect a mobile companion device, the gateway can securely inject credentials into streaming terminal sessions without storing secrets on secondary devices.

## Redaction in Logs and Alerts

Even while held in memory, sensitive tokens are guarded against accidental exposure:

- Command logs, chat messages and compaction summaries automatically mask strings matching patterns such as `sk-*`, `ghp_*` and `Bearer` authentication headers.
- Approval prompts surfaced in desktop cards, mobile inbox items and Telegram messages display masked values, allowing you to verify the destination without exposing raw tokens on screen.

## Frequently Asked Questions

### Why doesn't SuperConsole trigger macOS Keychain prompts?
SuperConsole derives its encryption keys in memory on launch using HKDF-SHA256, so background cron jobs and agent tasks run without system dialog interruptions.

### What cipher is used to encrypt my stored API keys?
SuperConsole uses authenticated AES-256-GCM encryption for all stored LLM keys, connector secrets and database tokens.

### Are unencrypted API keys stored on disk?
No. Secrets are encrypted before writing to the local database, and decrypted into process memory only when an active session requires them.

## Next

- [Where Connector Credentials Live](/your-data/where-connector-credentials-live): How connector tokens are stored.
- [Bring Your Own Keys (BYOK) for LLM Providers](/your-data/byok-llm-providers): Add direct model keys.
- [Privacy & Security (local-first, AES-256-GCM, no Keychain)](/help/privacy-and-security): Security overview.

## Content / CMS HTML Export

```html
<p>SuperConsole secures sensitive credentials, API keys, and database tokens using authenticated AES-256-GCM encryption with in-memory key derivation, eliminating desktop authorization dialogs during automated agent execution.</p>

<h2>How Encryption Works</h2>
<p>When you enter an API key, database password, or connector token, SuperConsole encrypts the value before saving it to your local SQLite database:</p>
<ul>
  <li><strong>Authenticated Cipher:</strong> Secrets are encrypted using <strong>AES-256-GCM</strong>, providing both confidentiality and cryptographic integrity verification.</li>
  <li><strong>In-Memory Key Derivation:</strong> On startup, SuperConsole derives an encryption key in RAM using HKDF-SHA256 based on application seeds and machine parameters.</li>
  <li><strong>Encrypted Tables:</strong> Encrypted ciphertext and unique initialization vectors (IVs) are stored in secure credential and cloud identity tables.</li>
  <li><strong>Runtime Decryption:</strong> Credentials decrypt only when needed: injected into a terminal PTY session environment or passed to an outgoing model request. Unencrypted secrets are never written to disk caches.</li>
</ul>

<h2>Zero System Authorization Prompts</h2>
<p>Automated agentic workflows often run in the background as scheduled cron jobs, webhook listeners, or multi-agent loops.</p>
<p>Desktop applications that rely on system credential dialogs frequently pause execution to ask for password confirmation, stalling background runs when you are away from your desk. By managing authenticated encryption keys in memory, SuperConsole allows your scheduled jobs and autonomous bots to execute smoothly without system interruptions.</p>

<h2>Multi-Device and Companion Security</h2>
<p>The key derivation and decryption logic matches across the desktop backend and the companion gateway. When you connect a mobile companion device, the gateway can securely inject credentials into streaming terminal sessions without storing secrets on secondary devices.</p>

<h2>Redaction in Logs and Alerts</h2>
<p>Even while held in memory, sensitive tokens are guarded against accidental exposure:</p>
<ul>
  <li>Command logs, chat messages, and compaction summaries automatically mask strings matching patterns such as <code>sk-*</code>, <code>ghp_*</code>, and <code>Bearer</code> authentication headers.</li>
  <li>Approval prompts surfaced in desktop cards, mobile inbox items, and Telegram messages display masked values, allowing you to verify destinations without exposing raw tokens on screen.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Why doesn't SuperConsole trigger macOS Keychain prompts?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>SuperConsole derives its encryption keys in memory on launch using HKDF-SHA256, so background cron jobs and agent tasks run without system dialog interruptions.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">What cipher is used to encrypt my stored API keys?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>SuperConsole uses authenticated AES-256-GCM encryption for all stored LLM keys, connector secrets and database tokens.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Are unencrypted API keys stored on disk?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. Secrets are encrypted before writing to the local database, and decrypted into process memory only when an active session requires them.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/your-data/where-connector-credentials-live">Connector Credentials Storage</a>: How connector tokens are stored.</li>
  <li><a href="/docs/your-data/byok-llm-providers">Bring Your Own Keys</a>: Add direct model keys.</li>
  <li><a href="/docs/help/privacy-and-security">Privacy &amp; Security</a>: Comprehensive platform security overview.</li>
</ul>
```
