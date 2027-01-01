---
title: "Build Your First SuperBot"
subtitle: "Create a file-backed autonomous agent with memory"
seo_title: "Build Your First SuperBot in Workspace | SuperConsole"
slug: build-your-first-superbot
description: "Create your first autonomous SuperBot in SuperConsole. Define agent identity, behavioral guidelines, and long-term memory using plain Markdown files."
collection: recipes
type: how-to
order: 6
updated: 2026-10-22
status: verified
faq:
  - q: "What files define a SuperBot?"
    a: "A bot is defined by three Markdown files in .superconsole/agents/<bot_name>/: agent.md for configuration, SOUL.md for behavior, and MEMORY.md for long-term notes."
  - q: "Can I edit bot definitions outside of SuperConsole?"
    a: "Yes. Because bots are stored as standard Markdown files on disk, you can edit them in any text editor or track them in Git."
  - q: "How do fresh chat sessions recall past work?"
    a: "New bot chat sessions automatically seed context from the previous session's compaction summary log in .superconsole/sessions/."
---

You will create a custom autonomous SuperBot with its own persona, behavioral guidelines and long-term episodic memory inside your workspace.

## Requirements

- SuperConsole running on macOS.
- An open project workspace directory.
- An active LLM provider API key configured in Settings.

## Steps

1. In the sidebar rail, select your workspace, then click the **Agents** tab in the top navigation bar.
2. Click **Create Bot** (or open the `+` menu and choose **New SuperBot**).
3. In the creation dialog:
   - **Name**: Enter a lowercase hyphenated slug (for example, `security-reviewer`).
   - **Display Name**: Enter a human-readable title (for example, `Security Reviewer`).
   - **Model**: Select your preferred model (such as `Claude 3.7 Sonnet`).
   - **Run Mode**: Choose **Chat**, **CLI** or **Auto**.
4. Click **Create**. SuperConsole scaffolds the directory `.superconsole/agents/security-reviewer/` with three files:
   - `agent.md`: Stores the YAML frontmatter defining name, model, permissions and weekly budget.
   - `SOUL.md`: Contains personality rules, instructions and communication style.
   - `MEMORY.md`: Stores episodic memory notes that persist across sessions.
5. Open `SOUL.md` in the built-in editor and add custom guidelines (for example: `Focus exclusively on static analysis and OWASP Top 10 vulnerabilities`).
6. Save the file.

## Check It Worked

In the **Agents** view, your new bot appears with an active status badge. Click **Chat with Bot** to open a session. Ask it about its role, and observe that its responses follow the guidelines written in `SOUL.md`. When the session ends, compaction summaries save to `.superconsole/sessions/` to seed future runs.

## Next

- [Put a Weekly Budget on a Bot](/recipes/put-weekly-budget-on-bot): Prevent cost overruns on autonomous runs.
- [Approve a Bot Action from Your Phone](/recipes/approve-bot-action-from-phone): Gate sensitive tool invocations.
- [What are SuperBots?](/superbots/what-are-superbots): Full architecture reference for autonomous agents.

## Content / CMS HTML Export

```html
<p>SuperBots are file-backed autonomous agents with distinct personas, behavioral guidelines, and persistent long-term memory configured directly inside your project workspace.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole running on macOS.</li>
  <li>An open project workspace directory.</li>
  <li>An active LLM provider API key configured in Settings.</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Navigate to Agents View</h3>
    <p>In the sidebar rail, select your workspace, then click the <strong>Agents</strong> tab in the top navigation bar.</p>
  </div>
  <div data-step="2">
    <h3>Initiate Bot Creation</h3>
    <p>Click <strong>Create Bot</strong> (or open the <code>+</code> menu and choose <strong>New SuperBot</strong>).</p>
  </div>
  <div data-step="3">
    <h3>Configure Bot Parameters</h3>
    <p>In the creation dialog, enter the lowercase slug name (e.g., <code>security-reviewer</code>), display title, model selection, and execution mode (Chat, CLI, or Auto).</p>
  </div>
  <div data-step="4">
    <h3>Review Scaffolding</h3>
    <p>Click <strong>Create</strong>. SuperConsole automatically scaffolds <code>.superconsole/agents/&lt;name&gt;/</code> containing three core files: <code>agent.md</code>, <code>SOUL.md</code>, and <code>MEMORY.md</code>.</p>
  </div>
  <div data-step="5">
    <h3>Define Behavior in SOUL.md</h3>
    <p>Open <code>SOUL.md</code> in the built-in editor and add custom guidelines, boundaries, and personality instructions. Save the file.</p>
  </div>
</div>

<h2>Verification</h2>
<p>In the <strong>Agents</strong> view, your new bot appears with an active status badge. Click <strong>Chat with Bot</strong> to open a session. Ask it about its role, and observe that its responses follow the guidelines written in <code>SOUL.md</code>. When the session ends, compaction summaries save to <code>.superconsole/sessions/</code> to seed future runs.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What files define a SuperBot?" data-open="false">
    <p>A bot is defined by three Markdown files in <code>.superconsole/agents/&lt;bot_name&gt;/</code>: <code>agent.md</code> for configuration, <code>SOUL.md</code> for behavior, and <code>MEMORY.md</code> for long-term notes.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I edit bot definitions outside SuperConsole?" data-open="false">
    <p>Yes. Because bots are stored as standard Markdown files on disk, you can edit them in any text editor or track them in Git.</p>
  </div>
  <div data-type="accordion-item" data-title="How do fresh chat sessions recall past work?" data-open="false">
    <p>New bot chat sessions automatically seed context from the previous session's compaction summary log in <code>.superconsole/sessions/</code>.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/recipes/put-weekly-budget-on-bot">Put a Weekly Budget on a Bot</a>: Prevent cost overruns on autonomous runs.</li>
  <li><a href="/docs/recipes/approve-bot-action-from-phone">Approve a Bot Action from Your Phone</a>: Gate sensitive tool invocations.</li>
  <li><a href="/docs/superbots/what-are-superbots">What are SuperBots?</a>: Full architecture reference for autonomous agents.</li>
</ul>
```
