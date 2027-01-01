---
title: "MCP Servers"
subtitle: "Add tool servers to a workspace"
seo_title: "MCP Servers in SuperConsole Workspaces | SuperConsole"
slug: mcp-servers
description: "Add MCP servers to a SuperConsole workspace by editing .mcp.json. CLI agents like Claude Code and Droid pick up MCP servers automatically on next launch."
collection: plugins-and-connectors
type: reference
order: 16
updated: 2026-10-23
status: verified
faq:
  - q: "What format does .mcp.json use?"
    a: "Standard MCP JSON format: a top-level mcpServers object where each key is the server name and each value has a command, optional args, and optional env fields."
  - q: "Do I need to restart a CLI session after editing .mcp.json?"
    a: "Yes. Changes to .mcp.json take effect the next time you start a CLI session. An already-running session does not reload the file."
  - q: "Can SuperConsole itself be an MCP server?"
    a: "Yes. Running superconsole mcp --session TOKEN starts a headless stdio MCP server that exposes the same tool registry as native chat. Claude Code and Droid pick this up automatically from the auto-generated .mcp.json."
---

MCP (Model Context Protocol) servers extend what CLI agents can do by adding tools beyond the built-in registry. SuperConsole reads server definitions from `.mcp.json` at the workspace root and, for CLI agents that use it, from the auto-generated `.mcp.json` that includes the `superconsole` server itself.

## .mcp.json Structure

```json
{
  "mcpServers": {
    "my-server": {
      "command": "npx",
      "args": ["-y", "@my-org/my-mcp-server"],
      "env": {
        "MY_API_KEY": "${MY_API_KEY}"
      }
    }
  }
}
```

Each key under `mcpServers` is the server name. `command` and `args` define how to launch it. `env` passes environment variables into the server process.

## The SuperConsole MCP Server

When a CLI agent session opens, SuperConsole auto-generates an `.mcp.json` entry for itself:

```json
{
  "mcpServers": {
    "superconsole": {
      "command": "superconsole",
      "args": ["mcp", "--session", "ENCRYPTED_TOKEN"]
    }
  }
}
```

This starts a headless stdio MCP server (`mcp_server.rs`) that speaks newline-delimited JSON-RPC over stdio. It exposes the same tool registry as native chat, scoped to the project encoded in the session token. Claude Code and Droid discover this entry automatically.

## Adding a Server Manually

1. Open `.mcp.json` at the workspace root (create it if it doesn't exist).
2. Add an entry under `mcpServers` following the structure above.
3. Start a new CLI session. The agent picks up the server on launch.

If a plugin adds an MCP server, the entry is written to `.mcp.json` automatically during install. You don't need to edit the file manually for catalog plugins.

## Syncing

`.mcp.json` is inside `.superconsole/` and syncs across devices through the file sync layer. Changes made on one Mac appear on other connected devices. See [Across Devices](../across-devices/across-devices-overview) for how sync works.

## Next

- [Plugins Overview](plugins-overview) to install MCP servers as part of a plugin.
- [Hooks](hooks) to gate MCP tool calls with a `before-mcp.sh` script.
- [SuperConsole MCP Server](../integrations/superconsole-mcp-server) for the full reference on the `superconsole mcp` command.

## Frequently Asked Questions

### What format does .mcp.json use?
Standard MCP JSON format: a top-level `mcpServers` object where each key is the server name and each value has `command`, optional `args`, and optional `env` fields.

### Do I need to restart a CLI session after editing .mcp.json?
Yes. Changes to `.mcp.json` take effect the next time you start a CLI session. An already-running session does not reload the file dynamically.

### Can SuperConsole itself be an MCP server?
Yes. Running `superconsole mcp --session TOKEN` starts a headless stdio MCP server that exposes the same tool registry as native chat. Claude Code and Droid pick this up automatically from the auto-generated `.mcp.json`.

## Content / CMS HTML Export

```html
<p>MCP (Model Context Protocol) servers extend what CLI agents can do by adding tools beyond the built-in registry. SuperConsole reads server definitions from <code>.mcp.json</code> at the workspace root and auto-generates entries for the internal SuperConsole MCP server.</p>

<h2>.mcp.json Structure</h2>
<pre data-filename=".mcp.json"><code class="language-json">{
  "mcpServers": {
    "my-server": {
      "command": "npx",
      "args": ["-y", "@my-org/my-mcp-server"],
      "env": {
        "MY_API_KEY": "${MY_API_KEY}"
      }
    }
  }
}</code></pre>

<h2>The SuperConsole MCP Server</h2>
<p>When a CLI agent session opens, SuperConsole auto-generates an <code>.mcp.json</code> entry for itself:</p>

<pre data-filename=".superconsole/.mcp.json"><code class="language-json">{
  "mcpServers": {
    "superconsole": {
      "command": "superconsole",
      "args": ["mcp", "--session", "ENCRYPTED_TOKEN"]
    }
  }
}</code></pre>

<p>This starts a headless stdio MCP server that speaks newline-delimited JSON-RPC over stdio, exposing the tool registry to Claude Code and Factory Droid.</p>

<h2>Adding a Server Manually</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open .mcp.json</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Open <code>.mcp.json</code> at the workspace root (create it if it does not yet exist).</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Add Server Definition</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Add your server entry under the <code>mcpServers</code> object.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Launch CLI Session</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Start a new CLI session. The agent discovers and connects to the server on launch.</p>
    </div>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">What format does .mcp.json use?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Standard MCP JSON format: a top-level mcpServers object where each key is the server name and each value has a command, optional args, and optional env fields.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Do I need to restart a CLI session after editing .mcp.json?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Changes to .mcp.json take effect the next time you start a CLI session. An already-running session does not reload the file.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can SuperConsole itself be an MCP server?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Running superconsole mcp --session TOKEN starts a headless stdio MCP server that exposes the same tool registry as native chat. Claude Code and Droid pick this up automatically from the auto-generated .mcp.json.</p>
    </div>
  </div>
</div>
```
