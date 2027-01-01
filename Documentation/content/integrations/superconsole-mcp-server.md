---
title: "SuperConsole MCP Server"
subtitle: "Expose the tool registry over stdio"
seo_title: "SuperConsole MCP Server (superconsole mcp) | SuperConsole"
slug: superconsole-mcp-server
description: "Run superconsole mcp --session TOKEN to start a headless stdio MCP server. Claude Code and Droid use it automatically via the auto-generated .mcp.json."
collection: integrations
type: reference
order: 4
updated: 2026-10-23
status: verified
faq:
  - q: "Do I need to start the MCP server manually?"
    a: "No. SuperConsole writes an .mcp.json entry for itself when a CLI agent session opens. The CLI agent spawns the server from that entry automatically."
  - q: "Which tools does the MCP server expose?"
    a: "It exposes the same tool registry as native chat, scoped to the project in the session token. This includes skills, memory tools, connector_request, and any MCP tools from additional servers configured in .mcp.json."
  - q: "Can I run it manually to inspect the tool list?"
    a: "Yes. Run superconsole mcp --session TOKEN from your terminal. Send a tools/list JSON-RPC message over stdin and read the response on stdout."
---

`superconsole mcp` starts a headless stdio MCP server that speaks newline-delimited JSON-RPC over standard input and output. It is the same tool registry as native chat, scoped to the project encoded in the session token.

## How It Gets Started

When you open a CLI agent session, SuperConsole generates a session token and writes an `.mcp.json` entry at the workspace root:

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

CLI agents such as Claude Code and Droid read `.mcp.json` on launch and spawn the server as a child process. No manual configuration is needed.

## Protocol

The server implements the MCP protocol version `2024-11-05`. It handles:

| Method | Behavior |
| --- | --- |
| `initialize` | Returns capabilities and server info |
| `tools/list` | Returns all tools in the project's catalog |
| `tools/call` | Executes a tool and returns the result |
| `ping` | Returns an empty result |
| `notifications/initialized` | Accepted silently (no response) |

All other methods return a `method not found` error.

## Session Token

The session token is an encrypted blob that encodes the project context: workspace path, project ID, org ID, user ID, and the path to the local SQLite database. The server opens the database directly using the path in the token without requiring a Tauri `AppHandle`.

## Running Manually

```bash
superconsole mcp --session YOUR_TOKEN
```

Then send JSON-RPC over stdin:

```json
{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}
```

The server writes one JSON line per response to stdout and exits when stdin closes.

## Frequently Asked Questions

### Do I need to start the MCP server manually?
No. SuperConsole writes an `.mcp.json` entry for itself when a CLI agent session opens. The CLI agent spawns the server from that entry automatically.

### Which tools does the MCP server expose?
It exposes the same tool registry as native chat, scoped to the project in the session token. This includes skills, memory tools, `connector_request`, and any MCP tools from additional servers configured in `.mcp.json`.

### Can I run it manually to inspect the tool list?
Yes. Run `superconsole mcp --session TOKEN` from your terminal. Send a `tools/list` JSON-RPC message over stdin and read the response on stdout.

## Next

- [MCP Servers](../plugins-and-connectors/mcp-servers) to add other MCP servers to a workspace.
- [CLI Agents](../cli-agents/cli-agents-overview) to understand how Claude Code and Droid use this server.

## Content / CMS HTML Export

```html
<p><code>superconsole mcp</code> starts a headless stdio MCP server that speaks newline-delimited JSON-RPC over standard input and output. It provides external CLI tools with the same unified tool registry as native chat, scoped directly to your project context.</p>

<h2>How It Operates</h2>
<p>When you launch a CLI agent session, SuperConsole generates an encrypted session token and writes an <code>.mcp.json</code> definition at the workspace root:</p>

<pre data-filename=".superconsole/.mcp.json"><code class="language-json">{
  "mcpServers": {
    "superconsole": {
      "command": "superconsole",
      "args": ["mcp", "--session", "ENCRYPTED_TOKEN"]
    }
  }
}</code></pre>

<h2>Protocol Support</h2>
<p>The server implements MCP specification <code>2024-11-05</code> over stdio:</p>
<table>
  <thead>
    <tr>
      <th>Method</th>
      <th>Behavior</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>initialize</code></td>
      <td>Returns capabilities and server schema info</td>
    </tr>
    <tr>
      <td><code>tools/list</code></td>
      <td>Returns all tools registered in the active workspace</td>
    </tr>
    <tr>
      <td><code>tools/call</code></td>
      <td>Executes tool handler and streams back output</td>
    </tr>
    <tr>
      <td><code>ping</code></td>
      <td>Returns empty keepalive response</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Do I need to start the MCP server manually?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. SuperConsole writes an .mcp.json entry for itself when a CLI agent session opens. The CLI agent spawns the server from that entry automatically.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Which tools does the MCP server expose?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>It exposes the same tool registry as native chat, scoped to the project in the session token. This includes skills, memory tools, connector_request, and any MCP tools from additional servers configured in .mcp.json.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I run it manually to inspect the tool list?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Run superconsole mcp --session TOKEN from your terminal. Send a tools/list JSON-RPC message over stdin and read the response on stdout.</p>
    </div>
  </div>
</div>
```
