---
title: "Library: Reusable Agents, Skills & Context Across Projects"
subtitle: "Central library for your cross-project assets"
seo_title: "SuperConsole Library: Reusable Assets | SuperConsole"
slug: library-reusable-agents-skills-context
description: "Store reusable skills, bot templates, and context files in your personal account library, and import them into any project without altering the originals."
collection: projects-and-scope
type: concept
order: 10
updated: 2026-10-22
status: verified
faq:
  - q: "What is the Library in SuperConsole?"
    a: "The Library is an account-level collection of reusable skills, agent templates and context documents stored on your machine and available to any project."
  - q: "What happens when I add a library skill to a project?"
    a: "SuperConsole copies the skill folder into the project's .superconsole/skills/ directory, allowing you to edit it locally without modifying the shared library copy."
  - q: "Can organizations share a common skill library?"
    a: "Yes. An organization can attach references to global library skills so all team projects have access to approved capabilities."
---

The SuperConsole Library is a personal repository of reusable skills, bot templates and context files stored at account level on your machine.

## How the Library Works

Instead of recreating the same tools, coding rules and specialist bots for every repository, you can store them in your personal library. Assets in the library remain available across all workspaces on your computer.

When you attach a library skill to a project, SuperConsole copies the asset into the workspace's `.superconsole/skills/` directory. Edits made inside that project remain isolated to that codebase and do not alter the master copy in your library.

## What You Can Store in the Library

- **Reusable Skills**: Specialized workflows and tool scripts (`SKILL.md`) that you frequently use across different projects (such as deployment scripts, security linters or API generators).
- **Bot Templates**: Standardized SuperBot identities with pre-configured behavior guidelines (`SOUL.md`) and tool permissions.
- **Context Templates**: General reference documents, architecture checklists and company coding standards that can be attached to new projects.

## Library Levels

SuperConsole handles library assets across three operational tiers:

- **Account Library**: Your machine-global collection. You can browse, install and create library items using `list_skill_library` and `install_library_skill_global`.
- **Organization References**: Shared pointers established at organization level. Team administrators can attach approved library skills so new projects start with standard toolsets.
- **Project Copies**: The physical files copied into the workspace. Because they live inside `.superconsole/`, they can be modified for that repository and tracked in version control.

## Accessing the Library

To browse or add assets from your library:

1. Open your workspace and open the **Agents** or **Skills** view from the navigation bar.
2. Select the **Library** or **Browse Library** tab.
3. Review available skills and agent templates.
4. Click **Add to project** to copy the selected item into your current workspace.

## Next

- [Project-Level Skills, Memory, Wiki & Context](/projects-and-scope/project-level-skills-memory-wiki-context): How assets function inside a project.
- [Browse & Install Plugins](/plugins-and-connectors/browse-install-plugins): Discover community plugins and MCP bundles.
- [Skills](/memory-and-context/skills): Learn how to author custom agent skills.
