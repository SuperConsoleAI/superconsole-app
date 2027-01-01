---
title: "Choosing a Model and Reasoning Effort"
subtitle: "Balance inference speed, reasoning depth and cost"
seo_title: "Choose Models and Reasoning Effort | SuperConsole"
slug: choosing-model-reasoning-effort
description: "Configure default models and reasoning effort levels across Claude Code, Codex, Droid, and Antigravity to balance thinking depth, latency, and token cost."
collection: cli-agents
type: how-to
order: 6
updated: 2026-10-22
status: verified
faq:
  - q: "What does reasoning effort control in supported CLI agents?"
    a: "Reasoning effort determines the budget of thinking tokens allocated to the model before it generates code edits, tool calls, or responses."
  - q: "Can I set high reasoning effort for one project and medium for another?"
    a: "Yes. Model choices and reasoning effort can be set at the project tier to match the complexity and budget of individual repositories."
  - q: "How do reasoning tokens affect session costs?"
    a: "Reasoning tokens count toward total token consumption and are billed at provider completion rates, which SuperConsole tracks live in your status footer."
---

SuperConsole allows you to configure default models and reasoning effort levels across your installed CLI agents, giving you control over speed, depth, and expenditure.

## Understanding Reasoning Effort

Modern frontier models use internal chain-of-thought tokens before returning terminal commands or editing files:

- **Low Effort**: Fast response times with minimal internal deliberation. Best for routine syntax fixes, documentation updates, and shell script generation.
- **Medium Effort**: Balanced thinking budget. Suitable for standard feature additions, unit test authoring, and single-file refactoring.
- **High Effort**: Comprehensive thinking budget. Recommended for multi-file architectural changes, debugging race conditions, or complex algorithmic design.

## Configuring Models and Effort Levels

To customize model selection and reasoning effort:

1. Click **Settings** in the sidebar navigation.
2. Select **CLI Agents**.
3. Choose the target scope from the header dropdown:
   - **Project**: Applies only to the current repository.
   - **Organization**: Applies to all projects within a team workspace.
   - **Account**: Sets your global default for all repositories.
4. Select the agent you wish to configure (such as **Claude Code**, **Codex**, or **Antigravity**).
5. Choose your preferred **Default Model** and **Default Effort** from the menus.
6. Click **Save Changes**.

## Supported Agent Defaults

SuperConsole defines sensible defaults out of the box:

| CLI Agent | Default Model | Default Effort | Recommended Use Case |
| :--- | :--- | :--- | :--- |
| **Claude Code** | `sonnet-5.5` | `high` | Full repository refactoring and automated tests |
| **OpenAI Codex** | `o3-mini` | `medium` | Fast command generation and localized code edits |
| **Factory Droid** | `claude-3-7-sonnet` | `high` | Full-stack architecture and multi-step tasks |
| **Antigravity** | `gemini-3.8-flash` | `high` | Long-context analysis and multi-agent coordination |
| **Mistral Vibe** | `codestral-latest` | `low` | Quick code synthesis and linting fixes |

## Monitoring Token Consumption

Because higher reasoning effort increases completion token counts, SuperConsole displays active token usage and estimated session expenditure directly in the status footer below active terminal sessions. You can review cumulative costs anytime in the Usage dashboard.

## Content / CMS HTML Export

```html
<p>SuperConsole allows you to configure default models and reasoning effort levels across installed CLI agents, giving you precise control over speed, thinking depth, and token expenditure.</p>

<h2>Understanding Reasoning Effort</h2>
<p>Modern frontier models use internal chain-of-thought tokens before returning terminal commands or editing files:</p>
<ul>
  <li><strong>Low Effort:</strong> Fast response times with minimal internal deliberation. Best for routine syntax fixes, documentation updates, and shell script generation.</li>
  <li><strong>Medium Effort:</strong> Balanced thinking budget. Suitable for standard feature additions, unit test authoring, and single-file refactoring.</li>
  <li><strong>High Effort:</strong> Comprehensive thinking budget. Recommended for multi-file architectural changes, debugging race conditions, or complex algorithmic design.</li>
</ul>

<h2>Configuring Models and Effort Levels</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Navigate to CLI Settings</h3>
    <p>Click <strong>Settings</strong> in the sidebar navigation and select <strong>CLI Agents</strong>.</p>
  </div>
  <div data-step="2">
    <h3>Choose Target Scope</h3>
    <p>Choose the target scope from the header dropdown (Project, Organization, or Account).</p>
  </div>
  <div data-step="3">
    <h3>Configure Model and Depth</h3>
    <p>Select the agent you wish to configure, choose your preferred <strong>Default Model</strong> and <strong>Default Effort</strong>, and click <strong>Save Changes</strong>.</p>
  </div>
</div>

<h2>Supported Agent Defaults</h2>
<table>
  <thead>
    <tr>
      <th>CLI Agent</th>
      <th>Default Model</th>
      <th>Default Effort</th>
      <th>Recommended Use Case</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Claude Code</strong></td>
      <td><code>claude-3-7-sonnet</code></td>
      <td><code>high</code></td>
      <td>Full repository refactoring and automated tests</td>
    </tr>
    <tr>
      <td><strong>OpenAI Codex</strong></td>
      <td><code>o3-mini</code></td>
      <td><code>medium</code></td>
      <td>Fast command generation and localized code edits</td>
    </tr>
    <tr>
      <td><strong>Factory Droid</strong></td>
      <td><code>claude-3-7-sonnet</code></td>
      <td><code>high</code></td>
      <td>Full-stack architecture and multi-step tasks</td>
    </tr>
    <tr>
      <td><strong>Antigravity</strong></td>
      <td><code>gemini-2.5-pro</code></td>
      <td><code>high</code></td>
      <td>Long-context analysis and multi-agent coordination</td>
    </tr>
  </tbody>
</table>

<h2>Monitoring Token Consumption</h2>
<p>Because higher reasoning effort increases completion token counts, SuperConsole displays active token usage and estimated session expenditure directly in the status footer below active terminal sessions.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What does reasoning effort control?" data-open="false">
    <p>Reasoning effort determines the budget of thinking tokens allocated to the model before it generates code edits, tool calls, or responses.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I set high effort for one project and medium for another?" data-open="false">
    <p>Yes. Model choices and reasoning effort can be set at the project tier to match the complexity and budget of individual repositories.</p>
  </div>
  <div data-type="accordion-item" data-title="How do reasoning tokens affect session costs?" data-open="false">
    <p>Reasoning tokens count toward total token consumption and are billed at provider completion rates, which SuperConsole tracks live in your status footer.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/core-features/status-footer-model-chips">Status Footer &amp; Model Chips</a>: Live footer controls and chips.</li>
  <li><a href="/docs/cli-agents/multi-tier-cli-config">Multi-Tier CLI Configuration</a>: Project, org, and account overrides.</li>
  <li><a href="/docs/usage-and-cost/token-tracking-costs">Token Tracking &amp; Costs</a>: How pricing and tokens are calculated.</li>
</ul>
```
