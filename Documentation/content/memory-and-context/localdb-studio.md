---
title: "LocalDB Studio"
subtitle: "Inspect SQLite tables, run queries and debug local state"
seo_title: "LocalDB Studio in SuperConsole Guide | SuperConsole"
slug: localdb-studio
description: "Inspect your local SQLite database using SuperConsole LocalDB Studio: browse schemas, execute custom SQL queries, and monitor real-time table records."
collection: memory-and-context
type: how-to
order: 7
updated: 2026-10-22
status: verified
faq:
  - q: "Where can I open LocalDB Studio in SuperConsole?"
    a: "You can open LocalDB Studio by clicking Settings on the sidebar rail and selecting the LocalDB Studio section."
  - q: "Can I run custom SQL queries directly against my local database?"
    a: "Yes. The SQL Query Console allows you to execute arbitrary queries, inspect returned rows, and export results to JSON or CSV."
  - q: "Does running queries in LocalDB Studio affect remote cloud databases?"
    a: "No. LocalDB Studio interacts directly with your local SQLite database file on disk, providing an isolated development environment."
---

SuperConsole includes LocalDB Studio, a built-in database management interface that allows you to inspect schemas, query tables, and debug local state directly within the application.

## Accessing LocalDB Studio

To open the studio interface:

1. Click the **Settings** icon on the desktop sidebar rail.
2. Select **LocalDB Studio** from the navigation menu.
3. The studio interface loads with the Table Browser on the left and the Query Console on the right.

```text
┌───────────────────────┬────────────────────────────────────────────────┐
│ TABLES                │ SQL QUERY CONSOLE                              │
│ • projects            │ SELECT id, name, created_at FROM workspaces;   │
│ • workspaces          ├────────────────────────────────────────────────┤
│ • chat_sessions       │ id  │ name        │ created_at                 │
│ • chat_messages       │ 1   │ Core API    │ 2026-10-22T08:00:00Z       │
│ • memory_entries      │ 2   │ Web App     │ 2026-10-22T09:30:00Z       │
│ • tasks               │                                                │
│ • sync_state          │ [ Export CSV ] [ Export JSON ]  Rows: 2        │
└───────────────────────┴────────────────────────────────────────────────┘
```

## Key Studio Features

LocalDB Studio provides comprehensive database tools:

- **Table Browser**: Lists all active SQLite tables in `localdb`, including task rows, chat sessions, memory indexes, and sync journals.
- **Schema Inspector**: View table definitions, column names, SQLite data types (`TEXT`, `INTEGER`, `BLOB`), and foreign key constraints.
- **Interactive Query Editor**: Write and execute custom SQL statements using syntax highlighting and shortcut keys (`Cmd+Enter` or `Ctrl+Enter`).
- **Data Grid & Pagination**: Browse returned result sets in a clean tabular grid with column sorting and pagination controls.
- **Data Export**: Export query outputs directly to CSV or JSON formats for offline analysis or external reporting.

## Inspecting Core Tables

LocalDB Studio is particularly helpful for debugging workspace internals:

- **`memory_entries`**: Inspect local metadata indexes for project and bot memories.
- **`sync_state` & `sync_changes`**: Review Hybrid Logical Clock (HLC) timestamps and outgoing change events.
- **`inbox_items`**: Verify status and payloads of pending approval requests.
- **`tasks`**: Query worktree assignments, priority rankings, and execution states.

## Content / CMS HTML Export

```html
<p>SuperConsole includes LocalDB Studio, a built-in database management interface that allows you to inspect schemas, query tables, and debug local state directly within the application.</p>

<h2>Accessing LocalDB Studio</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Settings</h3>
    <p>Click the <strong>Settings</strong> gear icon on the left sidebar navigation rail.</p>
  </div>
  <div data-step="2">
    <h3>Select LocalDB Studio</h3>
    <p>In the settings menu, select <strong>LocalDB Studio</strong> to launch the table explorer and SQL console.</p>
  </div>
  <div data-step="3">
    <h3>Execute Queries</h3>
    <p>Write standard SQLite queries in the editor and press <kbd class="tech-kbd">Cmd</kbd> + <kbd class="tech-kbd">Enter</kbd> to inspect live rows.</p>
  </div>
</div>

<h2>Core Studio Capabilities</h2>
<ul>
  <li><strong>Table Browser:</strong> Explore all active SQLite tables in <code>localdb</code> (tasks, chat sessions, memory indexes, sync state).</li>
  <li><strong>Schema Inspector:</strong> Review column definitions, primary keys, indexes, and foreign key relationships.</li>
  <li><strong>SQL Query Console:</strong> Interactive query editor with syntax highlighting, autocomplete, and tabular results grid.</li>
  <li><strong>Data Export:</strong> Export query result sets directly to JSON or CSV formats for offline analysis.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Where can I open LocalDB Studio in SuperConsole?" data-open="false">
    <p>Open LocalDB Studio by clicking Settings on the sidebar rail and selecting the LocalDB Studio section.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I run custom SQL queries directly against my local database?" data-open="false">
    <p>Yes. The SQL Query Console allows you to execute arbitrary queries, inspect returned rows, and export results to JSON or CSV.</p>
  </div>
  <div data-type="accordion-item" data-title="Does running queries in LocalDB Studio affect remote cloud databases?" data-open="false">
    <p>No. LocalDB Studio interacts directly with your local SQLite database file on disk, providing an isolated development environment.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/reference/database-tables">Database Tables Reference</a>: Schema documentation for all local tables.</li>
  <li><a href="/docs/your-data/your-data-belongs-to-you">Your Data Belongs to You</a>: Local storage architecture.</li>
  <li><a href="/docs/your-data/go-local-run-fully-offline">Go Local: Run Fully Offline</a>: Offline database operation.</li>
</ul>
```
