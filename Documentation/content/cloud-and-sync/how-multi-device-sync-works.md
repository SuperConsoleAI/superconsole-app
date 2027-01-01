---
title: "How Multi-Device Sync Works"
subtitle: "Hybrid Logical Clocks and change journals"
seo_title: "How Multi-Device Sync Works in SuperConsole | SuperConsole"
slug: how-multi-device-sync-works
description: "Understand the technical architecture of SuperConsole multi-device sync: local SQLite write journals, Hybrid Logical Clocks, and Turso cloud mirrors."
collection: cloud-and-sync
type: concept
order: 3
updated: 2026-10-22
status: verified
faq:
  - q: "What ensures that sync changes are applied in the correct order?"
    a: "SuperConsole uses Hybrid Logical Clocks (HLC) combining physical wall time, causal counters, and device ULIDs to establish deterministic order."
  - q: "What protocol does SuperConsole use to talk to Turso databases?"
    a: "SuperConsole connects using the Hrana protocol over encrypted WebSockets, providing fast bi-directional query execution with low latency."
  - q: "Does sync happen in the background or block UI actions?"
    a: "Sync runs asynchronously on a background worker thread. All local UI actions read and write to local SQLite immediately without blocking."
---

SuperConsole synchronizes state across multiple computers and mobile devices using a distributed database architecture powered by local write journals and Hybrid Logical Clocks (HLC).

## The Sync Architecture

The synchronization pipeline guarantees that your local workstation remains fast and responsive regardless of network latency:

```text
Local UI Action (Create Task / Update File)
            │
            ▼
  Writes to Local SQLite (`localdb`)
  • Mutation applies immediately to local table
  • Appends change record to `sync_changes` journal
  • Increments local Hybrid Logical Clock (HLC)
            │
            ▼  Asynchronous Background Sync
  Push Local Changes to Turso Mirror (`userdb`)
  • Dispatches batched change rows over Hrana WebSocket
            │
            ▼
  Pull Remote Changes from Other Devices
  • Fetches mutations with HLC > last_synced_hlc
  • Resolves conflicts deterministically (higher HLC wins)
  • Updates local tables and advances sync pointer
```

## 1. Hybrid Logical Clocks (HLC)

Standard distributed systems often suffer from clock skew when relying on physical computer clocks. SuperConsole resolves this using Hybrid Logical Clocks:

```text
HLC String: "<wall_clock_ms>:<logical_counter>:<device_id>"
Example:    "1735728000000:0001:01J8K3M9P0R4STUVWXYZ"
```

- **Physical Time (`wall_clock_ms`)**: Milliseconds since Unix epoch, tracking approximate wall-clock time.
- **Logical Counter (`logical_counter`)**: Increments monotonically whenever multiple mutations occur within the same millisecond.
- **Device ULID (`device_id`)**: A unique identifier assigned to each installation, ensuring deterministic tie-breaking if two devices write within the same millisecond.

This format provides strict causal ordering: if Event B was created after observing Event A, Event B is guaranteed to have a higher HLC.

## 2. The Local Change Journal (`sync_changes`)

Whenever an entity in a synchronized table is created, modified, or deleted:

1. A database trigger records the operation into `sync_changes`.
2. For deletions, SuperConsole records a tombstone (`op = 'delete'`) rather than purging the record immediately, allowing peer devices to replicate the removal.
3. The background sync worker processes the journal in batches, sending mutations to your Turso cloud mirror over an encrypted Hrana connection.

## 3. Conflict Resolution

When two devices edit the same record offline and subsequently reconnect:

- SuperConsole compares the HLC values associated with both edits.
- The mutation with the higher HLC timestamp takes precedence (last-write-wins).
- For markdown files in `.superconsole/`, previous versions are archived into the file version history table so you can inspect or restore prior text at any time.

## Content / CMS HTML Export

```html
<p>SuperConsole synchronizes multi-device state using local SQLite write journals, Hybrid Logical Clocks, and encrypted cloud database mirrors.</p>

<h2>The Sync Pipeline</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Local Mutation &amp; HLC Stamping</h3>
    <p>Local changes write immediately to <code>localdb</code> and stage into the <code>sync_changes</code> journal with a unique Hybrid Logical Clock timestamp.</p>
  </div>
  <div data-step="2">
    <h3>Outbox Dispatch</h3>
    <p>The background sync worker bundles pending mutations and streams them over encrypted Hrana websockets to your cloud mirror.</p>
  </div>
  <div data-step="3">
    <h3>Deterministic Ingestion</h3>
    <p>Remote nodes pull incoming changes and apply updates in causal HLC order, automatically reconciling simultaneous multi-device edits.</p>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What ensures that sync changes are applied in the correct order?" data-open="false">
    <p>SuperConsole uses Hybrid Logical Clocks (HLC) combining physical wall time, causal counters, and device ULIDs to establish deterministic order.</p>
  </div>
  <div data-type="accordion-item" data-title="Does syncing slow down local file operations or commands?" data-open="false">
    <p>No. All database writes complete immediately on local disk; synchronization occurs asynchronously in the background.</p>
  </div>
  <div data-type="accordion-item" data-title="What happens if two devices edit the same file while offline?" data-open="false">
    <p>SuperConsole resolves conflicts using deterministic Last-Write-Wins based on HLC timestamps, archiving prior versions to history tables.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/cloud-and-sync/conflicts-and-restoring-versions">Conflicts &amp; Restoring Versions</a>: Rollback workflows.</li>
  <li><a href="/docs/cloud-and-sync/sync-modes">Sync Modes</a>: Technical storage modes.</li>
  <li><a href="/docs/cloud-and-sync/sync-limits-and-safety-caps">Sync Limits &amp; Safety Caps</a>: Bandwidth controls.</li>
</ul>
```
