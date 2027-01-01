---
title: "Run Modes: CLI, Chat, and Auto"
subtitle: "Interactive sessions, native chat and headless execution"
seo_title: "SuperBot Run Modes CLI Chat and Auto | SuperConsole"
slug: run-modes
description: "Explore the three execution modes for SuperBots in SuperConsole: interactive terminal CLI, rich native Chat, and fully autonomous headless Auto routines."
collection: superbots
type: concept
order: 3
updated: 2026-10-22
status: verified
faq:
  - q: "Can a single SuperBot run in more than one mode?"
    a: "Yes. The same bot definition can power interactive native chats, execute within terminal tabs, or run scheduled background jobs."
  - q: "How do approvals function during headless Auto runs?"
    a: "When a background run encounters a sensitive action, it pauses execution and posts an approval card to your desktop and mobile inboxes."
  - q: "Where can I configure a bot's default run mode?"
    a: "You can specify the default run mode in the agent.md YAML frontmatter under the run_mode field."
---

SuperConsole supports three distinct operational modes for SuperBots, allowing you to choose between interactive terminal control, rich conversational chat, and unattended background automation.

## 1. CLI Mode (Interactive Terminal)

CLI mode launches your bot inside a real hardware-accelerated pseudo-terminal:

- **Direct Tool Access**: The bot executes compiler commands, test runners, git operations, and package managers directly inside your local environment.
- **PTY Presets**: You can bind the bot to run through supported coding CLIs (such as Claude Code, Codex, or Antigravity) or through a standard shell wrapper.
- **Live Output Streaming**: View full ANSI terminal output, interactive menus, and progress spinners with WebGL rendering.

CLI mode is suitable when tasks require close terminal observation, curses interfaces, or interactive command review.

## 2. Chat Mode (Conversational Assistant)

Chat mode runs the bot through SuperConsole's native chat interface:

- **Markdown and Visual Media**: Renders syntax-highlighted code blocks, diff views, tables, and uploaded reference images.
- **Structured Tool Rendering**: Displays discrete visual blocks for tool invocations, database queries, and web requests.
- **Thread Management**: Organize long conversations into named sessions, bookmark key interactions, and branch threads when testing alternative designs.
- **Automatic Compaction**: Long conversational threads compact automatically to prevent exceeding model context windows.

Chat mode is ideal for exploratory design discussions, architectural planning, code reviews, and pair programming.

## 3. Auto Mode (Headless Automation)

Auto mode runs the bot in the background without requiring an open window or manual supervision:

- **Triggered Execution**: Runs initiate in response to cron schedules (such as nightly security audits), incoming HTTP webhooks, Telegram commands, or Gmail alerts.
- **Non-Blocking Approvals**: If the bot attempts a sensitive action (such as pushing code or writing to external APIs), it pauses and posts an approval item to your inbox.
- **Usage and Budget Safeguards**: Background runs track token consumption and stop if the bot reaches its designated weekly budget cap.
- **Summary Delivery**: Once finished, the bot logs execution details and posts a summary directly to your workspace inbox.

Auto mode allows your repository to perform continuous maintenance, vulnerability scanning, and backlog triage autonomously.

## Content / CMS HTML Export

```html
<p>SuperConsole supports three distinct operational modes for SuperBots, allowing you to choose between interactive terminal control, rich conversational chat, and unattended background automation.</p>

<h2>1. CLI Mode (Interactive Terminal)</h2>
<p>CLI mode launches your bot inside a real hardware-accelerated pseudo-terminal:</p>
<ul>
  <li><strong>Direct Tool Access:</strong> The bot executes compiler commands, test runners, git operations, and package managers directly inside your local environment.</li>
  <li><strong>PTY Presets:</strong> You can bind the bot to run through supported coding CLIs (such as Claude Code, Codex, or Antigravity) or through a standard shell wrapper.</li>
  <li><strong>Live Output Streaming:</strong> View full ANSI terminal output, interactive menus, and progress spinners with WebGL rendering.</li>
</ul>

<h2>2. Chat Mode (Conversational Assistant)</h2>
<p>Chat mode runs the bot through SuperConsole's native chat interface:</p>
<ul>
  <li><strong>Markdown and Visual Media:</strong> Renders syntax-highlighted code blocks, diff views, tables, and reference images.</li>
  <li><strong>Structured Tool Rendering:</strong> Displays discrete visual blocks for tool invocations, database queries, and web requests.</li>
  <li><strong>Thread Management:</strong> Organize long conversations into named sessions, bookmark key interactions, and branch threads.</li>
  <li><strong>Automatic Compaction:</strong> Long conversational threads compact automatically to prevent exceeding context windows.</li>
</ul>

<h2>3. Auto Mode (Headless Automation)</h2>
<p>Auto mode runs the bot in the background without requiring an open window or manual supervision:</p>
<ul>
  <li><strong>Triggered Execution:</strong> Runs initiate in response to cron schedules, incoming HTTP webhooks, Telegram commands, or Gmail alerts.</li>
  <li><strong>Non-Blocking Approvals:</strong> If the bot attempts a sensitive action, it pauses and posts an approval item to your inbox.</li>
  <li><strong>Usage Safeguards:</strong> Background runs track token consumption and stop if the bot reaches its designated weekly budget cap.</li>
  <li><strong>Summary Delivery:</strong> Once finished, the bot logs execution details and posts a summary directly to your workspace inbox.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Can a single SuperBot run in more than one mode?" data-open="false">
    <p>Yes. The same bot definition can power interactive native chats, execute within terminal tabs, or run scheduled background jobs.</p>
  </div>
  <div data-type="accordion-item" data-title="How do approvals function during headless Auto runs?" data-open="false">
    <p>When a background run encounters a sensitive action, it pauses execution and posts an approval card to your desktop and mobile inboxes.</p>
  </div>
  <div data-type="accordion-item" data-title="Where can I configure a bot's default run mode?" data-open="false">
    <p>You can specify the default run mode in the agent.md YAML frontmatter under the run_mode field.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/superbots/what-are-superbots">What are SuperBots?</a>: Concept and architecture overview.</li>
  <li><a href="/docs/superbots/approval-gates">Bot Approval Gates</a>: Tool approval mechanisms.</li>
  <li><a href="/docs/recipes/build-your-first-superbot">Build First SuperBot</a>: Create a bot in your workspace.</li>
</ul>
```
