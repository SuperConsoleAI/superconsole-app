---
title: "Bots Across Devices: Files Sync, Chats Stay Local"
subtitle: "How bot configurations and conversations synchronize"
seo_title: "Bots Across Devices in SuperConsole | SuperConsole"
slug: bots-across-devices
description: "Learn how SuperBots operate across devices: bot definition files sync via Turso or git, while chat conversations remain private and stored on local devices."
collection: superbots
type: concept
order: 11
updated: 2026-10-22
status: verified
faq:
  - q: "Do my bot chat conversations automatically sync to my mobile phone?"
    a: "No. Chat messages and session threads are stored in Mode L (local-only), keeping raw conversations on the originating device."
  - q: "How do bot definition files sync across my laptops and workstations?"
    a: "Bot files inside .superconsole/agents/ sync either through your git repository commits or automatically through your Turso userdb mirror."
  - q: "How can I check a bot's progress on my phone if chats stay local?"
    a: "Bots post completed task summaries and pending approval gates to your workspace Inbox, which synchronizes across all your devices."
---

SuperConsole balances team collaboration with developer privacy by synchronizing bot definition files while keeping interactive chat histories local to the device where they occurred.

## The Dual-Layer Sync Model

SuperConsole divides bot assets into two distinct storage tiers:

```text
┌────────────────────────────────────────────────────────┐
│ SYNCED ASSETS (Git Repository & Turso userdb)          │
│ • .superconsole/agents/<bot-slug>/agent.md             │
│ • .superconsole/agents/<bot-slug>/SOUL.md              │
│ • .superconsole/agents/<bot-slug>/MEMORY.md            │
│ • .superconsole/agents/<bot-slug>/HEARTBEAT.md         │
│ • Inbox items, approval requests, and audit events     │
└────────────────────────────────────────────────────────┘
                           ▲
                           │ Synchronizes across all devices
                           ▼
┌────────────────────────────────────────────────────────┐
│ LOCAL-ONLY ASSETS (Mode L in localdb SQLite)          │
│ • chat_sessions and chat_messages                      │
│ • Terminal PTY outputs and scrollback buffers          │
│ • Vector embeddings and local vector indexes           │
│ • Uncommitted scratch notes                            │
└────────────────────────────────────────────────────────┘
```

## Why Bot Files Sync

Bot definition files (`agent.md`, `SOUL.md`, `MEMORY.md`, and `HEARTBEAT.md`) represent the collective knowledge and behavioral guidelines of your virtual team:

- **Git Synchronization**: Because bot files live directly inside your project folder, committing them to git shares identical bot behaviors, skills, and personas across your entire development team.
- **Turso Mirroring**: If you configure a personal Turso database (`userdb`), file bodies synchronize automatically between your primary workstation and secondary laptop over encrypted Hrana websockets.

When you refine a bot's instructions or approve a new memory item on your desktop, that knowledge is immediately available when you open the project on another computer.

## Why Chat Conversations Stay Local

Interactive chat sessions (`chat_messages`, `chat_sessions`) remain stored exclusively on your local machine:

1. **Privacy by Design**: Exploratory prompts, half-written functions, and proprietary code snippets stay on your physical hardware.
2. **Bandwidth Efficiency**: Streaming long terminal logs, verbose diffs, and conversational turns over mobile networks consumes unnecessary bandwidth.
3. **PTY Session Alignment**: A terminal session is tied to the local compilers, linters, and processes running on that specific workstation.

## Interacting with Desktop Bots from Mobile

Even though full chat histories stay local, you can monitor and direct bots from your phone:

- **Inbox Summaries**: When a headless routine or background task finishes, the bot posts a structured summary card to your workspace inbox, viewable on any device.
- **Remote Approvals**: When a bot reaches an approval gate on your desktop, you receive an interactive authorization card on your mobile phone or Telegram channel.
- **Mobile Shell**: Use the mobile shell interface to trigger new tasks or inspect running processes on your desktop from afar.

## Content / CMS HTML Export

```html
<p>SuperConsole balances team collaboration with developer privacy by synchronizing bot definition files while keeping interactive chat histories local to each device.</p>

<h2>The Dual-Layer Sync Model</h2>
<ul>
  <li><strong>Synced Assets (Git &amp; Turso userdb):</strong> Bot definition files (<code>agent.md</code>, <code>SOUL.md</code>, <code>MEMORY.md</code>, <code>HEARTBEAT.md</code>), inbox items, and approval gates synchronize across devices.</li>
  <li><strong>Local-Only Assets (Mode L SQLite):</strong> Interactive chat sessions, terminal PTY outputs, vector embeddings, and scratch buffers remain strictly on your physical machine.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Do my bot chat conversations automatically sync to my mobile phone?" data-open="false">
    <p>No. Chat messages and session threads are stored in Mode L (local-only), keeping raw conversations on the originating device.</p>
  </div>
  <div data-type="accordion-item" data-title="How do bot definition files sync across my computers?" data-open="false">
    <p>Bot files inside .superconsole/agents/ sync either through your git repository commits or automatically through your Turso userdb mirror.</p>
  </div>
  <div data-type="accordion-item" data-title="How can I check a bot's progress on my phone if chats stay local?" data-open="false">
    <p>Bots post completed task summaries and pending approval gates to your workspace Inbox, which synchronizes across all your devices.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/across-devices/how-multi-device-works">How Multi-Device Works</a>: Cross-surface architecture.</li>
  <li><a href="/docs/across-devices/mobile-inbox-and-approvals">Mobile Inbox &amp; Approvals</a>: Managing alerts on phone.</li>
  <li><a href="/docs/cloud-and-sync/sync-modes">Sync Modes</a>: Local vs synced storage rules.</li>
</ul>
```
