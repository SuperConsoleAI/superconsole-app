---
title: "Memory Overview"
subtitle: "Persistent compressed knowledge for repositories"
seo_title: "Memory Overview in SuperConsole Guide | SuperConsole"
slug: memory-overview
description: "Explore memory in SuperConsole: small, markdown entries stored in your repository, indexed in local SQLite, and searched on demand rather than bulk-loaded."
collection: memory-and-context
type: concept
order: 1
updated: 2026-10-22
status: verified
faq:
  - q: "Where does SuperConsole store project memory entries?"
    a: "Memory entries live in your workspace folder under .superconsole/memory/ as clean, human-readable markdown files that travel via git."
  - q: "Why does SuperConsole avoid bulk-loading entire memory files into prompts?"
    a: "Bulk-loading consumes large token budgets. SuperConsole instructs agents to search memory on demand via project_memory_search."
  - q: "What memory categories are available?"
    a: "Standard categories include preferences, decisions, facts, patterns, and recent, alongside bot-private categories matching bot-<slug>."
---

SuperConsole implements a structured memory architecture designed for software repositories. Rather than storing unbounded transcripts or bloated database blobs, memory is kept concise, human-readable, and version-controlled.

## Design Philosophy: Less is More

Traditional conversational memory systems often dump raw transcripts into embeddings, creating noisy context retrievals. SuperConsole uses targeted markdown entries:

- **Git-Native Storage**: Content lives directly inside your repository at `.superconsole/memory/<category>.md`.
- **Grep-Friendly Markdown**: Developers can inspect, edit, or prune memory entries with standard text editors or shell tools.
- **On-Demand Search**: Bots query memory via `project_memory_search` when questions arise, keeping initial prompt context lean and focused.
- **Multi-Device Synchronization**: Turso mirrors metadata and one-line summaries (`project_memory_index`) across devices, while full markdown bodies arrive when git pulls occur.

## Standard Memory Categories

SuperConsole organizes knowledge into five core repository categories plus private bot namespaces:

```text
.superconsole/memory/
├── preferences.md    # User preferences, formatting rules, lint choices
├── decisions.md      # Architectural decisions, RFC summaries, trade-offs
├── facts.md          # Domain concepts, team policies, deployment targets
├── patterns.md       # Idiomatic code patterns and library conventions
└── recent.md         # Rolling log of recent major modifications
```

- **`preferences`**: Code formatting conventions, styling preferences, or framework configurations.
- **`decisions`**: Architecture decisions, such as why a specific database engine or state machine was selected.
- **`facts`**: Concrete project details, such as production domain names or API version constraints.
- **`patterns`**: Reusable component patterns, error handling conventions, or test setup routines.
- **`recent`**: A rolling record of the latest 20 project milestones and modifications.

## Bot-Private Memory Folders

In addition to repository-wide memory, each SuperBot can maintain private memories inside `bot-<slug>` categories (such as `bot-code-reviewer` or `bot-triage`). These folders store bot-specific insights without cluttering the shared team knowledge base.

## Content / CMS HTML Export

```html
<p>SuperConsole implements a structured memory architecture designed for software repositories. Rather than storing unbounded transcripts or bloated database blobs, memory is kept concise, human-readable, and version-controlled.</p>

<h2>Design Philosophy: Less is More</h2>
<p>Traditional conversational memory systems often dump raw transcripts into embeddings, creating noisy context retrievals. SuperConsole uses targeted markdown entries:</p>
<ul>
  <li><strong>Git-Native Storage:</strong> Content lives directly inside your repository at <code>.superconsole/memory/&lt;category&gt;.md</code>.</li>
  <li><strong>Grep-Friendly Markdown:</strong> Inspect, edit, or prune memory entries with standard text editors or shell tools.</li>
  <li><strong>On-Demand Search:</strong> Bots query memory via <code>project_memory_search</code> when questions arise, keeping initial prompt context lean and focused.</li>
  <li><strong>Multi-Device Sync:</strong> Metadata and one-line summaries replicate across devices, while full markdown files arrive with git commits.</li>
</ul>

<h2>Standard Memory Categories</h2>
<table>
  <thead>
    <tr>
      <th>Category</th>
      <th>File Path</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>preferences</code></td>
      <td><code>.superconsole/memory/preferences.md</code></td>
      <td>User formatting conventions, styling preferences, and framework rules.</td>
    </tr>
    <tr>
      <td><code>decisions</code></td>
      <td><code>.superconsole/memory/decisions.md</code></td>
      <td>Architectural decisions, RFC summaries, and technology trade-offs.</td>
    </tr>
    <tr>
      <td><code>facts</code></td>
      <td><code>.superconsole/memory/facts.md</code></td>
      <td>Domain knowledge, team policies, deployment constraints, and domain names.</td>
    </tr>
    <tr>
      <td><code>patterns</code></td>
      <td><code>.superconsole/memory/patterns.md</code></td>
      <td>Idiomatic component patterns, error handling conventions, and test setups.</td>
    </tr>
    <tr>
      <td><code>recent</code></td>
      <td><code>.superconsole/memory/recent.md</code></td>
      <td>Rolling log of the latest 20 project milestones and architecture changes.</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Where does SuperConsole store project memory entries?" data-open="false">
    <p>Memory entries live in your workspace folder under .superconsole/memory/ as clean, human-readable markdown files that travel via git.</p>
  </div>
  <div data-type="accordion-item" data-title="Why does SuperConsole avoid bulk-loading entire memory files into prompts?" data-open="false">
    <p>Bulk-loading consumes large token budgets. SuperConsole instructs agents to search memory on demand via project_memory_search.</p>
  </div>
  <div data-type="accordion-item" data-title="What memory categories are available?" data-open="false">
    <p>Standard categories include preferences, decisions, facts, patterns, and recent, alongside bot-private categories matching bot-&lt;slug&gt;.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/memory-and-context/vector-memory-rag">Vector Memory (RAG)</a>: Embedded SQLite semantic search.</li>
  <li><a href="/docs/memory-and-context/project-wiki">Project Wiki</a>: Curated knowledge base articles.</li>
  <li><a href="/docs/memory-and-context/skills">Skills</a>: Reusable multi-step capabilities.</li>
</ul>
```
