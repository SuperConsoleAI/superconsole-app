---
title: "Go Fully Local (No Cloud)"
subtitle: "Disconnect external sync and run entirely on your Mac"
seo_title: "Go Fully Local with No Cloud Services | SuperConsole"
slug: go-fully-local
description: "Configure SuperConsole to run in a fully local, air-gapped configuration on your Mac without remote cloud sync services or external databases."
collection: recipes
type: how-to
order: 12
updated: 2026-10-22
status: verified
faq:
  - q: "Can I disconnect Turso without deleting my local data?"
    a: "Yes. Disconnecting Turso removes the replication triggers and clears the outbox, while leaving all local workspaces and database records intact."
  - q: "Do vector memory searches require an internet connection?"
    a: "No. The vector engine runs in-memory pure-Rust cosine distance searches directly against SQLite float BLOBs on your Mac."
  - q: "What happens if I sign out of my team account?"
    a: "Signing out removes cloud identity tokens from local storage and returns SuperConsole to local-only mode."
---

You will configure SuperConsole to run in a self-contained local mode on your Mac with no active cloud accounts, remote databases or external sync services.

## Requirements

- SuperConsole installed on macOS.
- An existing local project directory.

## Steps

1. If you previously signed into a cloud organization, open the profile switcher in the left sidebar and click **Sign out** to remove remote identity tokens.
2. Open **Settings** on the left sidebar navigation rail and select the **Sync** tab.
3. If an external Turso database is connected, click **Disconnect Database**.
4. Confirm the disconnection. SuperConsole removes the local sync triggers, clears the `sync_outbox` table, and resets synchronization loops while preserving your local workspace records and identity mappings (`sync_row_ids`).
5. Open the **Models** tab in **Settings**.
6. Enter direct provider API keys at **Account** scope. Keys are encrypted with AES-256-GCM and stored only in your local `superconsole.db`.

## Check It Worked

Navigate to **Settings > Sync**. The status badge reads **Disabled / Local Only**. Open a workspace and launch a terminal or chat session. All operations run directly against local paths and the embedded SQLite database on your machine without attempting any background cloud sync calls.

## Next

- [Go Local: Run Fully Offline](/your-data/go-local-run-fully-offline): Principles and features available in local mode.
- [Connect Your Own Turso and API Keys](/recipes/connect-turso-and-api-keys): Reconnect sync when needed.
- [Your Data Belongs to You](/your-data/your-data-belongs-to-you): Review data ownership principles.

## Content / CMS HTML Export

```html
<p>SuperConsole supports a fully local, self-contained configuration on your Mac with no active cloud accounts, remote databases, or external sync services required.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole installed on macOS.</li>
  <li>An existing local project directory.</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Sign Out of Remote Accounts</h3>
    <p>If you previously signed into a cloud organization, open the profile switcher in the left sidebar and click <strong>Sign out</strong> to clear remote tokens from local storage.</p>
  </div>
  <div data-step="2">
    <h3>Disconnect External Database</h3>
    <p>Open <strong>Settings</strong> on the left sidebar navigation rail, select the <strong>Sync</strong> tab, and click <strong>Disconnect Database</strong> if a Turso database is attached.</p>
  </div>
  <div data-step="3">
    <h3>Confirm Local Mode</h3>
    <p>Confirm the disconnection. SuperConsole removes replication triggers and clears pending sync queues while preserving all local workspace files and records.</p>
  </div>
  <div data-step="4">
    <h3>Configure Direct Model Keys</h3>
    <p>In <strong>Settings &gt; Models</strong>, enter direct provider API keys at <strong>Account</strong> scope. Keys are encrypted with AES-256-GCM and stored only in your local database.</p>
  </div>
</div>

<h2>Verification</h2>
<p>Navigate to <strong>Settings &gt; Sync</strong>. The status badge reads <strong>Disabled / Local Only</strong>. Open a workspace and launch a terminal or chat session. All operations run directly against local paths and the embedded SQLite database on your machine without attempting any background cloud sync calls.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Can I disconnect sync without deleting local data?" data-open="false">
    <p>Yes. Disconnecting removes replication triggers and clears the outbox, while leaving all local workspaces and database records intact.</p>
  </div>
  <div data-type="accordion-item" data-title="Do vector memory searches require internet?" data-open="false">
    <p>No. The vector engine runs in-memory pure-Rust cosine distance searches directly against SQLite float BLOBs on your Mac.</p>
  </div>
  <div data-type="accordion-item" data-title="What happens if I sign out of my team account?" data-open="false">
    <p>Signing out removes cloud identity tokens from local storage and returns SuperConsole to local-only mode.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/your-data/go-local-run-fully-offline">Go Local: Run Fully Offline</a>: Principles and features available in local mode.</li>
  <li><a href="/docs/recipes/connect-turso-and-api-keys">Connect Your Own Turso and API Keys</a>: Reconnect sync when needed.</li>
  <li><a href="/docs/your-data/your-data-belongs-to-you">Your Data Belongs to You</a>: Review data ownership principles.</li>
</ul>
```
