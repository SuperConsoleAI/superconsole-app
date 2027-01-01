---
title: "Chat with Your Project from Any Device"
subtitle: "Stream native chat with project memory and tools"
seo_title: "Chat with Your Project from Any Device | SuperConsole"
slug: chat-with-project-any-device
description: "Chat with your project codebase from any phone, tablet, or browser using SuperConsole native streaming chat, project context files, and connected tools."
collection: recipes
type: how-to
order: 10
updated: 2026-10-22
status: verified
faq:
  - q: "Do mobile chat messages save to my desktop chat history?"
    a: "Conversational messages stay local to each device. Compaction summaries that you save to .superconsole/sessions/ synchronize across your machines."
  - q: "Can I use project tools and skills from mobile chat?"
    a: "Yes. Mobile chat has access to project-scoped skills, context files and configured connectors through the companion gateway."
  - q: "What model providers work on mobile companion devices?"
    a: "All providers configured in your project or account settings (Anthropic, OpenAI, Gemini and OpenRouter) are available in mobile chat."
---

You will connect a mobile phone or secondary browser to your project workspace to chat with your codebase using native token streaming, project context and connected tools.

## Requirements

- SuperConsole running on your Mac.
- A secondary phone, tablet or browser on your local network or connected via companion gateway.
- At least one LLM provider API key configured in your project or account settings.

## Steps

1. In desktop SuperConsole, click the **Mobile / Companion** button on the bottom status footer.
2. Scan the QR code with your mobile device or navigate to the companion URL in your mobile browser.
3. In the mobile shell, tap your workspace name to open the workspace view.
4. Tap the **Chat** tab in the top navigation bar (or tap the `+` button and choose **New Chat**).
5. Tap the model selector chip in the chat header to pick your model (such as `Claude 3.7 Sonnet`) and set your reasoning effort tier.
6. Type a question about your project (for example: `Summarize the authentication flow defined in the project wiki`).
7. Tap the send button.

## Check It Worked

The response streams in real time with syntax-highlighted Markdown blocks, rendering code snippets and tool outputs. When the conversation becomes extensive, the engine triggers auto-compaction (or you can send `/compact`), summarizing key decisions into a markdown session log.

## Next

- [Native Chat on Any Device](/across-devices/native-chat-on-any-device): Complete feature set for multi-device chat.
- [Chat Compaction & Session Logs](/core-features/chat-compaction-session-logs): Context pruning and markdown logs.
- [Hand Off a Desktop Session to Your Phone](/recipes/hand-off-desktop-session-to-phone): Stream interactive terminal PTYs.

## Content / CMS HTML Export

```html
<p>SuperConsole lets you chat with your project codebase from any phone, tablet, or browser using native token streaming, project context files, and connected workspace tools.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole running on your Mac.</li>
  <li>A secondary phone, tablet, or browser connected via local network or companion gateway.</li>
  <li>At least one LLM provider API key configured in your project or account settings.</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Companion Gateway</h3>
    <p>In desktop SuperConsole, click the <strong>Mobile / Companion</strong> button on the bottom status footer to display the companion QR code and URL.</p>
  </div>
  <div data-step="2">
    <h3>Connect Secondary Device</h3>
    <p>Scan the QR code with your mobile device or open the gateway URL in your mobile browser, and select your target workspace.</p>
  </div>
  <div data-step="3">
    <h3>Open Chat View</h3>
    <p>Tap the <strong>Chat</strong> tab in the navigation bar (or tap <strong>+</strong> and select <strong>New Chat</strong>).</p>
  </div>
  <div data-step="4">
    <h3>Select Model and Reasoning Tier</h3>
    <p>Tap the model selector chip in the chat header to choose your preferred model (such as Claude 3.7 Sonnet) and set your reasoning effort tier.</p>
  </div>
  <div data-step="5">
    <h3>Query Codebase Context</h3>
    <p>Type a question regarding your project (e.g., <code>Summarize the authentication flow defined in the project wiki</code>) and tap send.</p>
  </div>
</div>

<h2>Verification</h2>
<p>The response streams in real time with syntax-highlighted Markdown blocks, rendering code snippets and tool outputs. When conversations grow large, auto-compaction summarizes key decisions into a persistent session log.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Do mobile chat messages save to desktop history?" data-open="false">
    <p>Conversational messages stay local to each device. Compaction summaries that you save to <code>.superconsole/sessions/</code> synchronize across your machines.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I use project tools and skills from mobile chat?" data-open="false">
    <p>Yes. Mobile chat has access to project-scoped skills, context files, and configured connectors through the companion gateway.</p>
  </div>
  <div data-type="accordion-item" data-title="What model providers work on mobile companion devices?" data-open="false">
    <p>All providers configured in your project or account settings (Anthropic, OpenAI, Gemini, and OpenRouter) are available in mobile chat.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/across-devices/native-chat-on-any-device">Native Chat on Any Device</a>: Complete feature set for multi-device chat.</li>
  <li><a href="/docs/core-features/chat-compaction-session-logs">Chat Compaction &amp; Session Logs</a>: Context pruning and markdown logs.</li>
  <li><a href="/docs/recipes/hand-off-desktop-session-to-phone">Hand Off a Desktop Session to Your Phone</a>: Stream interactive terminal PTYs.</li>
</ul>
```
