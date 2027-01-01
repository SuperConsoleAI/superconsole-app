---
title: "Mobile Shell: Remote Handoff to Your Desktop"
subtitle: "Control desktop terminal agents from your phone"
seo_title: "Mobile Shell Remote Handoff to Desktop | SuperConsole"
slug: mobile-shell
description: "Dispatch tasks from your mobile device directly to your desktop workstation with SuperConsole Mobile Shell, live terminal output, and remote agent handoff."
collection: across-devices
type: how-to
order: 3
updated: 2026-10-22
status: verified
faq:
  - q: "What is the Mobile Shell in SuperConsole?"
    a: "The Mobile Shell is a mobile-responsive interface that connects to your desktop instance to trigger tasks, monitor terminals, and inspect code."
  - q: "Does the mobile device need to stay connected while the agent runs?"
    a: "No. The agent process executes on your desktop workstation. You can close your mobile browser and review the finished results later."
  - q: "Can I view live terminal output from my phone?"
    a: "Yes. The Mobile Terminal view streams live ANSI text and command output from your desktop's active PTY sessions."
---

The SuperConsole Mobile Shell enables you to trigger agent tasks, inspect running terminals, and review git diffs on your desktop workstation directly from your smartphone or tablet.

## The Remote Handoff Workflow

When you need an agent to perform work while you are away from your desk:

```text
1. Open Mobile Shell on Phone
   Enter task: "Refactor database migrations for Postgres 17"
            │
            ▼  Dispatches over Gateway / Turso Mirror
2. Desktop Receives Handoff Task
   Spawns Claude Code / Codex in native workspace PTY
            │
            ▼  Executes tests & edits repository
3. Mobile Shell Monitors Progress
   Streams live terminal logs & status chips
            │
            ▼  Task completes or pauses at gate
4. Review Result on Phone
   Inspect diff sheet & approve git commit
```

## Launching a Remote Handoff

To dispatch a task to your desktop runner:

1. Open SuperConsole on your mobile device.
2. Verify that your active workspace matches the repository you want to modify.
3. In the message input, describe the coding task or select an existing template.
4. Select the target CLI runner (such as **Claude Code**, **Factory Droid**, or **Codex**).
5. Tap **Send**.

SuperConsole relays the instruction to your desktop workstation, which initializes the terminal process inside the appropriate repository worktree.

## Monitoring Execution on Mobile

Once dispatched, you can monitor progress in two views:

- **Mobile Chat**: Displays high-level status updates, completed subtasks, and generated artifacts as conversational turns.
- **Mobile Terminal**: Switch to the terminal tab to view the live stdout/stderr stream from the desktop pseudo-terminal, complete with colored ANSI formatting.

## Resuming Work Upon Returning to Your Desk

Because the task runs inside your desktop instance, returning to your workstation is frictionless:

1. Wake your desktop computer and open SuperConsole.
2. The active terminal tab is already open with the full session history, uncommitted files, and test results ready for review.
3. Continue interacting via your hardware keyboard or commit the changes with the git panel.

## Frequently Asked Questions

### What is the Mobile Shell in SuperConsole?
The Mobile Shell is a mobile-responsive interface that connects to your desktop instance to trigger tasks, monitor terminals, and inspect code.

### Does the mobile device need to stay connected while the agent runs?
No. The agent process executes on your desktop workstation. You can close your mobile browser and review the finished results later.

### Can I view live terminal output from my phone?
Yes. The Mobile Terminal view streams live ANSI text and command output from your desktop's active PTY sessions.

## Content / CMS HTML Export

```html
<p>The SuperConsole Mobile Shell enables you to trigger agent tasks, inspect running terminals, and review git diffs on your desktop workstation directly from your smartphone or tablet.</p>

<h2>The Remote Handoff Workflow</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Mobile Shell</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Open SuperConsole on your phone and select your active project workspace.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Dispatch Coding Task</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Enter the instructions (such as "Refactor database migrations for Postgres 17"), select the target CLI runner (Claude Code, Factory Droid, or Codex), and tap <strong>Send</strong>.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Desktop Executes in PTY</div>
    <div data-type="step-content" class="tech-step__content">
      <p>SuperConsole relays instructions to your desktop runner, which executes commands inside the repository worktree.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 4: Review and Approve</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Monitor live output in Mobile Terminal, inspect code diffs in MobileDiffSheet, and authorize git commits remotely.</p>
    </div>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">What is the Mobile Shell in SuperConsole?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The Mobile Shell is a mobile-responsive interface that connects to your desktop instance to trigger tasks, monitor terminals, and inspect code.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does the mobile device need to stay connected while the agent runs?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. The agent process executes on your desktop workstation. You can close your mobile browser and review the finished results later.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I view live terminal output from my phone?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. The Mobile Terminal view streams live ANSI text and command output from your desktop's active PTY sessions.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/recipes/hand-off-desktop-session-to-phone">Hand Off Session to Phone</a>: Step-by-step tutorial.</li>
  <li><a href="/docs/across-devices/touch-terminal-and-accessory-keys">Touch Terminal &amp; Accessory Keys</a>: Mobile keyboard controls.</li>
  <li><a href="/docs/across-devices/tasks-diffs-environments-on-mobile">Tasks, Diffs &amp; Environments</a>: Mobile inspection tools.</li>
</ul>
```
