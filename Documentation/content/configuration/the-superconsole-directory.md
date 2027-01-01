---
title: "The .superconsole Directory"
subtitle: "Workspace files for memory, rules, and agents"
seo_title: "The .superconsole Directory Structure | SuperConsole"
slug: the-superconsole-directory
description: "Discover the .superconsole directory layout for workspace memory, rules, hooks, and agents. Learn how project files sync across devices via your cloud database."
collection: configuration
type: concept
order: 1
updated: 2026-10-23
status: verified
faq:
  - q: "Is the .superconsole directory created automatically?"
    a: "Yes. When you create or import a workspace, SuperConsole scaffolds the .superconsole folder and its starter files without overwriting existing files."
  - q: "Do files in .superconsole sync across devices?"
    a: "Yes. Workspace files inside .superconsole sync between devices through your Turso userdb database when cloud sync is configured."
  - q: "Can CLI agents read and edit files in .superconsole?"
    a: "Yes. CLI agents inspect rules, read project context, and call MCP tools that update files in the memory subfolder during normal work."
---

The `.superconsole/` directory is a hidden folder in your workspace root where SuperConsole stores project-specific agents, skills, rules, lifecycle hooks, and long-term memory. It keeps your AI configuration inside the project repository rather than tucked away in global home directory files.

When you create or open a workspace in SuperConsole, the app scaffolds this directory if it does not already exist. Existing files are never overwritten.

## Directory Layout

A standard `.superconsole/` hierarchy contains eight dedicated subfolders:

```
.superconsole/
├── agents/          # Custom agent definitions and worker prompts
│   └── router/      # Default workspace router agent
│       └── agent.md
├── commands/        # Custom slash command scripts
├── context/         # Markdown background files for your codebase
│   └── about.md
├── hooks/           # Shell scripts triggered on session events
│   ├── session-end.sh
│   └── before-prompt.sh
├── memory/          # Project memory files in Markdown
│   ├── preferences.md
│   ├── decisions.md
│   ├── facts.md
│   ├── patterns.md
│   └── recent.md
├── rules/           # Instructions and constraints for AI agents
│   ├── minimal-code.mdc
│   └── no-destructive-ops.mdc
├── sessions/        # Session transcripts and metadata
└── skills/          # Reusable skill bundles with SKILL.md manifests
```

In addition to `.superconsole/`, SuperConsole places a `HEARTBEAT.md` file in the workspace root. Automated hooks write the last five actions and status timestamps to this file as sessions finish.

## Core Folders

### memory/

The `memory/` folder holds plain Markdown documents that track project conventions and past decisions. For example, `decisions.md` records architectural choices so agents do not relitigate past questions, and `preferences.md` documents coding style. AI agents read these files through the MCP server or update them using memory tools.

### rules/

The `rules/` directory contains `.mdc` or `.md` files that guide agent behavior. Default starter files include `minimal-code.mdc` (which advises agents to write concise implementations) and `no-destructive-ops.mdc` (which reminds agents to avoid deleting files or rewriting history without confirmation).

### hooks/

The `hooks/` directory holds shell scripts executed at specific points in the session lifecycle. SuperConsole scaffolds `session-end.sh` and `before-prompt.sh` with executable permissions (0755 on macOS). You can customize these scripts to run test suites, format code, or update project logs.

### agents/ and skills/

The `agents/` folder hosts worker profiles with their own prompts and capabilities. The `skills/` folder stores tool bundles, each containing a `SKILL.md` instruction file and optional utility scripts.

## Version Control and Sync

You can commit `.superconsole/` to Git if you want your whole team to share rules, skills, and context files. When you enable cloud sync, SuperConsole also syncs `.superconsole/` files through your `userdb` database across linked devices, keeping your remote and desktop environments aligned.

## Frequently Asked Questions

### Is the .superconsole directory created automatically?
Yes. When you create or import a workspace, SuperConsole scaffolds the `.superconsole` folder and its starter files without overwriting existing files.

### Do files in .superconsole sync across devices?
Yes. Workspace files inside `.superconsole` sync between devices through your Turso `userdb` database when cloud sync is configured.

### Can CLI agents read and edit files in .superconsole?
Yes. CLI agents inspect rules, read project context, and call MCP tools that update files in the memory subfolder during normal work.

## Next

- Learn how project scopes work in [the SuperConsole model](/get-started/the-superconsole-model).
- Read about creating [project-level agents](/projects-and-scope/project-level-agents-and-superbots).
- Explore lifecycle triggers in the [hooks reference](/plugins-and-connectors/hooks).
- Configure device replication with [multi-device sync](/cloud-and-sync/multi-device-sync).

## Content / CMS HTML Export

```html
<p>The <code>.superconsole/</code> directory is a hidden folder in your workspace root where SuperConsole stores project-specific agents, skills, rules, lifecycle hooks, and long-term memory. It keeps your AI configuration inside the project repository rather than tucked away in global home directory files.</p>

<p>When you create or open a workspace in SuperConsole, the app scaffolds this directory if it does not already exist. Existing files are never overwritten.</p>

<h2>Directory Layout</h2>
<p>A standard <code>.superconsole/</code> hierarchy contains eight dedicated subfolders:</p>

<pre data-filename=".superconsole-layout.txt"><code>.superconsole/
├── agents/          # Custom agent definitions and worker prompts
│   └── router/      # Default workspace router agent
│       └── agent.md
├── commands/        # Custom slash command scripts
├── context/         # Markdown background files for your codebase
│   └── about.md
├── hooks/           # Shell scripts triggered on session events
│   ├── session-end.sh
│   └── before-prompt.sh
├── memory/          # Project memory files in Markdown
│   ├── preferences.md
│   ├── decisions.md
│   ├── facts.md
│   ├── patterns.md
│   └── recent.md
├── rules/           # Instructions and constraints for AI agents
│   ├── minimal-code.mdc
│   └── no-destructive-ops.mdc
├── sessions/        # Session transcripts and metadata
└── skills/          # Reusable skill bundles with SKILL.md manifests</code></pre>

<h2>Core Subdirectories</h2>
<ul>
  <li><strong>memory/</strong>: Plain Markdown documents tracking project conventions, architectural decisions, and coding preferences.</li>
  <li><strong>rules/</strong>: <code>.mdc</code> or <code>.md</code> rule files guiding agent behavior (e.g. minimal code changes, no destructive commands).</li>
  <li><strong>hooks/</strong>: Lifecycle shell scripts (<code>session-start.sh</code>, <code>before-prompt.sh</code>, <code>before-mcp.sh</code>) executed on session events.</li>
  <li><strong>agents/ &amp; skills/</strong>: Worker agent profiles and reusable skill bundles with <code>SKILL.md</code> definitions.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Is the .superconsole directory created automatically?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. When you create or import a workspace, SuperConsole scaffolds the .superconsole folder and its starter files without overwriting existing files.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Do files in .superconsole sync across devices?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Workspace files inside .superconsole sync between devices through your Turso userdb database when cloud sync is configured.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can CLI agents read and edit files in .superconsole?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. CLI agents inspect rules, read project context, and call MCP tools that update files in the memory subfolder during normal work.</p>
    </div>
  </div>
</div>
```
