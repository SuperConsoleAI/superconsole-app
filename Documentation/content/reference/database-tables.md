---
title: "Database Tables"
subtitle: "Local SQLite and Turso schema reference"
seo_title: "Database Tables and Schema Reference | SuperConsole"
slug: database-tables
description: "Explore the SQLite and Turso database tables that store workspaces, session history, memory vectors, usage rollups, and encrypted connector credentials."
collection: reference
type: reference
order: 5
updated: 2026-10-23
status: verified
faq:
  - q: "Where does SuperConsole store its local database file?"
    a: "On macOS, the SQLite database is located at ~/Library/Application Support/com.superconsole.app/superconsole.db."
  - q: "Are sensitive table columns encrypted before writing?"
    a: "Yes. Fields storing API keys, OAuth tokens, and secret environment variables are encrypted using AES-256-GCM and HKDF before disk writes."
  - q: "Do all database tables sync to Turso userdb?"
    a: "No. Ephemeral session terminals and local machine identifiers stay on the host device. Only project definitions, memory, rules, and scoped settings sync."
---

SuperConsole uses an embedded SQLite database for local operations and an optional Turso database (`userdb`) for cross-device synchronization. Tables are designed around strict scope boundaries: account, organization, and project.

## Workspaces and Projects

| Table | Scope | Purpose |
| --- | --- | --- |
| `workspaces` | Local / Project | Tracks workspace directory paths, display names, default CLI runners, and lifecycle scripts. |
| `project_org_cache` | Org / Project | Maintains relationships between individual projects and parent organizations. |

## Scoped Keys and Connectors

These tables store provider credentials and third-party integrations across the resolution hierarchy:

| Table | Purpose | Encrypted columns |
| --- | --- | --- |
| `account_llm_keys` | Fallback API keys for Anthropic, OpenAI, Gemini, and OpenRouter. | `api_key` |
| `org_llm_keys` | Organization-wide provider keys shared with team members. | `api_key` |
| `project_llm_keys` | Project-specific overrides for model provider keys. | `api_key` |
| `account_connectors` | Global credentials for services such as GitHub or Slack. | `credentials` |
| `org_connectors` | Organization-level shared connectors. | `credentials` |
| `project_connectors` | Project-specific connector configurations and auth tokens. | `credentials` |
| `env_vars` | Environment variables scoped by `scope` (`account`, `org`, `project`). | `value` (when `is_secret = 1`) |

## Memory and Knowledge

| Table | Purpose |
| --- | --- |
| `memory` / `project_memory` / `org_memory` | Stores categorized markdown entries for preferences, decisions, and patterns. |
| `memory_vectors` | Vector embeddings generated from memory documents for semantic search. |
| `wiki` / `project_wiki` / `org_wiki` | Holds internal project documentation and reference pages. |
| `context` / `project_context` / `org_context` | Codebase architecture summaries and background context files. |

## Agents, Skills, and Rules

| Table | Purpose |
| --- | --- |
| `agents` | Worker configurations, system prompts, default CLI runners, and run modes. |
| `skills` / `org_skills` | Registered tool bundles with entry points and active status flags. |
| `rules_catalog` | Catalog of reusable coding constraints and behavioral guidelines. |
| `bot_approvals` | Approval gate queue tracking pending, approved, and denied tool invocations. |

## Usage and Token Accounting

SuperConsole aggregates token counts and costs across four tiers:

| Table | Rollup level | Metrics tracked |
| --- | --- | --- |
| `usage_events` | Raw event log | Input tokens, output tokens, cache read/write, reasoning tokens, costs. |
| `project_usage` | Project level | Daily and weekly aggregated spend per project. |
| `org_usage` | Org level | Aggregated team spend across projects. |
| `account_usage` | Account level | Total personal spend across all workspaces. |
| `user_usage` | User level | Spend attributed to individual team members. |
| `model_pricing_cache` | Global cache | Provider price per 1,000 input, output, and cached tokens. |

## Sessions and Security

| Table | Purpose |
| --- | --- |
| `sessions` | Active and historical chat sessions with associated workspace IDs. |
| `session_history` | Individual messages, tool calls, and assistant responses. |
| `api_tokens` | Authentication tokens for the local HTTP trigger daemon and companion gateway. |
| `userdb` | Connection parameters (`db_url`, `auth_token`) for personal Turso cloud sync. |

## Frequently Asked Questions

### Where does SuperConsole store its local database file?
On macOS, the SQLite database is located at ~/Library/Application Support/com.superconsole.app/superconsole.db.

### Are sensitive table columns encrypted before writing?
Yes. Fields storing API keys, OAuth tokens, and secret environment variables are encrypted using AES-256-GCM and HKDF before disk writes.

### Do all database tables sync to Turso userdb?
No. Ephemeral session terminals and local machine identifiers stay on the host device. Only project definitions, memory, rules, and scoped settings sync.

## Next- Learn about cloud database ownership in [bring your own Turso](/your-data/bring-your-own-turso).
- Review cryptographic protection in [encryption at rest](/your-data/encryption-at-rest).
- Inspect cost calculations in [4-tier rollups](/usage-and-cost/4-tier-rollups).
- Discover local workspace files in [the .superconsole directory](/configuration/the-superconsole-directory).

## Content / CMS HTML Export

```html
<p>SuperConsole uses an embedded SQLite database for local operations and an optional Turso database (<code>userdb</code>) for cross-device synchronization. Tables are designed around strict scope boundaries: account, organization, and project.</p>

<h2>Core Database Schema</h2>

<h3>Workspaces and Projects</h3>
<table>
  <thead>
    <tr>
      <th>Table</th>
      <th>Scope</th>
      <th>Purpose</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>workspaces</code></td>
      <td>Project</td>
      <td>Local directories, root paths, git tracking, and lifecycle script definitions.</td>
    </tr>
    <tr>
      <td><code>projects</code></td>
      <td>Org / Account</td>
      <td>Project metadata, display avatars, assigned team members, and default models.</td>
    </tr>
    <tr>
      <td><code>terminals</code></td>
      <td>Local</td>
      <td>Active PTY processes, buffer snapshots, scrollback state, and terminal tabs.</td>
    </tr>
  </tbody>
</table>

<h3>Memory and Context</h3>
<table>
  <thead>
    <tr>
      <th>Table</th>
      <th>Scope</th>
      <th>Purpose</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>memories</code></td>
      <td>Project</td>
      <td>Fact items, memory summaries, source attribution, and vector embeddings.</td>
    </tr>
    <tr>
      <td><code>rules</code></td>
      <td>Project / Org</td>
      <td>Instruction rules, file inclusion triggers, and enforcement severity.</td>
    </tr>
    <tr>
      <td><code>wiki_pages</code></td>
      <td>Project</td>
      <td>Hierarchical markdown wiki documents, headings, and revision history.</td>
    </tr>
  </tbody>
</table>

<h3>Usage and Accounting</h3>
<table>
  <thead>
    <tr>
      <th>Table</th>
      <th>Scope</th>
      <th>Purpose</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>usage_events</code></td>
      <td>Session</td>
      <td>Raw token counters, prompt tokens, cache writes, cache reads, and incurred cost.</td>
    </tr>
    <tr>
      <td><code>daily_rollups</code></td>
      <td>Account / Org</td>
      <td>Aggregated daily spend totals by model family and project id.</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Where does SuperConsole store its local database file?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>On macOS, the SQLite database is located at ~/Library/Application Support/com.superconsole.app/superconsole.db.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Are sensitive table columns encrypted before writing?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Fields storing API keys, OAuth tokens, and secret environment variables are encrypted using AES-256-GCM and HKDF before disk writes.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Do all database tables sync to Turso userdb?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. Ephemeral session terminals and local machine identifiers stay on the host device. Only project definitions, memory, rules, and scoped settings sync.</p>
    </div>
  </div>
</div>
```
