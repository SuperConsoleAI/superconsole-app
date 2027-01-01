---
title: "Claude Code in SuperConsole"
subtitle: "Run Anthropic Claude Code inside workspaces"
seo_title: "Claude Code in SuperConsole Guide | SuperConsole"
slug: claude-code
description: "Run Anthropic Claude Code in SuperConsole with hardware-accelerated terminals, session resume flags, project-scoped environment variables, and live cost footers."
collection: cli-agents
type: guide
order: 2
updated: 2026-10-22
status: verified
faq:
  - q: "What flags does SuperConsole pass to Claude Code by default?"
    a: "SuperConsole launches Claude Code with permission prompt suppression so agent workflows run without redundant shell confirmation interruptions."
  - q: "Can I choose between Claude 3.7 Sonnet and Claude 3.5 Haiku?"
    a: "Yes. You can configure the default model and reasoning effort in Settings under CLI Agents at project, organization, or account scope."
  - q: "How does SuperConsole resume previous Claude Code conversations?"
    a: "SuperConsole queries native session logs in your Claude configuration folder and passes the session UUID via the --resume argument."
---

SuperConsole embeds Anthropic's Claude Code directly into your workspace tabs, giving the agent direct access to your local files, compilers, and git repository.

## Prerequisites

You need the `claude` CLI installed and available on your system `PATH`:

```bash
npm install -g @anthropic-ai/claude-code
```

Sign in once via the command line or provide an `ANTHROPIC_API_KEY` in SuperConsole under **Settings → Keys & Connectors**.

## Launching a Claude Code Session

To start a new Claude Code session in your active workspace:

1. Click the **[+]** button in the terminal tab bar.
2. Select **Claude Code** from the preset dropdown menu.
3. SuperConsole spawns a native pseudo-terminal running `claude` inside your project directory.

The terminal automatically inherits:

- Scoped project environment variables and `.env` values.
- Decrypted Anthropic API credentials if configured in project connectors.
- Bundled JetBrains Mono Nerd Font for rendering CLI indicators and markdown blocks.

## Default Command Configuration

SuperConsole defines bundled defaults for Claude Code:

| Setting | Value | Description |
| :--- | :--- | :--- |
| **Command** | `claude --dangerously-skip-permissions` | Bypasses individual bash prompts for autonomous task execution. |
| **Prompt Argument** | `--prompt` | Delivers initial instructions directly upon process startup. |
| **Resume Argument** | `--resume` | Restores an existing conversation context by session ID. |
| **Fork Argument** | `--resume '{sessionId}' --fork-session` | Branches a prior session into an independent discussion. |
| **Default Model** | `sonnet-5.5` / `claude-3-7-sonnet` | Default model configured in settings hierarchy. |
| **Reasoning Effort** | `high` | Enables extended thinking tokens for complex architectural edits. |

You can adjust these settings at any time in **Settings → CLI Agents → Claude**.

## Resuming and Forking Sessions

SuperConsole tracks previous session identifiers:

- **Resume from Tab Menu**: Click the dropdown next to the terminal tab bar, select **Resume Previous Session**, and choose a historical Claude session.
- **Resume from Session Browser**: Open the Sessions panel to review past commands, duration, and token cost, then click **Resume** to open a new tab with `claude --resume <UUID>`.
- **Forking**: When branching an experiment, select **Fork Session** to preserve the existing conversation history while starting a new working thread.

## Content / CMS HTML Export

```html
<p>SuperConsole embeds Anthropic's Claude Code directly into your workspace tabs, giving the agent direct access to your local files, compilers, and git repository.</p>

<h2>Prerequisites</h2>
<p>Ensure the <code>claude</code> CLI is installed and available on your system <code>PATH</code>:</p>
<pre data-filename="terminal"><code>npm install -g @anthropic-ai/claude-code</code></pre>
<p>Sign in via the CLI or configure your Anthropic API credentials in SuperConsole under <strong>Settings &rarr; Models</strong>.</p>

<h2>Launching a Claude Code Session</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Tab Menu</h3>
    <p>Click the <strong>[+]</strong> button in the terminal tab bar.</p>
  </div>
  <div data-step="2">
    <h3>Select Claude Code</h3>
    <p>Select <strong>Claude Code</strong> from the preset dropdown menu.</p>
  </div>
  <div data-step="3">
    <h3>Initialize Process</h3>
    <p>SuperConsole spawns a native pseudo-terminal running <code>claude</code> inside your project directory with project environment variables and decrypted keys.</p>
  </div>
</div>

<h2>Default Command Configuration</h2>
<table>
  <thead>
    <tr>
      <th>Setting</th>
      <th>Value</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Command</strong></td>
      <td><code>claude --dangerously-skip-permissions</code></td>
      <td>Bypasses individual shell prompts for autonomous task execution.</td>
    </tr>
    <tr>
      <td><strong>Prompt Argument</strong></td>
      <td><code>--prompt</code></td>
      <td>Delivers initial instructions directly upon process startup.</td>
    </tr>
    <tr>
      <td><strong>Resume Argument</strong></td>
      <td><code>--resume</code></td>
      <td>Restores an existing conversation context by session ID.</td>
    </tr>
    <tr>
      <td><strong>Fork Argument</strong></td>
      <td><code>--resume '{sessionId}' --fork-session</code></td>
      <td>Branches a prior session into an independent discussion.</td>
    </tr>
    <tr>
      <td><strong>Default Model</strong></td>
      <td><code>claude-3-7-sonnet</code></td>
      <td>Default model configured in settings hierarchy.</td>
    </tr>
    <tr>
      <td><strong>Reasoning Effort</strong></td>
      <td><code>high</code></td>
      <td>Enables extended thinking tokens for complex edits.</td>
    </tr>
  </tbody>
</table>

<h2>Resuming and Forking Sessions</h2>
<ul>
  <li><strong>Resume from Tab Menu:</strong> Click the dropdown next to the terminal tab bar, select <strong>Resume Previous Session</strong>, and choose a historical session.</li>
  <li><strong>Resume from Sessions:</strong> Open the Sessions panel to review past commands, duration, and token cost, then click <strong>Resume</strong>.</li>
  <li><strong>Forking:</strong> Select <strong>Fork Session</strong> to preserve existing conversation history while starting a new working branch.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What flags does SuperConsole pass to Claude Code?" data-open="false">
    <p>SuperConsole launches Claude Code with permission prompt suppression so agent workflows run without redundant shell confirmation interruptions.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I choose between Sonnet and Haiku?" data-open="false">
    <p>Yes. You can configure the default model and reasoning effort in Settings under CLI Agents at project, organization, or account scope.</p>
  </div>
  <div data-type="accordion-item" data-title="How does SuperConsole resume previous conversations?" data-open="false">
    <p>SuperConsole queries native session logs in your Claude configuration folder and passes the session UUID via the --resume argument.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/cli-agents/choosing-model-reasoning-effort">Choosing a Model &amp; Reasoning Effort</a>: Balance thinking depth and speed.</li>
  <li><a href="/docs/cli-agents/multi-tier-cli-config">Multi-Tier CLI Configuration</a>: Project, org, and account overrides.</li>
  <li><a href="/docs/recipes/resume-previous-cli-session">Resume Previous CLI Session</a>: Restoring active workflows.</li>
</ul>
```
