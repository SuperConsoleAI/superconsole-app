---
title: "Bot Anatomy: agent.md, SOUL.md, MEMORY.md, HEARTBEAT.md"
subtitle: "The four core files defining a SuperBot"
seo_title: "Bot Anatomy and Identity Files Guide | SuperConsole"
slug: bot-anatomy
description: "Learn the four core files that define a SuperBot in SuperConsole: agent.md, SOUL.md, MEMORY.md, and HEARTBEAT.md for configuration, memory, and tasks."
collection: superbots
type: concept
order: 2
updated: 2026-10-22
status: verified
faq:
  - q: "Where do bot anatomy files live on disk?"
    a: "They live in your workspace folder at .superconsole/agents/<bot-slug>/ and can be committed to your git repository."
  - q: "How much content from these files is loaded into prompt context?"
    a: "SuperConsole reads up to 8,000 characters from SOUL.md, agent.md, and MEMORY.md to maintain token efficiency."
  - q: "Can a bot edit its own SOUL.md or MEMORY.md files?"
    a: "A bot can update MEMORY.md automatically with audit logging, while updates to SOUL.md require human approval before changes apply."
---

SuperBots are defined through four markdown files stored inside your workspace repository at `.superconsole/agents/<bot-slug>/`.

## Directory Layout

```text
.superconsole/agents/<bot-slug>/
├── agent.md        # Metadata, model selection, tools, and budget
├── SOUL.md         # Behavioral identity, principles, and boundaries
├── MEMORY.md       # Long-term knowledge base and learned patterns
└── HEARTBEAT.md    # Scheduled check routines and recurring tasks
```

## 1. agent.md (Configuration & Capabilities)

`agent.md` defines how SuperConsole launches and manages the bot. It contains YAML frontmatter followed by an overview:

```markdown
---
name: "Code Reviewer"
description: "Audits pull requests, verifies test coverage, and flags security issues."
model: "claude-3-7-sonnet"
run_mode: "auto"
budget_limit_usd: 20.00
approval_mode: "sensitive_only"
tools:
  - "connector_request"
  - "shell"
  - "project_memory_search"
skills:
  - "git-review"
  - "security-audit"
---

# Code Reviewer

This bot performs automated audits across pull requests and reports findings.
```

When SuperConsole injects `agent.md` into prompt context, it strips the YAML frontmatter and injects the markdown body up to 8,000 characters.

## 2. SOUL.md (Identity & Behavioral Boundaries)

`SOUL.md` serves as the cognitive compass of the agent. It establishes:

- Role definition, tone, and communication style.
- Explicit constraints (such as avoiding direct pushes to the `main` branch).
- Problem-solving frameworks and architectural philosophies.

Because `SOUL.md` governs agent behavior, modifications requested by the bot via the `update_soul` tool require human approval in your inbox.

## 3. MEMORY.md (Curated Long-Term Memory)

`MEMORY.md` preserves high-signal learnings across chat sessions and headless runs:

- Discovered build quirks and library idiosyncrasies.
- User coding conventions and project formatting rules.
- Historical bug resolutions and past architectural decisions.

A bot can append new learnings to its own memory store using `update_memory`. These updates write to disk and log to the audit trail without halting task execution.

## 4. HEARTBEAT.md (Routine Health Checklist)

`HEARTBEAT.md` outlines recurring checks executed during scheduled routines or periodic wakeups:

- Verifying dependencies for outdated packages.
- Reviewing test suites and build output.
- Checking webhook queues or triage inboxes.

SuperConsole also checks for a workspace root `HEARTBEAT.md` file to give bots high-level context on overall repository health.

## Content / CMS HTML Export

```html
<p>SuperBots are defined through four markdown files stored inside your workspace repository at <code>.superconsole/agents/&lt;bot-slug&gt;/</code>.</p>

<h2>Directory Layout</h2>
<pre data-filename="directory-layout"><code>.superconsole/agents/&lt;bot-slug&gt;/
├── agent.md        # Metadata, model selection, tools, and budget
├── SOUL.md         # Behavioral identity, principles, and boundaries
├── MEMORY.md       # Long-term knowledge base and learned patterns
└── HEARTBEAT.md    # Scheduled check routines and recurring tasks</code></pre>

<h2>1. agent.md (Configuration &amp; Capabilities)</h2>
<p><code>agent.md</code> defines how SuperConsole launches and manages the bot, containing YAML frontmatter followed by a markdown description:</p>
<pre data-filename="agent.md"><code>---
name: "Code Reviewer"
description: "Audits pull requests, verifies test coverage, and flags security issues."
model: "claude-3-7-sonnet"
run_mode: "auto"
budget_limit_usd: 20.00
approval_mode: "sensitive_only"
tools:
  - "connector_request"
  - "shell"
  - "project_memory_search"
skills:
  - "git-review"
  - "security-audit"
---</code></pre>
<p>When SuperConsole injects <code>agent.md</code> into prompt context, it strips the YAML frontmatter and injects the markdown body up to 8,000 characters.</p>

<h2>2. SOUL.md (Identity &amp; Behavioral Boundaries)</h2>
<p><code>SOUL.md</code> serves as the cognitive compass of the agent, establishing role definition, communication tone, and architectural rules. Updates requested by the bot via <code>update_soul</code> require human approval.</p>

<h2>3. MEMORY.md (Curated Long-Term Memory)</h2>
<p><code>MEMORY.md</code> preserves high-signal learnings across sessions (build quirks, conventions, bug resolutions). Bots update memory using <code>update_memory</code> without halting execution.</p>

<h2>4. HEARTBEAT.md (Routine Health Checklist)</h2>
<p><code>HEARTBEAT.md</code> outlines recurring checks executed during scheduled routines or periodic wakeups, ensuring dependencies and test suites stay healthy.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Where do bot anatomy files live on disk?" data-open="false">
    <p>They live in your workspace folder at .superconsole/agents/&lt;bot-slug&gt;/ and can be committed to your git repository.</p>
  </div>
  <div data-type="accordion-item" data-title="How much content is loaded into prompt context?" data-open="false">
    <p>SuperConsole reads up to 8,000 characters from SOUL.md, agent.md, and MEMORY.md to maintain token efficiency.</p>
  </div>
  <div data-type="accordion-item" data-title="Can a bot edit its own SOUL.md or MEMORY.md?" data-open="false">
    <p>A bot can update MEMORY.md automatically with audit logging, while updates to SOUL.md require human approval before changes apply.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/superbots/bot-chat-and-context-seeding">Bot Context Seeding</a>: How prompt context is assembled.</li>
  <li><a href="/docs/superbots/approval-gates">Bot Approval Gates</a>: Tool gating and safety policies.</li>
  <li><a href="/docs/superbots/weekly-budgets-and-autostop">Weekly Budgets &amp; Autostop</a>: Capping bot spend.</li>
</ul>
```
