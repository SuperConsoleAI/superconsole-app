---
title: "Resume Any Previous CLI Session"
subtitle: "Restore conversation context by UUID"
seo_title: "Resume Any Previous CLI Session Guide | SuperConsole"
slug: resume-previous-cli-session
description: "Learn how SuperConsole tracks, detects, and restores historical CLI agent sessions across Claude Code, Codex, Droid, and Antigravity using native UUIDs."
collection: cli-agents
type: how-to
order: 8
updated: 2026-10-22
status: verified
faq:
  - q: "Where does SuperConsole find previous CLI sessions?"
    a: "SuperConsole monitors both your local database run history and the native session directories managed by tools like Claude Code, Codex, and Antigravity."
  - q: "Can I resume a session that was started outside SuperConsole?"
    a: "Yes. Because SuperConsole scans the native session directories on your disk, sessions started in standard terminal windows appear in the resume menu."
  - q: "What is the difference between resuming and forking a session?"
    a: "Resuming appends new interactions directly to the existing session log, whereas forking copies prior messages to create an independent branch."
---

SuperConsole preserves the full context of your agent conversations, enabling you to disconnect, restart your computer, and pick up right where your previous CLI session ended.

## How Session Tracking Works

When coding agents run inside SuperConsole terminals, session identifiers are captured and indexed:

- **Local Database Records**: SuperConsole records session timestamps, run durations, CLI types, token counts, and cost estimates in your local SQLite store.
- **Native File Scanners**: Background scanners monitor tool-specific directories on your drive (such as `~/.claude/projects/` or `~/.gemini/antigravity-cli/`) to detect active session UUIDs.

## Resuming from the Tab Bar

The fastest way to return to recent work is through the terminal tab bar:

1. Click the chevron dropdown next to the **[+]** button in the terminal tab bar.
2. Select **Resume Previous Session**.
3. Browse the list of recent sessions, which displays the agent type, relative timestamp, and initial user prompt.
4. Click a session to launch a new tab.

SuperConsole constructs the correct resume command and executes it inside the new terminal tab:

| CLI Agent | Resume Command | Fallback Behavior |
| :--- | :--- | :--- |
| **Claude Code** | `claude --resume <UUID>` | Launches most recent session if UUID is omitted |
| **OpenAI Codex** | `codex resume <UUID>` | Calls `codex resume --last` |
| **Factory Droid** | `droid --resume <UUID>` | Calls `droid --resume` |
| **Antigravity** | `agy --conversation=<UUID>` | Calls `agy -c` to continue latest conversation |
| **OpenCode** | `opencode --session <UUID>` | Launches new session if omitted |

## Resuming from the Sessions View

For extensive project history, open the dedicated **Sessions** panel:

1. Click the **Sessions** icon in the workspace sidebar.
2. Filter sessions by agent type, date range, or keyword search.
3. Review total tokens, reasoning tokens, and cumulative dollar cost.
4. Click **Resume** to re-open the session in a terminal tab, or click **Fork** to branch the conversation into an experimental line of work.

## Content / CMS HTML Export

```html
<p>SuperConsole preserves the full context of your agent conversations, enabling you to disconnect, restart your computer, and pick up right where your previous CLI session ended.</p>

<h2>How Session Tracking Works</h2>
<p>When coding agents run inside SuperConsole terminals, session identifiers are captured and indexed:</p>
<ul>
  <li><strong>Local Database Records:</strong> SuperConsole records session timestamps, run durations, CLI types, token counts, and cost estimates in your local database.</li>
  <li><strong>Native File Scanners:</strong> Background scanners monitor tool-specific directories on your drive (such as <code>~/.claude/projects/</code> or <code>~/.gemini/antigravity-cli/</code>) to detect active session UUIDs.</li>
</ul>

<h2>Resuming from the Tab Bar</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Tab Dropdown</h3>
    <p>Click the chevron dropdown next to the <strong>[+]</strong> button in the terminal tab bar.</p>
  </div>
  <div data-step="2">
    <h3>Select Resume Session</h3>
    <p>Select <strong>Resume Previous Session</strong> and browse the list of recent sessions.</p>
  </div>
  <div data-step="3">
    <h3>Launch Resumed Tab</h3>
    <p>Click a session to launch a new tab with the appropriate tool-specific resume command automatically executed.</p>
  </div>
</div>

<h2>Resuming Commands by Agent</h2>
<table>
  <thead>
    <tr>
      <th>CLI Agent</th>
      <th>Resume Command</th>
      <th>Fallback Behavior</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Claude Code</strong></td>
      <td><code>claude --resume &lt;UUID&gt;</code></td>
      <td>Launches most recent session if UUID is omitted</td>
    </tr>
    <tr>
      <td><strong>OpenAI Codex</strong></td>
      <td><code>codex resume &lt;UUID&gt;</code></td>
      <td>Calls <code>codex resume --last</code></td>
    </tr>
    <tr>
      <td><strong>Factory Droid</strong></td>
      <td><code>droid --resume &lt;UUID&gt;</code></td>
      <td>Calls <code>droid --resume</code></td>
    </tr>
    <tr>
      <td><strong>Antigravity</strong></td>
      <td><code>agy --conversation=&lt;UUID&gt;</code></td>
      <td>Calls <code>agy -c</code> to continue latest conversation</td>
    </tr>
    <tr>
      <td><strong>OpenCode</strong></td>
      <td><code>opencode --session &lt;UUID&gt;</code></td>
      <td>Launches new session if omitted</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Where does SuperConsole find previous sessions?" data-open="false">
    <p>SuperConsole monitors both your local database run history and the native session directories managed by tools like Claude Code, Codex, and Antigravity.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I resume a session started outside SuperConsole?" data-open="false">
    <p>Yes. Because SuperConsole scans the native session directories on your disk, sessions started in standard terminal windows appear in the resume menu.</p>
  </div>
  <div data-type="accordion-item" data-title="What is the difference between resuming and forking?" data-open="false">
    <p>Resuming appends new interactions directly to the existing session log, whereas forking copies prior messages to create an independent branch.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/usage-and-cost/resumed-session-deltas">Resumed-Session Deltas</a>: Incremental token accounting.</li>
  <li><a href="/docs/recipes/run-multiple-clis-in-one-workspace">Run Multiple CLIs in One Workspace</a>: Parallel agent workflows.</li>
  <li><a href="/docs/cli-agents/choosing-model-reasoning-effort">Choosing a Model &amp; Reasoning Effort</a>: Adjusting model settings.</li>
</ul>
```
