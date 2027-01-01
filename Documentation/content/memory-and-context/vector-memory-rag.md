---
title: "Vector Memory (RAG)"
subtitle: "Semantic search and retrieval-augmented generation"
seo_title: "Vector Memory and RAG in SuperConsole | SuperConsole"
slug: vector-memory-rag
description: "Learn how SuperConsole uses local SQLite vector tables, semantic embeddings, and hybrid retrieval to provide fast, relevant context for coding agents."
collection: memory-and-context
type: concept
order: 2
updated: 2026-10-22
status: verified
faq:
  - q: "Where are vector embeddings stored in SuperConsole?"
    a: "Vector embeddings reside in the memory_vectors table of your local SQLite database (localdb), isolated on your personal machine."
  - q: "Are vector embeddings synchronized across cloud databases?"
    a: "No. Vectors are classified as Mode L (local-only) to protect code privacy and avoid large binary sync overhead."
  - q: "How do agents perform retrieval-augmented generation?"
    a: "Agents call project_memory_search with natural language queries to retrieve relevant markdown snippets and code context."
---

SuperConsole pairs file-based markdown memory with an embedded vector indexing engine, allowing agents to retrieve relevant historical context without flooding prompt context windows.

## Retrieval-Augmented Generation Architecture

When an agent needs information about your repository, it triggers retrieval via semantic search:

```text
User / Agent Query ("How do we authenticate webhook payloads?")
                     │
                     ▼
       [Embedding Model / Tokenizer]
                     │
                     ▼
          [Vector Similarity Search]
     Queries memory_vectors in local SQLite
                     │
                     ▼
          [Category & Metadata Filter]
     Filters by category (e.g. "decisions", "bot-triage")
                     │
                     ▼
          [Ranked Snippet Results]
     Returns relevant excerpts with source line citations
```

## Local SQLite Vector Storage

All vector indexing occurs locally:

- **Isolated on Your Machine**: Embeddings reside inside `localdb` in the `memory_vectors` table, governed by local operating system permissions.
- **Mode L Classification**: Vector embeddings remain local to the computer where they were generated. They are not uploaded to central telemetry or mirrored to remote databases.
- **Hybrid Search**: The retrieval engine combines vector cosine distance with text-matching filters so agents can narrow searches by specific category or tag.

## On-Demand Semantic Queries

SuperBots and CLI agents access vector memory through standard tool calls:

```json
{
  "query": "PostgreSQL connection pooling configuration",
  "category": "patterns",
  "limit": 3
}
```

SuperConsole returns the top-ranked text chunks along with metadata headers, allowing the model to answer queries based on verified team decisions.

## Index Maintenance

SuperConsole refreshes vector indices incrementally:

- Updates to `.superconsole/memory/*.md` trigger background chunk re-indexing.
- Deleting an entry prunes corresponding vector rows from SQLite automatically.
- Re-indexing runs with low CPU priority to prevent interference with active compilation or terminal tasks.

## Content / CMS HTML Export

```html
<p>SuperConsole pairs file-based markdown memory with an embedded vector indexing engine, allowing agents to retrieve relevant historical context without flooding prompt context windows.</p>

<h2>Retrieval-Augmented Generation Architecture</h2>
<p>When an agent queries repository memory, SuperConsole executes a high-speed hybrid search across local SQLite tables:</p>
<div data-type="steps">
  <div data-step="1">
    <h3>Query Dispatch</h3>
    <p>The agent calls <code>project_memory_search</code> with natural language terms representing the current objective.</p>
  </div>
  <div data-step="2">
    <h3>Hybrid Retrieval</h3>
    <p>SuperConsole queries local vector embeddings in <code>memory_vectors</code> alongside keyword BM25 matches for high recall.</p>
  </div>
  <div data-step="3">
    <h3>Context Injection</h3>
    <p>The top-ranked snippet chunks are returned to the agent, providing instant answers without loading whole directories into context.</p>
  </div>
</div>

<h2>Local-Only Vector Privacy</h2>
<p>Vector embeddings reside exclusively in the <code>memory_vectors</code> table of your local SQLite database (<code>localdb</code>). They are classified as Mode L (local-only) to protect intellectual property and eliminate large binary sync traffic.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Where are vector embeddings stored in SuperConsole?" data-open="false">
    <p>Vector embeddings reside in the memory_vectors table of your local SQLite database (localdb), isolated on your personal machine.</p>
  </div>
  <div data-type="accordion-item" data-title="Are vector embeddings synchronized across cloud databases?" data-open="false">
    <p>No. Vectors are classified as Mode L (local-only) to protect code privacy and avoid large binary sync overhead.</p>
  </div>
  <div data-type="accordion-item" data-title="How do agents perform retrieval-augmented generation?" data-open="false">
    <p>Agents call project_memory_search with natural language queries to retrieve relevant markdown snippets and code context.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/memory-and-context/memory-overview">Memory Overview</a>: Markdown memory organization.</li>
  <li><a href="/docs/memory-and-context/localdb-studio">LocalDB Studio</a>: Inspect local vector tables.</li>
  <li><a href="/docs/your-data/what-syncs-and-what-never-leaves">What Syncs &amp; What Never Leaves</a>: Data privacy boundaries.</li>
</ul>
```
