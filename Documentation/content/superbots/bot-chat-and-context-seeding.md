---
title: "Bot Chat and Context Seeding"
subtitle: "How prompt context is assembled before inference"
seo_title: "Bot Chat and Context Seeding in SuperConsole | SuperConsole"
slug: bot-chat-and-context-seeding
description: "Learn how SuperConsole seeds bot context: identity files, previous session summaries, workspace guidelines, active skills, rules, and before-prompt hooks."
collection: superbots
type: concept
order: 4
updated: 2026-10-22
status: verified
faq:
  - q: "Are all files from .superconsole/ injected into the bot prompt?"
    a: "No. SuperConsole selectively reads core identity files and caps each section at 8,000 characters to keep context windows focused and cost-effective."
  - q: "Why does context seeding exclude CLAUDE.md for SuperBots?"
    a: "CLAUDE.md is specifically structured for command-line coding workflows. SuperBots use SOUL.md and brand-voice.md for their persona and tone."
  - q: "Does SuperConsole inject previous session summaries into resumed chats?"
    a: "No. Previous session summaries are only seeded on fresh conversations. Resumed sessions retain their full existing message history."
---

Whenever a SuperBot receives a user message or begins a scheduled run, SuperConsole builds a structured system prompt combining identity files, project status, available tools, and workspace rules.

## The Seeding Pipeline

SuperConsole constructs the system prompt through an ordered, deterministic pipeline:

```text
1. Identity Files (SOUL.md, agent.md, MEMORY.md)
   ↓
2. Previous Session Summary (Fresh sessions only, max 4,000 chars)
   ↓
3. Workspace Guidelines (brand-voice.md, root HEARTBEAT.md)
   ↓
4. Tool and Skill Manifests (Connected services, active skills)
   ↓
5. Bot Self-Description (Path references and memory search pointers)
   ↓
6. Before-Prompt Hook (.superconsole/hooks/ run dynamically)
   ↓
7. Always-Apply Rules (.superconsole/rules/ marked active)
```

## 1. Identity Files (Tier 1)

SuperConsole loads three core files from `.superconsole/agents/<bot-slug>/`:

- **`SOUL.md`**: Loaded under the heading `# Soul` (capped at 8,000 characters).
- **`agent.md`**: Stripped of YAML frontmatter, then injected under `# Agent definition` (capped at 8,000 characters).
- **`MEMORY.md`**: Injected under `# Memory` (capped at 8,000 characters).

## 2. Session Continuity

For brand-new sessions, SuperConsole retrieves the latest compaction summary from the database and injects it under `# Previous session summary` (capped at 4,000 characters). This preserves high-level conversational memory across restarts. When resuming an existing thread, this step is skipped because the active conversation history is already present.

## 3. Project Guidelines and Status

SuperConsole checks the workspace root for high-level repository context:

- **`brand-voice.md`**: Injected if present, providing team communication tone and style standards.
- **`HEARTBEAT.md`**: Injected if present, giving the bot current project health and status updates.

Files written specifically for coding CLIs (such as `CLAUDE.md`) are excluded to avoid conflicting system instructions.

## 4. Connected Tools and Skills

SuperConsole appends declarations for all active integrations:

- **Connected Tools**: Injects service names (such as GitHub, Linear, or Slack) while informing the model that credentials are proxy-injected by SuperConsole.
- **Active Skills**: Lists available skill names and short descriptions, instructing the bot to call `skill_view` when complete instructions are needed.

## 5. Self-Identification and On-Demand Memory

The bot receives an explicit identity statement confirming its slug, its directory path, and instructions to query its long-term store on demand using `project_memory_search(category="bot-<slug>")` rather than bulk-loading entire memory tables.

## 6. Dynamic Hooks and Rules

Before prompt dispatch, SuperConsole executes the `before-prompt` hook if configured in `.superconsole/hooks/`, appending any script output to the context. It then appends all rules from `.superconsole/rules/` that have `always_apply` enabled.

## Content / CMS HTML Export

```html
<p>Whenever a SuperBot receives a user message or begins a scheduled run, SuperConsole builds a structured system prompt combining identity files, project status, available tools, and workspace rules.</p>

<h2>The Seeding Pipeline</h2>
<p>SuperConsole constructs the system prompt through an ordered, deterministic pipeline:</p>
<div data-type="steps">
  <div data-step="1">
    <h3>Identity Files</h3>
    <p>Loads <code>SOUL.md</code> (capped at 8,000 chars), <code>agent.md</code> stripped of YAML frontmatter (capped at 8,000 chars), and <code>MEMORY.md</code> (capped at 8,000 chars).</p>
  </div>
  <div data-step="2">
    <h3>Session Continuity</h3>
    <p>For fresh sessions, retrieves the latest compaction summary from the database and injects it under <code># Previous session summary</code> (capped at 4,000 chars).</p>
  </div>
  <div data-step="3">
    <h3>Workspace Guidelines</h3>
    <p>Injects <code>brand-voice.md</code> and root <code>HEARTBEAT.md</code> if present in the workspace root.</p>
  </div>
  <div data-step="4">
    <h3>Tool &amp; Skill Manifests</h3>
    <p>Appends declarations for connected services and active skills, instructing the bot to query details on demand.</p>
  </div>
  <div data-step="5">
    <h3>Dynamic Hooks &amp; Rules</h3>
    <p>Executes <code>before-prompt</code> hooks and appends active rules from <code>.superconsole/rules/</code>.</p>
  </div>
</div>

<h2>Selective Loading and Token Hygiene</h2>
<p>Files written specifically for coding CLIs (such as <code>CLAUDE.md</code>) are excluded to avoid conflicting instructions, and bot memory searches are executed dynamically via <code>project_memory_search</code> rather than bulk-loading entire memory tables.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Are all files in .superconsole/ injected into prompts?" data-open="false">
    <p>No. SuperConsole selectively reads core identity files and caps each section at 8,000 characters to keep context windows focused and cost-effective.</p>
  </div>
  <div data-type="accordion-item" data-title="Why does context seeding exclude CLAUDE.md?" data-open="false">
    <p>CLAUDE.md is specifically structured for command-line coding workflows. SuperBots use SOUL.md and brand-voice.md for their persona and tone.</p>
  </div>
  <div data-type="accordion-item" data-title="Does SuperConsole inject past summaries into resumed chats?" data-open="false">
    <p>No. Previous session summaries are only seeded on fresh conversations. Resumed sessions retain their full existing message history.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/superbots/bot-anatomy">Bot Anatomy Guide</a>: Core identity files reference.</li>
  <li><a href="/docs/core-features/chat-compaction-session-logs">Chat Compaction &amp; Logs</a>: Compaction architecture.</li>
  <li><a href="/docs/superbots/approval-gates">Bot Approval Gates</a>: Tool security and safety boundaries.</li>
</ul>
```
