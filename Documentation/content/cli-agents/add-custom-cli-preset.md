---
title: "Add a Custom CLI Preset"
subtitle: "Configuring presets and custom agent runners"
seo_title: "Add Custom CLI Presets in SuperConsole | SuperConsole"
slug: add-custom-cli-preset
description: "Learn how to enable, configure, and customize CLI agent presets in SuperConsole, and run custom developer tools through configurable terminal runners."
collection: cli-agents
type: how-to
order: 9
updated: 2026-10-22
status: needs-confirmation
faq:
  - q: "Can I add a brand-new CLI preset directly from the settings interface?"
    a: "Currently, preset entries are defined in the bundled CLI catalog, while the settings interface allows you to toggle active presets and customize commands, flags, and models."
  - q: "How do I run an unlisted command-line tool in my workspace?"
    a: "You can launch an interactive Terminal session tab to execute any CLI binary, shell alias, or development script available on your system PATH."
  - q: "Can I modify the command string and arguments of an existing preset?"
    a: "Yes. In Settings under CLI Agents, you can customize the command binary, startup flags, prompt transport, and model defaults for any supported agent."
---

SuperConsole provides a centralized system for managing CLI presets so that only your preferred developer tools appear in the tab bar and launcher menus.

> [!NOTE]
> The catalog of preset identifiers is defined in the bundled CLI registry. The settings interface allows you to toggle presets on or off and customize command flags, models, and transports. Adding arbitrary new preset definitions through a dedicated user interface form is under active design.

## Enabling and Disabling Presets

You can curate which agents appear in the **[+]** menu:

1. Open **Settings** from the sidebar navigation.
2. Select the **Presets** section.
3. Review the list of available CLI tools (such as Claude Code, Antigravity, Factory Droid, Codex, Cursor Agent, OpenCode, and Grok).
4. Click the toggle next to any preset to enable or disable it.
5. Your choices save to your user profile. The **[+]** tab button updates immediately to reflect only enabled agents.

## Customizing an Agent Command Specification

If your team runs a customized wrapper script or private internal binary, you can adapt any existing agent configuration:

1. Navigate to **Settings → CLI Agents**.
2. Select the agent specification you want to adapt.
3. Update the **Command** field to reference your custom executable (for example, `/usr/local/bin/my-claude-wrapper`).
4. Adjust **Prompt Arguments** and **Resume Arguments** to match your tool's expected syntax.
5. Choose whether prompts are delivered via `argv` flags or piped via `stdin`.
6. Click **Save Changes**.

## Running Unlisted Tools via Terminal Tabs

For developer tools that do not correspond to a bundled agent preset, open a standard **Terminal** tab:

1. Click **[+]** and select **Terminal**.
2. Run your tool directly using your shell environment:
   ```bash
   my-custom-agent --repo . --task "Analyze schema changes"
   ```
3. The session runs inside the hardware-accelerated PTY with access to all project-scoped environment variables and decrypted connector credentials.

## Content / CMS HTML Export

```html
<p>SuperConsole provides a centralized system for managing CLI presets so that only your preferred developer tools appear in the tab bar and launcher menus.</p>

<h2>Enabling and Disabling Presets</h2>
<p>You can curate which agents appear in the <strong>[+]</strong> menu:</p>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Settings</h3>
    <p>Open <strong>Settings</strong> from the sidebar navigation and select the <strong>Presets</strong> section.</p>
  </div>
  <div data-step="2">
    <h3>Review Catalog</h3>
    <p>Review the list of available CLI tools (Claude Code, Antigravity, Factory Droid, Codex, Cursor Agent, OpenCode, Grok).</p>
  </div>
  <div data-step="3">
    <h3>Toggle Presets</h3>
    <p>Click the toggle next to any preset to enable or disable it. The <strong>[+]</strong> menu updates immediately.</p>
  </div>
</div>

<h2>Customizing an Agent Command Specification</h2>
<p>If your team runs a customized wrapper script or private internal binary, you can adapt any existing agent configuration:</p>
<ul>
  <li>Navigate to <strong>Settings &rarr; CLI Agents</strong> and select the agent specification.</li>
  <li>Update the <strong>Command</strong> field to reference your custom executable (e.g., <code>/usr/local/bin/my-claude-wrapper</code>).</li>
  <li>Adjust <strong>Prompt Arguments</strong> and <strong>Resume Arguments</strong> to match your tool's expected syntax.</li>
  <li>Choose whether prompts are delivered via <code>argv</code> flags or piped via <code>stdin</code>, then click <strong>Save Changes</strong>.</li>
</ul>

<h2>Running Unlisted Tools via Terminal Tabs</h2>
<p>For developer tools that do not correspond to a bundled agent preset, open a standard <strong>Terminal</strong> tab and execute any CLI binary, shell alias, or script on your system PATH with full project environment injection.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Can I add a brand-new preset from settings?" data-open="false">
    <p>Currently, preset entries are defined in the bundled CLI catalog, while the settings interface allows you to toggle active presets and customize commands, flags, and models.</p>
  </div>
  <div data-type="accordion-item" data-title="How do I run an unlisted CLI tool?" data-open="false">
    <p>You can launch an interactive Terminal session tab to execute any CLI binary, shell alias, or development script available on your system PATH.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I modify commands and arguments of existing presets?" data-open="false">
    <p>Yes. In Settings under CLI Agents, you can customize the command binary, startup flags, prompt transport, and model defaults for any supported agent.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/cli-agents/supported-clis">Supported CLI Agents</a>: Overview of supported coding agents.</li>
  <li><a href="/docs/cli-agents/multi-tier-cli-config">Multi-Tier CLI Configuration</a>: Customize agent options per scope.</li>
  <li><a href="/docs/core-features/terminal-pty-sessions">Terminal (PTY Sessions)</a>: Terminal session controls.</li>
</ul>
```
