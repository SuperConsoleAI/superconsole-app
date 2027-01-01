---
title: "Run Multiple CLIs in One Workspace"
subtitle: "Run Claude, Codex and shell side by side"
seo_title: "Run Multiple AI CLIs in One Workspace | SuperConsole"
slug: run-multiple-clis-in-one-workspace
description: "Run multiple AI coding CLIs like Claude Code, Codex, and shell sessions side by side in a single SuperConsole workspace with independent cost tracking."
collection: recipes
type: how-to
order: 1
updated: 2026-10-22
status: verified
faq:
  - q: "Do concurrent CLI sessions share memory?"
    a: "No. Each terminal tab spawns its own isolated pseudo-terminal (PTY) process with dedicated environment variables and token tracking."
  - q: "Can I use different models in different tabs?"
    a: "Yes. You can select different models and reasoning effort tiers for each CLI tab from the status footer before execution."
  - q: "Does closing one tab stop the other tabs?"
    a: "No. Each tab manages an independent child process, so terminating one tab leaves other running sessions unaffected."
---

You will set up and run multiple AI coding CLIs side by side in tabs within a single workspace, comparing outputs and running tasks in parallel.

## Requirements

- SuperConsole running on macOS.
- An open workspace directory.
- At least two CLI agents installed in your shell path (such as Claude Code and Codex).

## Steps

1. Select your workspace in the left sidebar navigation rail.
2. Click the **+** button in the tab strip above the main panel.
3. Select **Claude Code** from the preset list. A new terminal tab opens running a live PTY session.
4. Click the **+** button again in the tab strip.
5. Select **Codex** (or **Antigravity** or **Terminal**). A second tab opens alongside your first session.
6. In the status footer at the bottom of each tab, click the model chip to select the model for that session, and choose a reasoning effort tier.
7. Enter prompts in each tab to start executions in parallel.

## Check It Worked

Each tab displays its own live terminal output rendered through xterm.js. The status footer under each active tab updates independently, showing git diff statistics, token counts and calculated dollar costs for that specific session.

## Next

- [Your First Terminal Session](/get-started/your-first-terminal-session): PTY streaming basics.
- [Choosing a Model & Reasoning Effort](/cli-agents/choosing-model-reasoning-effort): Fine-tune reasoning depth tiers.
- [Resume Any Previous CLI Session](/recipes/resume-previous-cli-session): Reconnect to prior sessions.

## Content / CMS HTML Export

```html
<p>SuperConsole lets you run multiple AI coding CLIs like Claude Code, Codex, and terminal shells side by side in tabs within a single workspace, comparing outputs and executing tasks in parallel.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole running on macOS.</li>
  <li>An open workspace directory.</li>
  <li>At least two CLI agents installed in your shell path (such as Claude Code and Codex).</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Select Your Workspace</h3>
    <p>Select your workspace in the left sidebar navigation rail.</p>
  </div>
  <div data-step="2">
    <h3>Open First Agent Tab</h3>
    <p>Click the <strong>+</strong> button in the tab strip above the main panel and select <strong>Claude Code</strong> from the preset list. A new terminal tab opens running a live PTY session.</p>
  </div>
  <div data-step="3">
    <h3>Open Second Agent Tab</h3>
    <p>Click the <strong>+</strong> button again in the tab strip and select <strong>Codex</strong> (or <strong>Antigravity</strong> or <strong>Terminal</strong>). A second tab opens alongside your first session.</p>
  </div>
  <div data-step="4">
    <h3>Configure Models and Reasoning</h3>
    <p>In the status footer at the bottom of each tab, click the model chip to select the model for that session and choose a reasoning effort tier.</p>
  </div>
  <div data-step="5">
    <h3>Execute in Parallel</h3>
    <p>Enter prompts in each tab to start executions in parallel.</p>
  </div>
</div>

<h2>Verification</h2>
<p>Each tab displays its own live terminal output rendered through xterm.js. The status footer under each active tab updates independently, showing git diff statistics, token counts, and calculated dollar costs for that specific session.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Do concurrent CLI sessions share memory?" data-open="false">
    <p>No. Each terminal tab spawns its own isolated pseudo-terminal (PTY) process with dedicated environment variables and token tracking.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I use different models in different tabs?" data-open="false">
    <p>Yes. You can select different models and reasoning effort tiers for each CLI tab from the status footer before execution.</p>
  </div>
  <div data-type="accordion-item" data-title="Does closing one tab stop the other tabs?" data-open="false">
    <p>No. Each tab manages an independent child process, so terminating one tab leaves other running sessions unaffected.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/get-started/your-first-terminal-session">Your First Terminal Session</a>: PTY streaming basics.</li>
  <li><a href="/docs/cli-agents/choosing-model-reasoning-effort">Choosing a Model &amp; Reasoning Effort</a>: Fine-tune reasoning depth tiers.</li>
  <li><a href="/docs/recipes/resume-previous-cli-session">Resume Previous CLI Session</a>: Reconnect to prior sessions.</li>
</ul>
```
