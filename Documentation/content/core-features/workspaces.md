---
title: "Workspaces"
subtitle: "Organize folders, processes and tabs"
seo_title: "SuperConsole Workspaces Feature Guide | SuperConsole"
slug: workspaces
description: "Manage project directories, isolated terminal tabs, chat drafts, and background processes within dedicated SuperConsole desktop workspace environments."
collection: core-features
type: concept
order: 1
updated: 2026-10-22
status: verified
faq:
  - q: "What happens when I switch between workspaces?"
    a: "SuperConsole preserves your open terminal tabs, running PTY processes, editor buffers and chat drafts in the background without terminating active tasks."
  - q: "Can I open multiple workspaces simultaneously?"
    a: "Yes. You can keep multiple workspaces active and switch between them instantly from the left sidebar navigation rail."
  - q: "How are workspaces tied to configuration?"
    a: "Each workspace links to a project ID that scopes its skills, memory vectors, rules, LLM provider keys and environment variables."
---

A workspace is an open project directory or Git worktree in SuperConsole. It holds your active terminal sessions, native chat threads, file editor tabs and background jobs.

## The Workspace Layout

Each workspace provides a focused development interface:

- **Sidebar Rail**: Shows icons for all open workspaces, allowing one-click switching.
- **Tab Strip**: Houses concurrent terminal sessions (Claude, Codex, Antigravity, Shell), native chat tabs and file editor buffers.
- **Action Header**: Provides buttons for Git commits, branch switching, worktrees, tasks, the inbox and workspace settings.
- **Status Footer**: Displays live Git diff statistics, branch names, file tree toggles, model chips and token spend metrics.

## Workspace State Persistence

When you switch workspaces or navigate between panels, SuperConsole keeps terminal sessions running:

- Pseudo-terminals (PTYs) remain active in memory without resetting when hidden.
- Unsaved edits in the built-in file editor remain in buffer memory with dirty state indicators.
- Chat drafts and streaming responses continue generating in the background.

## Workspace Management

You can customize each workspace from the sidebar context menu:

- **Rename**: Change the display name without altering the physical folder path.
- **Relink**: Update the local folder path if a repository was moved or cloned to a new location.
- **Flags**: Toggle workspace flags such as auto-compaction and notifications.
- **Close or Remove**: Close tabs to stop running processes, or remove the workspace record from your local database.

## Next

- [Your First Workspace](/get-started/your-first-workspace): Step-by-step setup guide.
- [Multiple Windows & Organizations](/core-features/multiple-windows-organizations): Grouping workspaces by team.
- [Worktrees](/core-features/worktrees): Running parallel branches with Git worktrees.

## Content / CMS HTML Export

```html
<p>A workspace is an open project directory or Git worktree in SuperConsole that houses your active terminal sessions, native chat threads, file editor tabs, and background jobs.</p>

<h2>The Workspace Layout</h2>
<p>Each workspace provides a focused development interface optimized for multi-agent workflows:</p>
<ul>
  <li><strong>Sidebar Rail:</strong> Displays icons for all open workspaces, allowing instant one-click switching between active codebases.</li>
  <li><strong>Tab Strip:</strong> Houses concurrent terminal sessions (Claude Code, Codex, Antigravity, Shell), native chat tabs, and file editor buffers.</li>
  <li><strong>Action Header:</strong> Provides quick-access controls for Git commits, branch switching, worktrees, tasks, the inbox, and workspace settings.</li>
  <li><strong>Status Footer:</strong> Displays live Git diff statistics, active branch names, file tree toggles, model chips, and token spend telemetry.</li>
</ul>

<h2>Workspace State Persistence</h2>
<p>When you switch between workspaces or navigate to other views, SuperConsole preserves your runtime state:</p>
<ul>
  <li>Pseudo-terminals (PTYs) remain running in background memory without terminating active child processes.</li>
  <li>Unsaved file edits in the built-in editor remain in buffer memory with dirty state indicators.</li>
  <li>Chat drafts and streaming LLM responses continue generating without interruption.</li>
</ul>

<h2>Workspace Management</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Workspace Menu</h3>
    <p>Right-click any workspace icon in the left sidebar rail to reveal the context menu.</p>
  </div>
  <div data-step="2">
    <h3>Configure Workspace Settings</h3>
    <p>Select <strong>Rename</strong> to change display titles, or <strong>Relink</strong> to update repository folder paths if moved.</p>
  </div>
  <div data-step="3">
    <h3>Manage Runtime Flags</h3>
    <p>Toggle workspace flags including automated chat compaction, desktop notifications, and sync behavior.</p>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What happens when I switch between workspaces?" data-open="false">
    <p>SuperConsole preserves your open terminal tabs, running PTY processes, editor buffers, and chat drafts in the background without terminating active tasks.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I open multiple workspaces simultaneously?" data-open="false">
    <p>Yes. You can keep multiple workspaces active and switch between them instantly from the left sidebar navigation rail.</p>
  </div>
  <div data-type="accordion-item" data-title="How are workspaces tied to configuration?" data-open="false">
    <p>Each workspace links to a project ID that scopes its skills, memory vectors, rules, LLM provider keys, and environment variables.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/get-started/your-first-workspace">Your First Workspace</a>: Step-by-step setup guide.</li>
  <li><a href="/docs/core-features/multiple-windows-organizations">Multiple Windows &amp; Organizations</a>: Grouping workspaces by team.</li>
  <li><a href="/docs/core-features/worktrees">Worktrees</a>: Running parallel branches with Git worktrees.</li>
</ul>
```
