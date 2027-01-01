---
title: "Bot-to-Bot Handoffs"
subtitle: "Delegating tasks between specialized agents"
seo_title: "Bot to Bot Handoffs in SuperConsole | SuperConsole"
slug: bot-to-bot-handoffs
description: "Coordinate specialized AI agents in SuperConsole using bot-to-bot handoffs: task delegation, context passing, approval controls, and multi-agent workflows."
collection: superbots
type: concept
order: 10
updated: 2026-10-22
status: verified
faq:
  - q: "Can any bot delegate a task to any other bot in the workspace?"
    a: "Yes. Bots can discover peers using list_bots and initiate task delegation through the delegate_to_bot tool."
  - q: "Does delegating to another bot require human approval?"
    a: "Yes. By default, delegate_to_bot is classified as a sensitive tool action and triggers an approval card in your inbox."
  - q: "How is context shared during a handoff?"
    a: "The initiating bot provides a structured summary and task description, which SuperConsole injects as the primary prompt for the recipient agent."
---

SuperConsole enables multi-agent collaboration through bot-to-bot handoffs, allowing specialized agents to coordinate complex workflows across your codebase.

## The Multi-Agent Pipeline

Instead of relying on a single general-purpose agent to handle an entire software lifecycle, SuperConsole allows you to decompose workflows into domain-specific bots:

```text
Incoming Webhook / Issue
          │
          ▼
    [Triage Bot]
   Analyzes issue & reproduces bug
          │
          ▼  Calls delegate_to_bot(target="backend-dev")
   [Approval Gate]  ──→ User approves in Inbox
          │
          ▼
   [Backend Dev]
   Writes code patch & runs unit tests
          │
          ▼  Calls delegate_to_bot(target="security-auditor")
   [Security Auditor]
   Validates permissions & checks dependencies
```

## How Handoffs Work

When a bot determines that a task falls outside its domain:

1. **Discovery**: The bot calls `list_bots` to inspect available teammates defined in `.superconsole/agents/`.
2. **Delegation**: The bot invokes `delegate_to_bot`:
   - `target_bot`: The slug of the recipient bot (such as `code-reviewer` or `security-auditor`).
   - `task`: A structured summary explaining the objective, relevant file paths, and current status.
3. **Approval Gate**: Because delegating work spawns a secondary execution context, SuperConsole triggers an approval request in your inbox.
4. **Execution Dispatch**: Upon approval, SuperConsole spins up a session for the target bot, seeding its unique identity files (`SOUL.md`, `MEMORY.md`) alongside the delegated prompt.

## Example Scenario: Triage to Refactoring

Consider an automated bug report from a GitHub webhook:

1. **Bug Triage Bot** receives the crash report via an HTTP webhook trigger.
2. It reviews workspace logs, queries project vector memory, and isolates the bug to `src/utils/parser.ts`.
3. Rather than writing code directly, it calls:
   ```json
   {
     "target_bot": "refactor-engineer",
     "task": "Fix null pointer in parser.ts line 42 when parsing empty JSON payloads. Run tests via 'npm test'."
   }
   ```
4. You receive a notification on desktop and mobile: `Delegate to bot 'refactor-engineer'`.
5. You click **Approve**. The refactor bot begins work inside its own sandboxed context, reports its results, and logs completion.

## Budget and Governance

Each delegated step respects the target bot's own configuration:

- The secondary run tracks tokens against the recipient bot's `budget_limit_usd`.
- Any sensitive write actions initiated by the recipient bot continue to pass through standard approval gates.
- All handoff events are recorded in the central project audit log for full traceability.

## Content / CMS HTML Export

```html
<p>SuperConsole enables multi-agent collaboration through bot-to-bot handoffs, allowing specialized agents to coordinate complex workflows across your codebase.</p>

<h2>The Multi-Agent Pipeline</h2>
<p>Decompose complex engineering lifecycles into domain-specific bots that collaborate seamlessly:</p>
<ul>
  <li><strong>Triage Bot:</strong> Analyzes incoming issue reports, inspects logs, and reproduces errors.</li>
  <li><strong>Refactor Bot:</strong> Implements code changes, refactors components, and runs unit test suites.</li>
  <li><strong>Security Sentinel:</strong> Validates permissions, checks dependency advisories, and audits diffs.</li>
</ul>

<h2>How Handoffs Work</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Discovery</h3>
    <p>An executing bot calls <code>list_bots</code> to inspect available teammates configured in <code>.superconsole/agents/</code>.</p>
  </div>
  <div data-step="2">
    <h3>Task Delegation</h3>
    <p>The bot invokes <code>delegate_to_bot</code>, providing target bot slug and structured task requirements.</p>
  </div>
  <div data-step="3">
    <h3>Approval Gate &amp; Dispatch</h3>
    <p>SuperConsole triggers an approval request in your inbox. Upon approval, the recipient bot initializes with its own <code>SOUL.md</code> persona and executes the task.</p>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Can any bot delegate a task to any other bot?" data-open="false">
    <p>Yes. Bots can discover peers using list_bots and initiate task delegation through the delegate_to_bot tool.</p>
  </div>
  <div data-type="accordion-item" data-title="Does delegating to another bot require approval?" data-open="false">
    <p>Yes. By default, delegate_to_bot is classified as a sensitive tool action and triggers an approval card in your inbox.</p>
  </div>
  <div data-type="accordion-item" data-title="How is context shared during a handoff?" data-open="false">
    <p>The initiating bot provides a structured summary and task description, which SuperConsole injects as the primary prompt for the recipient agent.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/superbots/approval-gates">Approval Gates</a>: Managing gate policies.</li>
  <li><a href="/docs/superbots/what-are-superbots">What are SuperBots?</a>: Architecture overview.</li>
  <li><a href="/docs/recipes/build-your-first-superbot">Build Your First SuperBot</a>: Step-by-step tutorial.</li>
</ul>
```
