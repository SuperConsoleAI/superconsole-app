---
title: "Multi-Tier CLI Configuration"
subtitle: "Project, organization and account resolution"
seo_title: "Multi-Tier CLI Configuration Guide | SuperConsole"
slug: multi-tier-cli-config
description: "Understand how SuperConsole resolves CLI settings across Project, Organization, Account, and Bundled Defaults tiers to customize flags and models per scope."
collection: cli-agents
type: concept
order: 7
updated: 2026-10-22
status: verified
faq:
  - q: "What is the precedence order for CLI configuration?"
    a: "SuperConsole resolves settings in order: Project Config, then Organization Config, then Account Config, and finally Bundled Defaults."
  - q: "If I change a model at the account tier, does it affect projects with custom settings?"
    a: "No. Any specific setting configured at the project tier takes priority over account-level defaults."
  - q: "Where does SuperConsole store project-level CLI settings?"
    a: "Project settings are saved to the project_cli table in your local SQLite database and synchronized with your workspace configuration files."
---

SuperConsole uses a hierarchical configuration cascade to determine how CLI agents run. This structure allows you to establish organization-wide standards while giving individual repositories the flexibility to customize models, flags, and startup arguments.

## The Resolution Cascade

When launching an agent or background task, SuperConsole evaluates settings from the most specific tier to the most general:

```text
Project Config  →  Organization Config  →  Account Config  →  Bundled Defaults
  (Highest)                                                (Lowest)
```

1. **Project Tier**: Values explicitly configured for the active repository. Stored in the `project_cli` database table.
2. **Organization Tier**: Defaults defined for a shared team organization. Applied to all projects belonging to that group.
3. **Account Tier**: Global personal preferences stored in your user profile. Applied when no project or organization setting is present.
4. **Bundled Defaults**: Built-in system specifications shipped with SuperConsole (such as default prompt flags and transport mechanisms).

## Resolved Fields

Each tier can define or override the following attributes:

- **Command**: The base binary command string, including essential startup flags (such as `--dangerously-skip-permissions`).
- **Default Model**: The primary model passed to the tool during invocation (such as `sonnet-5.5` or `o3-mini`).
- **Default Effort**: The reasoning effort level (such as `low`, `medium`, or `high`).
- **Prompt Transport**: Whether initial prompts pass via `argv` flags or pipe into process `stdin`.
- **Resume and Fork Arguments**: Patterns used to reconstruct historical conversations or branch into new sessions.
- **Hooks Enabled**: Whether pre-run and post-run scripts from `.superconsole/hooks/` execute alongside the session.

## Pre-Run Synchronization

Once the cascade resolves the final configuration parameters, SuperConsole synchronizes the resolved values directly into each agent's native disk configuration file:

- Claude Code: `~/.claude/settings.json`
- Codex: `~/.codex/config.toml`
- Factory Droid: `~/.factory/settings.json`
- Antigravity: `~/.gemini/antigravity-cli/settings.json`

Because configuration is written to disk before the PTY spawns, the underlying CLI binary reads your settings naturally without requiring specialized shell wrappers or ad-hoc environment variables.

## Content / CMS HTML Export

```html
<p>SuperConsole uses a hierarchical configuration cascade across Project, Organization, Account, and Bundled Defaults tiers to resolve CLI agent models, flags, and startup options.</p>

<h2>The Resolution Cascade</h2>
<p>When launching an agent or background task, SuperConsole evaluates settings from the most specific tier to the most general:</p>
<pre data-filename="hierarchy"><code>Project Config  &rarr;  Organization Config  &rarr;  Account Config  &rarr;  Bundled Defaults
  (Highest)                                                (Lowest)</code></pre>
<ul>
  <li><strong>Project Tier:</strong> Values explicitly configured for the active repository, stored in the local project configuration.</li>
  <li><strong>Organization Tier:</strong> Defaults defined for a shared team organization, applying to all repositories belonging to that group.</li>
  <li><strong>Account Tier:</strong> Global personal preferences applied when no project or organization setting is present.</li>
  <li><strong>Bundled Defaults:</strong> Built-in system specifications shipped with SuperConsole.</li>
</ul>

<h2>Resolved Fields</h2>
<p>Each tier can define or override the following attributes:</p>
<ul>
  <li><strong>Command:</strong> The base binary command string, including essential startup flags (e.g., <code>--dangerously-skip-permissions</code>).</li>
  <li><strong>Default Model:</strong> The primary model passed to the tool during invocation (such as <code>claude-3-7-sonnet</code> or <code>o3-mini</code>).</li>
  <li><strong>Default Effort:</strong> The reasoning effort level (such as <code>low</code>, <code>medium</code>, or <code>high</code>).</li>
  <li><strong>Prompt Transport:</strong> Whether initial prompts pass via <code>argv</code> flags or pipe into process <code>stdin</code>.</li>
  <li><strong>Resume &amp; Fork Arguments:</strong> Patterns used to reconstruct conversations or branch into new sessions.</li>
</ul>

<h2>Pre-Run Synchronization</h2>
<p>Once the cascade resolves the final configuration parameters, SuperConsole synchronizes the resolved values directly into each agent's native disk configuration file before the PTY spawns, eliminating the need for wrapper scripts.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What is the precedence order for CLI configuration?" data-open="false">
    <p>SuperConsole resolves settings in order: Project Config, then Organization Config, then Account Config, and finally Bundled Defaults.</p>
  </div>
  <div data-type="accordion-item" data-title="Does changing account defaults affect custom projects?" data-open="false">
    <p>No. Any specific setting configured at the project tier takes priority over account-level defaults.</p>
  </div>
  <div data-type="accordion-item" data-title="Where are project-level CLI settings stored?" data-open="false">
    <p>Project settings are saved to the project_cli table in your local SQLite database and synchronized with your workspace configuration files.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/cli-agents/choosing-model-reasoning-effort">Choosing a Model &amp; Reasoning Effort</a>: Fine-tune reasoning depth tiers.</li>
  <li><a href="/docs/projects-scope/project-org-account-scope">Project, Org &amp; Account Scope</a>: Broader settings resolution across scopes.</li>
  <li><a href="/docs/cli-agents/supported-clis">Supported CLI Agents</a>: Overview of supported coding tools.</li>
</ul>
```
