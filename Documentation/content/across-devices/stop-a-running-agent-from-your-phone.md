---
title: "Stop a Running Agent from Your Phone"
subtitle: "Emergency halting and process cancellation"
seo_title: "Stop a Running Agent from Your Phone | SuperConsole"
slug: stop-a-running-agent-from-your-phone
description: "Learn how to immediately halt running CLI agents and background routines from your phone using mobile stop buttons, accessory keys, and process kill signals."
collection: across-devices
type: how-to
order: 6
updated: 2026-10-22
status: verified
faq:
  - q: "What signal does SuperConsole send when I tap the stop button on mobile?"
    a: "SuperConsole issues a SIGINT interrupt signal to the process, followed by SIGTERM if the process does not shut down within a few seconds."
  - q: "Will stopping an agent destroy changes made to files on disk?"
    a: "No. File edits already written to disk remain intact in your repository worktree, where you can inspect them via the mobile diff viewer."
  - q: "Can I stop an agent if I lose network connection during a run?"
    a: "If network connection drops, the agent continues on your desktop until completion, or until it reaches an approval gate or budget threshold."
---

If an agent enters an unintended loop, generates redundant edits, or begins an expensive recursive search, you can halt execution immediately from your mobile phone.

## Halting Methods on Mobile

SuperConsole provides three ways to stop a running process from a mobile device:

```text
┌────────────────────────────────────────────────────────┐
│ 1. Mobile Terminal ^C Key ──→ Sends immediate SIGINT   │
│ 2. Floating Stop Pill     ──→ Calls process kill API   │
│ 3. Tasks Bottom Sheet     ──→ Cancels background job   │
└────────────────────────────────────────────────────────┘
```

## 1. The Mobile Terminal Interrupt Key (`^C`)

If you are viewing an active terminal session in `MobileTerminalView`:

1. Focus the mobile terminal screen.
2. Tap the red **`^C`** key on the virtual accessory bar.
3. SuperConsole relays a raw `\u0003` byte across the gateway to the desktop PTY.
4. The running CLI tool (such as Claude Code or a shell script) catches the interrupt and halts execution cleanly.

## 2. Floating Stop Pill in Mobile Chat

While streaming a conversational chat or reviewing a running agent prompt:

1. Look at the top navigation pill or message input area.
2. An animated red **Stop** button appears whenever the agent is generating tokens.
3. Tap **Stop**.
4. SuperConsole cancels the remote model stream and instructs the desktop backend to terminate any active sub-agent tool calls.

## 3. Canceling Background Tasks

For automated tasks running in the background:

1. Tap the bottom navigation bar and select **Tasks**.
2. Locate the active task under the **Running** column.
3. Tap the task to open `MobileTaskDetailView`.
4. Tap **Cancel Task**.
5. The desktop runner aborts the child process and marks the task as canceled in the database.

## Post-Cancellation Safety

When you cancel an agent remotely:

- **Uncommitted Diffs Preserved**: File edits made prior to cancellation remain in your project worktree.
- **Audit Records Saved**: Token usage and duration up to the moment of cancellation are recorded in the usage tables.
- **Safe State Inspection**: Open `MobileDiffSheet` on your phone to review what files were modified before deciding whether to keep or discard the changes.

## Frequently Asked Questions

### What signal does SuperConsole send when I tap the stop button on mobile?
SuperConsole issues a SIGINT interrupt signal to the process, followed by SIGTERM if the process does not shut down within a few seconds.

### Will stopping an agent destroy changes made to files on disk?
No. File edits already written to disk remain intact in your repository worktree, where you can inspect them via the mobile diff viewer.

### Can I stop an agent if I lose network connection during a run?
If network connection drops, the agent continues on your desktop until completion, or until it reaches an approval gate or budget threshold.

## Content / CMS HTML Export

```html
<p>SuperConsole provides immediate process cancellation controls from mobile devices, enabling developers to halt runaway agent loops or unwanted tool calls remotely.</p>

<h2>Stopping Agents from Mobile</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Tap Mobile Stop Button</div>
    <div data-type="step-content" class="tech-step__content">
      <p>In the mobile top bar or chat composer, tap the red <strong>[Stop]</strong> button. SuperConsole issues a <code>SIGINT</code> interrupt signal.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Use Terminal Interrupt (^C)</div>
    <div data-type="step-content" class="tech-step__content">
      <p>If monitoring via Mobile Terminal, tap the <strong>^C</strong> button on the virtual accessory bar to dispatch byte <code></code>.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Reject Approval Gates</div>
    <div data-type="step-content" class="tech-step__content">
      <p>If the agent is paused at an approval gate, tap <strong>Reject</strong> in the Mobile Inbox to abort the operation before execution.</p>
    </div>
  </div>
</div>

<h2>Graceful Shutdown and State Safety</h2>
<p>Stopping an agent halts model generation and child processes cleanly. Changes already committed or saved to files on disk remain safe in your repository worktree, while partial chat turns are preserved in the session log.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">What signal does SuperConsole send when I tap the stop button on mobile?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>SuperConsole issues a SIGINT interrupt signal to the process, followed by SIGTERM if the process does not shut down within a few seconds.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Will stopping an agent destroy changes made to files on disk?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. File edits already written to disk remain intact in your repository worktree, where you can inspect them via the mobile diff viewer.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I stop an agent if I lose network connection during a run?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>If network connection drops, the agent continues on your desktop until completion, or until it reaches an approval gate or budget threshold.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/superbots/approval-gates">Approval Gates</a>: Gating sensitive tool calls.</li>
  <li><a href="/docs/across-devices/touch-terminal-and-accessory-keys">Touch Terminal &amp; Accessory Keys</a>: Virtual keyboard controls.</li>
  <li><a href="/docs/recipes/resume-previous-cli-session">Resume Previous CLI Session</a>: Restoring agent state.</li>
</ul>
```
