---
title: "Native Chat"
subtitle: "Real-time streaming conversation with your project"
seo_title: "Native Chat Feature in SuperConsole | SuperConsole"
slug: native-chat
description: "Stream responses from Anthropic, OpenAI, Gemini, and OpenRouter in SuperConsole native chat with project context files, reasoning effort, and tool menus."
collection: core-features
type: concept
order: 4
updated: 2026-10-22
status: verified
faq:
  - q: "Which model providers are supported in native chat?"
    a: "Native chat supports Anthropic, OpenAI, Google Gemini and OpenRouter using your own configured API keys."
  - q: "Can native chat access files in my workspace?"
    a: "Yes. You can attach context files, project rules, wiki articles and connected tools to your prompts through the composer menu."
  - q: "Are chat messages synchronized to cloud databases?"
    a: "No. Chat messages remain local to the device that created them. Compaction summaries saved to .superconsole/sessions/ can synchronize."
---

Native Chat provides a conversational interface alongside your terminal tabs, streaming responses from major LLM providers while grounding conversations in project context.

## Streaming Interface

Native chat streams tokens in real time, rendering structured output with formatting support:

- **Markdown & Syntax Highlighting**: Fenced code blocks with language detection and one-click copy buttons.
- **Provider Lineup**: Switch between Anthropic (Claude 3.7 Sonnet), OpenAI (GPT-4o, o3-mini), Gemini (Gemini 2.5 Pro) and OpenRouter models directly from the header.
- **Reasoning Controls**: Select reasoning effort tiers (`Low`, `Medium`, `High`, `Extra High`, `Max`, `Ultra`, `off`) for compatible reasoning models.
- **Live Cost Calculation**: View prompt tokens, completion tokens, reasoning tokens and estimated cost in real time as responses stream.

## The Composer Menu (`[+]`)

The chat input box includes an expandable composer menu (`ComposerPlusMenu`) to enrich your prompts with repository knowledge:

- **Context Files**: Select project files to inject directly into the conversation prompt.
- **Skills**: Call custom project skills stored in `.superconsole/skills/`.
- **Connectors**: Invoke connected tools (such as GitHub, Slack, Notion, Postgres or Composio).
- **Wiki**: Search and reference articles from `.superconsole/wiki/`.
- **Slash Commands**: Trigger built-in operational commands (such as `/compact`, `/git`, `/diff` or `/run`).

## Local Privacy

Chat messages, message threads and active drafts are assigned Mode L (Local Only). Your raw conversational transcripts remain on your device's local SQLite database and do not upload to central or replica cloud databases.

## Next

- [Chat Compaction & Session Logs](/core-features/chat-compaction-session-logs): Managing long conversations.
- [Slash Commands](/core-features/slash-commands): Quick operational shortcuts in chat.
- [Chat with Your Project from Any Device](/recipes/chat-with-project-any-device): Mobile companion chat.

## Content / CMS HTML Export

```html
<p>SuperConsole features a native chat interface directly inside your workspace, enabling context-aware discussions, code generation, and bot orchestration.</p>

<h2>Chat Capabilities</h2>
<ul>
  <li><strong>Direct Codebase Context:</strong> Attach local files, diffs, and project memory directly to chat prompts.</li>
  <li><strong>Streaming Responses:</strong> Real-time streaming output powered by Anthropic, OpenAI, Gemini, and OpenRouter providers.</li>
  <li><strong>Slash Command Integration:</strong> Invoke operational shortcuts like <code>/compact</code>, <code>/git</code>, and <code>/diff</code> directly inside the message composer.</li>
  <li><strong>Multi-Device Continuity:</strong> Chat threads replicate across connected devices via Turso sync for seamless cross-surface workflows.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What LLM models can I use in native chat?" data-open="false">
    <p>Native chat supports Claude 3.7 Sonnet, GPT-4o, o3-mini, Gemini 2.0 Flash, and any model accessible via OpenRouter using BYOK credentials.</p>
  </div>
  <div data-type="accordion-item" data-title="How does chat compaction work?" data-open="false">
    <p>Executing /compact summarizes older conversational turns into structured markdown files stored in .superconsole/sessions/ to save tokens.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I chat with project bots?" data-open="false">
    <p>Yes. You can address specialized SuperBots directly from the chat interface to trigger automated tasks and research workflows.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/core-features/chat-compaction-session-logs">Chat Compaction &amp; Session Logs</a>: Manage token budgets with compaction.</li>
  <li><a href="/docs/core-features/slash-commands">Slash Commands</a>: Keyboard shortcuts in chat.</li>
  <li><a href="/docs/recipes/chat-with-project-any-device">Chat with Project from Any Device</a>: Mobile chat continuity.</li>
</ul>
```
