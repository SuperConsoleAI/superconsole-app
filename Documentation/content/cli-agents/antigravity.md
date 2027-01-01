---
title: "Antigravity in SuperConsole"
subtitle: "Run Google DeepMind Antigravity CLI"
seo_title: "Antigravity CLI in SuperConsole Guide | SuperConsole"
slug: antigravity
description: "Run Google DeepMind Antigravity CLI in SuperConsole with terminal PTY sessions, conversation flags, Gemini models, reasoning levels, and token cost footers."
collection: cli-agents
type: guide
order: 5
updated: 2026-10-22
status: verified
faq:
  - q: "What binary name does Antigravity use in SuperConsole?"
    a: "SuperConsole launches the agy binary from your system PATH, passing arguments directly into the pseudo-terminal."
  - q: "How does Antigravity resume previous conversations?"
    a: "SuperConsole passes the conversation identifier via --conversation=<UUID>. If no UUID is available, it calls agy -c to continue the most recent session."
  - q: "Can I use custom Antigravity skills and tools in SuperConsole?"
    a: "Yes. Antigravity discovers skills and configuration files stored in your workspace .agents/ directory or global ~/.gemini/config folder automatically."
---

SuperConsole provides direct integration with Google DeepMind's Antigravity CLI (`agy`), giving you an advanced agentic environment with multi-agent coordination, sidecars, and skill management.

## Prerequisites

Install the `agy` CLI on your system and confirm it is available in your PATH:

```bash
which agy
```

Set up your Gemini API credentials in **Settings → Keys & Connectors** or place `GEMINI_API_KEY` in your workspace `.env` file.

## Launching Antigravity

To start an Antigravity terminal session:

1. Open your workspace.
2. Click the **[+]** button in the tab strip and choose **Antigravity**.
3. SuperConsole starts a hardware-accelerated terminal running `agy` inside the project root.

The terminal session has immediate access to your workspace git status, file system, and project-specific skills.

## Default Agent Configuration

SuperConsole includes the following built-in configuration for Antigravity:

| Setting | Value | Description |
| :--- | :--- | :--- |
| **Command** | `agy` | Base executable invoked in the terminal PTY. |
| **Prompt Argument** | `-p` | Flag used to pass initial instructions on startup. |
| **Resume Argument** | `--conversation={sessionId}` | Parameter used to restore a historical conversation. |
| **Fork Argument** | `--conversation={sessionId} --fork` | Flag used to branch an existing conversation into a new line of inquiry. |
| **Default Model** | `gemini-3.8-flash` | Fast multimodal reasoning model with extended context window. |
| **Reasoning Effort** | `high` | Enables thorough chain-of-thought analysis for complex edits. |

## Resuming Conversations

Antigravity sessions can be restored at any time:

- **Continue Recent**: Launching with resume without a specific identifier passes `agy -c` to continue your most recent conversation.
- **Specific Conversation**: Choosing a historical session from the tab bar or Sessions view executes `agy --conversation=<UUID>`, restoring all previous tool calls and context.
- **Fork Session**: Use the fork action to test alternate architectural directions while keeping the main conversation intact.

## Pre-Run Configuration Sync

Prior to spawning the terminal session, SuperConsole updates your local Antigravity settings at `~/.gemini/antigravity-cli/settings.json`. This synchronizes your preferred Gemini model, temperature, and thinking budgets without requiring manual environment exports.

## Content / CMS HTML Export

```html
<p>SuperConsole provides direct integration with Google DeepMind's Antigravity CLI (<code>agy</code>), giving you an advanced agentic environment with multi-agent coordination, sidecars, and skill management.</p>

<h2>Prerequisites</h2>
<p>Install the <code>agy</code> CLI on your system and confirm it is available in your PATH:</p>
<pre data-filename="terminal"><code>which agy</code></pre>
<p>Set up your Gemini API credentials in <strong>Settings &rarr; Models</strong> or place <code>GEMINI_API_KEY</code> in your workspace <code>.env</code> file.</p>

<h2>Launching Antigravity</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Select Workspace</h3>
    <p>Open your workspace directory in SuperConsole.</p>
  </div>
  <div data-step="2">
    <h3>Launch Antigravity</h3>
    <p>Click the <strong>[+]</strong> button in the tab strip and choose <strong>Antigravity</strong>.</p>
  </div>
  <div data-step="3">
    <h3>Interact in Hardware-Accelerated PTY</h3>
    <p>SuperConsole starts a hardware-accelerated terminal running <code>agy</code> with immediate access to your workspace git status, file system, and project skills.</p>
  </div>
</div>

<h2>Default Agent Configuration</h2>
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
      <td><code>agy</code></td>
      <td>Base executable invoked in the terminal PTY.</td>
    </tr>
    <tr>
      <td><strong>Prompt Argument</strong></td>
      <td><code>-p</code></td>
      <td>Flag used to pass initial instructions on startup.</td>
    </tr>
    <tr>
      <td><strong>Resume Argument</strong></td>
      <td><code>--conversation={sessionId}</code></td>
      <td>Parameter used to restore a historical conversation.</td>
    </tr>
    <tr>
      <td><strong>Fork Argument</strong></td>
      <td><code>--conversation={sessionId} --fork</code></td>
      <td>Flag used to branch an existing conversation into a new line of inquiry.</td>
    </tr>
    <tr>
      <td><strong>Default Model</strong></td>
      <td><code>gemini-2.5-pro</code></td>
      <td>Multimodal reasoning model with extended context window.</td>
    </tr>
    <tr>
      <td><strong>Reasoning Effort</strong></td>
      <td><code>high</code></td>
      <td>Enables thorough chain-of-thought analysis for complex edits.</td>
    </tr>
  </tbody>
</table>

<h2>Resuming Conversations</h2>
<ul>
  <li><strong>Continue Recent:</strong> Launching with resume without a specific identifier passes <code>agy -c</code> to continue your most recent conversation.</li>
  <li><strong>Specific Conversation:</strong> Choosing a historical session from the tab bar or Sessions view executes <code>agy --conversation=&lt;UUID&gt;</code>, restoring previous tool calls and context.</li>
  <li><strong>Fork Session:</strong> Use the fork action to test alternate architectural directions while keeping the main conversation intact.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What binary name does Antigravity use?" data-open="false">
    <p>SuperConsole launches the agy binary from your system PATH, passing arguments directly into the pseudo-terminal.</p>
  </div>
  <div data-type="accordion-item" data-title="How does Antigravity resume previous conversations?" data-open="false">
    <p>SuperConsole passes the conversation identifier via --conversation=&lt;UUID&gt;. If no UUID is available, it calls agy -c to continue the most recent session.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I use custom Antigravity skills and tools?" data-open="false">
    <p>Yes. Antigravity discovers skills and configuration files stored in your workspace .agents/ directory or global config folder automatically.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/cli-agents/choosing-model-reasoning-effort">Choosing a Model &amp; Reasoning Effort</a>: Balance thinking depth and speed.</li>
  <li><a href="/docs/cli-agents/multi-tier-cli-config">Multi-Tier CLI Configuration</a>: Project, org, and account overrides.</li>
  <li><a href="/docs/recipes/run-multiple-clis-in-one-workspace">Run Multiple CLIs in One Workspace</a>: Parallel agent sessions.</li>
</ul>
```
