---
title: "Cross-Device Tab Sync"
subtitle: "Synchronizing open tabs and workspace state"
seo_title: "Cross-Device Tab Sync in SuperConsole | SuperConsole"
slug: cross-device-tab-sync
description: "Learn how SuperConsole synchronizes open workspace tabs, active file views, and task state across devices while preserving local PTY terminal privacy."
collection: across-devices
type: concept
order: 9
updated: 2026-10-22
status: verified
faq:
  - q: "Do my open editor tabs sync between my desktop and laptop?"
    a: "Yes. Workspace tab layout and active file pointers synchronize across paired devices through your Turso userdb database mirror."
  - q: "Does switching tabs on my phone change the active tab on my desktop?"
    a: "No. Each device maintains its own active viewport while synchronizing the underlying list of open project resources."
  - q: "Why are terminal tabs not mirrored identically across devices?"
    a: "Terminal tabs are tied to native operating system PTY processes and local hardware compilers running exclusively on your desktop machine."
---

SuperConsole synchronizes project tabs, active file pointers, and task workspaces across your devices, allowing you to move between desktop workstations, laptops, and mobile screens without losing context.

## What Synchronizes Across Devices

When paired with your Turso database mirror (`userdb`), SuperConsole keeps project navigation consistent:

- **Open File Tabs**: The set of files open in your workspace editor synchronizes across workstations so you can resume editing immediately.
- **Project Workspaces**: Recently opened projects, custom worktrees, and repository bookmarks appear on all your devices.
- **Task Boards & Kanban State**: Tasks moved between columns reflect across all connected instances in real time.
- **Notification Inbox**: Read status, archived cards, and pending approval items remain consistent everywhere.

## What Stays Device-Local

To prevent jarring interface shifts and maintain local operating system control, certain elements remain device-specific:

- **Active Viewport Focus**: Selecting a file on your tablet does not automatically scroll or steal window focus on your desktop monitor.
- **PTY Processes**: Terminal instances running bash, python, or agent CLIs execute only on the host machine.
- **Hardware Dimensions**: Window sizes, split-pane ratios, and WebGL terminal font scalings adjust independently to match each physical screen.
- **Local Chat Threads**: Raw conversational turns stay on the originating device according to Mode L privacy guidelines.

## Resuming Workspaces on Secondary Machines

When switching from your primary workstation to a laptop or tablet:

1. Launch SuperConsole or open the web client on your secondary device.
2. Sign in to your account or connect your personal Turso mirror.
3. Your active project workspaces, open code files, and bot manifests load automatically.
4. Continue reviewing documentation, inspecting pull request diffs, or delegating tasks to your desktop runners.

## Frequently Asked Questions

### Do my open editor tabs sync between my desktop and laptop?
Yes. Workspace tab layout and active file pointers synchronize across paired devices through your Turso userdb database mirror.

### Does switching tabs on my phone change the active tab on my desktop?
No. Each device maintains its own active viewport while synchronizing the underlying list of open project resources.

### Why are terminal tabs not mirrored identically across devices?
Terminal tabs are tied to native operating system PTY processes and local hardware compilers running exclusively on your desktop machine.

## Content / CMS HTML Export

```html
<p>SuperConsole synchronizes project tabs, active file pointers, and task workspaces across your devices, allowing you to move between desktop workstations, laptops, and mobile screens without losing context.</p>

<h2>What Synchronizes Across Devices</h2>
<ul>
  <li><strong>Open File Tabs:</strong> The list of open files in your workspace editor synchronizes across workstations so you can resume editing immediately.</li>
  <li><strong>Project Workspaces:</strong> Recently opened repositories, custom worktrees, and project bookmarks appear on all connected devices.</li>
  <li><strong>Task Boards:</strong> Kanban statuses and task assignments update across all instances in real time.</li>
  <li><strong>Notification Inbox:</strong> Unread status, archived deliverables, and pending approval cards maintain parity everywhere.</li>
</ul>

<h2>What Stays Device-Local</h2>
<p>To preserve local OS control and protect privacy, active viewport focus, running terminal PTY processes, screen dimensions, and raw conversational chat turns remain local to each device according to Mode L guidelines.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Do my open editor tabs sync between my desktop and laptop?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Workspace tab layout and active file pointers synchronize across paired devices through your Turso userdb database mirror.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does switching tabs on my phone change the active tab on my desktop?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. Each device maintains its own active viewport while synchronizing the underlying list of open project resources.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Why are terminal tabs not mirrored identically across devices?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Terminal tabs are tied to native operating system PTY processes and local hardware compilers running exclusively on your desktop machine.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/across-devices/what-stays-on-each-device">What Stays on Each Device</a>: Local versus synced data matrix.</li>
  <li><a href="/docs/recipes/pick-up-work-second-device">Work on a Second Device</a>: Multi-device workflows.</li>
  <li><a href="/docs/cloud-and-sync/how-multi-device-sync-works">How Multi-Device Sync Works</a>: Sync engine architecture.</li>
</ul>
```
