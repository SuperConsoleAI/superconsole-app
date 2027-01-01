---
title: "Project Wiki"
subtitle: "Shared repository documentation and agent suggestions"
seo_title: "Project Wiki and Documentation Guide | SuperConsole"
slug: project-wiki
description: "Manage repository documentation with SuperConsole Project Wiki: browse pages, inspect markdown articles, and review automated agent documentation proposals."
collection: memory-and-context
type: concept
order: 3
updated: 2026-10-22
status: verified
faq:
  - q: "Where are Project Wiki articles stored?"
    a: "Wiki articles live as markdown files inside your repository at .superconsole/wiki/<slug>.md and can be tracked in git."
  - q: "Can an agent create a new wiki page without approval?"
    a: "No. Agents call wiki_suggest, which posts a suggestion card to your inbox for review before writing the file."
  - q: "How do agents read wiki documentation during a task?"
    a: "Agents call wiki_list to discover available topics, then call wiki_read to inspect specific pages as needed."
---

The SuperConsole Project Wiki provides a version-controlled documentation hub inside your repository, enabling humans and AI agents to share architectural knowledge.

## Structure and File Organization

Project Wiki pages reside in your workspace repository under `.superconsole/wiki/`:

```text
.superconsole/wiki/
├── architecture-overview.md
├── authentication-flow.md
├── database-schema.md
└── deployment-pipeline.md
```

Each page is standard GitHub-flavored markdown with frontmatter or header definitions:

```markdown
---
title: "Authentication Flow"
summary: "JWT validation, refresh token rotation, and OAuth provider handshakes."
---

# Authentication Flow

This document details the authentication lifecycle between client apps and the API gateway.
```

## How Agents Interact with the Wiki

Agents access the wiki through specialized tool calls:

- **`wiki_list`**: Returns a list of all available pages, including their slugs, titles, and high-level summaries. Agents call this to identify relevant documentation before reading full pages.
- **`wiki_read`**: Retrieves the complete markdown content of a specific page by slug (such as `wiki_read(page="database-schema")`).

Because pages are read on demand, your prompt context remains uncluttered until specific documentation is required.

## Automated Suggestions via `wiki_suggest`

When an agent notices an undocumented pattern, a resolved edge case, or a newly introduced service during development, it can propose documentation updates:

```json
{
  "title": "WebSocket Gateway Reconnection Policy",
  "content": "Clients must implement exponential backoff between 100ms and 5s when reconnecting to the gateway socket."
}
```

Instead of modifying documentation silently:

1. SuperConsole intercepts the `wiki_suggest` call.
2. An interactive proposal card appears in your workspace **Inbox**.
3. You review the proposed title, markdown text, and target filename.
4. Clicking **Approve** commits the new `.md` file to `.superconsole/wiki/`.

## Content / CMS HTML Export

```html
<p>The Project Wiki serves as a structured documentation repository stored directly in your codebase, giving developers and autonomous agents a shared source of architectural truth.</p>

<h2>Project Wiki Features</h2>
<ul>
  <li><strong>File-Backed Structure:</strong> Wiki articles reside as clean Markdown files inside <code>.superconsole/wiki/</code>, tracked in git version history.</li>
  <li><strong>Tool Integration:</strong> Agents search and inspect wiki pages using <code>wiki_list</code> and <code>wiki_read</code> tools during architectural planning.</li>
  <li><strong>Interactive Editor:</strong> Edit wiki pages using SuperConsole's built-in CodeMirror editor with live side-by-side Markdown preview.</li>
  <li><strong>Cross-Device Replication:</strong> Synchronizes across your laptops and workstations via Turso database mirroring or git commits.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Where are Project Wiki articles stored on disk?" data-open="false">
    <p>Wiki pages live in your workspace repository under .superconsole/wiki/ as standard Markdown (.md) documents.</p>
  </div>
  <div data-type="accordion-item" data-title="Can SuperBots create and update wiki articles?" data-open="false">
    <p>Yes. Bots can propose or update wiki articles to record architectural decisions, operational runbooks, and API specs.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I browse the Project Wiki on mobile devices?" data-open="false">
    <p>Yes. The mobile companion shell includes full wiki navigation, allowing you to read project documentation from your phone.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/memory-and-context/context-files">Context Files</a>: Dynamic file attachments.</li>
  <li><a href="/docs/core-features/editor-files">Editor &amp; Files</a>: Editing markdown in SuperConsole.</li>
  <li><a href="/docs/projects-and-scope/project-level-skills-memory-wiki-context">Project-Level Knowledge</a>: Scoping knowledge to projects.</li>
</ul>
```
