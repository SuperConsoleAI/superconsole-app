---
title: "Status Footer & Model Chips"
subtitle: "Pre-run model configuration and live metrics"
seo_title: "Status Footer and Model Chips Guide | SuperConsole"
slug: status-footer-model-chips
description: "Configure models, reasoning effort tiers, view git diffs, and inspect token consumption directly from SuperConsole's persistent workspace status footer."
collection: core-features
type: concept
order: 14
updated: 2026-10-22
status: verified
faq:
  - q: "When are model chip changes applied to CLI tools?"
    a: "Changes write directly to the tool's native configuration file on disk (such as ~/.claude/settings.json) before each command executes."
  - q: "What reasoning effort levels are available?"
    a: "Available effort tiers include Low, Medium, High, Extra High, Max, Ultra and off, adapting to the active provider's supported effort range."
  - q: "How are dollar costs computed in the footer?"
    a: "Costs are computed in real time by multiplying input, output, and reasoning token counts by cached rates from model_pricing_cache."
---

The status footer is a persistent control strip anchored below active terminal sessions and chat panels, providing live workspace telemetry and pre-run configuration.

## Telemetry Indicators

The status footer monitors repository and execution state in real time:

- **Git Diff Counters**: Shows real-time added and deleted line counts (`+lines`, `-lines`) alongside your current Git branch name.
- **Files Toggle**: A quick button that opens or collapses the workspace file explorer and code editor without switching panels.
- **Token Counters**: Displays accumulated prompt tokens, completion tokens and reasoning tokens for the active session.
- **Estimated Cost**: Renders exact dollar amounts calculated from live rates in `model_pricing_cache`.

## Interactive Model Chips

In the footer, interactive chips let you configure the active agent before sending a prompt:

- **Model Picker Chip**: Click the model name (such as **Claude 3.7 Sonnet**) to select an alternative model from Anthropic, OpenAI, Gemini or OpenRouter.
- **Reasoning Effort Chip**: Click the effort chip to choose a depth tier: **Low**, **Medium**, **High**, **Extra High**, **Max**, **Ultra** or **off**.

## Pre-Run Configuration Writing

When you adjust model or reasoning chips:

- SuperConsole writes your choices directly into the CLI tool's native settings file on disk (`~/.claude/settings.json`, `~/.codex/config.toml`, `~/.factory/settings.json` or `~/.gemini/antigravity-cli/settings.json`).
- Because settings are written to disk before execution starts, CLI processes pick up the correct configuration naturally without requiring custom shell wrapper flags.

## Next

- [Choosing a Model & Reasoning Effort](/cli-agents/choosing-model-reasoning-effort): Full reasoning tier matrix.
- [Terminal (PTY Sessions)](/core-features/terminal-pty-sessions): Overview of terminal sessions.
- [Git: Commit & Push](/core-features/git-commit-push): Commit diffs shown in the footer.

## Content / CMS HTML Export

```html
<p>The status footer is a persistent control strip anchored below active terminal sessions and chat panels, providing live workspace telemetry and pre-run configuration.</p>

<h2>Telemetry Indicators</h2>
<ul>
  <li><strong>Git Diff Counters:</strong> Shows real-time added and deleted line counts (<code>+lines</code>, <code>-lines</code>) alongside your active Git branch.</li>
  <li><strong>Files Toggle:</strong> Quick-access button to expand or collapse the project file tree and code editor without switching views.</li>
  <li><strong>Token Counters:</strong> Displays prompt, completion, and reasoning token counts accumulated during active sessions.</li>
  <li><strong>Estimated Cost:</strong> Renders real-time dollar amounts computed from live rates in <code>model_pricing_cache</code>.</li>
</ul>

<h2>Interactive Model Chips</h2>
<p>Configure model selection and reasoning effort tiers directly from the footer before executing commands:</p>
<div data-type="steps">
  <div data-step="1">
    <h3>Select Model</h3>
    <p>Click the model chip to switch between Claude 3.7 Sonnet, GPT-4o, o3-mini, Gemini 2.0 Flash, or OpenRouter models.</p>
  </div>
  <div data-step="2">
    <h3>Configure Reasoning Effort</h3>
    <p>Click the effort chip to choose reasoning depth: Low, Medium, High, Extra High, Max, Ultra, or off.</p>
  </div>
  <div data-step="3">
    <h3>Pre-Run Sync</h3>
    <p>SuperConsole writes configuration directly to the tool's native settings file on disk before command execution begins.</p>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="When are model chip changes applied to CLI tools?" data-open="false">
    <p>Changes write directly to the tool's native configuration file on disk (such as ~/.claude/settings.json) before each command executes.</p>
  </div>
  <div data-type="accordion-item" data-title="What reasoning effort levels are available?" data-open="false">
    <p>Available effort tiers include Low, Medium, High, Extra High, Max, Ultra, and off, adapting to the active provider's supported effort range.</p>
  </div>
  <div data-type="accordion-item" data-title="How are dollar costs computed in the footer?" data-open="false">
    <p>Costs are computed in real time by multiplying input, output, and reasoning token counts by cached rates from model_pricing_cache.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/cli-agents/choosing-model-reasoning-effort">Choosing a Model &amp; Reasoning Effort</a>: Full reasoning tier matrix.</li>
  <li><a href="/docs/core-features/terminal-pty-sessions">Terminal (PTY Sessions)</a>: Interactive terminal sessions.</li>
  <li><a href="/docs/core-features/git-commit-push">Git: Commit &amp; Push</a>: Commit diffs shown in footer.</li>
</ul>
```
