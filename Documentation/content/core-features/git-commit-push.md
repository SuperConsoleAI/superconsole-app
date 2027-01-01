---
title: "Git: Commit & Push"
subtitle: "One-click Git flow with AI commit assistance"
seo_title: "Git Commit and Push in Workspace Header | SuperConsole"
slug: git-commit-push
description: "Commit and push Git changes directly from the SuperConsole workspace header with split-button instant commits and LLM-assisted commit message generation."
collection: core-features
type: how-to
order: 7
updated: 2026-10-22
status: verified
faq:
  - q: "Can SuperConsole generate commit messages automatically?"
    a: "Yes. Clicking the sparkle icon in the commit popover uses your active LLM to inspect your git diff and draft a concise, descriptive commit message."
  - q: "What happens if a stale index.lock file blocks Git operations?"
    a: "SuperConsole detects stale lock files left behind by interrupted processes and provides an auto-clear button to safely remove them."
  - q: "Can I push to remote branches from the interface?"
    a: "Yes. The commit control features a split button allowing you to commit locally or commit and push directly to your upstream branch."
---

You will review repository diffs, generate commit messages with AI assistance, and push code changes directly from the SuperConsole workspace header.

## Requirements

- SuperConsole running on macOS with an open Git repository workspace.
- Uncommitted file changes in your workspace directory.

## Steps

1. In your workspace header, look at the Git status pill next to the branch name. It displays uncommitted file counts and line diffs (`+lines`, `-lines`).
2. Click the **Commit** button to open the Git popover.
3. Review the list of modified, added and deleted files. You can click any file row to inspect the diff.
4. To draft a commit message automatically, click the **AI Generate** icon (sparkle button). SuperConsole analyzes your staged diff and writes a conventional commit title and description into the text area.
5. Edit the message if needed.
6. Choose your commit action from the split button:
   - Click **Commit** to record the changes locally.
   - Click the dropdown arrow and choose **Commit & Push** to commit and immediately push to your configured remote tracking branch.

## Check It Worked

Upon successful execution, the Git status pill in the header updates to show a clean working tree. If you chose **Commit & Push**, the status displays `synced with origin` and the terminal status footer confirms zero uncommitted diff lines.

## Lock File Resolution

If a terminal agent or external git command terminates unexpectedly, a stale `.git/index.lock` file can prevent further commits. When SuperConsole detects this condition, an alert card appears in the Git popover with a button labeled **Clear stale lock**. Clicking it safely purges the lock file so you can commit immediately.

## Next

- [Worktrees](/core-features/worktrees): Work on isolated tasks using Git worktrees.
- [Status Footer & Model Chips](/core-features/status-footer-model-chips): Live branch and diff status.
- [Editor & Files](/core-features/editor-files): Review and edit files before committing.

## Content / CMS HTML Export

```html
<p>SuperConsole integrates visual Git controls directly into your workspace action bar, streamlining diff inspection, staging, committing, and pushing.</p>

<h2>Integrated Git Features</h2>
<ul>
  <li><strong>Real-time Status Counters:</strong> Live <code>+lines</code> and <code>-lines</code> badges in the status footer reflect local modifications instantly.</li>
  <li><strong>Visual Diff Viewer:</strong> Side-by-side and unified diff inspection to review changes before staging.</li>
  <li><strong>One-Click Commit &amp; Push:</strong> Enter commit messages and sync with remote branches without leaving the application.</li>
  <li><strong>Branch &amp; Worktree Switching:</strong> Fast branch checkout and isolated worktree creation directly from the workspace header.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Does SuperConsole replace the git CLI?" data-open="false">
    <p>No. SuperConsole works directly against your local Git repository and SSH/HTTPS credentials, complementing command-line workflows.</p>
  </div>
  <div data-type="accordion-item" data-title="Can agents generate commit messages?" data-open="false">
    <p>Yes. The commit dialog includes an AI assist button that generates conventional commit messages based on active staged diffs.</p>
  </div>
  <div data-type="accordion-item" data-title="How does SuperConsole authenticate Git operations?" data-open="false">
    <p>SuperConsole uses your system Git binary and standard SSH keys or credential helpers configured on your workstation.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/core-features/worktrees">Worktrees</a>: Isolated parallel branches.</li>
  <li><a href="/docs/core-features/status-footer-model-chips">Status Footer &amp; Model Chips</a>: Live diff telemetry.</li>
  <li><a href="/docs/core-features/editor-files">Editor &amp; Files</a>: Editing code locally.</li>
</ul>
```
