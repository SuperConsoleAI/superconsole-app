---
title: "Terminal (PTY Sessions)"
subtitle: "Real pseudo-terminals with WebGL rendering"
seo_title: "Terminal PTY Sessions in SuperConsole | SuperConsole"
slug: terminal-pty-sessions
description: "Run full pseudo-terminal (PTY) sessions in SuperConsole with WebGL rendering, bundled JetBrains Mono Nerd Font, multi-CLI support, and live cost footers."
collection: core-features
type: concept
order: 3
updated: 2026-10-22
status: verified
faq:
  - q: "Is the terminal an emulated shell or a true PTY?"
    a: "It is a true pseudo-terminal powered by Rust's portable-pty library, supporting full interactive terminal programs, curses interfaces and ANSI escape codes."
  - q: "What renderer is used for terminal rendering?"
    a: "Terminals use xterm.js with the WebGL hardware acceleration addon, falling back gracefully to a canvas renderer if hardware acceleration is unavailable."
  - q: "Can I customize the terminal font?"
    a: "SuperConsole bundles JetBrains Mono Nerd Font by default to render icons and symbols properly without requiring manual system font installations."
---

SuperConsole provides genuine pseudo-terminal (PTY) sessions for CLI agents and interactive shells, rendered via hardware-accelerated WebGL.

## Architecture

Unlike embedded browser consoles or text output streams, SuperConsole spawns real OS-level PTY processes:

- **Backend PTY Management**: Managed in Rust using `portable-pty`. The process environment receives scoped project variables and decrypted connector credentials.
- **Hardware Acceleration**: The frontend uses `@xterm/xterm` with `@xterm/addon-webgl` for fast rendering with minimal CPU overhead.
- **Bundled Font**: Includes static `@font-face` definitions for JetBrains Mono Nerd Font, displaying CLI logos, branch icons and glyphs correctly out of the box.
- **Tauri Event Pipeline**: Terminal output streams over Tauri IPC events (`pty-output`), with resize signals automatically synced when you adjust panel dimensions.

## Multi-CLI Presets

Each workspace allows opening concurrent terminal tabs tailored to your installed developer CLIs:

- **Claude Code**: Direct integration with resume locator support (`claude --resume <UUID>`).
- **Codex**: Full support for OpenAI's coding agent with direct resume (`codex resume <UUID>`).
- **Antigravity**: Support for Gemini Antigravity workflows (`agy -c`).
- **Factory Droid**: Integration with Droid agent workflows.
- **Terminal**: A clean interactive shell (`zsh`, `bash` or `fish`) inside the project folder.

## Status Footer Controls

Every terminal session includes a persistent status footer:

- **Model and Effort Pickers**: Change models and reasoning effort tiers before commands execute.
- **Git Diff Counters**: View live `+added` and `-deleted` line counts for your current worktree.
- **Token and Cost Tracking**: Displays real-time input, output and reasoning tokens with dollar costs based on live model pricing.
- **File Tree Toggle**: Open the side-by-side file tree and code editor without leaving the active session.

## Next

- [Your First Terminal Session](/get-started/your-first-terminal-session): Launch your first terminal tab.
- [Status Footer & Model Chips](/core-features/status-footer-model-chips): Details on status footer controls.
- [Run Multiple CLIs in One Workspace](/recipes/run-multiple-clis-in-one-workspace): Work with parallel agents.

## Content / CMS HTML Export

```html
<p>SuperConsole runs terminal sessions via native pseudo-terminals (PTYs), giving autonomous AI agents and interactive shells full access to your local build toolchains.</p>

<h2>Native PTY Architecture</h2>
<p>Unlike web-based terminal emulators, SuperConsole leverages native PTY processes managed by the high-performance Rust backend:</p>
<ul>
  <li><strong>Full Toolchain Access:</strong> Agents and shells execute directly against your local compilers, Node runtimes, Python environments, and Git configurations.</li>
  <li><strong>Interactive ANSI Support:</strong> Full support for terminal escape sequences, ANSI colors, cursor positioning, and interactive CLI prompts.</li>
  <li><strong>Process Persistence:</strong> Terminal sessions run independently of UI tabs, persisting active compilation or agent tasks across view switches.</li>
</ul>

<h2>Launching Terminal Sessions</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Tab Selector</h3>
    <p>Click the <strong>[+]</strong> button in the terminal tab strip to reveal available session presets.</p>
  </div>
  <div data-step="2">
    <h3>Select CLI Preset</h3>
    <p>Choose from Claude Code, Codex, Antigravity, Factory Droid, or a standard interactive system shell (zsh/bash).</p>
  </div>
  <div data-step="3">
    <h3>Execute Commands</h3>
    <p>SuperConsole initializes the PTY session with injected project environment variables and decrypted keys ready for interactive use.</p>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="How does SuperConsole manage terminal processes?" data-open="false">
    <p>Sessions run as native OS pseudo-terminals managed by the Rust core, giving tools direct access to your local filesystem and dev environment.</p>
  </div>
  <div data-type="accordion-item" data-title="Do terminal sessions persist when tabs are hidden?" data-open="false">
    <p>Yes. Background PTY sessions continue running uninterrupted when you navigate to other workspaces or panels.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I split terminal panes side-by-side?" data-open="false">
    <p>Yes. You can split terminal panes vertically or horizontally to monitor agent tasks alongside logs and shell output.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/cli-agents/supported-clis">Supported CLIs</a>: Overview of pre-configured AI coding agents.</li>
  <li><a href="/docs/core-features/status-footer-model-chips">Status Footer &amp; Model Chips</a>: Adjust reasoning effort and models before running.</li>
  <li><a href="/docs/recipes/run-multiple-clis-in-one-workspace">Run Multiple CLIs in One Workspace</a>: Concurrency patterns.</li>
</ul>
```
