---
title: "Skills"
subtitle: "Modular workflows and executable agent instructions"
seo_title: "Skills and Modular Workflows in SuperConsole | SuperConsole"
slug: skills
description: "Extend agent capabilities in SuperConsole with Skills: modular folders of instructions, scripts, and examples discovered on demand via the skill_view tool."
collection: memory-and-context
type: concept
order: 5
updated: 2026-10-22
status: verified
faq:
  - q: "What files are required to define a skill?"
    a: "Skills require a SKILL.md file containing YAML frontmatter with a name and description, followed by detailed markdown instructions."
  - q: "Are entire skill instructions loaded into active prompts?"
    a: "No. The system prompt only lists skill names and summaries. Agents fetch full instructions on demand using the skill_view tool."
  - q: "Can an agent create a new skill automatically?"
    a: "An agent can propose a skill using propose_skill, which generates an approval card in your inbox before creating the directory."
---

Skills are modular packages of instructions, scripts, and reference patterns that extend agent capabilities for specialized development workflows.

## Skill Directory Structure

Skills reside in `.superconsole/skills/<skill-name>/` or `.agents/skills/<skill-name>/`:

```text
.superconsole/skills/db-migrate/
├── SKILL.md          # Primary instructions and YAML frontmatter (Required)
├── scripts/          # Helper utilities or migration verification scripts
├── examples/         # Example migration files and rollback patterns
└── references/       # ORM documentation and database conventions
```

## Anatomy of a `SKILL.md` File

Each skill includes a `SKILL.md` file with standard YAML frontmatter:

```markdown
---
name: "db-migrate"
description: "Run and verify schema migrations safely across Postgres test containers."
---

# Database Migration Workflow

When performing database migrations:

1. Inspect unapplied migration files in `migrations/`.
2. Start the local test database via `docker compose up -d postgres`.
3. Apply migrations using `npm run migrate:up`.
4. Verify schema parity using `npm run migrate:status`.
5. Roll back the latest migration to verify rollback idempotency.
```

## Token-Efficient On-Demand Loading

Rather than loading all skill instructions into system context, SuperConsole uses a two-tier discovery model:

1. **Prompt Manifest**: The system prompt seeds only the name and one-line description of active skills:
   ```text
   # Skills available
   - db-migrate: Run and verify schema migrations safely across Postgres test containers.
   - git-review: Guidelines and checklist for auditing git branches.

   Fetch full instructions with skill_view when needed.
   ```
2. **On-Demand Retrieval**: When an agent determines that a task requires migration expertise, it calls `skill_view(skill="db-migrate")` to retrieve the full instructional body.

## Proposing New Skills via `propose_skill`

When an agent notices a complex, recurring workflow during development, it can propose formalizing the process into a skill:

```json
{
  "name": "e2e-playwright",
  "content": "---\nname: e2e-playwright\ndescription: Run and debug Playwright browser tests.\n---\n..."
}
```

SuperConsole intercepts the proposal and posts an approval item to your **Inbox**. Upon approval, the directory and `SKILL.md` file are created in your workspace.

## Content / CMS HTML Export

```html
<p>Skills represent reusable, specialized agent workflows and procedural checklists defined as structured Markdown files within your repository.</p>

<h2>Skill Anatomy &amp; Frontmatter</h2>
<p>Skills live inside <code>.superconsole/skills/&lt;skill-name&gt;/SKILL.md</code> and follow a standardized format:</p>
<pre data-filename=".superconsole/skills/deploy/SKILL.md"><code>---
name: "Production Deployment"
description: "Builds production containers, validates health checks, and triggers canary deployments."
tools:
  - "shell"
  - "connector_request"
---

# Deployment Procedure

1. Verify all unit tests pass with `npm test`.
2. Build the Docker container.
3. Validate staging endpoint response.</code></pre>

<h2>Discovery and Execution</h2>
<p>Agents inspect available project capabilities via <code>skill_list</code> and load complete procedural instructions via <code>skill_view</code> only when invoked, conserving context tokens during routine queries.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Where do skills live in SuperConsole?" data-open="false">
    <p>Skills reside in your project workspace under .superconsole/skills/&lt;name&gt;/SKILL.md and can be tracked in git.</p>
  </div>
  <div data-type="accordion-item" data-title="How do agents invoke a skill?" data-open="false">
    <p>Agents discover skills using skill_list and inspect procedural steps using skill_view when task requirements match the skill description.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I invoke skills manually via slash commands?" data-open="false">
    <p>Yes. Type /skill &lt;name&gt; in the native chat composer or terminal command bar to run a specialized workflow.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/memory-and-context/rules">Rules</a>: Contrasting skills with behavioral policies.</li>
  <li><a href="/docs/core-features/slash-commands">Slash Commands</a>: Fast operational shortcuts.</li>
  <li><a href="/docs/projects-and-scope/library-reusable-agents-skills-context">Skill Library</a>: Sharing skills across teams.</li>
</ul>
```
