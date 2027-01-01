---
title: "Tasks"
subtitle: "Track repository tasks and agent actions"
seo_title: "Tasks Management in Workspace Projects | SuperConsole"
slug: tasks
description: "Create, assign, and track engineering tasks in SuperConsole. Agents can read task lists, update statuses, and log completed work to your project database."
collection: core-features
type: concept
order: 9
updated: 2026-10-22
status: verified
faq:
  - q: "Can autonomous bots create and update tasks?"
    a: "Yes. SuperBots can query the tasks table, create subtasks for ongoing workflows, and mark items complete as work finishes."
  - q: "Where are tasks stored?"
    a: "Tasks are stored in the tasks table inside your local SQLite database, scoped to the active workspace and project."
  - q: "Can I manage tasks from my mobile companion device?"
    a: "Yes. The mobile companion shell includes a dedicated Tasks view for inspecting task details, descriptions and completion statuses."
---

SuperConsole includes a built-in task management system scoped to your project, allowing developers and autonomous agents to coordinate work.

## How Tasks Function

Tasks in SuperConsole serve as actionable work items linked directly to your repository:

- **Database-Backed**: Stored in the `tasks` SQLite table and indexed by workspace and project ID.
- **Agent Coordination**: When a SuperBot or router agent plans a multi-step objective, it can break the work down into structured tasks.
- **Cross-Surface Availability**: View and edit tasks from the desktop workspace, the mobile companion shell, or through slash commands in chat.

## Creating and Managing Tasks

1. In your workspace header or sidebar, click the **Tasks** button.
2. The Tasks view displays current items grouped by status (**To Do**, **In Progress**, **Done**).
3. Click **New Task** to open the task creation form:
   - **Title**: Enter a concise summary of the objective.
   - **Description**: Add technical requirements, reproduction steps or target file paths.
   - **Assignee**: Assign the task to yourself or a specific SuperBot.
   - **Priority**: Set an urgency tier (Low, Medium, High).
4. Click **Create Task**.

## Agent Automation

Autonomous agents interact with tasks using built-in tool calls:

- Agents read pending tasks when started in auto mode to determine what needs attention.
- When an agent starts a task, it updates the status to `In Progress`.
- Upon creating a git commit or finishing a code change, the agent updates the task to `Done` and writes a summary of changes into the task log.

## Next

- [Inbox](/core-features/inbox): Review job results and completed task summaries.
- [What are SuperBots?](/superbots/what-are-superbots): Coordinate autonomous agent workflows.
- [Tasks, Diffs & Environments on Mobile](/across-devices/tasks-diffs-environments-mobile): Mobile task management.

## Content / CMS HTML Export

```html
<p>SuperConsole includes a built-in task management system scoped to your project, allowing developers and autonomous agents to coordinate work.</p>

<h2>How Tasks Function</h2>
<p>Tasks in SuperConsole serve as actionable engineering work items linked directly to your repository:</p>
<ul>
  <li><strong>Database-Backed:</strong> Stored in the <code>tasks</code> SQLite table and indexed by workspace and project ID.</li>
  <li><strong>Agent Coordination:</strong> When a SuperBot plans a multi-step objective, it breaks work down into structured task records.</li>
  <li><strong>Cross-Surface Availability:</strong> View and manage tasks from the desktop workspace, mobile companion shell, or chat slash commands.</li>
</ul>

<h2>Managing Tasks</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Tasks View</h3>
    <p>In your workspace header or sidebar, click the <strong>Tasks</strong> button to view items grouped by status (<strong>To Do</strong>, <strong>In Progress</strong>, <strong>Done</strong>).</p>
  </div>
  <div data-step="2">
    <h3>Create New Task</h3>
    <p>Click <strong>New Task</strong> and specify title, technical requirements, target file paths, assignee (user or SuperBot), and priority tier.</p>
  </div>
  <div data-step="3">
    <h3>Automated Execution</h3>
    <p>Assigned agents pick up pending tasks in auto mode, update statuses to <code>In Progress</code>, and mark them <code>Done</code> with completion summaries.</p>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Can autonomous bots create and update tasks?" data-open="false">
    <p>Yes. SuperBots can query the tasks table, create subtasks for ongoing workflows, and mark items complete as work finishes.</p>
  </div>
  <div data-type="accordion-item" data-title="Where are tasks stored?" data-open="false">
    <p>Tasks are stored in the tasks table inside your local SQLite database, scoped to the active workspace and project.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I manage tasks from my mobile companion device?" data-open="false">
    <p>Yes. The mobile companion shell includes a dedicated Tasks view for inspecting task details, descriptions, and completion statuses.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/core-features/inbox">Inbox</a>: Review job results and completed task summaries.</li>
  <li><a href="/docs/superbots/what-are-superbots">What are SuperBots?</a>: Coordinate autonomous agent workflows.</li>
  <li><a href="/docs/across-devices/tasks-diffs-environments-on-mobile">Tasks, Diffs &amp; Environments on Mobile</a>: Mobile task management.</li>
</ul>
```
