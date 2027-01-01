---
title: "Resume Any Previous CLI Session"
subtitle: "Pick up previous Claude, Codex and Droid sessions"
seo_title: "Resume Any Previous CLI Agent Session | SuperConsole"
slug: resume-previous-cli-session
description: "Resume prior Claude Code, Codex, and Droid sessions in SuperConsole without duplicate token counts or lost context, preserving cumulative spend totals."
collection: recipes
type: how-to
order: 11
updated: 2026-10-22
status: verified
faq:
  - q: "Which CLI agents support session resumption in SuperConsole?"
    a: "SuperConsole natively supports resumption for Claude Code (claude --resume), Codex (codex resume <UUID>) and Antigravity (agy -c)."
  - q: "Does resuming an old session duplicate the historical token counts?"
    a: "No. SuperConsole looks up parent session records and computes net usage deltas so that past tokens are counted only once."
  - q: "Where can I find my previous CLI sessions?"
    a: "Click the Sessions clock button in the workspace tab strip or header to open the Sessions popup and select past executions."
---

You will locate and resume a past CLI session in SuperConsole, continuing work with your agent without losing historical context or duplicating token billing.

## Requirements

- SuperConsole running on macOS with an active workspace.
- At least one previously executed CLI session in that workspace (such as Claude Code or Codex).

## Steps

1. In your workspace, look at the tab strip above the main panel and click the **Sessions** button (clock icon) or open the `[+]` composer menu and choose **Sessions**.
2. The **Sessions** popup displays recent sessions grouped by date, showing tool type (Claude, Codex, Antigravity, Shell), last activity time, duration and cost.
3. Use the search bar or filters to locate the session you want to resume.
4. Click the session row and click **Resume Session**.
5. SuperConsole opens a new tab and executes the appropriate tool resume command:
   - Claude Code: `claude --resume <SESSION_UUID>`
   - Codex: `codex resume <SESSION_UUID>`
   - Antigravity: `agy -c`
6. The CLI tool reloads its conversation history, and the status footer attaches the single canonical session identity.

## Check It Worked

The terminal rehydrates past messages and prompts. When the resumed execution concludes, SuperConsole records only the incremental tokens consumed during this run (`get_previous_session_usage`), adding the delta to your project usage totals without inflating historical metrics.

## Next

- [Resumed-Session Deltas](/usage-and-cost/resumed-session-deltas): How incremental token deltas are calculated.
- [Run Multiple CLIs in One Workspace](/recipes/run-multiple-clis-in-one-workspace): Manage multiple active sessions.
- [Choosing a Model & Reasoning Effort](/cli-agents/choosing-model-reasoning-effort): Adjust models prior to running.

## Content / CMS HTML Export

```html
<p>SuperConsole lets you locate and resume previous CLI sessions, continuing conversations and tasks with agents like Claude Code, Codex, and Antigravity without losing context or inflating token billing.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole running on macOS with an active workspace.</li>
  <li>At least one previously executed CLI session in that workspace.</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open the Sessions Browser</h3>
    <p>In your workspace, click the <strong>Sessions</strong> button (clock icon) in the tab strip or open the <code>[+]</code> composer menu and choose <strong>Sessions</strong>.</p>
  </div>
  <div data-step="2">
    <h3>Locate the Session</h3>
    <p>The <strong>Sessions</strong> popup displays recent sessions grouped by date, showing tool type (Claude, Codex, Antigravity, Shell), last activity time, duration, and cost. Filter or search to find the desired session.</p>
  </div>
  <div data-step="3">
    <h3>Resume Execution</h3>
    <p>Click the session row and select <strong>Resume Session</strong>. SuperConsole automatically executes the tool-specific resumption command (<code>claude --resume</code>, <code>codex resume</code>, or <code>agy -c</code>).</p>
  </div>
  <div data-step="4">
    <h3>Continue Work</h3>
    <p>The CLI reloads its conversation history, and the status footer attaches the single canonical session identity.</p>
  </div>
</div>

<h2>Verification</h2>
<p>The terminal rehydrates past messages and prompts. When the resumed run concludes, SuperConsole records only the incremental tokens consumed during this run, adding the delta to your project usage totals without inflating historical metrics.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Which CLI agents support session resumption in SuperConsole?" data-open="false">
    <p>SuperConsole natively supports resumption for Claude Code (<code>claude --resume</code>), Codex (<code>codex resume &lt;UUID&gt;</code>), and Antigravity (<code>agy -c</code>).</p>
  </div>
  <div data-type="accordion-item" data-title="Does resuming an old session duplicate token counts?" data-open="false">
    <p>No. SuperConsole looks up parent session records and computes net usage deltas so that past tokens are counted only once.</p>
  </div>
  <div data-type="accordion-item" data-title="Where can I find previous CLI sessions?" data-open="false">
    <p>Click the Sessions clock button in the workspace tab strip or header to open the Sessions popup and select past executions.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/usage-and-cost/resumed-session-deltas">Resumed-Session Deltas</a>: How incremental token deltas are calculated.</li>
  <li><a href="/docs/recipes/run-multiple-clis-in-one-workspace">Run Multiple CLIs in One Workspace</a>: Manage multiple active sessions.</li>
  <li><a href="/docs/cli-agents/choosing-model-reasoning-effort">Choosing a Model &amp; Reasoning Effort</a>: Adjust models prior to running.</li>
</ul>
```
