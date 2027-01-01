---
title: "Editor & Files"
subtitle: "Fast local edits without leaving the app"
seo_title: "Built-in Code Editor and Files Explorer | SuperConsole"
slug: editor-files
description: "Edit project files with SuperConsole's built-in CodeMirror editor. Features syntax highlighting, dirty buffer tracking, and side-by-side Markdown previews."
collection: core-features
type: concept
order: 6
updated: 2026-10-22
status: verified
faq:
  - q: "What editor engine powers the built-in file editor?"
    a: "The built-in editor is powered by CodeMirror, supporting syntax highlighting across major programming languages and markdown formatting."
  - q: "Does the editor track unsaved changes?"
    a: "Yes. Tabs with unsaved edits display an orange dirty indicator dot, preventing accidental loss when switching between workspace panels."
  - q: "Can I preview Markdown files live?"
    a: "Yes. The editor includes a live side-by-side Markdown preview mode that renders GitHub-flavored Markdown in real time."
---

SuperConsole includes a built-in code editor and workspace file explorer, allowing you to review diffs, inspect configuration files and make quick code edits without opening a separate IDE.

## File Explorer

The workspace sidebar houses a collapsible file explorer tab:

- **Directory Tree**: Browse files and folders inside your workspace directory, respecting standard `.gitignore` rules.
- **Fast Search**: Filter files quickly by typing filenames into the explorer search bar.
- **Context Actions**: Right-click any file to open it in an editor tab, copy its relative path, or add it as a context attachment to your active chat draft.

## CodeMirror Editor

Clicking a file opens it in a dedicated editor tab powered by CodeMirror:

- **Syntax Highlighting**: Automatic language detection for JavaScript, TypeScript, Rust, Python, Go, JSON, YAML, HTML, CSS and SQL.
- **Dirty State Tracking**: Tabs track modification state in memory. An orange dot indicates unsaved changes, and pressing `Cmd+S` saves the file directly to disk.
- **Side-by-Side Markdown Preview**: For `.md` files (such as `README.md`, `SOUL.md` or wiki pages), toggle the preview pane to inspect rendered formatting, checklists and tables alongside raw source code.

## Sandboxed File Operations

Backend file operations are handled by sandboxed Rust commands (`files.rs`):

- Reads and writes are scoped to the authorized workspace folder.
- Path traversal sequences (such as `../`) that attempt to escape the project boundary are caught and rejected.
- File updates immediately update Git status counters in the status footer.

## Next

- [Git: Commit & Push](/core-features/git-commit-push): Commit local file edits with one click.
- [Workspaces](/core-features/workspaces): Manage workspace panels and tabs.
- [The .superconsole/ Directory](/configuration/superconsole-directory): Edit agent configuration files directly.

## Content / CMS HTML Export

```html
<p>SuperConsole includes a built-in CodeMirror code editor and workspace file explorer, allowing you to review diffs, inspect configuration files, and make quick edits without opening a separate IDE.</p>

<h2>File Explorer</h2>
<ul>
  <li><strong>Directory Tree:</strong> Browse files and folders in your workspace, honoring standard <code>.gitignore</code> rules.</li>
  <li><strong>Fast Search:</strong> Filter files quickly by typing filenames into the explorer filter bar.</li>
  <li><strong>Context Actions:</strong> Right-click files to open in editor tabs, copy paths, or attach as chat context.</li>
</ul>

<h2>CodeMirror Editor Features</h2>
<ul>
  <li><strong>Syntax Highlighting:</strong> Automatic language detection for JavaScript, TypeScript, Rust, Python, Go, JSON, YAML, HTML, CSS, and SQL.</li>
  <li><strong>Dirty State Tracking:</strong> Unsaved changes display an orange dirty indicator, with <kbd class="tech-kbd">Cmd</kbd> + <kbd class="tech-kbd">S</kbd> disk saving.</li>
  <li><strong>Markdown Preview:</strong> Live side-by-side Markdown rendering for <code>README.md</code>, <code>SOUL.md</code>, and documentation files.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What editor engine powers the built-in file editor?" data-open="false">
    <p>The built-in editor is powered by CodeMirror, supporting syntax highlighting across major programming languages and markdown formatting.</p>
  </div>
  <div data-type="accordion-item" data-title="Does the editor track unsaved changes?" data-open="false">
    <p>Yes. Tabs with unsaved edits display an orange dirty indicator dot, preventing accidental loss when switching between workspace panels.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I preview Markdown files live?" data-open="false">
    <p>Yes. The editor includes a live side-by-side Markdown preview mode that renders GitHub-flavored Markdown in real time.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/core-features/git-commit-push">Git: Commit &amp; Push</a>: Commit local file edits with one click.</li>
  <li><a href="/docs/core-features/workspaces">Workspaces</a>: Manage workspace panels and tabs.</li>
  <li><a href="/docs/configuration/the-superconsole-directory">The .superconsole/ Directory</a>: Agent configuration files.</li>
</ul>
```
