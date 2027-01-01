---
title: "Your Data Belongs to You"
subtitle: "Data ownership and local storage principles"
seo_title: "Your Data Belongs to You in SuperConsole | SuperConsole"
slug: your-data-belongs-to-you
description: "Learn how SuperConsole protects data ownership with local SQLite storage, bring-your-own-database sync, zero forced cloud accounts, and RAM key derivation."
collection: your-data
type: concept
order: 1
updated: 2026-10-22
status: verified
faq:
  - q: "Does SuperConsole store my codebase on external servers?"
    a: "No. Your workspaces, local files and SQLite database live directly on your Mac. Cloud synchronization to your own Turso database is opt-in."
  - q: "What is the difference between centraldb and userdb?"
    a: "Centraldb holds basic team identity and catalog records. Userdb is your own Turso database that mirrors your local database for true cross-device synchronization."
  - q: "Can I use SuperConsole without creating an account?"
    a: "Yes. You can run SuperConsole locally on your Mac with no account registration, no telemetry and no external cloud services."
---

SuperConsole is designed around a simple principle: your data belongs to you. Your project code, local configurations, database records and model keys stay on your hardware unless you choose to replicate them to a database you own.

## Local-First Storage

When you use SuperConsole, all state is stored in an embedded SQLite database (`superconsole.db`) located in `~/Library/Application Support/com.superconsole.app/`.

- Workspaces, scheduled jobs, tasks and bot definitions reside on your local disk.
- Pure-Rust AI vector memory runs in SQLite without third-party vector cloud services.
- Sensitive credentials are encrypted on disk with AES-256-GCM.
- The app operates offline without requiring internet access or account login.

## Bring Your Own Database (userdb)

For cross-device synchronization, SuperConsole uses a Bring Your Own Database (BYODB) model. Instead of storing your files and workspace state on centralized infrastructure, you connect your own Turso database (`userdb`).

Turso provides a generous free tier with 5 GB of storage, 500 databases and 1 billion row reads per month, which easily accommodates personal cross-device sync. Because you own the Turso account, you control the access tokens and can purge or export your data at any time.

## CentralDB vs. UserDB

SuperConsole separates cloud data into two distinct layers:

- **CentralDB**: The hosted platform service that manages team identity, team organization memberships and global marketplace catalogs (`plugins`, `commands`, `mcp`). It only stores high-level project rows. LLM keys and connectors remain on your local machine by default.
- **UserDB**: Your personal Turso replica database. It mirrors your local SQLite database 1:1, replicating workspaces, project environment variables, agent definitions, rules and file bodies across your machines.

## Direct LLM Provider Relationships

SuperConsole operates on a Bring Your Own Keys (BYOK) model. You provide your own API keys for providers such as Anthropic, OpenAI, Gemini and OpenRouter. Requests travel directly between your machine and the model provider, avoiding middleware markups or proprietary token escrow.

## Frequently Asked Questions

### Does SuperConsole store my codebase on external servers?
No. Your workspaces, local files and SQLite database live directly on your Mac. Cloud synchronization to your own Turso database is opt-in.

### What is the difference between centraldb and userdb?
Centraldb holds basic team identity and catalog records. Userdb is your own Turso database that mirrors your local database for true cross-device synchronization.

### Can I use SuperConsole without creating an account?
Yes. You can run SuperConsole locally on your Mac with no account registration, no telemetry and no external cloud services.

## Next

- [Go Local: Run Fully Offline](/your-data/go-local-run-fully-offline): Run the desktop app without cloud connections.
- [Bring Your Own Turso (userdb)](/your-data/bring-your-own-turso): Connect your personal Turso database.
- [What Syncs and What Never Leaves Your Device](/your-data/what-syncs-and-what-never-leaves): Understand local-only data boundaries.

## Content / CMS HTML Export

```html
<p>SuperConsole is designed around a simple principle: your data belongs to you. Your project code, local configurations, database records, and model keys stay on your hardware unless you choose to replicate them to a database you own.</p>

<h2>Local-First Storage</h2>
<p>When you use SuperConsole, all state is stored in an embedded SQLite database located in your application support folder:</p>
<ul>
  <li>Workspaces, scheduled jobs, tasks, and bot definitions reside on your local disk.</li>
  <li>Pure-Rust AI vector memory runs in SQLite without third-party vector cloud services.</li>
  <li>Sensitive credentials are encrypted on disk with AES-256-GCM.</li>
  <li>The app operates offline without requiring internet access or account login.</li>
</ul>

<h2>Bring Your Own Database (userdb)</h2>
<p>For cross-device synchronization, SuperConsole uses a Bring Your Own Database (BYODB) model. Instead of storing your files and workspace state on centralized infrastructure, you connect your own Turso database (<code>userdb</code>).</p>
<p>Turso provides a generous free tier with 5 GB of storage, 500 databases, and 1 billion row reads per month, which easily accommodates personal cross-device sync. Because you own the Turso account, you control the access tokens and can purge or export your data at any time.</p>

<h2>CentralDB vs. UserDB</h2>
<ul>
  <li><strong>CentralDB:</strong> The hosted platform service that manages team identity, team organization memberships, and global marketplace catalogs. It only stores high-level project rows. LLM keys and connectors remain on your local machine by default.</li>
  <li><strong>UserDB:</strong> Your personal Turso replica database. It mirrors your local SQLite database 1:1, replicating workspaces, project environment variables, agent definitions, rules, and file bodies across your machines.</li>
</ul>

<h2>Direct LLM Provider Relationships</h2>
<p>SuperConsole operates on a Bring Your Own Keys (BYOK) model. You provide your own API keys for providers such as Anthropic, OpenAI, Gemini, and OpenRouter. Requests travel directly between your machine and the model provider, avoiding middleware markups or proprietary token escrow.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Does SuperConsole store my codebase on external servers?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. Your workspaces, local files and SQLite database live directly on your Mac. Cloud synchronization to your own Turso database is opt-in.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">What is the difference between centraldb and userdb?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Centraldb holds basic team identity and catalog records. Userdb is your own Turso database that mirrors your local database for true cross-device synchronization.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I use SuperConsole without creating an account?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. You can run SuperConsole locally on your Mac with no account registration, no telemetry and no external cloud services.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/your-data/go-local-run-fully-offline">Go Local Offline</a>: Run the desktop app without cloud connections.</li>
  <li><a href="/docs/your-data/bring-your-own-turso">Bring Your Own Turso</a>: Connect your personal Turso database.</li>
  <li><a href="/docs/your-data/what-syncs-and-what-never-leaves">What Syncs Privately</a>: Understand local-only data boundaries.</li>
</ul>
```
