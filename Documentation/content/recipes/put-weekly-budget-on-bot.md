---
title: "Put a Weekly Budget on a Bot"
subtitle: "Cap autonomous spend per bot with autostop"
seo_title: "Set a Weekly Budget on a SuperBot | SuperConsole"
slug: put-weekly-budget-on-bot
description: "Set a weekly expenditure cap on autonomous SuperBots in SuperConsole. Track cumulative session spend and automatically pause bots when limits are reached."
collection: recipes
type: how-to
order: 7
updated: 2026-10-22
status: verified
faq:
  - q: "What sessions count toward the weekly budget?"
    a: "The engine sums dollar expenditure across active, archived and permanently deleted bot sessions created within the rolling 7-day window."
  - q: "What happens when a bot exceeds its budget limit?"
    a: "The bot execution pauses immediately, and SuperConsole displays an alert card in the desktop workspace and mobile companion."
  - q: "How can I resume a paused bot before the week ends?"
    a: "You can increase the weekly budget limit in the bot's settings dialog to resume operations immediately."
---

You will set a weekly dollar spending cap on an autonomous SuperBot to prevent runaway token expenditure during background tasks or recurring schedules.

## Requirements

- SuperConsole running on macOS.
- An existing SuperBot defined in your workspace.

## Steps

1. In your workspace, navigate to the **Agents** tab in the top header.
2. Locate the SuperBot card you want to configure and click **Edit Bot** (or the settings gear).
3. In the edit dialog, find the **Weekly Budget (USD)** field.
4. Enter your maximum allowed dollar expenditure for a 7-day period (for example, `25.00`).
5. Click **Save Changes**.

SuperConsole updates the `budget_usd_weekly` value in the bot's `agent.md` frontmatter and updates the corresponding record in the local database.

## How Autostop Works

During every execution:

- SuperConsole calculates token consumption using live pricing rates from `model_pricing_cache`.
- Total spend is tracked in `bot_weekly_cost_usd` across all sessions started by that bot in the past seven days.
- If cumulative spend reaches or exceeds your threshold, the engine halts further tool execution and marks the bot as paused.
- A notification appears in your desktop header and mobile inbox detailing the budget limit and current spend.

## Adjust or Reset the Cap

To allow the bot to continue running before the weekly window resets:

1. Open **Agents** and click **Edit Bot**.
2. Increase the amount in **Weekly Budget (USD)** (for example, from `25.00` to `50.00`).
3. Click **Save Changes**. The bot resumes active status and can execute tasks again.

## Next

- [Approve a Bot Action from Your Phone](/recipes/approve-bot-action-from-phone): Gate sensitive actions manually.
- [Weekly Budgets & Autostop](/superbots/weekly-budgets-and-autostop): Complete technical reference on spend tracking.
- [Project-Level Usage & Budgets](/projects-and-scope/project-level-usage-budgets): Four-tier usage rollups.

## Content / CMS HTML Export

```html
<p>SuperConsole lets you set a rolling weekly dollar expenditure cap on autonomous SuperBots, automatically halting runs when spending thresholds are reached to prevent runaway costs.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole running on macOS.</li>
  <li>An existing SuperBot defined in your workspace.</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Select Bot to Configure</h3>
    <p>In your workspace, navigate to the <strong>Agents</strong> tab in the top header and click <strong>Edit Bot</strong> (or the gear icon) on your target bot.</p>
  </div>
  <div data-step="2">
    <h3>Set Weekly Budget Cap</h3>
    <p>In the edit dialog, find the <strong>Weekly Budget (USD)</strong> field and enter your maximum allowed dollar expenditure for a 7-day period (e.g., <code>25.00</code>).</p>
  </div>
  <div data-step="3">
    <h3>Save Configuration</h3>
    <p>Click <strong>Save Changes</strong>. SuperConsole records the budget limit in <code>agent.md</code> frontmatter and updates the database record.</p>
  </div>
</div>

<h2>How Autostop Works</h2>
<ul>
  <li>SuperConsole calculates token consumption using live pricing rates from the model pricing cache.</li>
  <li>Total spend is tracked across all sessions started by that bot in the past seven days.</li>
  <li>If cumulative spend reaches or exceeds your threshold, the engine halts further tool execution and marks the bot as paused.</li>
  <li>A notification appears in your desktop header and mobile inbox detailing the budget limit and current spend.</li>
</ul>

<h2>Verification</h2>
<p>To verify or adjust the cap before the weekly window resets, open <strong>Agents</strong>, click <strong>Edit Bot</strong>, and increase the budget cap. The bot immediately returns to active status and resumes execution.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What sessions count toward the weekly budget?" data-open="false">
    <p>The engine sums dollar expenditure across active, archived, and permanently deleted bot sessions created within the rolling 7-day window.</p>
  </div>
  <div data-type="accordion-item" data-title="What happens when a bot exceeds its budget limit?" data-open="false">
    <p>The bot execution pauses immediately, and SuperConsole displays an alert card in the desktop workspace and mobile companion.</p>
  </div>
  <div data-type="accordion-item" data-title="How can I resume a paused bot before the week ends?" data-open="false">
    <p>You can increase the weekly budget limit in the bot's settings dialog to resume operations immediately.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/recipes/approve-bot-action-from-phone">Approve a Bot Action from Your Phone</a>: Gate sensitive actions manually.</li>
  <li><a href="/docs/superbots/weekly-budgets-and-autostop">Weekly Budgets &amp; Autostop</a>: Complete technical reference on spend tracking.</li>
  <li><a href="/docs/projects-scope/project-level-usage-budgets">Project-Level Usage &amp; Budgets</a>: Multi-tier usage rollups.</li>
</ul>
```
