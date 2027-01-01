---
title: "Project-Level Skills, Memory, Wiki & Context"
subtitle: "Knowledge and tools for a single repository"
seo_title: "Project Skills Memory Wiki and Context | SuperConsole"
slug: project-level-skills-memory-wiki-context
description: "Store vector memory, markdown wikis, context files, and agent skills at project level so your coding agents have accurate knowledge of your codebase."
collection: projects-and-scope
type: concept
order: 4
updated: 2026-10-22
status: verified
faq:
  - q: "Where does project vector memory live?"
    a: "Vector embeddings live in the memory_vectors SQLite table on your local machine, tagged with the project ID for fast in-memory cosine similarity search."
  - q: "Can agents edit the project wiki?"
    a: "Yes. Agents with appropriate permissions can propose or commit updates to markdown files in the project wiki directory."
  - q: "How do project skills differ from account library skills?"
    a: "Account skills are shared templates stored globally on your machine. Adding one to a project copies it into .superconsole/skills/ so you can customize it for that repository."
---

SuperConsole organizes agent knowledge into four project-level assets: skills, vector memory, a project wiki and on-demand context files.

## Project Skills

Skills are modular capability folders placed in `.superconsole/skills/<skill_name>/`. Each skill contains a `SKILL.md` instruction file and can include helper scripts or reference documents.

When you add a skill from your account library, SuperConsole copies the files into the project. This allows you or an agent to tailor instructions to the repository without modifying the shared library copy.

## Project Memory

SuperConsole provides two layers of project memory:

- **Markdown memory notes**: A human-readable `.superconsole/MEMORY.md` file holding high-level decisions, architecture notes and workflow preferences.
- **Semantic vector memory**: Sub-millisecond retrieval powered by a pure-Rust vector engine in SQLite (`memory_vectors`). Embeddings are tagged with your project ID so semantic searches return results only from the current codebase.

## Project Wiki

The project wiki holds reference documentation and domain knowledge in `.superconsole/wiki/`.

Unlike static README files, the wiki is structured for autonomous agents. Agents can read wiki articles to understand project architecture, or use wiki tools to document new subsystems and update existing guides as the code changes.

## Context Files

Context files are curated documents referenced in `.superconsole/context/`. When you start a chat or trigger an agent task, relevant context files can be injected directly into the system prompt. This gives the agent immediate background without requiring manual copy-pasting.

## Next

- [Memory Overview](/memory-and-context/memory-overview): How memory systems function across the app.
- [Vector Memory (RAG)](/memory-and-context/vector-memory-rag): Technical details on the vector store.
- [Library: Reusable Agents, Skills & Context Across Projects](/projects-and-scope/library-reusable-agents-skills-context): Reusing assets across repositories.
