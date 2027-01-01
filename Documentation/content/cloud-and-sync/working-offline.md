---
title: "Working Offline"
subtitle: "Local-first continuity without internet access"
seo_title: "Working Offline in SuperConsole Guide | SuperConsole"
slug: working-offline
description: "Work productively without internet connectivity in SuperConsole: local terminal PTYs, offline SQLite mutations, change buffering, and auto-reconciliation."
collection: cloud-and-sync
type: how-to
order: 8
updated: 2026-10-22
status: verified
faq:
  - q: "Can I use SuperConsole on an airplane without Wi-Fi?"
    a: "Yes. SuperConsole is local-first. You can launch terminals, compile code, edit tasks, and run local models completely offline."
  - q: "What happens to tasks and notes I create while offline?"
    a: "All mutations save immediately to your local SQLite database and buffer in the change journal until internet access returns."
  - q: "How does SuperConsole reconcile changes when I reconnect?"
    a: "Upon reconnection, the background worker automatically pushes queued changes and pulls remote updates using Hybrid Logical Clock ordering."
---

SuperConsole is engineered from the ground up as a local-first application. Whether you are working on an airplane, in a remote location, or experiencing network outages, your core development workflow continues without interruption.

## Local-First Reliability

Unlike cloud-dependent web applications, SuperConsole does not block user interactions waiting for remote network confirmation:

```text
OFFLINE STATE (No Internet Connection)
┌────────────────────────────────────────────────────────┐
│ 1. Terminal Tabs      ──→ Spawns local zsh/bash PTYs   │
│ 2. Local AI Models    ──→ Chats via Ollama / Local LLM │
│ 3. Workspace Edits    ──→ Writes directly to disk      │
│ 4. Tasks & Backlog    ──→ Writes to local SQLite       │
│ 5. Outgoing Mutations ──→ Staged in `sync_changes`     │
└────────────────────────────────────────────────────────┘
                           │
                           ▼  Network Connection Restored
RECONNECTED STATE
┌────────────────────────────────────────────────────────┐
│ • Background worker establishes Hrana WebSocket        │
│ • Flushes buffered changes to Turso cloud mirror       │
│ • Reconciles remote updates via Hybrid Logical Clocks  │
└────────────────────────────────────────────────────────┘
```

## Features That Function Offline

You can rely on the following capabilities without an internet connection:

- **Interactive Pseudo-Terminals**: Run compilers, linters, git branches, and local CLI tools inside hardware-accelerated terminal tabs.
- **Local AI Models**: Converse with local models running on Ollama, llama.cpp, or LM Studio configured via custom endpoints.
- **Task Management**: Create, edit, and move Kanban tasks across status columns.
- **Code and Markdown Editing**: Edit bot identities (`agent.md`, `SOUL.md`), wiki pages, rules, and workspace files.
- **Local Database Studio**: Query local SQLite tables, inspect schemas, and verify change journals.

## How Reconnection Operates

When your device regains network access:

1. SuperConsole detects connectivity via operating system network listeners.
2. The background sync worker opens an encrypted connection to your Turso database mirror.
3. Buffered mutations in `sync_changes` dispatch sequentially in atomic batches.
4. Remote changes made by peer devices during the offline window are retrieved and merged deterministically using Hybrid Logical Clock timestamps.
5. The status footer indicates that synchronization is complete and up to date.

## Content / CMS HTML Export

```html
<p>SuperConsole is engineered from the ground up as a local-first application, ensuring that development workflows continue uninterrupted without an internet connection.</p>

<h2>Features That Function Offline</h2>
<ul>
  <li><strong>Interactive Pseudo-Terminals:</strong> Run compilers, linters, git branches, and local CLI tools inside hardware-accelerated terminal tabs.</li>
  <li><strong>Local AI Models:</strong> Converse with local models running on Ollama, llama.cpp, or LM Studio configured via custom endpoints.</li>
  <li><strong>Task Management:</strong> Create, edit, and move Kanban tasks across status columns in local SQLite.</li>
  <li><strong>Code and Markdown Editing:</strong> Edit bot identities (<code>agent.md</code>, <code>SOUL.md</code>), wiki pages, rules, and workspace files.</li>
  <li><strong>Local Database Studio:</strong> Query local SQLite tables, inspect schemas, and verify change journals.</li>
</ul>

<h2>How Reconnection Operates</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Network Detection</h3>
    <p>SuperConsole detects restored connectivity via operating system network listeners.</p>
  </div>
  <div data-step="2">
    <h3>Flush Change Journal</h3>
    <p>Buffered mutations staged in <code>sync_changes</code> dispatch sequentially in atomic batches to your Turso mirror.</p>
  </div>
  <div data-step="3">
    <h3>Reconciliation</h3>
    <p>Remote changes made during the offline period are retrieved and merged deterministically using Hybrid Logical Clock timestamps.</p>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Can I use SuperConsole on an airplane without Wi-Fi?" data-open="false">
    <p>Yes. SuperConsole is local-first. You can launch terminals, compile code, edit tasks, and run local models completely offline.</p>
  </div>
  <div data-type="accordion-item" data-title="What happens to tasks and notes I create while offline?" data-open="false">
    <p>All mutations save immediately to your local SQLite database and buffer in the change journal until internet access returns.</p>
  </div>
  <div data-type="accordion-item" data-title="How does SuperConsole reconcile changes when I reconnect?" data-open="false">
    <p>Upon reconnection, the background worker automatically pushes queued changes and pulls remote updates using Hybrid Logical Clock ordering.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/your-data/go-local-run-fully-offline">Go Local: Run Fully Offline</a>: Local-first architecture guide.</li>
  <li><a href="/docs/cloud-and-sync/how-multi-device-sync-works">How Multi-Device Sync Works</a>: Sync engine pipeline.</li>
  <li><a href="/docs/cloud-and-sync/conflicts-and-restoring-versions">Conflicts &amp; Restoring Versions</a>: Conflict resolution.</li>
</ul>
```
