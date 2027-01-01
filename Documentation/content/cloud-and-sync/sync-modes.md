---
title: "Sync Modes (Technical Reference)"
subtitle: "Classification of local, synced and central tables"
seo_title: "Sync Modes Technical Reference Guide | SuperConsole"
slug: sync-modes
description: "Technical reference for SuperConsole database sync modes: Mode L (local-only tables), Mode S (synchronized peer tables), and Mode C (central catalog data)."
collection: cloud-and-sync
type: reference
order: 4
updated: 2026-10-22
status: verified
faq:
  - q: "What is Mode L in SuperConsole?"
    a: "Mode L designates local-only tables (such as chat transcripts and vector embeddings) that do not mirror to cloud databases."
  - q: "Which tables are classified as Mode S?"
    a: "Mode S includes peer-synchronized tables like projects, tasks, inbox_items, file_bodies, and project environment variables."
  - q: "How do Mode C tables update on client machines?"
    a: "Mode C tables replicate read-only catalogs (such as model definitions and pricing tiers) from central metadata down to local databases."
---

SuperConsole categorizes all database tables into three synchronization tiers (Mode L, Mode S, and Mode C) to balance developer privacy, team collaboration, and metadata freshness.

## Sync Mode Comparison

| Mode | Scope | Replication Strategy | Typical Tables |
| :--- | :--- | :--- | :--- |
| **Mode L** | Local Machine | **Local only**. Exists only in local SQLite `localdb`. | `chat_sessions`, `chat_messages`, `memory_vectors` |
| **Mode S** | Paired Devices | **Bi-directional peer sync** via change journal and HLC. | `projects`, `tasks`, `inbox_items`, `file_bodies`, `env_vars` |
| **Mode C** | Global Read-Only | **Replicated from central catalog** down to local clients. | `llm_providers`, `model_pricing`, `bundled_presets` |

## Mode L: Local-Only (Privacy & Heavy Data)

Mode L tables remain on your local hardware:

- **`chat_sessions` & `chat_messages`**: Interactive prompt turns, draft functions, and conversational back-and-forths remain private to the device.
- **`memory_vectors`**: Dense vector embeddings and similarity index tables are bound to local machine architecture and prunings.
- **PTY Session Buffers**: Hardware terminal scrollback logs and process streams remain on the desktop host.

Mode L ensures that unvetted code discussions and exploratory prompts remain safely on your local computer.

## Mode S: Synchronized Peer (Multi-Device Collaboration)

Mode S tables synchronize across all devices connected to your Turso `userdb` mirror:

- **`projects` & `workspaces`**: Repository paths, workspace bookmarks, and active project settings.
- **`tasks`**: Kanban backlog cards, column states, priority tags, and assigned bot handlers.
- **`inbox_items`**: Approval cards, routine summaries, and system alerts.
- **`file_bodies`**: Version-controlled markdown assets in `.superconsole/` (such as `agent.md`, `SOUL.md`, `MEMORY.md`, and skills).
- **`env_vars`**: Scoped environment configuration keys.

Mode S tables use the `sync_changes` journal and Hybrid Logical Clocks for conflict-free multi-device synchronization.

## Mode C: Central Catalog (Global Upgrades)

Mode C tables provide up-to-date registry data:

- **`llm_providers`**: Available model identifiers, context limits, and token rate parameters.
- **`model_pricing`**: Input, cached, output, and reasoning token rates used for cost calculations.
- **`bundled_presets`**: Default flags, prompt arguments, and transport mechanisms for CLI runners.

These tables replicate down from central catalogs, allowing SuperConsole to support newly released frontier models without requiring an application software update.

## Content / CMS HTML Export

```html
<p>SuperConsole classifies database tables into three operational sync modes: Mode L (Local-only), Mode S (Synced per profile), and Mode C (Central catalog).</p>

<h2>Storage Classification Matrix</h2>
<table>
  <thead>
    <tr>
      <th>Mode</th>
      <th>Scope</th>
      <th>Primary Tables</th>
      <th>Replication Behavior</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Mode L</strong></td>
      <td>Local-Only</td>
      <td><code>chat_messages</code>, <code>chat_sessions</code>, <code>memory_vectors</code>, PTY output</td>
      <td>Never leaves the physical host machine; preserves code privacy and zero cloud transfer.</td>
    </tr>
    <tr>
      <td><strong>Mode S</strong></td>
      <td>Synced Profile</td>
      <td><code>workspaces</code>, <code>tasks</code>, <code>inbox_items</code>, <code>file_bodies</code>, <code>env_vars</code></td>
      <td>Replicates across authenticated devices via Turso userdb and Hybrid Logical Clocks.</td>
    </tr>
    <tr>
      <td><strong>Mode C</strong></td>
      <td>Central Catalog</td>
      <td><code>llm_providers</code>, <code>model_pricing</code>, <code>bundled_presets</code></td>
      <td>Pulls down registry updates and new model rates without requiring app binary updates.</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Why are chat sessions classified as Mode L?" data-open="false">
    <p>Chat messages are kept local to protect developer privacy and prevent large conversation scrollback from consuming mobile network bandwidth.</p>
  </div>
  <div data-type="accordion-item" data-title="Do bot configuration files sync across devices?" data-open="false">
    <p>Yes. Bot definition files (agent.md, SOUL.md, MEMORY.md) are Mode S assets that synchronize automatically across your computers.</p>
  </div>
  <div data-type="accordion-item" data-title="How does SuperConsole update model pricing without app updates?" data-open="false">
    <p>Mode C central tables pull verified pricing and model parameters directly from the central catalog cache into your local database.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/across-devices/what-stays-on-each-device">What Stays on Each Device</a>: Device data boundaries.</li>
  <li><a href="/docs/cloud-and-sync/how-multi-device-sync-works">How Multi-Device Sync Works</a>: Sync engine details.</li>
  <li><a href="/docs/your-data/what-syncs-and-what-never-leaves">What Syncs &amp; What Never Leaves</a>: Security overview.</li>
</ul>
```
