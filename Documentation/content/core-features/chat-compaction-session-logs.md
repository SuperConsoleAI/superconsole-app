---
title: "Chat Compaction & Session Logs"
subtitle: "Context window pruning and markdown summaries"
seo_title: "Chat Compaction and Session Logs | SuperConsole"
slug: chat-compaction-session-logs
description: "Prune conversational context windows and save structured markdown compaction logs in .superconsole/sessions to seed future bot and chat sessions cleanly."
collection: core-features
type: concept
order: 5
updated: 2026-10-22
status: verified
faq:
  - q: "When does automatic chat compaction trigger?"
    a: "Auto-compaction triggers when conversation tokens exceed 70% of the active model's maximum context window limit."
  - q: "Where are compaction summaries saved?"
    a: "Summaries are saved as structured Markdown files in .superconsole/sessions/<date>-<slug>.md inside the workspace directory."
  - q: "Can a new chat session recall past compactions?"
    a: "Yes. Fresh bot sessions automatically inspect the latest compaction log in .superconsole/sessions/ to seed context without replaying full message history."
---

SuperConsole uses a three-layer compaction architecture to keep long conversational sessions fast and cost-effective, summarizing older messages into structured markdown session logs.

## Why Compaction Matters

As conversations progress, token counts grow. Large contexts increase cost per prompt and can exceed provider token limits.

Rather than truncating conversations abruptly, SuperConsole summarizes the discussion so far, retains recent conversational turns, and archives the summarized notes to disk.

## How Compaction Works

You can trigger compaction manually by sending `/compact` in chat, or let SuperConsole trigger it automatically when conversation tokens exceed 70% of the model's context window:

1. **Extraction**: The engine extracts the older message history while preserving recent messages and active system prompts.
2. **Summarization**: An LLM call generates a structured summary containing key decisions, file paths discussed, completed tasks and pending instructions.
3. **Context Replacement**: The older messages are pruned from active memory and replaced with a concise summary banner in the chat thread.
4. **Markdown Export**: The structured log is saved to `.superconsole/sessions/<date>-<slug>.md`.

## Context Seeding for SuperBots

When you start a fresh chat session with an autonomous SuperBot (`create_bot_chat_session`), the engine inspects `.superconsole/sessions/`:

- The bot seeds its background knowledge from the latest compaction summary.
- The agent understands prior decisions and existing tasks without requiring you to re-explain the project history or pay to re-process thousands of prior tokens.

## File Synchronization

While raw chat transcripts remain local to each device (Mode L), saved session logs in `.superconsole/sessions/` are tracked as normal files in the `file_bodies` table. When you connect Turso sync, your saved session summaries replicate to secondary machines.

## Next

- [Native Chat](/core-features/native-chat): Overview of the streaming chat interface.
- [The .superconsole/ Directory](/configuration/superconsole-directory): Structure of project files.
- [Bot Chat & Context Seeding](/superbots/bot-chat-context-seeding): Seeding bot memories from session logs.

## Content / CMS HTML Export

```html
<p>Chat compaction condenses long-running conversational history into structured Markdown session logs, preserving essential context while minimizing token overhead.</p>

<h2>How Compaction Works</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Trigger Compaction</h3>
    <p>Type <code>/compact</code> in the chat composer or allow automatic compaction when conversational token thresholds are reached.</p>
  </div>
  <div data-step="2">
    <h3>Generate Structured Summary</h3>
    <p>The system evaluates conversational turns, extracting core architectural decisions, code changes, and pending tasks into a structured brief.</p>
  </div>
  <div data-step="3">
    <h3>Save Session Log</h3>
    <p>The summary writes to <code>.superconsole/sessions/&lt;session_id&gt;.md</code> on disk, pruning older raw messages from active model context.</p>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Where are session logs stored?" data-open="false">
    <p>Session summaries are stored as plain Markdown files in .superconsole/sessions/ inside your repository, enabling version tracking in Git.</p>
  </div>
  <div data-type="accordion-item" data-title="Does compaction delete my chat history?" data-open="false">
    <p>No. Full conversational turns remain safely stored in the sessions SQLite table, while active context windows are pruned for cost efficiency.</p>
  </div>
  <div data-type="accordion-item" data-title="Can subsequent bot sessions seed from compaction logs?" data-open="false">
    <p>Yes. New SuperBot chat sessions automatically seed from the latest session summary to maintain long-term project memory.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/superbots/bot-chat-and-context-seeding">Bot Chat &amp; Context Seeding</a>: How agents recall past work.</li>
  <li><a href="/docs/core-features/slash-commands">Slash Commands</a>: Using operational shortcuts.</li>
  <li><a href="/docs/recipes/resume-previous-cli-session">Resume Previous CLI Session</a>: Restoring terminal agent state.</li>
</ul>
```
