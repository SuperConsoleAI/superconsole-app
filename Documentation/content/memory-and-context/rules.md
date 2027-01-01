---
title: "Rules"
subtitle: "Behavioral constraints and style guidelines"
seo_title: "Rules and Guidelines in SuperConsole | SuperConsole"
slug: rules
description: "Establish project-wide coding standards, boundaries, and style guidelines in SuperConsole using markdown rules and the always-apply configuration flag."
collection: memory-and-context
type: concept
order: 6
updated: 2026-10-22
status: verified
faq:
  - q: "Where are workspace rules stored on disk?"
    a: "Rules live in your repository under .superconsole/rules/*.md or as top-level AGENTS.md or GEMINI.md files."
  - q: "What does the always-apply flag do for a rule?"
    a: "When always-apply is enabled, SuperConsole injects the rule content directly into the system prompt for active interactions."
  - q: "How do Rules differ from Skills?"
    a: "Rules define persistent behavioral constraints and style standards, while Skills define procedural, multi-step workflows."
---

SuperConsole Rules establish persistent coding guidelines, safety constraints, and architectural boundaries that govern how AI models generate code and execute terminal tools.

## Rule Storage Locations

Rules reside inside your repository as markdown files:

```text
.superconsole/rules/
├── typescript-standards.md    # Strict typing, interface conventions
├── git-workflow.md            # Branch naming and commit message format
├── testing-policy.md          # Unit test coverage requirements
└── security-boundaries.md     # Input validation and secret handling
```

SuperConsole also detects standalone rule files located at the workspace root, including `AGENTS.md` and `GEMINI.md`.

## Anatomy of a Rule File

Rules contain concise, unambiguous instructions:

```markdown
---
name: "TypeScript Standards"
always_apply: true
description: "Enforces strict typing, interface naming, and export standards."
---

# TypeScript Standards

- Avoid using `any`; use `unknown` with type narrowing when types are dynamic.
- Prefer `interface` over `type` for object shape declarations.
- Name React component props interfaces `<ComponentName>Props`.
- Do not use default exports; use named exports for all functions and modules.
```

## The Always-Apply Mechanism

SuperConsole supports two application modes for rules:

1. **Always-Apply Enabled (`always_apply: true`)**:
   - SuperConsole appends the rule content directly to the `# Rules` section of the system prompt on active conversational turns and headless routines.
   - Recommended for high-priority standards such as package manager enforcement, branch naming rules, or critical security checks.
2. **On-Demand Discovery (`always_apply: false`)**:
   - The rule name and description are indexed, allowing agents to retrieve guidelines when relevant to a specific task.
   - Recommended for specialized guidelines, such as database migration syntax or documentation formatting.

## Comparing Rules and Skills

| Attribute | Rules | Skills |
| :--- | :--- | :--- |
| **Primary Intent** | Constraints, policies, and boundaries | Multi-step procedures and executable tasks |
| **Typical Content** | "Use pnpm, not npm"; "Validate all user inputs" | Scripts, CLI cheat-sheets, deployment runbooks |
| **Injection Mode** | Seeded directly into system context via `always_apply` | Loaded on demand via `skill_view` |

## Content / CMS HTML Export

```html
<p>Rules enforce behavioral guidelines, coding conventions, and architectural guardrails across all AI interactions within a repository.</p>

<h2>Rules vs. Skills</h2>
<table>
  <thead>
    <tr>
      <th>Attribute</th>
      <th>Rules</th>
      <th>Skills</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Primary Purpose</strong></td>
      <td>Negative constraints, styling policies, and security guardrails.</td>
      <td>Multi-step workflows, scripts, and procedural tasks.</td>
    </tr>
    <tr>
      <td><strong>Example</strong></td>
      <td>"Always use pnpm; never commit .env files; validate input schemas."</td>
      <td>"Deploy staging container; audit database migrations; run load tests."</td>
    </tr>
    <tr>
      <td><strong>Loading Mode</strong></td>
      <td>Injected directly into system prompt via <code>always_apply: true</code>.</td>
      <td>Discovered and loaded on demand via <code>skill_view</code>.</td>
    </tr>
  </tbody>
</table>

<h2>Rule Configuration</h2>
<p>Rules are defined in <code>.superconsole/rules/&lt;rule-name&gt;.md</code> with YAML frontmatter specifying application policies:</p>
<pre data-filename=".superconsole/rules/typescript-strict.md"><code>---
name: "TypeScript Strict Mode"
always_apply: true
description: "Enforces strict typing and forbids the use of 'any'."
---

Always use explicit return types on exported functions. Never use 'any'.</code></pre>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Where are rules stored in a workspace?" data-open="false">
    <p>Rules live in your repository folder under .superconsole/rules/ as markdown files with YAML frontmatter.</p>
  </div>
  <div data-type="accordion-item" data-title="What does always_apply do?" data-open="false">
    <p>When always_apply is set to true, the rule body is injected into every agent prompt; when false, it is discovered on demand.</p>
  </div>
  <div data-type="accordion-item" data-title="Can rules be scoped to specific projects?" data-open="false">
    <p>Yes. Rules can reside in the project .superconsole/rules/ directory or inherit from organization-wide settings.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/memory-and-context/skills">Skills</a>: Procedural agent capabilities.</li>
  <li><a href="/docs/projects-and-scope/project-org-account-scope">Project, Org &amp; Account Scope</a>: Resolution hierarchy rules.</li>
  <li><a href="/docs/configuration/the-superconsole-directory">The .superconsole/ Directory</a>: Directory layout.</li>
</ul>
```
