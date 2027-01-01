---
title: "What Syncs and What Never Leaves Your Device"
subtitle: "Replication modes and local-only boundaries"
seo_title: "What Syncs and What Stays on Your Device | SuperConsole"
slug: what-syncs-and-what-never-leaves
description: "Discover what SuperConsole synchronizes across your devices and what stays local. Chat sessions and vector memory remain solely on the originating machine."
collection: your-data
type: concept
order: 6
updated: 2026-10-22
status: verified
faq:
  - q: "Do my conversational chat histories sync across devices?"
    a: "No. Chat messages, threads and chat sessions are assigned Mode L (Local Only) and stay on the device where they were created."
  - q: "How are files in the .superconsole folder synchronized?"
    a: "Files are stored as rows in the file_bodies table with SHA-256 change detection, replicating agent definitions, skills and rules across your devices."
  - q: "What happens to vector memory during synchronization?"
    a: "Vector embeddings stay local to each device. Only markdown notes and wiki source files replicate across machines."
---

When you connect your own Turso database (`userdb`), SuperConsole synchronizes configuration and project assets across your devices while deliberately keeping private conversational history local.

## What Synchronizes (Modes M, A, K, P, C)

SuperConsole replicates tables required to recreate your development setup on a secondary computer:

- **Workspaces and Projects**: Workspace records and project metadata replicate across devices. On machines without the local repository folder, SuperConsole links to a managed root folder.
- **Agent Definitions**: Files in `.superconsole/agents/` (`agent.md`, `SOUL.md`, `MEMORY.md`) synchronize via the `file_bodies` table.
- **Skills and Rules**: All custom skills and project coding guidelines in `.superconsole/skills/` and `.superconsole/rules/`.
- **Project Environment Variables**: Entries in `env_vars` with project scope replicate and dual-sync with local `.env` files.
- **Project Wiki**: Documentation files stored in `.superconsole/wiki/`.
- **Scheduled Jobs and Inbox**: Cron configurations and inbox review items replicate so you can check task statuses from any device.

## What Never Leaves Your Device (Mode L)

Certain data categories are designated as **Mode L (Local Only)** and do not replicate across devices:

- **Chat Histories**: `chat_messages`, `chat_threads` and `chat_sessions` remain on the device where they were typed.
- **Session History**: Detailed interactive terminal PTY logs and raw shell history in `session_history`.
- **Vector Memory**: In-memory semantic vector embeddings in `memory_vectors`.
- **UserDB Connection**: Your database URL and token remain in local storage on each machine.
- **Raw Usage Events**: Granular execution events in `usage_events` stay local; only aggregate usage rollups sync.

## Session Logs on Demand

While raw chat transcripts do not sync automatically, on-demand compaction summaries (`.superconsole/sessions/*.md`) are treated as normal project files. When you explicitly save a session summary or run `/compact`, the generated markdown log is tracked in `file_bodies` and replicates across your machines.

## Frequently Asked Questions

### Do my conversational chat histories sync across devices?
No. Chat messages, threads and chat sessions are assigned Mode L (Local Only) and stay on the device where they were created.

### How are files in the .superconsole folder synchronized?
Files are stored as rows in the file_bodies table with SHA-256 change detection, replicating agent definitions, skills and rules across your devices.

### What happens to vector memory during synchronization?
Vector embeddings stay local to each device. Only markdown notes and wiki source files replicate across machines.

## Next

- [Bring Your Own Turso (userdb)](/your-data/bring-your-own-turso): Set up your Turso replica database.
- [Personal Turso vs Team Turso](/your-data/personal-turso-vs-team-turso): Solo sync compared to team setups.
- [How Multi-Device Sync Works](/cloud-and-sync/how-multi-device-sync-works): Reference for replication modes.

## Content / CMS HTML Export

```html
<p>When you connect your own Turso database (<code>userdb</code>), SuperConsole synchronizes configuration and project assets across your devices while deliberately keeping private conversational history local.</p>

<h2>What Synchronizes (Modes M, A, K, P, C)</h2>
<p>SuperConsole replicates tables required to recreate your development setup on a secondary computer:</p>
<ul>
  <li><strong>Workspaces and Projects:</strong> Workspace records and project metadata replicate across devices. On machines without the local repository folder, SuperConsole links to a managed root folder.</li>
  <li><strong>Agent Definitions:</strong> Files in <code>.superconsole/agents/</code> (<code>agent.md</code>, <code>SOUL.md</code>, <code>MEMORY.md</code>) synchronize via the file bodies table.</li>
  <li><strong>Skills and Rules:</strong> All custom skills and project coding guidelines in <code>.superconsole/skills/</code> and <code>.superconsole/rules/</code>.</li>
  <li><strong>Project Environment Variables:</strong> Project-scoped variables replicate and dual-sync with local <code>.env</code> files.</li>
  <li><strong>Project Wiki:</strong> Documentation files stored in <code>.superconsole/wiki/</code>.</li>
  <li><strong>Scheduled Jobs and Inbox:</strong> Cron configurations and inbox review items replicate so you can check task statuses from any device.</li>
</ul>

<h2>What Never Leaves Your Device (Mode L)</h2>
<p>Certain data categories are designated as <strong>Mode L (Local Only)</strong> and do not replicate across devices:</p>
<ul>
  <li><strong>Chat Histories:</strong> Chat messages, threads, and draft sessions remain solely on the device where they were typed.</li>
  <li><strong>Session History:</strong> Detailed interactive terminal PTY logs and raw shell history.</li>
  <li><strong>Vector Memory:</strong> In-memory semantic vector embeddings.</li>
  <li><strong>UserDB Connection:</strong> Your database URL and token remain in local storage on each machine.</li>
  <li><strong>Raw Usage Events:</strong> Granular execution events stay local; only aggregate usage rollups sync.</li>
</ul>

<h2>Session Logs on Demand</h2>
<p>While raw chat transcripts do not sync automatically, on-demand compaction summaries (<code>.superconsole/sessions/*.md</code>) are treated as normal project files. When you explicitly save a session summary or run <code>/compact</code>, the generated markdown log replicates across your machines.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Do my conversational chat histories sync across devices?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. Chat messages, threads and chat sessions are assigned Mode L (Local Only) and stay on the device where they were created.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">How are files in the .superconsole folder synchronized?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Files are stored as rows in the file_bodies table with SHA-256 change detection, replicating agent definitions, skills and rules across your devices.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">What happens to vector memory during synchronization?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Vector embeddings stay local to each device. Only markdown notes and wiki source files replicate across machines.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/your-data/bring-your-own-turso">Bring Your Own Turso</a>: Set up your Turso replica database.</li>
  <li><a href="/docs/your-data/personal-turso-vs-team-turso">Personal vs Team Turso</a>: Solo sync compared to team setups.</li>
  <li><a href="/docs/cloud-and-sync/how-multi-device-sync-works">How Multi-Device Sync Works</a>: Reference for replication modes.</li>
</ul>
```
