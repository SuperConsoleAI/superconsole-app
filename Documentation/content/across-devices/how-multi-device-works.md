---
title: "How Multi-Device Works"
subtitle: "Desktop agent execution and mobile remote handoff"
seo_title: "How Multi-Device Works in SuperConsole | SuperConsole"
slug: how-multi-device-works
description: "Understand how SuperConsole handles multiple devices: your desktop executes CLI agents, while mobile devices interact through native chat and remote handoffs."
collection: across-devices
type: concept
order: 1
updated: 2026-10-22
status: verified
faq:
  - q: "Can I run developer coding CLIs directly on my smartphone?"
    a: "No. CLI agents require local desktop operating systems, compilers, and git binaries. Mobile devices connect to your desktop via remote handoff."
  - q: "What happens if my desktop computer is asleep or offline?"
    a: "You can still converse with bots in cloud-backed chat, inspect project markdown files, and review task lists synced to your database."
  - q: "Do I need to configure port forwarding on my home router to connect?"
    a: "No. SuperConsole synchronizes state through your encrypted Turso database mirror or web gateway without complex network configuration."
---

SuperConsole is designed around an asymmetrical computing model: your desktop workstation acts as the execution engine for coding CLIs, while phones and tablets serve as portable command surfaces.

## The Asymmetric Device Architecture

Developer tools such as compilers, test runners, git worktrees, and agent CLIs (Claude Code, Codex, Antigravity) require native desktop environments:

```text
┌────────────────────────────────────────────────────────┐
│ DESKTOP WORKSTATION (Execution Engine)                 │
│ • Spawns native pseudo-terminals (PTY)                 │
│ • Runs Claude Code, Codex, Antigravity, and Shells     │
│ • Executes compilers, linters, and git worktrees       │
│ • Hosts the local gateway proxy server                 │
└────────────────────────────────────────────────────────┘
                           ▲
                           │ Remote Handoff / Turso Mirror
                           ▼
┌────────────────────────────────────────────────────────┐
│ MOBILE & TABLET (Mobile Shell & Control Surface)       │
│ • Native conversational chat with workspace models     │
│ • Mobile touch terminal with accessory control keys    │
│ • One-tap approval cards in Mobile Inbox               │
│ • Inspect git diffs, task lists, and environment keys  │
└────────────────────────────────────────────────────────┘
```

## Desktop as the Primary Runner

Because coding agents generate file diffs and run bash commands against real repositories, all terminal-based CLI agents execute on your primary desktop or server. The desktop runs:

- Hardware-accelerated WebGL terminal sessions.
- Secure local SQLite databases (`localdb`).
- Decrypted credential stores and operating system keychains.
- The optional remote gateway host for live stream forwarding.

## Mobile and Tablet as Command Surfaces

When you step away from your workstation, your phone or tablet connects as an active control node:

- **Native Chat**: Ask questions, brainstorm architectural plans, or draft specifications directly from any mobile browser or installed PWA.
- **Mobile Shell**: Send instructions to your desktop, initiate background agent runs, and view terminal output through an optimized mobile view.
- **Approval Reviews**: Review sensitive bot tool calls (such as git pushes or external API writes) and authorize them with one tap.
- **Task and Diff Inspection**: Check open task status, inspect syntax-highlighted git diffs, and toggle project environment variables.

## Frequently Asked Questions

### Can I run developer coding CLIs directly on my smartphone?
No. CLI agents require local desktop operating systems, compilers, and git binaries. Mobile devices connect to your desktop via remote handoff.

### What happens if my desktop computer is asleep or offline?
You can still converse with bots in cloud-backed chat, inspect project markdown files, and review task lists synced to your database.

### Do I need to configure port forwarding on my home router to connect?
No. SuperConsole synchronizes state through your encrypted Turso database mirror or web gateway without complex network configuration.

## Content / CMS HTML Export

```html
<p>SuperConsole is designed around an asymmetrical computing model: your desktop workstation acts as the execution engine for coding CLIs, while phones and tablets serve as portable command surfaces.</p>

<h2>The Asymmetric Device Architecture</h2>
<p>Developer tools such as compilers, test runners, git worktrees, and agent CLIs (Claude Code, Codex, Antigravity) require native desktop operating environments:</p>
<ul>
  <li><strong>Desktop Workstation:</strong> Spawns native pseudo-terminals (PTY), runs CLI coding agents, manages git checkouts, and hosts the local gateway server.</li>
  <li><strong>Mobile &amp; Tablet:</strong> Provides native conversational chat, mobile touch terminal controls with virtual accessory keys, and one-tap approval triage.</li>
</ul>

<h2>Desktop as Primary Runner</h2>
<p>Because coding agents generate file diffs and run commands against local repositories, all terminal-based CLI agents execute on your primary desktop or server. Your desktop manages WebGL terminal sessions, local SQLite databases, decrypted credential stores, and live stream forwarding.</p>

<h2>Mobile and Tablet as Command Surfaces</h2>
<ul>
  <li><strong>Native Chat:</strong> Query models, brainstorm architectural plans, or draft specifications from any mobile browser or PWA.</li>
  <li><strong>Mobile Shell:</strong> Send tasks to your desktop, initiate background agent runs, and view streaming terminal output remotely.</li>
  <li><strong>Approval Reviews:</strong> Review sensitive tool actions and authorize or reject them with a single tap.</li>
  <li><strong>Task &amp; Diff Inspection:</strong> Track open engineering tasks, inspect syntax-highlighted code diffs, and toggle project environment keys.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I run developer coding CLIs directly on my smartphone?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. CLI agents require local desktop operating systems, compilers, and git binaries. Mobile devices connect to your desktop via remote handoff.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">What happens if my desktop computer is asleep or offline?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>You can still converse with bots in cloud-backed chat, inspect project markdown files, and review task lists synced to your database.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Do I need to configure port forwarding on my home router to connect?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. SuperConsole synchronizes state through your encrypted Turso database mirror or web gateway without complex network configuration.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/across-devices/connect-a-device">Connect a Device</a>: Pair mobile devices and secondary workstations.</li>
  <li><a href="/docs/across-devices/mobile-shell">Mobile Shell: Remote Handoff</a>: Trigger desktop runs remotely.</li>
  <li><a href="/docs/across-devices/what-stays-on-each-device">What Stays on Each Device</a>: Local versus synced data boundaries.</li>
</ul>
```
