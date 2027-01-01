---
title: "What Stays on Each Device"
subtitle: "Local chats, synchronized files and data isolation"
seo_title: "What Stays on Each Device in SuperConsole | SuperConsole"
slug: what-stays-on-each-device
description: "Understand data boundaries across devices in SuperConsole: markdown files and tasks sync, while chat messages, vector embeddings, and PTYs stay local."
collection: across-devices
type: concept
order: 11
updated: 2026-10-22
status: verified
faq:
  - q: "Why are chat messages not synchronized across devices by default?"
    a: "Chat messages are classified as Mode L (local-only) to protect developer privacy and prevent large conversation logs from consuming mobile bandwidth."
  - q: "Do markdown files in .superconsole/ synchronize across my computers?"
    a: "Yes. Bot files, skills, rules, and memory markdown files sync through your git repository commits or automatically through your Turso database mirror."
  - q: "Where do my decrypted API tokens stay?"
    a: "Decrypted API tokens remain stored securely in your local operating system keychain or local SQLite database on that specific computer."
---

SuperConsole implements a clear architectural division between data that synchronizes across your hardware and data that remains local to the device where it was created.

## Cross-Device Data Matrix

| Data Category | Storage Location | Syncs Across Devices? | Primary Purpose |
| :--- | :--- | :--- | :--- |
| **Bot Definitions** (`agent.md`, `SOUL.md`) | `.superconsole/agents/` | **Yes** (Git / Turso) | Shared bot personas and behavioral standards |
| **Bot Memory** (`MEMORY.md`, `HEARTBEAT.md`) | `.superconsole/agents/` | **Yes** (Git / Turso) | Long-term knowledge base and task checklists |
| **Project Tasks** | `tasks` table | **Yes** (Turso `userdb`) | Shared Kanban board and backlog items |
| **Inbox & Approvals** | `inbox_items` table | **Yes** (Turso `userdb`) | Real-time notifications and gate authorizations |
| **Environment Keys** | `env_vars` table | **Yes** (Turso `userdb`) | Project configuration schema |
| **Chat Conversations** | `chat_messages`, `chat_sessions` | **No** (Mode L Local) | Developer privacy and conversational sandbox |
| **PTY Terminal Sessions** | OS pseudo-terminal | **No** (Local Desktop) | Local compiler and CLI agent execution |
| **Vector Embeddings** | `memory_vectors` | **No** (Local SQLite) | Device-optimized semantic search indices |
| **Operating System Secrets** | Apple Keychain / Local DB | **No** (Local Hardware) | Secure credential storage |

## The Rationale Behind Mode L (Local-Only)

Interactive chat threads, terminal scrollback, and vector indices are designated as **Mode L**:

1. **Developer Privacy**: Exploratory queries, experimental refactorings, and temporary prompts remain on your physical hardware without reaching remote cloud servers.
2. **Network Bandwidth**: High-frequency terminal streams and verbose LLM generation chunks consume significant data if mirrored across mobile networks.
3. **Hardware Coupling**: A pseudo-terminal process is bound to the local CPU, filesystem paths, and compiler toolchains of the specific host machine.

## How to Share Knowledge Across Devices

When an agent learns something important during a local chat:

- The bot appends the insight to its `MEMORY.md` file using `update_memory`.
- Because `MEMORY.md` is a synchronized repository file, that knowledge becomes available on your laptop, mobile phone, and team workstations upon the next sync cycle.
- Completed deliverables post to your shared workspace Inbox, allowing you to review results from any connected device.

## Frequently Asked Questions

### Why are chat messages not synchronized across devices by default?
Chat messages are classified as Mode L (local-only) to protect developer privacy and prevent large conversation logs from consuming mobile bandwidth.

### Do markdown files in .superconsole/ synchronize across my computers?
Yes. Bot files, skills, rules, and memory markdown files sync through your git repository commits or automatically through your Turso database mirror.

### Where do my decrypted API tokens stay?
Decrypted API tokens remain stored securely in your local operating system keychain or local SQLite database on that specific computer.

## Content / CMS HTML Export

```html
<p>SuperConsole implements a clear architectural division between data that synchronizes across your hardware and data that remains local to the device where it was created.</p>

<h2>Cross-Device Data Division</h2>
<table>
  <thead>
    <tr>
      <th>Data Category</th>
      <th>Storage Location</th>
      <th>Syncs Across Devices?</th>
      <th>Primary Purpose</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Bot Definitions</strong> (<code>agent.md</code>, <code>SOUL.md</code>)</td>
      <td><code>.superconsole/agents/</code></td>
      <td><strong>Yes</strong> (Git / Turso)</td>
      <td>Shared bot personas and behavioral standards</td>
    </tr>
    <tr>
      <td><strong>Bot Memory</strong> (<code>MEMORY.md</code>, <code>HEARTBEAT.md</code>)</td>
      <td><code>.superconsole/agents/</code></td>
      <td><strong>Yes</strong> (Git / Turso)</td>
      <td>Long-term knowledge base and task checklists</td>
    </tr>
    <tr>
      <td><strong>Project Tasks</strong></td>
      <td><code>tasks</code> table</td>
      <td><strong>Yes</strong> (Turso <code>userdb</code>)</td>
      <td>Shared Kanban board and backlog items</td>
    </tr>
    <tr>
      <td><strong>Inbox &amp; Approvals</strong></td>
      <td><code>inbox_items</code> table</td>
      <td><strong>Yes</strong> (Turso <code>userdb</code>)</td>
      <td>Real-time notifications and gate authorizations</td>
    </tr>
    <tr>
      <td><strong>Environment Keys</strong></td>
      <td><code>env_vars</code> table</td>
      <td><strong>Yes</strong> (Turso <code>userdb</code>)</td>
      <td>Project configuration schema</td>
    </tr>
    <tr>
      <td><strong>Chat Conversations</strong></td>
      <td><code>chat_messages</code>, <code>chat_sessions</code></td>
      <td><strong>No</strong> (Mode L Local)</td>
      <td>Developer privacy and conversational sandbox</td>
    </tr>
    <tr>
      <td><strong>PTY Terminal Sessions</strong></td>
      <td>OS pseudo-terminal</td>
      <td><strong>No</strong> (Local Desktop)</td>
      <td>Local compiler and CLI agent execution</td>
    </tr>
    <tr>
      <td><strong>Vector Embeddings</strong></td>
      <td><code>memory_vectors</code></td>
      <td><strong>No</strong> (Local SQLite)</td>
      <td>Device-optimized semantic search indices</td>
    </tr>
    <tr>
      <td><strong>Operating System Secrets</strong></td>
      <td>Apple Keychain / Local DB</td>
      <td><strong>No</strong> (Local Hardware)</td>
      <td>Secure credential storage</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Why are chat messages not synchronized across devices by default?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Chat messages are classified as Mode L (local-only) to protect developer privacy and prevent large conversation logs from consuming mobile bandwidth.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Do markdown files in .superconsole/ synchronize across my computers?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Bot files, skills, rules, and memory markdown files sync through your git repository commits or automatically through your Turso database mirror.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Where do my decrypted API tokens stay?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Decrypted API tokens remain stored securely in your local operating system keychain or local SQLite database on that specific computer.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/your-data/what-syncs-and-what-never-leaves">What Syncs &amp; What Never Leaves</a>: Security guarantee.</li>
  <li><a href="/docs/cloud-and-sync/sync-modes">Sync Modes</a>: Local vs synced storage rules.</li>
  <li><a href="/docs/across-devices/how-multi-device-works">How Multi-Device Works</a>: Multi-device overview.</li>
</ul>
```
