---
title: "Hooks"
subtitle: "Shell scripts at five lifecycle points"
seo_title: "SuperConsole Session Hooks Reference | SuperConsole"
slug: hooks
description: "Hooks are bash scripts in .superconsole/hooks/ that fire at five session events: session-start, session-end, before-prompt, before-mcp, and before-shell."
collection: plugins-and-connectors
type: reference
order: 15
updated: 2026-10-23
status: verified
faq:
  - q: "What happens if a hook script fails or runs too long?"
    a: "Each hook has a 10-second wall-clock timeout. If the script exits non-zero or times out, SuperConsole logs the error and continues. The only exception is before-mcp, where a non-zero exit code blocks the tool call."
  - q: "Do hooks block the session?"
    a: "No. Hooks run in a separate thread. Session-start, session-end, before-prompt, and before-shell run with a 10-second timeout and do not block the main operation. Before-mcp can block the tool call but not the session itself."
  - q: "Where do I put hook scripts?"
    a: "In .superconsole/hooks/ inside the workspace, using the filenames listed in the table below. SuperConsole sets the executable bit automatically on macOS, so you don't need to chmod the file yourself."
---

Hooks are bash scripts that SuperConsole runs at defined points in the agent session lifecycle. You place them in `.superconsole/hooks/` using the filenames below. If a script doesn't exist, the lifecycle point is skipped silently.

## Hook Events

| Hook file | When it runs | Special behavior |
| --- | --- | --- |
| `session-start.sh` | When a CLI session opens | Output is logged; doesn't affect the session |
| `session-end.sh` | When a CLI session closes | Output is logged; doesn't affect the session |
| `before-prompt.sh` | Before each LLM call in native chat | Stdout is appended to the system prompt |
| `before-mcp.sh` | Before each MCP tool execution | Exit code 1 aborts the tool call |
| `before-shell.sh` | Before shell commands in scheduled jobs | Output is logged |

All hooks have a 10-second timeout. Failure or timeout produces a logged error and the session continues. The only exception is `before-mcp.sh`, where a non-zero exit aborts that specific tool call (fail-open if the hook itself errors or times out).

## Environment Variables Available

All hooks receive at minimum:

| Variable | Value |
| --- | --- |
| `SUPERCONSOLE_WORKSPACE` | Absolute path to the workspace |
| `SUPERCONSOLE_HOOK` | The hook filename (such as `session-start.sh`) |

`before-mcp.sh` also receives:

| Variable | Value |
| --- | --- |
| `SUPERCONSOLE_TOOL_NAME` | Name of the MCP tool being called |
| `SUPERCONSOLE_TOOL_INPUT` | JSON-encoded tool arguments |

## Writing a Hook

Create the file at `.superconsole/hooks/session-end.sh`:

```bash
#!/bin/bash
# Runs when a CLI session closes
echo "Last session: $(date)" >> "$SUPERCONSOLE_WORKSPACE/HEARTBEAT.md"
```

SuperConsole sets the executable bit automatically. You can also edit hooks through the **Hooks** tab in the workspace settings panel, where a default template is shown for each event.

## before-mcp Example

Block a specific tool call:

```bash
#!/bin/bash
# Abort any call to delete_file
if [ "$SUPERCONSOLE_TOOL_NAME" = "delete_file" ]; then
  exit 1
fi
```

Log all tool calls without blocking:

```bash
#!/bin/bash
echo "[$(date -u '+%H:%M:%S')] $SUPERCONSOLE_TOOL_NAME" \
  >> "$SUPERCONSOLE_WORKSPACE/.superconsole/mcp.log"
```

## Next

- [Plugins Overview](plugins-overview) to install hooks as part of a plugin bundle.
- [MCP Servers](mcp-servers) to add tool servers that hooks can gate.

## Frequently Asked Questions

### What happens if a hook script fails or runs too long?
Each hook has a 10-second wall-clock timeout. If the script exits non-zero or times out, SuperConsole logs the error and continues. The only exception is `before-mcp`, where a non-zero exit code blocks the tool call.

### Do hooks block the session?
No. Hooks run in a separate thread. `session-start`, `session-end`, `before-prompt`, and `before-shell` run with a 10-second timeout and do not block the main operation. `before-mcp` can block the tool call but not the session itself.

### Where do I put hook scripts?
In `.superconsole/hooks/` inside the workspace, using the defined lifecycle filenames. SuperConsole sets the executable bit automatically on macOS.

## Content / CMS HTML Export

```html
<p>Hooks are bash scripts that SuperConsole runs at defined points in the agent session lifecycle. You place them in <code>.superconsole/hooks/</code>. If a script doesn't exist, the lifecycle point is skipped silently.</p>

<h2>Hook Events</h2>
<table>
  <thead>
    <tr>
      <th>Hook File</th>
      <th>When It Runs</th>
      <th>Special Behavior</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>session-start.sh</code></td>
      <td>When a CLI session opens</td>
      <td>Output is logged; doesn't affect the session</td>
    </tr>
    <tr>
      <td><code>session-end.sh</code></td>
      <td>When a CLI session closes</td>
      <td>Output is logged; doesn't affect the session</td>
    </tr>
    <tr>
      <td><code>before-prompt.sh</code></td>
      <td>Before each LLM call in native chat</td>
      <td>Stdout is appended to the system prompt</td>
    </tr>
    <tr>
      <td><code>before-mcp.sh</code></td>
      <td>Before each MCP tool execution</td>
      <td>Exit code 1 aborts the tool call</td>
    </tr>
    <tr>
      <td><code>before-shell.sh</code></td>
      <td>Before shell commands in scheduled jobs</td>
      <td>Output is logged</td>
    </tr>
  </tbody>
</table>

<div data-type="info-card" class="tech-callout tech-callout--info" role="note">
  <div class="tech-callout__content">
    <p><strong>Timeout Rule:</strong> All hooks have a strict 10-second timeout. Failure or timeout produces a logged error and the session continues uninterrupted.</p>
  </div>
</div>

<h2>Environment Variables Available</h2>
<p>All hooks receive at minimum:</p>
<table>
  <thead>
    <tr>
      <th>Variable</th>
      <th>Value</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>SUPERCONSOLE_WORKSPACE</code></td>
      <td>Absolute path to the workspace</td>
    </tr>
    <tr>
      <td><code>SUPERCONSOLE_HOOK</code></td>
      <td>The hook filename (such as <code>session-start.sh</code>)</td>
    </tr>
  </tbody>
</table>

<p><code>before-mcp.sh</code> additionally receives <code>SUPERCONSOLE_TOOL_NAME</code> and <code>SUPERCONSOLE_TOOL_INPUT</code>.</p>

<h2>Writing a Hook</h2>
<p>Create the file at <code>.superconsole/hooks/session-end.sh</code>:</p>

<pre data-filename=".superconsole/hooks/session-end.sh"><code>#!/bin/bash
# Runs when a CLI session closes
echo "Last session: $(date)" &gt;&gt; "$SUPERCONSOLE_WORKSPACE/HEARTBEAT.md"</code></pre>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">What happens if a hook script fails or runs too long?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Each hook has a 10-second wall-clock timeout. If the script exits non-zero or times out, SuperConsole logs the error and continues. The only exception is before-mcp, where a non-zero exit code blocks the tool call.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Do hooks block the session?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. Hooks run in a separate thread. Session-start, session-end, before-prompt, and before-shell run with a 10-second timeout and do not block the main operation. Before-mcp can block the tool call but not the session itself.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Where do I put hook scripts?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>In .superconsole/hooks/ inside the workspace, using the filenames listed in the table below. SuperConsole sets the executable bit automatically on macOS, so you don't need to chmod the file yourself.</p>
    </div>
  </div>
</div>
```
