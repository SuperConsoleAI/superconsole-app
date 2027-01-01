---
title: "FAQ"
subtitle: "Frequently asked questions about SuperConsole"
seo_title: "Frequently Asked Questions (FAQ) Guide | SuperConsole"
slug: faq
description: "Find direct answers to frequently asked questions about SuperConsole, covering offline usage, model provider keys, multi-device sync, and local data storage."
collection: help
type: concept
order: 2
updated: 2026-10-23
status: verified
faq:
  - q: "Can SuperConsole run completely offline without an internet connection?"
    a: "Yes. The desktop app stores workspaces and configuration in a local SQLite database. If you use a local Ollama instance, no data ever leaves your computer."
  - q: "Do CLI agents like Claude Code or Droid run directly on my mobile phone?"
    a: "No. CLI agents run exclusively on your desktop Mac. The mobile companion connects over your local network or Turso to trigger and monitor work on the desktop."
  - q: "Do I need to pay for a SuperConsole cloud subscription to use the app?"
    a: "No. SuperConsole is local-first software. You can bring your own model provider API keys and connect your own free Turso database for optional sync."
---

Find clear answers to common questions about SuperConsole architecture, supported platforms, data storage, and CLI agent execution.

## General Architecture

### Does SuperConsole require an account or cloud login?

No. You can download and use SuperConsole immediately without signing up. All workspaces, settings, memory, and chat sessions are written directly to your local machine.

### Can I run SuperConsole completely offline?

Yes. The application core, embedded SQLite database, terminal emulator, and workspace tools operate with no internet connection. When you connect local model providers such as Ollama, your prompts and agent operations remain entirely on your local hardware.

### Which operating systems are supported?

SuperConsole currently ships as a native macOS application optimized for Apple Silicon (M1/M2/M3/M4). Support for Windows and Linux is planned on our product roadmap.

## CLI Agents and SuperBots

### Do CLI agents run on mobile devices?

No. Complex CLI agents (such as Claude Code, Droid, Codex, and Antigravity) run exclusively on your desktop computer where your development toolchains and compilers reside. Mobile companion interfaces use native chat to communicate with your desktop daemon or dispatch tasks.

### Can I use different AI models for different projects?

Yes. You can configure model selections and provider API keys at the project level, organization level, or global account level. Project-specific choices override higher-level defaults.

### What happens if a bot attempts a destructive action?

SuperConsole places sensitive tools (such as deleting files or running arbitrary shell commands) behind approval gates. When a bot encounters an approval gate, execution pauses until you grant permission from the desktop, your mobile companion, or Telegram.

## Data and Synchronization

### Where is my project data stored?

Your configuration, long-term memory, and workspace rules live in the `.superconsole/` folder inside your project directory. App-level metadata and encrypted keys are stored in an embedded SQLite database on your Mac.

### How does multi-device synchronization work?

Synchronization uses your own Turso database (`userdb`). SuperConsole replicates encrypted tables directly to your Turso instance without routing through proprietary intermediary servers.

## Frequently Asked Questions

### Can SuperConsole run completely offline without an internet connection?
Yes. The desktop app stores workspaces and configuration in a local SQLite database. If you use a local Ollama instance, no data ever leaves your computer.

### Do CLI agents like Claude Code or Droid run directly on my mobile phone?
No. CLI agents run exclusively on your desktop Mac. The mobile companion connects over your local network or Turso to trigger and monitor work on the desktop.

### Do I need to pay for a SuperConsole cloud subscription to use the app?
No. SuperConsole is local-first software. You can bring your own model provider API keys and connect your own free Turso database for optional sync.

## Next- Learn about local execution in [go local run fully offline](/your-data/go-local-run-fully-offline).
- Configure your personal database in [bring your own Turso](/your-data/bring-your-own-turso).
- Understand encryption in [privacy and security](/help/privacy-and-security).
- See upcoming platform support in [product roadmap](/help/roadmap).

## Content / CMS HTML Export

```html
<p>Find clear answers to common questions about SuperConsole architecture, supported platforms, data storage, and CLI agent execution.</p>

<h2>General Architecture</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Does SuperConsole require an account or cloud login?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. You can download and use SuperConsole immediately without signing up. All workspaces, settings, memory, and chat sessions are written directly to your local machine.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I run SuperConsole completely offline?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. The application core, embedded SQLite database, terminal emulator, and workspace tools operate with no internet connection. When you connect local model providers such as Ollama, your prompts and agent operations remain entirely on your local hardware.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Which operating systems are supported?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>SuperConsole currently ships as a native macOS application optimized for Apple Silicon (M1/M2/M3/M4). Support for Windows and Linux is planned on our product roadmap.</p>
    </div>
  </div>
</div>

<h2>CLI Agents and SuperBots</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Do CLI agents run on mobile devices?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. Complex CLI agents (such as Claude Code, Droid, Codex, and Antigravity) run exclusively on your desktop computer where your development toolchains and compilers reside.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I use different AI models for different projects?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. You can configure model selections and provider API keys at the project level, organization level, or global account level. Project-specific choices override higher-level defaults.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">What happens if a bot attempts a destructive action?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>SuperConsole places sensitive tools behind approval gates. When a bot encounters an approval gate, execution pauses until you grant permission from desktop, mobile companion, or Telegram.</p>
    </div>
  </div>
</div>

<h2>Data and Synchronization</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Where is my project data stored?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Your configuration, long-term memory, and workspace rules live in the .superconsole/ folder inside your project directory. App-level metadata and encrypted keys are stored in an embedded SQLite database on your Mac.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">How does multi-device synchronization work?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Synchronization uses your own Turso database (userdb). SuperConsole replicates encrypted tables directly to your Turso instance without routing through proprietary intermediary servers.</p>
    </div>
  </div>
</div>
```
