# How-To: Publishing SuperConsole Documentation to BusinessKit (MCP & Direct DB)

This guide documents the exact workflow, database schemas, semantic rules, and automation tools used to author, manage, and publish documentation for **SuperConsole** directly to the **SuperConsole profile on BusinessKit** from outside the app (via the `businesskit` MCP server or direct database scripts).

---

## 1. Operating Rules & Core Constraints

Whenever authoring or publishing SuperConsole documentation to BusinessKit, these constraints must always be respected:

| Constraint | Value / Rule | Why / Notes |
| :--- | :--- | :--- |
| **Target Profile** | `5d1fcfb6-99d4-4831-979a-ef05b97e9c1b` | Profile title: **"SuperConsole"**. Always verify active profile before publishing. |
| **Category ID** | `cat_32` (STRICT) | Canonical identifier for the **docs** category in BusinessKit. **All documentation collections and articles MUST have `category_id = 'cat_32'`**. If a collection row is missing `category_id = 'cat_32'`, it will not show up in the docs section of the UI. |
| **Industry Standard Voice** | User-Centric Documentation | Explain features, step-by-step procedures, and outcomes. **NEVER sound like an internal changelog**, PR review, or developer release note. |
| **No Vendor Plumbing** | User-Facing Language Only | Never expose internal plumbing details (WorkOS, port 4666, Keychain crate migrations). Say "Sign in with Google, GitHub, or Email". |
| **Mandatory Sign-In** | Required on Launch | SuperConsole requires authentication on initial launch to access workspaces and organizations. |
| **Doc Title** | **$\le$ 4 words strictly** | E.g., `What Is SuperConsole`, `Terminal Sessions`, `Approve From Phone`, `Vector Memory RAG`. Short and direct. |
| **AEO First Paragraph** | Direct Answer $\le$ 50 Words | The opening paragraph must give a standalone definition/answer that search engines and AI assistants can quote directly. |
| **SEO Title** | Search Phrase \| SuperConsole | E.g., `Autonomous Agent Platform with Memory | SuperConsole`, `PTY Terminal Streaming | SuperConsole`. |
| **No `<h1>` in HTML** | Prohibited in body | The article title is rendered by the layout as the primary `<h1>`. Body headings must start with `<h2>` then `<h3>`. |
| **TipTap Blocks** | Native Custom Elements | Use `<div data-type="info-card">`, `<div data-type="steps">`, `<div data-type="accordion-group">`, `<pre data-filename="...">`. |
| **Accordions** | Collapsed by default | Must have `data-open="false"` or `aria-expanded="false"`. |
| **Task Lists** | Pure semantic structure | `<ul data-type="taskList"><li data-type="taskItem" data-checked="true">...</li></ul>`. |
| **Auto Collection Creation** | Bound to `cat_32` | Passing `collection: "Collection Title"` with `content_type: "docs"` in `blog_post_create` auto-seeds the collection with `category_id = 'cat_32'` and `category_slug = 'docs'`, ensuring it appears immediately in the UI sidebar. |

---

## 2. SuperConsole Root Collections (`category_id = 'cat_32'`)

SuperConsole documentation is organized into 16 canonical collections matching `STRUCTURE.md`:

| # | Collection ID | Title | Slug | Description |
| :- | :--- | :--- | :--- | :--- |
| 1 | `col_sc_get_started` | Get Started | `get-started` | What SuperConsole is, install, first workspace, first terminal, storage choices |
| 2 | `col_sc_projects_scope` | Projects & Scope | `projects-and-scope` | Project, org, and account scope; project-level memory, keys, and settings |
| 3 | `col_sc_your_data` | Your Data | `your-data` | Local mode, your own Turso (userdb), BYOK, and encryption at rest |
| 4 | `col_sc_recipes` | Recipes | `recipes` | Practical task recipes: multi-CLI, cron audits, Telegram, phone handoffs |
| 5 | `col_sc_core_features` | Core Features | `core-features` | Workspaces, multi-window, PTY terminal, chat, editor, git, tasks, jobs |
| 6 | `col_sc_cli_agents` | CLI Agents | `cli-agents` | Desktop-only CLI runners: Claude Code, Codex, Factory Droid, Antigravity |
| 7 | `col_sc_superbots` | SuperBots | `superbots` | Autonomous bots, soul, memory, approval gates, weekly budgets, and autostop |
| 8 | `col_sc_across_devices` | Across Devices | `across-devices` | Mobile companion shell, touch terminal, remote handoffs, and tab sync |
| 9 | `col_sc_memory_context` | Memory & Context | `memory-and-context` | Native AI vector memory (RAG), project wiki, context files, skills, LocalDB |
| 10 | `col_sc_cloud_sync` | Cloud & Sync | `cloud-and-sync` | Multi-device sync engine v2 (HLC, LWW), outbox coalescing, replication modes |
| 11 | `col_sc_usage_cost` | Usage & Cost | `usage-and-cost` | 5-tier usage accounting, token & reasoning tracking, direct UsageDB telemetry |
| 12 | `col_sc_plugins_connectors`| Plugins & Connectors | `plugins-and-connectors` | Plugins catalog, lifecycle hooks, MCP servers, and credentials |
| 13 | `col_sc_integrations` | Integrations | `integrations` | LLM providers, Telegram bots, OpenRouter, and SuperConsole MCP server |
| 14 | `col_sc_configuration` | Configuration | `configuration` | `.superconsole/` folder layout, env vars dual-sync, and lifecycle scripts |
| 15 | `col_sc_reference` | Reference | `reference` | HTTP trigger API, gateway endpoints, cron tick loop, and database tables |
| 16 | `col_sc_help` | Help | `help` | Troubleshooting, FAQ, privacy and security, support, and the Roadmap |

---

## 3. Database Architecture & Table Schemas

BusinessKit uses Turso (libSQL). Tech docs are powered by two primary tables:

### A. `collections` Table Schema

Organizes the documentation navigation into root domains and nested subcollections:

```sql
CREATE TABLE collections (
  id TEXT PRIMARY KEY,          -- e.g., 'col_9b1cebbc7504'
  title TEXT NOT NULL,          -- e.g., 'Projects & Scope'
  slug TEXT NOT NULL,           -- e.g., 'projects-scope'
  category_id TEXT NOT NULL,    -- MUST STRICTLY BE 'cat_32' for docs collections!
  category_slug TEXT,           -- 'docs'
  parent_id TEXT,               -- NULL for root collections
  order_index INTEGER,          -- Sequence number (1..16)
  sort_order INTEGER,           -- Sort weight (e.g. order_index * 10)
  icon TEXT,                    -- Optional emoji or icon identifier
  description TEXT              -- Optional collection summary
);
```

> [!IMPORTANT]
> **Strict Rule for Collections**: When creating or inserting a collection row, `category_id` MUST be set to `'cat_32'` and `category_slug` to `'docs'`. Any collection row created without `category_id = 'cat_32'` will be orphaned as a generic collection and will NOT appear in the documentation hub or the docs sidebar on the BusinessKit UI.

### B. `content` Table Schema

Holds the published documentation articles:

```sql
INSERT INTO content (
  id,                   -- Primary key, e.g. 'post_sc_what_are_superbots'
  profile_id,           -- '5d1fcfb6-99d4-4831-979a-ef05b97e9c1b' (SuperConsole)
  user_id,              -- Creator user ID ('user_01KFH2C50X8CV7MHKWXDYN1X68')
  updated_by,           -- Updating user ID
  title,                -- Short title, e.g. 'What Are SuperBots'
  slug,                 -- URL slug, e.g. 'what-are-superbots'
  content,              -- Pure semantic HTML (no Markdown, no <h1>)
  excerpt,              -- Concise 1-2 sentence overview for SEO & cards
  published,            -- 1 = published, 0 = draft
  category_id,          -- MUST be 'cat_32'
  collection_id,        -- Target collection ID (e.g. 'col_sc_superbots')
  order_index,          -- Article display order within collection (1, 2, 3...)
  seo_title,            -- SEO title (e.g. 'What Are SuperBots | SuperConsole')
  created_at,           -- Unix timestamp in seconds
  updated_at            -- Unix timestamp in seconds
) VALUES (...);
```

---

## 4. Semantic HTML Guidelines for `content`

When generating article HTML from Markdown files:

### A. Section Headings
```html
<h2>Core Architectural Concepts</h2>
<p>SuperBots are file-defined autonomous agents running in local workspaces.</p>

<h3>Memory and Compaction</h3>
<p>Each session seeds context from previous markdown logs.</p>
```

### B. Info Callouts
```html
<div data-type="info-card" class="tech-callout tech-callout--info" role="note">
  <div class="tech-callout__content">
    <p><strong>Note:</strong> CLI agents run strictly on the desktop host. Mobile devices interact via the mobile companion shell.</p>
  </div>
</div>
```

### C. Step Procedures
```html
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Bot Settings</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Navigate to Settings &gt; SuperBots and select your bot profile.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Set Weekly Budget</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Specify the weekly USD limit under <code>budget_usd_weekly</code>.</p>
    </div>
  </div>
</div>
```

### D. Collapsible Accordions (FAQ)
```html
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I approve actions from Telegram?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Telegram approval callbacks update the central approval state; the first decision wins across desktop, mobile, and Telegram.</p>
    </div>
  </div>
</div>
```

### E. Code Blocks with Filename Header
Always escape `&`, `<`, and `>`:
```html
<pre data-filename=".superconsole/agents/coder/agent.md"><code class="language-markdown">---
name: coder
mode: auto
budget_usd_weekly: 50.00
---</code></pre>
```

---

## 5. Publishing Methods

### Method A: Via BusinessKit MCP Tools

1. **Verify Profile**:
   ```json
   call_mcp_tool("businesskit", "profile_list", {})
   ```
   Ensure active profile is `5d1fcfb6-99d4-4831-979a-ef05b97e9c1b`. If not, call:
   ```json
   call_mcp_tool("businesskit", "profile_switch", {
     "profile_id": "5d1fcfb6-99d4-4831-979a-ef05b97e9c1b"
   })
   ```

2. **Publish Article**:
   ```json
   call_mcp_tool("businesskit", "blog_post_create", {
     "title": "What Are SuperBots",
     "slug": "what-are-superbots",
     "category_id": "cat_32",
     "collection_id": "col_sc_superbots",
     "body_html": "<h2>Autonomous Agents</h2><p>SuperBots combine identity...</p>",
     "excerpt": "Introduction to SuperBots, identity files, memory, and approval gates.",
     "seo_title": "What Are SuperBots | SuperConsole",
     "published": 1
   })
   ```

3. **Update Existing Article**:
   ```json
   call_mcp_tool("businesskit", "content_update", {
     "content_id_or_slug": "what-are-superbots",
     "body_html": "<h2>Updated Section</h2>...",
     "status": "published"
   })
   ```

---

### Method B: Via Node.js Batch Publishing Script

For publishing collections and multiple articles in batches, a Node.js script using the UserDB credentials from `/Users/2.o/Library/Application Support/businesskit/creds/userdb_5d1fcfb6-99d4-4831-979a-ef05b97e9c1b.dat` or the MCP server can execute statements in bulk.

---

## 6. Dual Persistence: Local Markdown & Remote CMS

Every published documentation article must exist in both:
1. **Local Repository**: `/Users/2.o/superconsole/Documentation/content/{collection}/{slug}.md`
2. **BusinessKit Remote CMS**: `content` table in profile `5d1fcfb6-99d4-4831-979a-ef05b97e9c1b` (`cat_32`)

When modifying content, update the local markdown file first, then sync to BusinessKit.

---

## 7. Verification Checklist

Before and after publishing:
- [ ] Active profile is `5d1fcfb6-99d4-4831-979a-ef05b97e9c1b`.
- [ ] `category_id` is set to `cat_32`.
- [ ] `collection_id` points to the correct `col_sc_*` collection.
- [ ] No `<h1>` tags in HTML body.
- [ ] All code tags have escaped HTML entities (`&lt;`, `&gt;`, `&amp;`).
- [ ] Accordions are closed (`data-open="false"`).
- [ ] Excerpt is 1–2 plain sentences without formatting.
