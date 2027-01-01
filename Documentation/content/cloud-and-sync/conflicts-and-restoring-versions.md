---
title: "Conflicts & Restoring Versions"
subtitle: "Handling simultaneous edits and file rollback"
seo_title: "Conflicts and Restoring Versions Guide | SuperConsole"
slug: conflicts-and-restoring-versions
description: "Learn how SuperConsole resolves simultaneous multi-device edits with Hybrid Logical Clocks, and restore prior markdown file versions from history tables."
collection: cloud-and-sync
type: how-to
order: 5
updated: 2026-10-22
status: verified
faq:
  - q: "How does SuperConsole decide which edit wins during a conflict?"
    a: "SuperConsole compares Hybrid Logical Clocks. The edit with the higher HLC timestamp takes precedence deterministically across all devices."
  - q: "What happens to the overwritten version of a markdown file?"
    a: "SuperConsole archives previous content into the file version history table before applying the update, enabling one-click restoration."
  - q: "Can a deleted task be resurrected by an offline device?"
    a: "No. Deletions are recorded as tombstones in the change journal with an HLC timestamp, preventing older offline edits from overwriting removals."
---

When collaborating across multiple machines or working offline on a secondary laptop, simultaneous edits to tasks, bot definitions, or project settings can occur. SuperConsole resolves these collisions deterministically while preserving full version history for easy rollback.

## Conflict Resolution Logic

SuperConsole uses deterministic Last-Write-Wins (LWW) ordered by Hybrid Logical Clocks (HLC):

```text
Device A (Desktop): Edits SOUL.md  ──→ HLC: 1735728000000:0001:DEVICE_A
Device B (Laptop):  Edits SOUL.md  ──→ HLC: 1735728000050:0001:DEVICE_B
                                                │
                                                ▼  Sync Reconciles
                              Device B has higher HLC timestamp
                              ├── Device B content becomes active
                              └── Device A content archived to History
```

Because HLC strings incorporate millisecond wall time, logical increments, and unique device ULIDs, each node in your network reaches the same conclusion without distributed locking.

## Protecting File Edits with Version History

For repository markdown files in `.superconsole/` (such as `SOUL.md`, `MEMORY.md`, and skills):

1. Before an incoming sync update overwrites a local file, SuperConsole records the existing content, timestamp, author device, and SHA-256 hash into the file history table.
2. The incoming version is written to disk and local SQLite.
3. If the resolved version was not what you intended, you can inspect and restore the earlier revision.

## How to Restore a Prior Version

To inspect and roll back a file:

1. Open your workspace and navigate to the file editor or bot inspector panel (such as **Agents → Inspect Bot → Identity**).
2. Click the **History** tab in the inspector panel.
3. Browse previous revisions, displaying modification timestamps, saving devices, and character counts.
4. Click **Compare** to view a syntax-highlighted diff between the current and historical version.
5. Click **Restore Version**.

SuperConsole generates a new edit with an updated HLC timestamp, restoring the prior content across all connected devices.

## Deletion Tombstones

When you delete a task, bot, or environment variable:

- The deletion writes to the local change journal with `op = 'delete'`.
- This tombstone propagates to peer devices upon the next synchronization pass.
- Even if an offline device reconnects later with an earlier cached copy, the tombstone's higher HLC timestamp ensures the item remains deleted rather than resurrecting.

## Content / CMS HTML Export

```html
<p>SuperConsole resolves simultaneous multi-device edits deterministically using Hybrid Logical Clocks while archiving prior file versions for instant rollback.</p>

<h2>Conflict Resolution Architecture</h2>
<p>When simultaneous edits occur on two devices, SuperConsole applies Last-Write-Wins (LWW) ordered by Hybrid Logical Clocks:</p>
<pre data-filename="hlc-comparison"><code>Device A (Desktop): Edits SOUL.md  ──→ HLC: 1735728000000:0001:DEVICE_A
Device B (Laptop):  Edits SOUL.md  ──→ HLC: 1735728000050:0001:DEVICE_B
                                                │
                                                ▼  Sync Reconciles
                              Device B has higher HLC timestamp
                              ├── Device B content becomes active
                              └── Device A content archived to History</code></pre>

<h2>Restoring Prior Versions</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Inspector</h3>
    <p>Open the file editor or bot inspector panel (such as <strong>Agents &rarr; Inspect Bot &rarr; Identity</strong>).</p>
  </div>
  <div data-step="2">
    <h3>Inspect History</h3>
    <p>Click the <strong>History</strong> tab to review previous revisions, modification timestamps, saving devices, and character counts.</p>
  </div>
  <div data-step="3">
    <h3>Restore Revision</h3>
    <p>Click <strong>Compare</strong> to review syntax-highlighted diffs, then click <strong>Restore Version</strong> to roll back.</p>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="How does SuperConsole decide which edit wins during a conflict?" data-open="false">
    <p>SuperConsole compares Hybrid Logical Clocks. The edit with the higher HLC timestamp takes precedence deterministically across all devices.</p>
  </div>
  <div data-type="accordion-item" data-title="What happens to the overwritten version of a markdown file?" data-open="false">
    <p>SuperConsole archives previous content into the file version history table before applying the update, enabling one-click restoration.</p>
  </div>
  <div data-type="accordion-item" data-title="Can a deleted task be resurrected by an offline device?" data-open="false">
    <p>No. Deletions are recorded as tombstones in the change journal with an HLC timestamp, preventing older offline edits from overwriting removals.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/cloud-and-sync/how-multi-device-sync-works">How Multi-Device Sync Works</a>: Sync engine mechanics.</li>
  <li><a href="/docs/cloud-and-sync/working-offline">Working Offline</a>: Offline editing rules.</li>
  <li><a href="/docs/superbots/bot-anatomy">SuperBot Anatomy</a>: Bot markdown files.</li>
</ul>
```
