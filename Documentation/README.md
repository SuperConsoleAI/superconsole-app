# SuperConsole Documentation Content: Agent Quick Start

This folder holds every public docs article for SuperConsole as Markdown. Read this file, then load the `superconsole-docs-writer` skill (`SKILL.md`) for the full rules.

## Fast start

1. Open `documentation/STRUCTURE.md` and pick a page (collection, title, slug).
2. Read the two finished articles in `documentation/examples/` to see the target voice and format.
3. Read the project files that cover the topic (list below).
4. Write the article as `documentation/content/{collection}/{slug}.md` using the template below.
5. Run the fact pass, the humanize pass and the checklist in `SKILL.md`.
6. Report the file path, anything marked `needs-confirmation`, and any claim you couldn't back from the files.

## Folder layout

```
documentation/
├── README.md              this file (agent quick start)
├── README.me              rich TipTap HTML blocks & CMS element guide
├── how-to.md              publishing guide to BusinessKit profile & Turso DB
├── confirmation.md        open questions & unconfirmed features log (†)
├── CHANGELOG.md           documentation updates and milestone history
├── SKILL.md               full writing rules, voice guidelines and checklist
├── STRUCTURE.md           one row per page: Title, Slug, Hint
├── examples/              reference articles; never published, never linked
│   ├── what-is-superconsole.md
│   └── superconsole-model.md
└── content/
    ├── get-started/
    ├── superbots/
    │   └── approve-bot-action-from-phone.md
    └── …                  one folder per collection (16 collections)
```

URL pattern: `/{collection}/{slug}`. Don't create index or sidebar files; navigation is built from frontmatter.

`STRUCTURE.md` format: a table with the columns Title, Slug and Hint. Use Title and Slug exactly. The Hint is a note for the writer (for example, "workspaces, projects, orgs, the folder, local-first") and never goes into the title.

## Article template

```yaml
---
title: "Page title exactly as in STRUCTURE.md"
subtitle: "Short line under the title"        # 3–8 words, no period
seo_title: "Search phrase first | SuperConsole"  # 50–60 characters
slug: short-hyphenated-slug                    # from STRUCTURE.md, never changes
description: "One or two plain sentences on what the reader gets."  # 150–160 characters
collection: superbots
type: how-to                                   # concept | how-to | reference | troubleshooting
order: 6
updated: 2026-10-22
status: verified                               # verified | needs-confirmation
faq:                                           # optional, 2–5 items
  - q: "A real question a user would ask?"
    a: "A 1–3 sentence answer that is true on its own and matches the page body."
---

Lead paragraph: define the thing in one sentence, then add one or two more.

## First Section
```

Two YAML rules that break pages when missed: wrap every string value in double quotes, and indent each `a:` two spaces under its `- q:`.

The body has no H1 (the site renders `title` and `subtitle`) and no JSON-LD (the site builds it from frontmatter).

## Style in one minute

Write like a person who uses the product explaining it to a colleague. The model is the Overview and Install pages on docs.superset.sh; read both once before your first article, then write your own sentences.

- Open with one plain sentence saying what the thing is.
- Say "you", use contractions, keep steps as imperatives.
- Be specific: versions, numbers, names, paths, UI labels. Cut sentences that can't be.
- State limits flatly.
- No absolutes (never, always, every, ensures, strictly) unless a file says so.
- Short headings (1–4 words, Title Case): Requirements, Download, First Launch.
- No em dashes, emojis or marketing words (powerful, seamless, unlock, leverage, robust).
- Vary sentence and section length; don't give every page the same template.
- Concept pages 200–400 words, how-tos 300–600.
- End with a short Next section when a natural next page exists.
- Never copy a sentence or subtitle from Superset, the examples or the skill.

The full voice rules, banned-word list and checks are in `SKILL.md`.

## Collections

| # | Folder (`collection`) | Covers |
| --- | --- | --- |
| 1 | `get-started` | What it is, install, first workspace, first terminal, the model |
| 2 | `projects-and-scope` | Project, org and account scope; project-level everything. Differentiator |
| 3 | `your-data` | Local mode, your own Turso (`userdb`), BYOK, data ownership. Differentiator |
| 4 | `recipes` | Task-based how-tos |
| 5 | `core-features` | Workspaces, terminal, chat, editor, git, tasks, jobs, triggers |
| 6 | `cli-agents` | Supported CLIs (desktop only), models, effort, resume |
| 7 | `superbots` | Bots, approval gates, budgets, handoffs. Differentiator |
| 8 | `across-devices` | Native chat and mobile shell on other devices. Differentiator |
| 9 | `memory-and-context` | Vector memory, wiki, context files, skills, rules, LocalDB Studio |
| 10 | `cloud-and-sync` | Accounts, teams & Turso, multi-device sync, conflicts, limits |
| 11 | `usage-and-cost` | Usage dashboard, rollups, token and cost accounting |
| 12 | `plugins-and-connectors` | Plugins, connectors, hooks, MCP servers |
| 13 | `integrations` | LLM providers, Telegram, OpenRouter, SuperConsole MCP server |
| 14 | `configuration` | `.superconsole/` folder, env vars, lifecycle scripts, themes |
| 15 | `reference` | HTTP trigger API, gateway endpoints, cron, database tables |
| 16 | `help` | Troubleshooting, FAQ, privacy and security, Roadmap, support |

## Source of truth

Read these before writing; never write from memory.

| File | Use it for |
| --- | --- |
| `README.md`, `PROJECT.md` | Feature list and product overview |
| `ARCHITECTURE.md`, `architecture_flow.md` | How data and sessions flow |
| `CODEBASE.md` | Which module does what |
| `CONTEXT.md`, `DESIGN_PRINCIPLES.md` | Patterns, gotchas, conventions |
| `TECH_STACK.md` | Dependencies and limits |
| `src-tauri/src/db/schema/*.rs` | Table and column names for Reference pages |

## Pages that need confirmation first

Mark these `status: needs-confirmation` and don't publish until the feature is confirmed in the running app:

- Worktrees
- Keyboard Shortcuts
- Add a Custom CLI Preset
- Connect a Device
- Export a Cost Report

## Hard rules

- Document only what the files show; ask or mark `needs-confirmation` otherwise.
- Current features only; upcoming work goes in the Roadmap page.
- When creating collection rows or posting documentation articles to BusinessKit, always bind `category_id = 'cat_32'`.
- Never sound like a developer changelog or PR review; write clean, user-centric documentation.
- One topic per page; link instead of repeating.
- State who acts, which surface (desktop, native chat, mobile shell, Telegram, HTTP), scope, and where data lives.
- Use "such as" for lists the files don't show as complete; no absolute words.
- Placeholders for secrets (`YOUR_API_KEY`); never real tokens.
- CLI agents run on desktop only; other devices use native chat and the mobile shell.
- A workspace and a project are different things; don't swap the words.
- It must read like a person wrote it: run the fact pass and the humanize pass in `SKILL.md` before saving.
