---
title: "Slash Command Reference"
subtitle: "Built-in commands and context token shortcuts"
seo_title: "Slash Command Syntax and Usage Reference | SuperConsole"
slug: slash-command-reference
description: "Reference built-in slash commands and autocomplete tokens in SuperConsole, including compacting chat context and injecting skills, rules, or wiki pages."
collection: reference
type: reference
order: 3
updated: 2026-10-23
status: verified
faq:
  - q: "How do I bring up the slash command menu in chat?"
    a: "Type a forward slash / into the native chat message input. An interactive autocomplete popup will display available commands and context tokens."
  - q: "Can custom scripts be triggered by a slash command?"
    a: "Yes. Any executable script or markdown prompt saved inside your workspace under .superconsole/commands/ appears automatically as a custom slash command."
  - q: "What does /compact do in native chat?"
    a: "The /compact command summarizes preceding conversation messages into a concise briefing, clearing token overhead while preserving decisions and context."
---

SuperConsole provides two types of slash commands: action commands that trigger specific operations (such as compacting conversation history or switching models) and context insertion tokens that inject documentation, memory categories, or skills into your prompt.

## Built-In Chat Commands

These commands operate directly inside native chat and bot conversations:

| Command | Description | Example |
| --- | --- | --- |
| `/compact` | Summarizes earlier session messages to reclaim context window space. | `/compact` |
| `/status` | Displays running jobs, pending approvals, and scheduled triggers. | `/status` |
| `/clear` | Clears the current chat view without deleting saved session logs. | `/clear` |

## Context Insertion Tokens

Typing `/` followed by a token prefix attaches structured workspace knowledge to your prompt:

| Token syntax | Target | Description |
| --- | --- | --- |
| `/skill:<name>` | `.superconsole/skills/<name>/` | Injects instructions and tools from an active skill bundle. |
| `/connector:<service>` | Project connector | Injects authentication context and schema for a configured service. |
| `/agent:<name>` | `.superconsole/agents/<name>/` | Delegates the task or injects the persona of a specific agent. |
| `/rule:<slug>` | `.superconsole/rules/<slug>.mdc` | Enforces specific coding standards or boundaries in the prompt. |
| `/context:<slug>` | `.superconsole/context/<slug>.md` | Appends architectural overviews or background notes. |
| `/memory:<category>` | `.superconsole/memory/<cat>.md` | Injects project memory (`preferences`, `decisions`, `facts`, `patterns`, `recent`). |
| `/wiki:<slug>` | Project Wiki | Attaches an internal wiki reference page to the conversation. |
| `/session:<id>` | `.superconsole/sessions/<id>` | Pulls in the transcript and outcome of an earlier work session. |

## Terminal and CLI Runner Commands

When interacting with live CLI agent sessions (such as Claude Code or Droid) inside a terminal pane, SuperConsole supports runner control commands:

| Command | Usage | Description |
| --- | --- | --- |
| `/model <name>` | `/model claude-3-7-sonnet` | Switches the active model for the running CLI process. |
| `/effort <level>` | `/effort high` | Adjusts the reasoning effort level (`low`, `medium`, `high`, `max`). |

## Telegram Bot Commands

When you connect a Telegram bot, SuperConsole recognizes the following commands in direct messages and group topics:

| Command | Description | Example |
| --- | --- | --- |
| `/workspaces` | Lists all registered projects and their configured agents. | `/workspaces` |
| `/status` | Shows active automations and next scheduled runs. | `/status` |
| `/run <workspace> <cmd>` | Executes a shell command inside a workspace and returns output. | `/run backend npm test` |
| `/schedule <cmd> <cron>` | Schedules a new recurring automation job. | `/schedule /audit 0 9 * * 1` |
| `/help` | Prints available Telegram bot commands and usage guidelines. | `/help` |

## Frequently Asked Questions

### How do I bring up the slash command menu in chat?
Type a forward slash / into the native chat message input. An interactive autocomplete popup will display available commands and context tokens.

### Can custom scripts be triggered by a slash command?
Yes. Any executable script or markdown prompt saved inside your workspace under .superconsole/commands/ appears automatically as a custom slash command.

### What does /compact do in native chat?
The /compact command summarizes preceding conversation messages into a concise briefing, clearing token overhead while preserving decisions and context.

## Next- Learn how conversational sessions work in [native chat](/core-features/native-chat).
- Understand memory pruning in [chat compaction and session logs](/core-features/chat-compaction-and-session-logs).
- Manage mobile and chat routing in [telegram bot setup](/integrations/telegram-bot-setup).
- Discover folder layouts in [the .superconsole directory](/configuration/the-superconsole-directory).

## Content / CMS HTML Export

```html
<p>SuperConsole provides two types of slash commands: action commands that trigger specific operations (such as compacting conversation history or switching models) and context insertion tokens that inject documentation, memory categories, or skills into your prompt.</p>

<h2>Built-In Chat Commands</h2>
<table>
  <thead>
    <tr>
      <th>Command</th>
      <th>Description</th>
      <th>Action</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>/compact</code></td>
      <td>Compact message history</td>
      <td>Condenses context into a persistent summary to free token capacity.</td>
    </tr>
    <tr>
      <td><code>/model</code></td>
      <td>Switch active LLM model</td>
      <td>Opens model selector to change provider or model inline.</td>
    </tr>
    <tr>
      <td><code>/clear</code></td>
      <td>Clear chat view</td>
      <td>Clears visible messages without erasing underlying session state.</td>
    </tr>
    <tr>
      <td><code>/cost</code></td>
      <td>Show session cost</td>
      <td>Displays token usage breakdown and incurred cost for current thread.</td>
    </tr>
    <tr>
      <td><code>/help</code></td>
      <td>Command help</td>
      <td>Lists all supported commands, keyboard shortcuts, and options.</td>
    </tr>
  </tbody>
</table>

<h2>Context Insertion Tokens</h2>
<table>
  <thead>
    <tr>
      <th>Token</th>
      <th>Target</th>
      <th>Inserted Context</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>/skill:&lt;name&gt;</code></td>
      <td>Custom Skill</td>
      <td>Injects instructions and runnable scripts from a project skill.</td>
    </tr>
    <tr>
      <td><code>/wiki:&lt;slug&gt;</code></td>
      <td>Wiki Document</td>
      <td>Attaches a project wiki page or architectural spec to the prompt.</td>
    </tr>
    <tr>
      <td><code>/rule:&lt;name&gt;</code></td>
      <td>Project Rule</td>
      <td>Enforces specific behavioral or coding guidelines.</td>
    </tr>
    <tr>
      <td><code>/file:&lt;path&gt;</code></td>
      <td>Project File</td>
      <td>Embeds target file contents with line-number references.</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">How do I bring up the slash command menu in chat?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Type a forward slash / into the native chat message input. An interactive autocomplete popup will display available commands and context tokens.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can custom scripts be triggered by a slash command?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Any executable script or markdown prompt saved inside your workspace under .superconsole/commands/ appears automatically as a custom slash command.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">What does /compact do in native chat?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The /compact command summarizes preceding conversation messages into a concise briefing, clearing token overhead while preserving decisions and context.</p>
    </div>
  </div>
</div>
```
