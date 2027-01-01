---
title: "Troubleshooting"
subtitle: "Fix terminal, sync, and runner errors"
seo_title: "Troubleshooting Common Runtime Issues | SuperConsole"
slug: troubleshooting
description: "Diagnose and resolve common terminal errors, CLI agent launch failures, database file permissions, and Turso cloud synchronization issues in SuperConsole."
collection: help
type: troubleshooting
order: 1
updated: 2026-10-23
status: verified
faq:
  - q: "Why is a CLI agent reporting command not found in the terminal tab?"
    a: "SuperConsole enriches your PATH with /opt/homebrew/bin, /usr/local/bin, and ~/.cargo/bin. If your tool is installed elsewhere, prepend its directory to PATH in project settings."
  - q: "What should I do if the local SQLite database is locked?"
    a: "Close running instances of SuperConsole. If a background process persists, run pkill superconsole in your terminal to release the file lock."
  - q: "Why are my Turso cloud sync changes failing to propagate?"
    a: "Verify that your Turso database URL starts with libsql:// or https:// and that your auth token has write permissions in the Turso web console."
---

When SuperConsole behaves unexpectedly, the cause is usually an unlinked path, a database lock, an expired model API key, or network misconfiguration. Use this guide to resolve common issues quickly.

## Terminal and CLI Runner Issues

### Command Not Found

#### Symptom

A terminal tab or CLI agent fails immediately with `command not found: claude`, `command not found: droid`, or missing node binaries.

#### Cause

Your terminal shell cannot find the executable in the default system environment passed to the spawned PTY process.

#### Fix

1. SuperConsole automatically searches `/opt/homebrew/bin`, `/usr/local/bin`, and `~/.cargo/bin`.
2. If your tool was installed via `nvm`, `asdf`, or `mise`, find its binary location by running `which claude` in your standard macOS terminal.
3. Open **Settings -> Project Settings -> Environment Variables**.
4. Add or update `PATH` to include the directory containing the binary, for example: `PATH=/Users/yourname/.nvm/versions/node/v22.0.0/bin:$PATH`.

### Claude Code or Droid Fails to Connect to MCP

#### Symptom

The agent starts, but fails when attempting to read project memory or call workspace tools.

#### Cause

The SuperConsole MCP server credentials expired or were overwritten in your CLI configuration file.

#### Fix

1. Close the active terminal session.
2. SuperConsole regenerates a fresh, pre-approved session token and rewrites the project MCP configuration each time a session starts.
3. Open a new terminal tab and relaunch the agent.

## Database and Storage Issues

### Database Locked

#### Symptom

The application displays an error reading `database is locked (code 5)` or fails to save workspace settings.

#### Cause

Another instance of SuperConsole or an orphaned background daemon holds an exclusive SQLite write lock.

#### Fix

1. Quit SuperConsole (`⌘Q`).
2. Open macOS Terminal and check for lingering processes:
   ```bash
   pkill -f superconsole
   ```
3. Restart SuperConsole. Your settings and session records will load normally.

## Turso Cloud Sync Issues

### Authentication or Connection Failure

#### Symptom

Status indicators in the footer show sync errors or changes fail to appear on other devices.

#### Cause

An invalid database URL, an expired token, or a missing network connection to Turso.

#### Fix

1. Open **Settings -> Cloud & Turso**.
2. Confirm your database URL format: `libsql://your-db.turso.io`.
3. Check token validity in the Turso CLI by running `turso db show your-db`.
4. If expired, generate a new token with `turso db tokens create your-db` and update the field in SuperConsole.

## Frequently Asked Questions

### Why is a CLI agent reporting command not found in the terminal tab?
SuperConsole enriches your PATH with /opt/homebrew/bin, /usr/local/bin, and ~/.cargo/bin. If your tool is installed elsewhere, prepend its directory to PATH in project settings.

### What should I do if the local SQLite database is locked?
Close running instances of SuperConsole. If a background process persists, run pkill -f superconsole in your terminal to release the file lock.

### Why are my Turso cloud sync changes failing to propagate?
Verify that your Turso database URL starts with libsql:// or https:// and that your auth token has write permissions in the Turso web console.

## Next- Review general questions in [frequently asked questions](/help/faq).
- Inspect database schema definitions in [database tables](/reference/database-tables).
- Understand cloud sync mechanics in [bring your own Turso](/your-data/bring-your-own-turso).
- Report unresolved defects in [community and support](/help/community-and-support).

## Content / CMS HTML Export

```html
<p>When SuperConsole behaves unexpectedly, the cause is usually an unlinked path, a database lock, an expired model API key, or network misconfiguration. Use this guide to resolve common issues quickly.</p>

<h2>Terminal and CLI Runner Issues</h2>

<h3>Command Not Found</h3>
<div data-type="info-card" class="tech-callout tech-callout--warning" role="note">
  <div class="tech-callout__content">
    <p><strong>Symptom:</strong> A terminal tab fails immediately with <code>command not found: claude</code> or <code>command not found: droid</code>.</p>
  </div>
</div>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Locate Binary</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Run <code>which claude</code> or <code>which droid</code> in your macOS terminal to find the absolute path.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Update Project Environment</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Open <strong>Settings -> Project Settings -> Environment Variables</strong> and prepend the directory to <code>PATH</code>.</p>
    </div>
  </div>
</div>

<h3>Claude Code or Droid Fails to Connect to MCP</h3>
<p>SuperConsole regenerates a fresh, pre-approved session token and rewrites the project MCP configuration each time a session starts. Close the active terminal session, open a fresh tab, and relaunch the agent.</p>

<h2>Database and Storage Issues</h2>

<h3>Database Locked (Code 5)</h3>
<p>If another background instance holds an exclusive SQLite write lock:</p>
<pre data-filename="Terminal Fix"><code>pkill -f superconsole</code></pre>
<p>Restart SuperConsole after killing lingering processes.</p>

<h2>Turso Cloud Sync Issues</h2>
<p>Confirm your database URL starts with <code>libsql://your-db.turso.io</code>. Test token validity via the Turso CLI by running <code>turso db show your-db</code>.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Why is a CLI agent reporting command not found in the terminal tab?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>SuperConsole enriches your PATH with /opt/homebrew/bin, /usr/local/bin, and ~/.cargo/bin. If your tool is installed elsewhere, prepend its directory to PATH in project settings.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">What should I do if the local SQLite database is locked?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Close running instances of SuperConsole. If a background process persists, run pkill -f superconsole in your terminal to release the file lock.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Why are my Turso cloud sync changes failing to propagate?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Verify that your Turso database URL starts with libsql:// or https:// and that your auth token has write permissions in the Turso web console.</p>
    </div>
  </div>
</div>
```
