---
title: "Sync Limits & Safety Caps"
subtitle: "Bandwidth caps, file size boundaries and storage limits"
seo_title: "Sync Limits and Safety Caps in SuperConsole | SuperConsole"
slug: sync-limits-and-safety-caps
description: "Learn about SuperConsole sync limits, row payload safety caps, file chunking, and database storage optimization to keep Turso synchronization efficient."
collection: cloud-and-sync
type: concept
order: 7
updated: 2026-10-22
status: verified
faq:
  - q: "What is the maximum file size synchronized through the database?"
    a: "Files are optimized for markdown and configuration text under 5MB. Larger text assets are automatically split into 64KB sequential database chunks."
  - q: "Are binary assets like compiled binaries and node_modules synced?"
    a: "No. Binary assets, media files, and package dependencies are excluded from database sync and are managed through your git repository."
  - q: "How much data does Turso cloud synchronization consume?"
    a: "Because SuperConsole synchronizes only text deltas, metadata, and task rows, typical active usage consumes well under Turso's 5GB free storage tier."
---

SuperConsole applies strict payload safety caps, row chunking policies, and bandwidth controls to keep synchronization fast, prevent mobile data overages, and maintain database efficiency.

## Safety Caps and Limits Overview

| Scope | Limit / Threshold | Enforcement Behavior |
| :--- | :--- | :--- |
| **Individual Text Chunk** | 64 KB per row | Files larger than 64KB split across sequential rows in `file_bodies`. |
| **Max Synced File Size** | 5 MB total | Larger files produce a sync warning and remain local to git. |
| **Sync Batch Size** | 50 changes per batch | Large backlogs process in sequential batches to prevent network timeouts. |
| **Excluded Asset Types** | Images, videos, `.tar`, `.bin`, `node_modules` | Excluded from database sync; managed through git and filesystem. |
| **Turso Storage Tier** | 5 GB to 9 GB free tier | Typical team repositories use less than 50MB of database storage. |

## File Chunking Architecture

To prevent large markdown documents or schema definitions from exceeding WebSocket frame limits:

```text
Large File: .superconsole/context/api-schema.json (180 KB)
                          │
                          ▼
        [SuperConsole Chunking Engine]
                          │
       ┌──────────────────┼──────────────────┐
       ▼                  ▼                  ▼
Row 0: 64 KB        Row 1: 64 KB        Row 2: 52 KB
(chunk_index: 0)    (chunk_index: 1)    (chunk_index: 2)
```

When peer devices receive the update, the chunks reassemble automatically into a single file before being written to disk or presented in the editor.

## Asset Exclusions (Text Delimited)

SuperConsole separates database synchronization from git repository operations:

- **What Syncs**: Markdown notes, `.superconsole/` configuration, bot files, task metadata, inbox cards, and environment keys.
- **Non-Synced Assets**: Executable binaries, image assets, build caches, and directory trees outside `.superconsole/`.

This boundary keeps database transactions lightweight and prevents local builds from inflating cloud storage.

## Backoff and Reconnection Limits

When network connectivity fluctuates on mobile devices:

- SuperConsole uses exponential backoff with random jitter between sync retries (from 500ms to 30s).
- Changes remain safely staged in the local `sync_changes` journal until acknowledgment is confirmed.
- Sync operations pause automatically if the operating system reports an active metered connection or low-power state.

## Content / CMS HTML Export

```html
<p>SuperConsole enforces intelligent rate limits and safety caps on database synchronization to conserve mobile battery, minimize bandwidth, and prevent runaway loops.</p>

<h2>Built-in Safety Safeguards</h2>
<ul>
  <li><strong>Daily Outbox Mutation Cap:</strong> Prevents rogue background scripts from flooding sync pipelines with excessive database writes.</li>
  <li><strong>Atomic Batch Coalescing:</strong> Rapid successive edits to the same document are debounced and coalesced into a single consolidated update.</li>
  <li><strong>Metered Connection Awareness:</strong> Background sync automatically throttles on metered mobile cellular connections or low-power modes.</li>
  <li><strong>Payload Size Ceilings:</strong> Large binary files and media assets are excluded from database sync, directing them to local media storage.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What happens if a background routine exceeds daily sync caps?" data-open="false">
    <p>The sync engine pauses cloud replication, buffers subsequent changes locally in SQLite, and posts an alert card to your inbox.</p>
  </div>
  <div data-type="accordion-item" data-title="Are rapid keystrokes synced individually over the network?" data-open="false">
    <p>No. SuperConsole debounces and coalesces keystrokes locally, transmitting only the final snapshot after a quiet period.</p>
  </div>
  <div data-type="accordion-item" data-title="Does sync consume mobile cellular data in the background?" data-open="false">
    <p>Sync throttles frequency and pauses large payload synchronizations when the device indicates an active metered cellular connection.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/cloud-and-sync/how-multi-device-sync-works">How Multi-Device Sync Works</a>: Change journal mechanics.</li>
  <li><a href="/docs/usage-and-cost/usage-dashboard">Usage Dashboard</a>: Inspecting resource consumption.</li>
  <li><a href="/docs/superbots/weekly-budgets-and-autostop">Weekly Budgets &amp; Autostop</a>: Bot execution caps.</li>
</ul>
```
