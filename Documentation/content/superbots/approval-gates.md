---
title: "Approval Gates"
subtitle: "Safety boundaries for sensitive tool actions"
seo_title: "Approval Gates in SuperConsole Guide | SuperConsole"
slug: approval-gates
description: "Learn how SuperConsole approval gates inspect tool executions, protecting write operations, shell commands, and identity changes with human authorization."
collection: superbots
type: concept
order: 5
updated: 2026-10-22
status: verified
faq:
  - q: "What actions trigger an approval gate in SuperConsole?"
    a: "Sensitive actions such as shell executions, browser automation, connector write operations, updates to SOUL.md, and delegating tasks to other bots trigger gates."
  - q: "Can a bot write to its own memory without prompting for approval?"
    a: "Yes. When a bot calls update_memory or writes to its own bot category, the action logs to the audit trail and proceeds without interrupting the task."
  - q: "What approval modes are available for SuperBots?"
    a: "SuperConsole provides three approval modes: sensitive_only (the default), always (prompting on every tool call), and never (running unattended)."
---

Approval gates protect your repository and external infrastructure by intercepting sensitive tool actions before they run, requiring human authorization.

## How Approval Gates Work

Whenever a SuperBot attempts to invoke a tool, SuperConsole evaluates the request against security policies in the Rust core:

```text
Bot calls Tool
     ↓
Is action sensitive?
  ├── No  ──→ Execute tool and log to audit trail
  └── Yes ──→ Check approval mode and allowlist
                ├── Matched Allowlist Rule ──→ Execute tool
                └── Gate Triggers ──────────→ Pause run & post to Inbox
```

If an action requires authorization, SuperConsole pauses the execution thread and creates an approval request containing the tool name, target resource, and full parameter preview.

## Sensitive Actions (Gated by Default)

The following actions trigger an approval gate under the standard `sensitive_only` policy:

- **Connector Write Operations**: Any `connector_request` using `POST`, `PUT`, `DELETE`, or `PATCH` (such as creating GitHub issues or updating Slack channels).
- **Identity Updates (`update_soul`)**: Any attempt by a bot to edit its own `SOUL.md` persona or behavioral rules.
- **Cross-Category Memory Writes**: Writing to shared project memory categories outside the bot's private namespace (`bot-<slug>`).
- **Bot Delegation (`delegate_to_bot`)**: Handing off a task or context to another bot in the workspace.
- **Skill Proposals (`propose_skill`)**: Creating new system skills for the project.
- **Browser Automation (`browser_*`)**: Launching browser windows, clicking elements, or submitting web forms.
- **Shell Commands (`shell`, `bash`, `exec`)**: Spawning terminal commands or modifying files on disk.
- **Explicit Requests (`request_approval`)**: Direct requests initiated by the bot when requesting human clarification.

## Non-Blocking Safe Actions

To maintain high throughput, safe operations run without interruption:

- **Read-Only Connector Requests**: `GET` calls to external APIs proceed immediately.
- **Private Memory Updates**: Updating its own `MEMORY.md` file or saving notes inside its own `bot-<slug>` memory folder logs to the audit trail without halting the run.
- **Knowledge Searches**: Searching project wiki articles, vector memory, or local skills proceeds autonomously.

## Approval Modes

You can configure approval sensitivity per bot in `agent.md`:

| Mode | Behavior | Recommended For |
| :--- | :--- | :--- |
| **`sensitive_only`** (Default) | Halts write operations and shell commands; permits safe reads and private memory notes. | Daily development and team collaboration |
| **`always`** | Halts all tool calls, requiring human approval for every external interaction. | High-security environments and new bot onboarding |
| **`never`** | Runs all tools without interruption, except explicit `request_approval` calls. | Trusted internal testing environments |

## Content / CMS HTML Export

```html
<p>Approval gates protect your repository and external infrastructure by intercepting sensitive tool actions before they run, requiring human authorization.</p>

<h2>How Approval Gates Work</h2>
<p>Whenever a SuperBot attempts to invoke a tool, SuperConsole evaluates the request against security policies in the Rust core:</p>
<ul>
  <li>Safe read operations execute immediately and log to the audit trail.</li>
  <li>Sensitive actions pause execution and generate an approval card in your desktop and mobile inboxes.</li>
</ul>

<h2>Sensitive Actions (Gated by Default)</h2>
<ul>
  <li><strong>Connector Write Operations:</strong> Any <code>connector_request</code> using <code>POST</code>, <code>PUT</code>, <code>DELETE</code>, or <code>PATCH</code>.</li>
  <li><strong>Identity Updates (<code>update_soul</code>):</strong> Any attempt by a bot to edit its own <code>SOUL.md</code> persona.</li>
  <li><strong>Cross-Category Memory Writes:</strong> Writing outside the bot's private namespace (<code>bot-&lt;slug&gt;</code>).</li>
  <li><strong>Bot Delegation (<code>delegate_to_bot</code>):</strong> Handing off tasks to other bots in the workspace.</li>
  <li><strong>Skill Proposals (<code>propose_skill</code>):</strong> Creating new project skills.</li>
  <li><strong>Browser Automation:</strong> Launching browser windows, clicking elements, or submitting web forms.</li>
  <li><strong>Shell Commands:</strong> Spawning terminal commands or modifying files on disk.</li>
</ul>

<h2>Approval Modes</h2>
<table>
  <thead>
    <tr>
      <th>Mode</th>
      <th>Behavior</th>
      <th>Recommended For</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong><code>sensitive_only</code></strong> (Default)</td>
      <td>Halts write operations and shell commands; permits safe reads and private memory notes.</td>
      <td>Daily development and team collaboration</td>
    </tr>
    <tr>
      <td><strong><code>always</code></strong></td>
      <td>Halts all tool calls, requiring human approval for every external interaction.</td>
      <td>High-security environments and new bot onboarding</td>
    </tr>
    <tr>
      <td><strong><code>never</code></strong></td>
      <td>Runs all tools without interruption, except explicit approval requests.</td>
      <td>Trusted internal testing environments</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What actions trigger an approval gate?" data-open="false">
    <p>Sensitive actions such as shell executions, browser automation, connector write operations, updates to SOUL.md, and delegating tasks to other bots trigger gates.</p>
  </div>
  <div data-type="accordion-item" data-title="Can a bot write to its own memory without approval?" data-open="false">
    <p>Yes. When a bot calls update_memory or writes to its own bot category, the action logs to the audit trail and proceeds without interrupting the task.</p>
  </div>
  <div data-type="accordion-item" data-title="What approval modes are available?" data-open="false">
    <p>SuperConsole provides three approval modes: sensitive_only (the default), always (prompting on every tool call), and never (running unattended).</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/superbots/approve-from-desktop-mobile-telegram">Approve from Any Device</a>: Desktop, mobile, and Telegram reviews.</li>
  <li><a href="/docs/recipes/approve-bot-action-from-phone">Approve Actions on Mobile</a>: Mobile approval workflow.</li>
  <li><a href="/docs/superbots/weekly-budgets-and-autostop">Weekly Budgets &amp; Autostop</a>: Capping bot spend.</li>
</ul>
```
