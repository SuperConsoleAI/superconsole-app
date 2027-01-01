---
title: "Worktrees"
subtitle: "Isolate development tasks on dedicated branches"
seo_title: "Git Worktrees Feature in Workspace | SuperConsole"
slug: worktrees
description: "Create, switch, and remove Git worktrees in SuperConsole to work on parallel branches with isolated file checkouts and separate terminal tab processes."
collection: core-features
type: concept
order: 15
updated: 2026-10-22
status: verified
faq:
  - q: "What is a Git worktree in SuperConsole?"
    a: "A worktree is a separate working directory linked to the same Git repository, allowing you to check out different branches simultaneously."
  - q: "Do worktrees share the same project configuration?"
    a: "Yes. Worktrees created under a workspace link to the same project ID, sharing episodic memory, skills, rules and environment variables."
  - q: "Can I remove a worktree without losing commits?"
    a: "Yes. Removing a worktree deletes the checkout directory while keeping your branch commits safely recorded in the shared Git history."
---

SuperConsole integrates native Git worktree management, allowing you to run agent tasks on isolated branches simultaneously without stash conflicts or file switching.

## Why Use Worktrees?

In standard Git workflows, switching branches replaces files in your working directory, interrupting running dev servers, terminal agents and uncommitted work.

With Git worktrees:

- You can check out a feature branch into an isolated working folder alongside your main branch.
- Terminal tabs, dev servers and test suites run independently in each checkout without file collisions.
- Worktrees share the same `.git` repository history and the same project-level configuration.

## Creating a Worktree

You can create worktrees when adding a workspace or directly from an existing workspace:

1. In the left sidebar rail, locate your workspace item.
2. Click the expand arrow next to the workspace to reveal active checkouts.
3. Click the **+** button next to Worktrees.
4. Enter your new branch name (for example, `feature/isolated-task`).
5. Click **Create Worktree**.

SuperConsole invokes `git worktree add`, provisions the directory, and opens a dedicated tab strip scoped to that branch.

## Switching Between Worktrees

- Click any worktree row under the workspace in the sidebar rail to switch viewports.
- The active branch indicator in the header updates immediately.
- Terminal tabs open within that worktree execute commands inside that specific checkout directory.

## Removing a Worktree

1. In the sidebar rail, hover over the worktree item you want to delete.
2. Click the trash icon or open the context menu and choose **Remove Worktree**.
3. SuperConsole closes active tabs running in that checkout, deletes the worktree folder, and cleans up the worktree reference in Git. Your committed work remains intact on the branch.

## Next

- [Your First Workspace](/get-started/your-first-workspace): Adding workspaces with worktree checkout modes.
- [Git: Commit & Push](/core-features/git-commit-push): Commit changes in active worktrees.
- [Workspaces](/core-features/workspaces): Managing workspace layouts.

## Content / CMS HTML Export

```html
<p>SuperConsole integrates native Git worktree management, allowing you to run agent tasks on isolated branches simultaneously without stash conflicts or file switching.</p>

<h2>Why Use Worktrees?</h2>
<p>In standard Git workflows, switching branches replaces files in your working directory, disrupting running dev servers, terminal agents, and uncommitted edits. Git worktrees eliminate this friction:</p>
<ul>
  <li>Check out feature branches into separate working directories linked to the same repository.</li>
  <li>Terminal tabs, background processes, and test runners execute independently without collisions.</li>
  <li>Worktrees share project-level configuration, episodic memory, and encrypted credentials.</li>
</ul>

<h2>Creating and Managing Worktrees</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Worktree Menu</h3>
    <p>In the sidebar rail, expand your workspace item and click the <strong>+</strong> button next to Worktrees.</p>
  </div>
  <div data-step="2">
    <h3>Name Branch</h3>
    <p>Enter the new branch name (e.g., <code>feature/isolated-audit</code>) and click <strong>Create Worktree</strong>.</p>
  </div>
  <div data-step="3">
    <h3>Isolated Execution</h3>
    <p>SuperConsole executes <code>git worktree add</code>, initializes the checkout, and opens a dedicated tab strip scoped to that branch.</p>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What is a Git worktree in SuperConsole?" data-open="false">
    <p>A worktree is a separate working directory linked to the same Git repository, allowing you to check out different branches simultaneously.</p>
  </div>
  <div data-type="accordion-item" data-title="Do worktrees share the same project configuration?" data-open="false">
    <p>Yes. Worktrees created under a workspace link to the same project ID, sharing episodic memory, skills, rules, and environment variables.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I remove a worktree without losing commits?" data-open="false">
    <p>Yes. Removing a worktree deletes the checkout directory while keeping your branch commits safely recorded in the shared Git history.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/get-started/your-first-workspace">Your First Workspace</a>: Workspace setup.</li>
  <li><a href="/docs/core-features/git-commit-push">Git: Commit &amp; Push</a>: Committing changes in worktrees.</li>
  <li><a href="/docs/core-features/workspaces">Workspaces</a>: Managing workspace layouts.</li>
</ul>
```
