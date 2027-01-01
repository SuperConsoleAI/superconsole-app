---
title: "Weekly Budgets and Autostop"
subtitle: "Spending limits and automated safety controls"
seo_title: "Weekly Budgets and Autostop for Bots | SuperConsole"
slug: weekly-budgets-and-autostop
description: "Configure weekly spending budgets and autostop thresholds for SuperBots in SuperConsole to prevent runaway token usage and monitor costs in real time."
collection: superbots
type: how-to
order: 8
updated: 2026-10-22
status: verified
faq:
  - q: "What happens when a SuperBot reaches its weekly budget?"
    a: "SuperConsole pauses autonomous background executions, stops dispatching scheduled runs, and posts an alert card to your inbox."
  - q: "Can I still chat with a bot after it exceeds its weekly budget?"
    a: "Interactive chat displays a budget threshold warning but allows you to continue manually or adjust the budget limit in settings."
  - q: "How does SuperConsole calculate bot token expenditures?"
    a: "SuperConsole tallies prompt, completion, cached, and reasoning tokens against verified model pricing tables stored in your local database."
---

SuperConsole provides weekly budget limits and autostop controls for SuperBots to prevent runaway background loops from accumulating unintended API charges.

## Setting a Weekly Budget

You can establish a budget limit directly in your bot's `agent.md` frontmatter:

```markdown
---
name: "Security Sentinel"
model: "claude-3-7-sonnet"
run_mode: "auto"
budget_limit_usd: 25.00
approval_mode: "sensitive_only"
---
```

You can also adjust the budget limit at any time through the desktop UI:

1. Open your workspace and click **Agents** in the sidebar.
2. Select the target SuperBot and click **Settings**.
3. In the **Weekly Budget Limit ($)** field, enter your preferred cap (such as `$25.00`).
4. Click **Save Changes**.

## How Autostop Operates

SuperConsole continuously monitors token usage across all runs:

```text
Bot Action / Message
       ↓
Tally Prompt, Completion, and Reasoning Tokens
       ↓
Calculate Session Cost ($ USD)
       ↓
Exceeds budget_limit_usd?
  ├── No  ──→ Task proceeds normally
  └── Yes ──→ Autostop triggers
                ├── Background routines pause
                └── Alert delivered to Inbox
```

When expenditure reaches the configured threshold:

1. **Autonomous Runs Pause**: Headless routines, cron tasks, and webhook listeners pause execution.
2. **Inbox Notification**: SuperConsole delivers an alert card to your workspace inbox stating that the bot reached its weekly limit.
3. **Audit Record**: The budget event is logged with cumulative token counts and timestamp.

## Reviewing Spend in the Usage Dashboard

To inspect bot spending patterns:

1. Open **Usage & Cost** from the workspace sidebar rail.
2. Filter by the specific SuperBot identifier.
3. Review breakdowns across:
   - **Prompt Tokens**: Input context, including identity files and conversation history.
   - **Cached Tokens**: Prompt caching savings from repeated repository guidelines.
   - **Reasoning Tokens**: Chain-of-thought tokens used by models during analysis.
   - **Completion Tokens**: Generated tool calls, code diffs, and chat responses.

## Resetting or Raising the Limit

When a bot hits its threshold:

- **Wait for Cycle Reset**: Budgets reset at the beginning of each weekly billing cycle.
- **Raise the Limit**: If additional work is needed immediately, increase the `budget_limit_usd` in `agent.md` or via the agent inspector panel to resume runs instantly.

## Content / CMS HTML Export

```html
<p>SuperConsole provides weekly budget limits and autostop controls for SuperBots to prevent runaway background loops from accumulating unintended API charges.</p>

<h2>Setting a Weekly Budget</h2>
<p>You can establish a budget limit directly in your bot's <code>agent.md</code> frontmatter or adjust it via the desktop UI:</p>
<pre data-filename=".superconsole/agents/sentinel/agent.md"><code>---
name: "Security Sentinel"
model: "claude-3-7-sonnet"
run_mode: "auto"
budget_limit_usd: 25.00
approval_mode: "sensitive_only"
---</code></pre>

<h2>How Autostop Operates</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Tally Tokens</h3>
    <p>SuperConsole tallies prompt, completion, cached, and reasoning tokens in real time after every model invocation.</p>
  </div>
  <div data-step="2">
    <h3>Calculate Expenditures</h3>
    <p>Token usage is multiplied against verified rates in <code>model_pricing_cache</code> to compute exact dollar costs.</p>
  </div>
  <div data-step="3">
    <h3>Trigger Safety Autostop</h3>
    <p>When cumulative spend exceeds <code>budget_limit_usd</code>, autonomous routines pause immediately and an alert card posts to your inbox.</p>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What happens when a SuperBot reaches its weekly budget?" data-open="false">
    <p>SuperConsole pauses autonomous background executions, stops dispatching scheduled runs, and posts an alert card to your inbox.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I still chat with a bot after it exceeds its weekly budget?" data-open="false">
    <p>Interactive chat displays a budget threshold warning but allows you to continue manually or adjust the budget limit in settings.</p>
  </div>
  <div data-type="accordion-item" data-title="How does SuperConsole calculate bot token expenditures?" data-open="false">
    <p>SuperConsole tallies prompt, completion, cached, and reasoning tokens against verified model pricing tables stored in your local database.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/recipes/put-weekly-budget-on-bot">Put a Weekly Budget on a Bot</a>: Step-by-step tutorial.</li>
  <li><a href="/docs/usage-and-cost/usage-dashboard">Usage Dashboard</a>: Inspect token spend by agent.</li>
  <li><a href="/docs/superbots/approval-gates">Approval Gates</a>: Intercept sensitive actions.</li>
</ul>
```
