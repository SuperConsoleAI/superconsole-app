---
title: "Supported CLI Agents"
subtitle: "Developer coding agents and native shells"
seo_title: "Supported CLI Agents in SuperConsole | SuperConsole"
slug: supported-clis
description: "Explore supported coding agents in SuperConsole including Claude Code, Codex, Factory Droid, and Antigravity, alongside interactive shells and custom tools."
collection: cli-agents
type: concept
order: 1
updated: 2026-10-22
status: verified
faq:
  - q: "Do CLI agents run locally on my machine or in the cloud?"
    a: "CLI agents execute directly on your desktop machine inside native pseudo-terminals, using your local binaries, shell environments and project repositories."
  - q: "Can I use multiple CLI agents within the same workspace?"
    a: "Yes. You can open concurrent tabs running Claude Code, Codex, Factory Droid, Antigravity, or interactive shells side by side."
  - q: "What happens if a CLI tool is not installed on my computer?"
    a: "SuperConsole attempts to spawn the binary from your system PATH. If missing, the terminal displays a clean shell message showing that the command was not found."
---

SuperConsole integrates directly with developer coding agents and interactive shells, executing each tool inside hardware-accelerated pseudo-terminals on your Mac.

## Supported Coding Agents

SuperConsole ships with built-in presets for major agentic coding tools:

- **Claude Code (`claude`)**: Anthropic terminal coding agent for codebase navigation, file editing, and automated multi-step development workflows.
- **OpenAI Codex (`codex`)**: OpenAI terminal coding agent optimized for refactoring, test generation, and shell assistance.
- **Factory Droid (`droid`)**: Software engineering agent specialized in full-stack applications, mobile codebases, and autonomous tasks.
- **Google Antigravity (`agy`)**: Google DeepMind agentic coding system supporting multi-agent collaboration, sidecar tools, and skills.
- **Cursor Agent (`cursor`)**: Background agent harness for rapid multi-file codebase updates.
- **OpenCode (`opencode`)**: Open-source terminal agent supporting local and cloud LLM providers.
- **xAI Grok Build (`grok`)**: Terminal agent harness powered by xAI reasoning models.
- **Native Shell (`zsh`, `bash`, `fish`)**: Standard interactive terminal sessions running your default user shell inside the workspace folder.

## How CLI Agents Run

CLI agents run as genuine operating system processes:

1. **Native PTY Allocation**: The Rust core creates an OS pseudo-terminal via `portable-pty`.
2. **Environment Injection**: Project-level environment variables, decrypted provider keys, and workspace paths pass directly into the child process.
3. **Hardware-Accelerated Rendering**: Terminal output streams over IPC events to an xterm.js instance with WebGL acceleration.
4. **Usage Tracking**: Session activity, duration, token usage, and costs link to the active workspace.

## Desktop Execution and Mobile Access

CLI agents require a desktop environment to execute compilers, linters, git commands, and local language servers. Mobile devices and secondary computers do not run CLI binaries locally. Instead, they interact with ongoing desktop sessions via remote handoffs and native chat interfaces.

## Content / CMS HTML Export

```html
<p>SuperConsole integrates directly with developer coding agents and interactive shells, executing each tool inside hardware-accelerated pseudo-terminals on your Mac.</p>

<h2>Supported Coding Agents</h2>
<p>SuperConsole ships with built-in presets for major agentic coding tools:</p>
<ul>
  <li><strong>Claude Code (<code>claude</code>):</strong> Anthropic terminal coding agent for codebase navigation, file editing, and automated multi-step development workflows.</li>
  <li><strong>OpenAI Codex (<code>codex</code>):</strong> OpenAI terminal coding agent optimized for refactoring, test generation, and shell assistance.</li>
  <li><strong>Factory Droid (<code>droid</code>):</strong> Software engineering agent specialized in full-stack applications, mobile codebases, and autonomous tasks.</li>
  <li><strong>Google Antigravity (<code>agy</code>):</strong> Google DeepMind agentic coding system supporting multi-agent collaboration, sidecar tools, and skills.</li>
  <li><strong>Cursor Agent (<code>cursor</code>):</strong> Background agent harness for rapid multi-file codebase updates.</li>
  <li><strong>OpenCode (<code>opencode</code>):</strong> Open-source terminal agent supporting local and cloud LLM providers.</li>
  <li><strong>xAI Grok Build (<code>grok</code>):</strong> Terminal agent harness powered by xAI reasoning models.</li>
  <li><strong>Native Shell (<code>zsh</code>, <code>bash</code>, <code>fish</code>):</strong> Standard interactive terminal sessions running your default user shell inside the workspace folder.</li>
</ul>

<h2>How CLI Agents Run</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Native PTY Allocation</h3>
    <p>The Rust core creates an OS pseudo-terminal via <code>portable-pty</code>.</p>
  </div>
  <div data-step="2">
    <h3>Environment Injection</h3>
    <p>Project-level environment variables, decrypted provider keys, and workspace paths pass directly into the child process.</p>
  </div>
  <div data-step="3">
    <h3>Hardware-Accelerated Rendering</h3>
    <p>Terminal output streams over IPC events to an xterm.js instance with WebGL acceleration.</p>
  </div>
  <div data-step="4">
    <h3>Usage Tracking</h3>
    <p>Session activity, duration, token usage, and costs link to the active workspace.</p>
  </div>
</div>

<h2>Desktop Execution and Mobile Access</h2>
<p>CLI agents require a desktop environment to execute compilers, linters, git commands, and local language servers. Mobile devices interact with ongoing desktop sessions via remote handoffs and native chat interfaces.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Do CLI agents run locally or in the cloud?" data-open="false">
    <p>CLI agents execute directly on your desktop machine inside native pseudo-terminals, using your local binaries, shell environments, and project repositories.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I use multiple CLI agents in one workspace?" data-open="false">
    <p>Yes. You can open concurrent tabs running Claude Code, Codex, Factory Droid, Antigravity, or interactive shells side by side.</p>
  </div>
  <div data-type="accordion-item" data-title="What happens if a tool is not installed?" data-open="false">
    <p>SuperConsole attempts to spawn the binary from your system PATH. If missing, the terminal displays a clean shell message showing that the command was not found.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/cli-agents/claude-code">Claude Code Guide</a>: Using Claude Code in SuperConsole.</li>
  <li><a href="/docs/cli-agents/codex">OpenAI Codex Guide</a>: Using Codex in SuperConsole.</li>
  <li><a href="/docs/recipes/run-multiple-clis-in-one-workspace">Run Multiple CLIs in One Workspace</a>: Parallel agent sessions.</li>
</ul>
```
