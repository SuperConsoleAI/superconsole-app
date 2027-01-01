---
title: "What are SuperBots?"
subtitle: "Autonomous agents with identity and safety gates"
seo_title: "What are SuperBots in SuperConsole | SuperConsole"
slug: what-are-superbots
description: "Discover SuperBots in SuperConsole: autonomous AI agents with persistent identity, long-term memory, weekly budget caps, and multi-channel approval gates."
collection: superbots
type: concept
order: 1
updated: 2026-10-22
status: verified
faq:
  - q: "How are SuperBots different from standard CLI coding agents?"
    a: "SuperBots maintain dedicated identities, persistent memory files, fine-grained approval gates, and budget limits across multiple execution modes."
  - q: "Where are bot definitions and memory files stored?"
    a: "Bot configurations reside directly in your repository under .superconsole/agents/<bot-slug>/, making them version-controlled and portable."
  - q: "Can SuperBots perform actions without human supervision?"
    a: "They can execute safe read actions autonomously, but sensitive actions such as file modifications or external API writes trigger approval gates."
---

SuperBots are autonomous, project-scoped AI agents equipped with persistent identities, cumulative memory stores, configurable approval gates, and weekly spending budgets.

## The SuperBot Concept

While standard CLI coding tools act as transient command-line utilities, a SuperBot represents a persistent virtual teammate designed for specific recurring responsibilities:

- **Dedicated Persona**: Each bot maintains distinct behavioral guidelines and domain expertise defined in markdown.
- **Long-Term Memory**: Bots preserve project learnings, architectural guidelines, and past task summaries across sessions.
- **Safety and Governance**: Outgoing API writes, shell commands, and file updates require explicit human authorization depending on your approval mode.
- **Spending Discipline**: Weekly token budgets prevent unbounded recursive runs from accumulating unexpected provider costs.
- **Multiple Run Modes**: A single bot can converse in native chat, execute inside terminal PTYs, or run headless tasks triggered by schedules or webhooks.

## Architecture and File-Based Design

SuperBots follow a file-based architecture stored inside your workspace repository:

```text
.superconsole/agents/<bot-slug>/
├── agent.md        # Core configuration, model selection, run mode, tools
├── SOUL.md         # Persona, instructions, domain boundaries, tone
├── MEMORY.md       # Bot-curated long-term memory and project knowledge
└── HEARTBEAT.md    # Recurring health status and scheduled task checklist
```

Because these files live directly in your source tree, your team can version-control bot behaviors with git, review changes in pull requests, and share agent definitions across team members.

## Security and Human-in-the-Loop Control

SuperBots run with built-in guardrails:

- **Credential Redaction**: Bots do not access raw API keys or database connection strings directly. SuperConsole handles external communication through an internal proxy.
- **Cross-Device Approvals**: Approval prompts surface in your desktop inbox, mobile interface, or Telegram channel with one-click review actions.
- **Automatic Budget Caps**: Once a bot reaches its weekly dollar limit, background executions pause until the next cycle or until you raise the limit.

## Content / CMS HTML Export

```html
<p>SuperBots are autonomous, project-scoped AI agents equipped with persistent identities, cumulative memory stores, configurable approval gates, and weekly spending budgets.</p>

<h2>The SuperBot Concept</h2>
<p>While standard CLI coding tools act as transient command-line utilities, a SuperBot represents a persistent virtual teammate designed for specific recurring responsibilities:</p>
<ul>
  <li><strong>Dedicated Persona:</strong> Each bot maintains distinct behavioral guidelines and domain expertise defined in markdown.</li>
  <li><strong>Long-Term Memory:</strong> Bots preserve project learnings, architectural guidelines, and past task summaries across sessions.</li>
  <li><strong>Safety and Governance:</strong> Outgoing API writes, shell commands, and file updates require explicit human authorization depending on your approval mode.</li>
  <li><strong>Spending Discipline:</strong> Weekly token budgets prevent unbounded recursive runs from accumulating unexpected provider costs.</li>
  <li><strong>Multiple Run Modes:</strong> A single bot can converse in native chat, execute inside terminal PTYs, or run headless tasks triggered by schedules or webhooks.</li>
</ul>

<h2>Architecture and File-Based Design</h2>
<p>SuperBots follow a file-based architecture stored inside your workspace repository:</p>
<pre data-filename="directory-structure"><code>.superconsole/agents/&lt;bot-slug&gt;/
├── agent.md        # Core configuration, model selection, run mode, tools
├── SOUL.md         # Persona, instructions, domain boundaries, tone
├── MEMORY.md       # Bot-curated long-term memory and project knowledge
└── HEARTBEAT.md    # Recurring health status and scheduled task checklist</code></pre>
<p>Because these files live directly in your source tree, your team can version-control bot behaviors with git, review changes in pull requests, and share agent definitions across team members.</p>

<h2>Security and Human-in-the-Loop Control</h2>
<p>SuperBots run with built-in guardrails:</p>
<ul>
  <li><strong>Credential Redaction:</strong> Bots do not access raw API keys or database connection strings directly. SuperConsole handles external communication through an internal proxy.</li>
  <li><strong>Cross-Device Approvals:</strong> Approval prompts surface in your desktop inbox, mobile interface, or Telegram channel with one-click review actions.</li>
  <li><strong>Automatic Budget Caps:</strong> Once a bot reaches its weekly dollar limit, background executions pause until the next cycle or until you raise the limit.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="How are SuperBots different from CLI tools?" data-open="false">
    <p>SuperBots maintain dedicated identities, persistent memory files, fine-grained approval gates, and budget limits across multiple execution modes.</p>
  </div>
  <div data-type="accordion-item" data-title="Where are bot definitions stored?" data-open="false">
    <p>Bot configurations reside directly in your repository under .superconsole/agents/&lt;bot-slug&gt;/, making them version-controlled and portable.</p>
  </div>
  <div data-type="accordion-item" data-title="Can SuperBots act without supervision?" data-open="false">
    <p>They can execute safe read actions autonomously, but sensitive actions such as file modifications or external API writes trigger approval gates.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/superbots/bot-anatomy">Bot Anatomy Guide</a>: Deep dive into agent.md, SOUL.md, MEMORY.md, and HEARTBEAT.md.</li>
  <li><a href="/docs/superbots/approval-gates">Approval Gates</a>: How tool approval gates function.</li>
  <li><a href="/docs/recipes/build-your-first-superbot">Build First SuperBot</a>: Step-by-step tutorial.</li>
</ul>
```
