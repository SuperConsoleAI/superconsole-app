---
title: "Codex in SuperConsole"
subtitle: "Run OpenAI Codex agent workflows"
seo_title: "Run Codex Agent in SuperConsole Guide | SuperConsole"
slug: codex
description: "Run OpenAI Codex in SuperConsole with hardware-accelerated terminal tabs, automatic resume flags, reasoning effort configuration, and live token cost tracking."
collection: cli-agents
type: guide
order: 3
updated: 2026-10-22
status: verified
faq:
  - q: "What command arguments does Codex use when resuming?"
    a: "SuperConsole calls codex resume followed by the session UUID, or falls back to codex resume --last if no specific UUID is provided."
  - q: "Which models are supported when running Codex in SuperConsole?"
    a: "You can specify any supported OpenAI model in your settings hierarchy, including o3-mini, o1, or gpt-4o, along with custom reasoning levels."
  - q: "Where does SuperConsole write Codex configuration options?"
    a: "Before launching the terminal process, SuperConsole updates your local ~/.codex/config.toml file with the selected model and flags."
---

SuperConsole provides first-class support for OpenAI's Codex CLI, giving you an interactive terminal harness for coding, code search, and automated refactoring.

## Prerequisites

You need the `codex` command installed on your Mac:

```bash
npm install -g @openai/codex
```

Configure your OpenAI API credentials in SuperConsole under **Settings → Keys & Connectors** or verify `OPENAI_API_KEY` is present in your workspace `.env` file.

## Launching Codex

To start a Codex terminal session:

1. Open your project workspace.
2. Click the **[+]** button in the tab bar and select **Codex**.
3. SuperConsole spawns an interactive PTY running `codex` inside your workspace directory.

The session runs with hardware acceleration via WebGL, full ANSI color rendering, and scoped project environment variables.

## Default Agent Configuration

SuperConsole includes standard presets for Codex:

| Setting | Value | Description |
| :--- | :--- | :--- |
| **Command** | `codex` | Base binary executed in the terminal PTY. |
| **Prompt Argument** | `--prompt` | Command-line flag used to supply initial prompts. |
| **Resume Argument** | `resume` | Subcommand used to re-attach to historical conversations. |
| **Fork Argument** | `resume '{sessionId}' --fork` | Subcommand used to fork an existing session into a new branch. |
| **Default Model** | `o3-mini` | Fast reasoning model for terminal code assistance. |
| **Reasoning Effort** | `medium` | Balanced reasoning budget for routine coding tasks. |

## Resuming Historical Sessions

When you want to continue work on a previous issue:

- **Resume Specific Session**: Select a previous session in the tab dropdown or the Sessions view. SuperConsole executes `codex resume <UUID>` to restore the exact conversational context.
- **Resume Most Recent**: When no UUID is specified, SuperConsole issues `codex resume --last` to pick up where your last session finished.
- **Forking Workflows**: Select **Fork** to copy the previous context into a new run without overwriting the original session record.

## Configuration Hierarchy

You can override the default Codex model, reasoning effort, and flags at three different levels:

- **Project**: Applies to the active repository via `.superconsole/` configuration.
- **Organization**: Applies to all repositories owned by a shared organization.
- **Account**: Sets your global default across all personal workspaces.

## Content / CMS HTML Export

```html
<p>SuperConsole provides first-class support for OpenAI's Codex CLI, giving you an interactive terminal harness for coding, code search, and automated refactoring.</p>

<h2>Prerequisites</h2>
<p>Install the <code>codex</code> command on your Mac:</p>
<pre data-filename="terminal"><code>npm install -g @openai/codex</code></pre>
<p>Configure your OpenAI API credentials in SuperConsole under <strong>Settings &rarr; Models</strong> or verify <code>OPENAI_API_KEY</code> is present in your workspace <code>.env</code> file.</p>

<h2>Launching Codex</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Workspace</h3>
    <p>Open your project workspace directory in SuperConsole.</p>
  </div>
  <div data-step="2">
    <h3>Select Codex</h3>
    <p>Click the <strong>[+]</strong> button in the tab bar and select <strong>Codex</strong>.</p>
  </div>
  <div data-step="3">
    <h3>Run Interactive PTY</h3>
    <p>SuperConsole spawns an interactive PTY running <code>codex</code> inside your workspace directory with WebGL acceleration and project environment variables.</p>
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
      <td><code>codex</code></td>
      <td>Base binary executed in the terminal PTY.</td>
    </tr>
    <tr>
      <td><strong>Prompt Argument</strong></td>
      <td><code>--prompt</code></td>
      <td>Command-line flag used to supply initial prompts.</td>
    </tr>
    <tr>
      <td><strong>Resume Argument</strong></td>
      <td><code>resume</code></td>
      <td>Subcommand used to re-attach to historical conversations.</td>
    </tr>
    <tr>
      <td><strong>Fork Argument</strong></td>
      <td><code>resume '{sessionId}' --fork</code></td>
      <td>Subcommand used to fork an existing session into a new branch.</td>
    </tr>
    <tr>
      <td><strong>Default Model</strong></td>
      <td><code>o3-mini</code></td>
      <td>Fast reasoning model for terminal code assistance.</td>
    </tr>
    <tr>
      <td><strong>Reasoning Effort</strong></td>
      <td><code>medium</code></td>
      <td>Balanced reasoning budget for routine coding tasks.</td>
    </tr>
  </tbody>
</table>

<h2>Resuming Historical Sessions</h2>
<ul>
  <li><strong>Resume Specific Session:</strong> Select a previous session in the tab dropdown or the Sessions view. SuperConsole executes <code>codex resume &lt;UUID&gt;</code> to restore exact context.</li>
  <li><strong>Resume Most Recent:</strong> When no UUID is specified, SuperConsole issues <code>codex resume --last</code> to pick up where your last session finished.</li>
  <li><strong>Forking Workflows:</strong> Select <strong>Fork</strong> to copy the previous context into a new run without overwriting the original session record.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What command arguments does Codex use when resuming?" data-open="false">
    <p>SuperConsole calls codex resume followed by the session UUID, or falls back to codex resume --last if no specific UUID is provided.</p>
  </div>
  <div data-type="accordion-item" data-title="Which models are supported when running Codex?" data-open="false">
    <p>You can specify any supported OpenAI model in your settings hierarchy, including o3-mini, o1, or gpt-4o, along with custom reasoning levels.</p>
  </div>
  <div data-type="accordion-item" data-title="Where does SuperConsole write Codex configuration?" data-open="false">
    <p>Before launching the terminal process, SuperConsole updates your local ~/.codex/config.toml file with the selected model and flags.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/cli-agents/choosing-model-reasoning-effort">Choosing a Model &amp; Reasoning Effort</a>: Balance thinking depth and speed.</li>
  <li><a href="/docs/cli-agents/multi-tier-cli-config">Multi-Tier CLI Configuration</a>: Project, org, and account overrides.</li>
  <li><a href="/docs/recipes/run-multiple-clis-in-one-workspace">Run Multiple CLIs in One Workspace</a>: Side-by-side agent runs.</li>
</ul>
```
