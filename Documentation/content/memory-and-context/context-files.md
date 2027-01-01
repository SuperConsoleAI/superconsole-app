---
title: "Context Files"
subtitle: "Curated reference materials for agent grounding"
seo_title: "Context Files in SuperConsole Guide | SuperConsole"
slug: context-files
description: "Ground agents with curated reference materials using SuperConsole Context Files: store schemas, specs, and design guidelines in version-controlled folders."
collection: memory-and-context
type: concept
order: 4
updated: 2026-10-22
status: verified
faq:
  - q: "What is the difference between Context Files and Wiki pages?"
    a: "Wiki pages are human-written narrative articles; Context Files are technical reference assets like OpenAPI schemas, SQL schemas, or design tokens."
  - q: "Where do Context Files live in the workspace?"
    a: "Context files reside in your repository at .superconsole/context/ and can be committed directly to version control."
  - q: "Can agents search inside context files without loading the entire file?"
    a: "Yes. Agents can call context_search to locate specific lines and substrings before reading full content."
---

SuperConsole Context Files allow you to supply agents with authoritative technical references, such as API specifications, database schemas, and design guidelines, without hardcoding them into system prompts.

## Directory Layout and Types

Context files live in your project repository under `.superconsole/context/`:

```text
.superconsole/context/
├── api-spec.yaml         # OpenAPI / Swagger interface definition
├── db-schema.sql         # Core SQL table schemas and migration models
├── design-tokens.json    # Color palette, spacing scales, typography
└── error-catalog.md      # Application error codes and handling rules
```

Because these files reside directly in your repository, they stay synchronized with your application code and update alongside pull requests.

## Comparing Knowledge Surfaces

SuperConsole provides three complementary documentation surfaces:

| Surface | Storage Path | Primary Purpose | Example Content |
| :--- | :--- | :--- | :--- |
| **Context Files** | `.superconsole/context/` | Authoritative technical assets and schemas | `api-spec.yaml`, `schema.sql` |
| **Project Wiki** | `.superconsole/wiki/` | Long-form architectural documentation | `architecture-overview.md` |
| **Project Memory** | `.superconsole/memory/` | High-signal learnings and decisions | `decisions.md`, `patterns.md` |

## How Agents Query Context Files

Agents interact with context files using dedicated tools:

1. **Discovery (`context_list`)**: Scans `.superconsole/context/` and returns available files, names, and byte sizes.
2. **Targeted Search (`context_search`)**: Searches across context files for matching terms or function names, returning line numbers and snippets.
3. **Full Read (`context_read`)**: Retrieves the exact file content when deep inspection is required.

This pattern allows an agent working on an endpoint to search `api-spec.yaml` for a specific path without loading the entire specification into memory.

## Content / CMS HTML Export

```html
<p>Context Files provide a mechanism to bundle critical repository files, API schemas, and specifications into agent conversational sessions with deterministic precision.</p>

<h2>Context File Architecture</h2>
<p>Rather than relying on automated vector retrieval alone, developers can explicitly seed context into chat threads:</p>
<ul>
  <li><strong>Composer Attachments:</strong> Use <kbd class="tech-kbd">Cmd</kbd> + <kbd class="tech-kbd">U</kbd> in the native chat composer to attach specific workspace files directly to prompt turns.</li>
  <li><strong>Persistent Context Directory:</strong> Place static reference specifications inside <code>.superconsole/context/</code> for automated agent discovery.</li>
  <li><strong>Token Guardrails:</strong> SuperConsole warns you when combined context attachments approach model input threshold limits.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="How do I attach context files to a chat session?" data-open="false">
    <p>Press Cmd+U in the chat composer or click the paperclip attachment icon to select files from your project workspace.</p>
  </div>
  <div data-type="accordion-item" data-title="Are context files uploaded to external servers?" data-open="false">
    <p>Files are read locally from your filesystem and transmitted directly to your configured BYOK model provider API.</p>
  </div>
  <div data-type="accordion-item" data-title="Can agents query context files dynamically?" data-open="false">
    <p>Yes. Autonomous agents can call context_search and context_read tools to inspect files in .superconsole/context/ on demand.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/core-features/native-chat">Native Chat</a>: Interactive chat composer features.</li>
  <li><a href="/docs/memory-and-context/rules">Rules</a>: Scoped repository behavior guidelines.</li>
  <li><a href="/docs/configuration/the-superconsole-directory">The .superconsole/ Directory</a>: Folder structure overview.</li>
</ul>
```
