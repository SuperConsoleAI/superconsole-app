---
title: "Slash Commands"
subtitle: "Fast operational shortcuts in terminal and chat"
seo_title: "Slash Commands in SuperConsole Workspace | SuperConsole"
slug: slash-commands
description: "Execute operational shortcuts in SuperConsole terminal inputs and native chat with live slash-command autocomplete for compacting, git, and custom tools."
collection: core-features
type: concept
order: 13
updated: 2026-10-22
status: verified
faq:
  - q: "Where can I use slash commands in SuperConsole?"
    a: "Slash commands work in both the native chat composer and the optional rich-text command input bar below terminal tabs."
  - q: "How do I see available slash commands?"
    a: "Typing a forward slash (/) in any active input box opens a live autocomplete popover displaying matching commands, parameters and descriptions."
  - q: "Can I define custom project slash commands?"
    a: "Yes. You can add custom command scripts in .superconsole/commands/ to extend the autocomplete menu for your repository."
---

SuperConsole provides a live slash-command engine across native chat and terminal inputs, giving developers fast keyboard shortcuts for common operational workflows.

## Live Autocomplete

Whenever you type `/` into the chat composer or terminal command bar:

- An autocomplete popover opens immediately, filtering available commands as you type.
- Each entry displays the command slug, required arguments and a short summary.
- You can navigate the menu using `Arrow Up` and `Arrow Down` keys, and press `Tab` or `Enter` to select a command.

## Built-in Commands

SuperConsole includes standard built-in commands:

- `/compact`: Prunes older message history in the current chat and writes a structured markdown summary to `.superconsole/sessions/`.
- `/clear`: Clears active conversational messages or terminal scrollback buffers.
- `/git`: Displays current repository status, staged diff counts and active branch information.
- `/diff`: Opens the side-by-side Git diff viewer for the active workspace.
- `/run <job_name>`: Triggers an automated workspace job directly from chat.
- `/skill <skill_name>`: Invokes a specific capability from `.superconsole/skills/`.
- `/agent <agent_name>`: Delegates the current conversational prompt to a specialized SuperBot.

## Project-Level Slash Commands

You can define repository-specific commands by placing executable scripts or markdown command templates in `.superconsole/commands/`:

- The filename becomes the command slug (for example, `.superconsole/commands/deploy.sh` creates `/deploy`).
- Custom commands are automatically indexed into the autocomplete catalog for all developers working in that workspace.

## Next

- [Slash Command Reference](/reference/slash-command-reference): Full table of built-in commands and parameters.
- [Chat Compaction & Session Logs](/core-features/chat-compaction-session-logs): Compacting conversations with `/compact`.
- [Native Chat](/core-features/native-chat): Chat composer features.

## Content / CMS HTML Export

```html
<p>SuperConsole provides a live slash-command engine across native chat and terminal inputs, giving developers fast keyboard shortcuts for common operational workflows.</p>

<h2>Live Autocomplete</h2>
<p>Typing <code>/</code> into the chat composer or terminal command bar opens an instant autocomplete popover showing matching commands, parameters, and descriptions. Navigate with arrow keys and select with <code>Tab</code> or <code>Enter</code>.</p>

<h2>Built-in Slash Commands</h2>
<table>
  <thead>
    <tr>
      <th>Command</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>/compact</code></td>
      <td>Prunes conversational history and writes a structured summary to <code>.superconsole/sessions/</code>.</td>
    </tr>
    <tr>
      <td><code>/clear</code></td>
      <td>Clears active chat turns or terminal scrollback buffers.</td>
    </tr>
    <tr>
      <td><code>/git</code></td>
      <td>Displays repository status, staged diff counts, and current branch.</td>
    </tr>
    <tr>
      <td><code>/diff</code></td>
      <td>Opens the side-by-side Git diff viewer for the active workspace.</td>
    </tr>
    <tr>
      <td><code>/run &lt;job&gt;</code></td>
      <td>Triggers an automated workspace job directly from chat.</td>
    </tr>
    <tr>
      <td><code>/skill &lt;name&gt;</code></td>
      <td>Invokes a project capability from <code>.superconsole/skills/</code>.</td>
    </tr>
    <tr>
      <td><code>/agent &lt;name&gt;</code></td>
      <td>Delegates the current conversation to a specialized SuperBot.</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Where can I use slash commands in SuperConsole?" data-open="false">
    <p>Slash commands work in both the native chat composer and the optional rich-text command input bar below terminal tabs.</p>
  </div>
  <div data-type="accordion-item" data-title="How do I see available slash commands?" data-open="false">
    <p>Typing a forward slash (/) in any active input box opens a live autocomplete popover displaying matching commands, parameters, and descriptions.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I define custom project slash commands?" data-open="false">
    <p>Yes. You can add custom command scripts in .superconsole/commands/ to extend the autocomplete menu for your repository.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/reference/slash-command-reference">Slash Command Reference</a>: Full parameter reference.</li>
  <li><a href="/docs/core-features/chat-compaction-session-logs">Chat Compaction &amp; Session Logs</a>: Compaction workflows.</li>
  <li><a href="/docs/core-features/native-chat">Native Chat</a>: Chat composer features.</li>
</ul>
```
