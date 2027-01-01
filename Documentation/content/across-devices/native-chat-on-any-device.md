---
title: "Native Chat on Any Device"
subtitle: "Conversational intelligence across mobile and desktop"
seo_title: "Native Chat on Any Device in SuperConsole | SuperConsole"
slug: native-chat-on-any-device
description: "Access native AI chat from any device in SuperConsole with streaming responses, markdown formatting, model selection, and project context integration."
collection: across-devices
type: concept
order: 2
updated: 2026-10-22
status: verified
faq:
  - q: "Can I chat with project bots from my mobile browser?"
    a: "Yes. Mobile Chat gives you full access to your workspace bots, model configurations, and project context from any modern mobile browser."
  - q: "Do mobile chat sessions consume extra device storage?"
    a: "No. Chat sessions stream lightweight text responses and store messages in your local browser cache and project database."
  - q: "Can I switch models while chatting on mobile?"
    a: "Yes. Tap the model pill in the mobile header to open the bottom sheet and select any configured LLM provider or reasoning model."
---

SuperConsole provides a native chat interface that functions on any phone, tablet, or secondary computer without requiring local compilers or CLI agent installations.

## Mobile Chat Capabilities

The mobile chat view (`MobileChatView`) delivers full conversational capability on smaller screens:

- **Token Streaming**: Real-time response streaming with low latency over websockets or HTTP streaming.
- **Rich Markdown and Diffs**: Renders syntax-highlighted code blocks, tables, lists, and formatted code diffs directly in your mobile viewport.
- **Model Selection**: Tap the header model chip to open the `MobileModelPickerSheet` and switch between Anthropic Claude, OpenAI, Google Gemini, or xAI Grok.
- **Image and Photo Uploads**: Capture screenshots or photos on your mobile device and attach them directly to your prompt for multimodal inspection.
- **Context Awareness**: Chats incorporate project guidelines, brand voice definitions, and active skills defined in `.superconsole/`.

## Touch-Optimized Layout

The mobile interface is designed specifically for handheld navigation:

```text
┌────────────────────────────────────────┐
│ [≡] MyProject / Main     [sonnet-3.7]  │ ← Header with Model Picker
├────────────────────────────────────────┤
│                                        │
│ Bot: I reviewed the auth router in     │
│ `src/routes/auth.ts`. Here is the      │
│ suggested fix:                         │
│                                        │
│ ┌────────────────────────────────────┐ │
│ │ - if (!token) return false;        │ │ ← Syntax Diffs
│ │ + if (!token || isExpired(token))  │ │
│ └────────────────────────────────────┘ │
│                                        │
├────────────────────────────────────────┤
│ [ + ] Ask a question or run task... [↑]│ ← Mobile Message Input
└────────────────────────────────────────┘
```

## Resuming and Branching

When chatting from mobile, you can browse prior threads through the mobile sessions bottom sheet. Select any historical conversation to review previous conclusions or branch into a new discussion without returning to your computer.

## Frequently Asked Questions

### Can I chat with project bots from my mobile browser?
Yes. Mobile Chat gives you full access to your workspace bots, model configurations, and project context from any modern mobile browser.

### Do mobile chat sessions consume extra device storage?
No. Chat sessions stream lightweight text responses and store messages in your local browser cache and project database.

### Can I switch models while chatting on mobile?
Yes. Tap the model pill in the mobile header to open the bottom sheet and select any configured LLM provider or reasoning model.

## Content / CMS HTML Export

```html
<p>SuperConsole provides a native chat interface that functions on any phone, tablet, or secondary computer without requiring local compilers or CLI agent installations.</p>

<h2>Mobile Chat Capabilities</h2>
<ul>
  <li><strong>Token Streaming:</strong> Real-time response streaming with low latency over websockets or HTTP streaming.</li>
  <li><strong>Rich Markdown and Diffs:</strong> Renders syntax-highlighted code blocks, tables, lists, and formatted code diffs directly in your mobile viewport.</li>
  <li><strong>Model Selection:</strong> Switch between configured LLM providers and reasoning effort tiers directly from the mobile top sheet.</li>
  <li><strong>Bot Addressing:</strong> Mention and converse with specialized SuperBots scoped to your active project.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I chat with project bots from my mobile browser?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Mobile Chat gives you full access to your workspace bots, model configurations, and project context from any modern mobile browser.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Do mobile chat sessions consume extra device storage?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. Chat sessions stream lightweight text responses and store messages in your local browser cache and project database.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I switch models while chatting on mobile?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Tap the model pill in the mobile header to open the bottom sheet and select any configured LLM provider or reasoning model.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/core-features/native-chat">Native Chat Guide</a>: Core chat composer features.</li>
  <li><a href="/docs/recipes/chat-with-project-any-device">Chat from Any Device Recipe</a>: Step-by-step tutorial.</li>
  <li><a href="/docs/across-devices/mobile-inbox-and-approvals">Mobile Inbox &amp; Approvals</a>: Reviewing bot alerts on your phone.</li>
</ul>
```
