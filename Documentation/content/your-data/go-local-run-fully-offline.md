---
title: "Go Local: Run Fully Offline"
subtitle: "Run without cloud accounts or external sync"
seo_title: "Run SuperConsole Fully Offline Locally | SuperConsole"
slug: go-local-run-fully-offline
description: "Run SuperConsole completely on your Mac without cloud dependencies, syncing, or account sign-in. All workspaces, vector memory, and data stay on your drive."
collection: your-data
type: how-to
order: 2
updated: 2026-10-22
status: verified
faq:
  - q: "Can I use SuperConsole without creating an online account?"
    a: "Yes. SuperConsole works out of the box in local mode without signing in, registering an account or configuring a database."
  - q: "Do my local files or chat logs leave my machine in offline mode?"
    a: "No. In local mode, all workspace files, SQLite database tables and session records remain on your local drive."
  - q: "How do AI agents function in offline mode?"
    a: "The application chrome and database run offline. Your CLI tools and chat agents still need an internet connection to reach their model APIs."
---

You can run SuperConsole completely on your Mac without connecting an external database. In this local configuration, your workspaces, rules, memory vectors and agent settings stay on your hardware.

## How Local Mode Operates

SuperConsole requires no cloud connection to function as your primary desktop workspace:

- State is persisted to `superconsole.db` in `~/Library/Application Support/com.superconsole.app/`.
- Terminal PTY sessions, git operations and the built-in code editor run directly against local paths.
- AI vector memory uses in-memory cosine similarity search over local database BLOBs.
- Secrets and keys are encrypted with AES-256-GCM using deterministic HKDF key derivation in RAM.

## Verify Local-Only Setup

If you want to verify that the app is operating offline without cloud databases:

1. Open **Settings** on the left sidebar navigation rail.
2. Select the **Sync** tab.
3. Check the **Sync Status** indicator. When no Turso database is configured, sync remains disabled and the app does not attempt outbound database connections.
4. If a WorkOS identity was previously connected, open the profile switcher at the top of the sidebar and click **Sign out**. SuperConsole clears the local session record from `cloud_identity`.

## What Works in Local Mode

In local mode, you have access to core development features:

- Multi-CLI terminal sessions (Claude Code, Codex, Factory Droid, Antigravity, Shell).
- Local SuperBots with `agent.md`, `SOUL.md` and `MEMORY.md` definition files.
- Local approval gates and execution logging.
- Built-in Git commits, worktree switching and diff review.
- Project-level environment variables dual-synced with your workspace `.env` file.

When you decide you want multi-device synchronization, you can connect your own Turso database at any time without losing existing local records.

## Frequently Asked Questions

### Can I use SuperConsole without creating an online account?
Yes. SuperConsole works out of the box in local mode without signing in, registering an account or configuring a database.

### Do my local files or chat logs leave my machine in offline mode?
No. In local mode, all workspace files, SQLite database tables and session records remain on your local drive.

### How do AI agents function in offline mode?
The application chrome and database run offline. Your CLI tools and chat agents still need an internet connection to reach their model APIs.

## Next

- [Bring Your Own Turso (userdb)](/your-data/bring-your-own-turso): Set up cross-device sync with your own database.
- [Bring Your Own Keys (BYOK) for LLM Providers](/your-data/byok-llm-providers): Add direct model API keys.
- [What Syncs and What Never Leaves Your Device](/your-data/what-syncs-and-what-never-leaves): Review local-only data boundaries.

## Content / CMS HTML Export

```html
<p>You can run SuperConsole completely on your Mac without connecting an external database. In this local configuration, your workspaces, rules, memory vectors, and agent settings stay on your hardware.</p>

<h2>How Local Mode Operates</h2>
<p>SuperConsole requires no cloud connection to function as your primary desktop workspace:</p>
<ul>
  <li>State is persisted to an embedded SQLite database in your application support folder.</li>
  <li>Terminal PTY sessions, git operations, and the built-in code editor run directly against local paths.</li>
  <li>AI vector memory uses in-memory cosine similarity search over local database BLOBs.</li>
  <li>Secrets and keys are encrypted with AES-256-GCM using deterministic key derivation in RAM.</li>
</ul>

<h2>Verify Local-Only Setup</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Settings</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Open <strong>Settings</strong> on the left sidebar navigation rail.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Check Sync Tab</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Select the <strong>Sync</strong> tab and review the <strong>Sync Status</strong> indicator. When no Turso database is configured, sync remains disabled and the app makes zero outbound database calls.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Sign Out of Remote Organizations</div>
    <div data-type="step-content" class="tech-step__content">
      <p>If a remote identity was previously connected, open the profile switcher at the top of the sidebar and click <strong>Sign out</strong> to clear remote session tokens.</p>
    </div>
  </div>
</div>

<h2>What Works in Local Mode</h2>
<p>In local mode, you have access to core development features:</p>
<ul>
  <li>Multi-CLI terminal sessions (Claude Code, Codex, Factory Droid, Antigravity, Shell).</li>
  <li>Local SuperBots with <code>agent.md</code>, <code>SOUL.md</code>, and <code>MEMORY.md</code> definition files.</li>
  <li>Local approval gates and execution logging.</li>
  <li>Built-in Git commits, worktree switching, and diff review.</li>
  <li>Project-level environment variables dual-synced with your workspace <code>.env</code> file.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I use SuperConsole without creating an online account?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. SuperConsole works out of the box in local mode without signing in, registering an account or configuring a database.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Do my local files or chat logs leave my machine in offline mode?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. In local mode, all workspace files, SQLite database tables and session records remain on your local drive.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">How do AI agents function in offline mode?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The application chrome and database run offline. Your CLI tools and chat agents still need an internet connection to reach their model APIs.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/your-data/bring-your-own-turso">Bring Your Own Turso</a>: Set up cross-device sync with your own database.</li>
  <li><a href="/docs/your-data/byok-llm-providers">Bring Your Own Keys</a>: Add direct model API keys.</li>
  <li><a href="/docs/your-data/what-syncs-and-what-never-leaves">What Syncs Privately</a>: Review local-only data boundaries.</li>
</ul>
```
