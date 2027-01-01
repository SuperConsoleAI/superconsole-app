---
title: "Bring Your Own Turso (userdb)"
subtitle: "Connect your own database for multi-device sync"
seo_title: "Bring Your Own Turso Database (userdb) | SuperConsole"
slug: bring-your-own-turso
description: "Connect your personal Turso cloud database to SuperConsole for true cross-device synchronization. Userdb mirrors localdb using Turso's generous free tier."
collection: your-data
type: how-to
order: 3
updated: 2026-10-22
status: verified
faq:
  - q: "Why do I need my own Turso database for cross-device sync?"
    a: "The central platform database only holds high-level metadata. Your personal userdb database acts as a full mirror of your local database to synchronize state across your devices."
  - q: "How much does a Turso database cost for SuperConsole?"
    a: "Turso offers a free plan with 5 GB of storage, 500 databases and 1 billion row reads per month, which is more than enough for personal sync."
  - q: "How does SuperConsole connect to Turso?"
    a: "The backend uses a pure async libSQL 0.9 client connecting over the Hrana protocol, avoiding C FFI SQLite conflicts."
---

Connect your own Turso database (`userdb`) to SuperConsole to enable true cross-device synchronization across your desktop and mobile companion devices.

## Why Bring Your Own Database?

SuperConsole’s central platform service (`centraldb`) intentionally minimizes the data it stores. It tracks user account identity and high-level project rows, but does not store your full database, agent files, memory or environment variables.

To synchronize your complete development setup across devices, SuperConsole uses a Bring Your Own Database (BYODB) architecture. Your personal Turso instance (`userdb`) mirrors your local SQLite database (`superconsole.db`), giving you full ownership and control of your synced records.

Turso's free tier provides 5 GB of storage, 500 databases and 1 billion row reads per month, which easily covers continuous multi-device replication.

## Create a Turso Database

1. Sign up or log in at [turso.tech](https://turso.tech) and install the Turso CLI or open the web dashboard.
2. Create a new database:
   ```bash
   turso db create superconsole-userdb
   ```
3. Generate an authorization token for the database:
   ```bash
   turso db tokens create superconsole-userdb
   ```
4. Note your database URL (for example, `libsql://superconsole-userdb-username.turso.io`) and the token.

## Connect Turso in SuperConsole

1. In SuperConsole, click **Settings** on the left sidebar navigation rail.
2. Select the **Sync** tab.
3. In the **Database URL** field, enter your Turso `libsql://` address.
4. In the **Auth Token** field, paste your generated authorization token.
5. Click **Connect & Enable Sync**.

SuperConsole tests the connection using an asynchronous libSQL 0.9 client over Hrana. Upon verification, the sync engine creates the canonical mirror tables and bookkeeping records (`sync_meta`, `sync_devices`, `sync_changes`) and starts replicating changes from your local outbox.

## Repeat on Other Devices

To sync with a second Mac or companion device:

1. Open SuperConsole on the second device.
2. Navigate to **Settings > Sync**.
3. Enter the same Turso Database URL and Auth Token.
4. Click **Connect & Enable Sync**.

The second device pulls the change feed and establishes a continuous two-way replica with your primary machine.

## Frequently Asked Questions

### Why do I need my own Turso database for cross-device sync?
The central platform database only holds high-level metadata. Your personal userdb database acts as a full mirror of your local database to synchronize state across your devices.

### How much does a Turso database cost for SuperConsole?
Turso offers a free plan with 5 GB of storage, 500 databases and 1 billion row reads per month, which is more than enough for personal sync.

### How does SuperConsole connect to Turso?
The backend uses a pure async libSQL 0.9 client connecting over the Hrana protocol, avoiding C FFI SQLite conflicts.

## Next

- [What Syncs and What Never Leaves Your Device](/your-data/what-syncs-and-what-never-leaves): Replication modes and exclusions.
- [Personal Turso vs Team Turso](/your-data/personal-turso-vs-team-turso): Compare solo sync with team instances.
- [How Multi-Device Sync Works](/cloud-and-sync/how-multi-device-sync-works): Details on HLC ordering and batching.

## Content / CMS HTML Export

```html
<p>Connect your own Turso database (<code>userdb</code>) to SuperConsole to enable true cross-device synchronization across your desktop and mobile companion devices.</p>

<h2>Why Bring Your Own Database?</h2>
<p>SuperConsole’s central platform service intentionally minimizes the data it stores. It tracks user account identity and high-level project rows, but does not store your full database, agent files, memory, or environment variables.</p>
<p>To synchronize your complete development setup across devices, SuperConsole uses a Bring Your Own Database (BYODB) architecture. Your personal Turso instance (<code>userdb</code>) mirrors your local SQLite database, giving you full ownership and control of your synced records.</p>

<h2>Create a Turso Database</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Create Database</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Sign up at <code>turso.tech</code>, install the Turso CLI, and create a database:</p>
    <pre data-filename="terminal"><code>turso db create superconsole-userdb</code></pre>
  </div>
  <div data-step="2">
    <h3>Generate Auth Token</h3>
    <p>Generate an authorization token:</p>
    <pre data-filename="terminal"><code>turso db tokens create superconsole-userdb</code></pre>
  </div>
  <div data-step="3">
    <h3>Copy Credentials</h3>
    <p>Copy your database URL (e.g., <code>libsql://superconsole-userdb-username.turso.io</code>) and the auth token.</p>
    </div>
  </div>
</div>

<h2>Connect Turso in SuperConsole</h2>
<p>In SuperConsole, open <strong>Settings &rarr; Sync</strong>, enter your Database URL and Auth Token, and click <strong>Connect &amp; Enable Sync</strong>. SuperConsole verifies the Hrana connection and begins replicating your local outbox changes.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Why do I need my own Turso database for cross-device sync?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The central platform database only holds high-level metadata. Your personal userdb database acts as a full mirror of your local database to synchronize state across your devices.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">How much does a Turso database cost for SuperConsole?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Turso offers a free plan with 5 GB of storage, 500 databases and 1 billion row reads per month, which is more than enough for personal sync.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">How does SuperConsole connect to Turso?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The backend uses a pure async libSQL 0.9 client connecting over the Hrana protocol, avoiding C FFI SQLite conflicts.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/your-data/what-syncs-and-what-never-leaves">What Syncs Privately</a>: Replication modes and exclusions.</li>
  <li><a href="/docs/your-data/personal-turso-vs-team-turso">Personal vs Team Turso</a>: Compare solo sync with team instances.</li>
  <li><a href="/docs/cloud-and-sync/how-multi-device-sync-works">How Multi-Device Sync Works</a>: Details on HLC ordering and batching.</li>
</ul>
```
