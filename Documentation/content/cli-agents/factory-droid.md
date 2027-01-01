---
title: "Factory Droid in SuperConsole"
subtitle: "Run Factory engineering agents in workspaces"
seo_title: "Factory Droid in SuperConsole Guide | SuperConsole"
slug: factory-droid
description: "Run Factory Droid engineering agents in SuperConsole with terminal PTY sessions, session resume support, project env vars, and live token cost tracking."
collection: cli-agents
type: guide
order: 4
updated: 2026-10-22
status: verified
faq:
  - q: "What is Factory Droid?"
    a: "Factory Droid is an autonomous software engineering CLI designed for full-stack development, mobile codebases, and end-to-end bug fixing."
  - q: "How do I supply API keys to Droid in SuperConsole?"
    a: "You can configure your provider keys under Settings in Keys & Connectors or define FACTORY_API_KEY inside your workspace .env file."
  - q: "Can I fork a Droid session to try an alternative approach?"
    a: "Yes. SuperConsole passes the --fork flag alongside the session identifier to branch the conversation without modifying previous history."
---

SuperConsole integrates directly with Factory's Droid CLI, enabling full-stack engineering agents to work alongside your interactive shell sessions.

## Prerequisites

Install the `droid` binary on your system:

```bash
npm install -g @factory/droid-cli
```

Verify that `droid --version` runs properly in your terminal. Confirm that your API keys are configured either in `~/.factory/settings.json` or via SuperConsole project connectors.

## Starting a Droid Session

To start a new Droid terminal session:

1. Open your project workspace.
2. Click the **[+]** tab button and choose **Droid** from the dropdown menu.
3. SuperConsole launches `droid` within a hardware-accelerated terminal instance.

The agent process runs with full access to your workspace folder, git branch context, and local development tools.

## Preset Specification

SuperConsole provides the following bundled settings for Droid:

| Setting | Value | Description |
| :--- | :--- | :--- |
| **Command** | `droid` | Executes the standard Factory Droid binary. |
| **Prompt Argument** | `--prompt` | Delivers initial problem statements or bug descriptions. |
| **Resume Argument** | `--resume` | Restores an existing Droid conversation by session ID. |
| **Fork Argument** | `--resume '{sessionId}' --fork` | Clones a prior session into an independent working thread. |
| **Default Model** | `claude-3-7-sonnet` | Default reasoning model assigned to the agent. |
| **Prompt Transport** | `argv` | Passes startup prompts via command line arguments. |

## Resuming and Branching Sessions

When working on complex multi-day features, you can resume existing Droid conversations:

- **Quick Resume**: Select **Resume Previous Session** from the tab bar menu to pick up where you left off. SuperConsole executes `droid --resume <UUID>`.
- **Session Browser**: In the Sessions panel, review previous Droid run durations, token usage, and cost estimates, then launch a fresh terminal attached to that session.
- **Forking**: Choose **Fork Session** to explore a new implementation path without modifying the original session state.

## Configuration Synchronization

SuperConsole synchronizes your selected models and flags to `~/.factory/settings.json` prior to process startup. This ensures that any model changes configured in SuperConsole take effect immediately upon launch.

## Content / CMS HTML Export

```html
<p>SuperConsole integrates directly with Factory's Droid CLI, enabling full-stack engineering agents to work alongside your interactive shell sessions.</p>

<h2>Prerequisites</h2>
<p>Install the <code>droid</code> binary on your system:</p>
<pre data-filename="terminal"><code>npm install -g @factory/droid-cli</code></pre>
<p>Confirm that your API keys are configured either in <code>~/.factory/settings.json</code> or via SuperConsole project connectors.</p>

<h2>Starting a Droid Session</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Workspace</h3>
    <p>Open your project workspace directory in SuperConsole.</p>
  </div>
  <div data-step="2">
    <h3>Launch Droid</h3>
    <p>Click the <strong>[+]</strong> tab button and choose <strong>Droid</strong> from the dropdown menu.</p>
  </div>
  <div data-step="3">
    <h3>Interactive Execution</h3>
    <p>SuperConsole launches <code>droid</code> within a hardware-accelerated terminal instance with full access to workspace files, git branch context, and local tools.</p>
  </div>
</div>

<h2>Preset Specification</h2>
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
      <td><code>droid</code></td>
      <td>Executes the standard Factory Droid binary.</td>
    </tr>
    <tr>
      <td><strong>Prompt Argument</strong></td>
      <td><code>--prompt</code></td>
      <td>Delivers initial problem statements or bug descriptions.</td>
    </tr>
    <tr>
      <td><strong>Resume Argument</strong></td>
      <td><code>--resume</code></td>
      <td>Restores an existing Droid conversation by session ID.</td>
    </tr>
    <tr>
      <td><strong>Fork Argument</strong></td>
      <td><code>--resume '{sessionId}' --fork</code></td>
      <td>Clones a prior session into an independent working thread.</td>
    </tr>
    <tr>
      <td><strong>Default Model</strong></td>
      <td><code>claude-3-7-sonnet</code></td>
      <td>Default reasoning model assigned to the agent.</td>
    </tr>
    <tr>
      <td><strong>Prompt Transport</strong></td>
      <td><code>argv</code></td>
      <td>Passes startup prompts via command line arguments.</td>
    </tr>
  </tbody>
</table>

<h2>Resuming and Branching Sessions</h2>
<ul>
  <li><strong>Quick Resume:</strong> Select <strong>Resume Previous Session</strong> from the tab bar menu to pick up where you left off (<code>droid --resume &lt;UUID&gt;</code>).</li>
  <li><strong>Session Browser:</strong> In the Sessions panel, review previous Droid run durations, token usage, and cost estimates, then launch a fresh terminal attached to that session.</li>
  <li><strong>Forking:</strong> Choose <strong>Fork Session</strong> to explore a new implementation path without modifying the original session state.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What is Factory Droid?" data-open="false">
    <p>Factory Droid is an autonomous software engineering CLI designed for full-stack development, mobile codebases, and end-to-end bug fixing.</p>
  </div>
  <div data-type="accordion-item" data-title="How do I supply API keys to Droid?" data-open="false">
    <p>You can configure your provider keys under Settings in Models or define FACTORY_API_KEY inside your workspace .env file.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I fork a Droid session?" data-open="false">
    <p>Yes. SuperConsole passes the --fork flag alongside the session identifier to branch the conversation without modifying previous history.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/cli-agents/choosing-model-reasoning-effort">Choosing a Model &amp; Reasoning Effort</a>: Balance thinking depth and speed.</li>
  <li><a href="/docs/cli-agents/multi-tier-cli-config">Multi-Tier CLI Configuration</a>: Project, org, and account overrides.</li>
  <li><a href="/docs/recipes/resume-previous-cli-session">Resume Previous CLI Session</a>: Restoring active workflows.</li>
</ul>
```
