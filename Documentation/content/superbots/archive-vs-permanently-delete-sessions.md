---
title: "Archive vs. Permanently Delete Sessions"
subtitle: "Managing session lifecycle and audit retention"
seo_title: "Archive vs Delete Bot Sessions Guide | SuperConsole"
slug: archive-vs-permanently-delete-sessions
description: "Learn the difference between archiving and permanently deleting bot sessions in SuperConsole to manage workspace clutter while preserving compliance logs."
collection: superbots
type: how-to
order: 9
updated: 2026-10-22
status: verified
faq:
  - q: "What is the primary difference between archiving and deleting a session?"
    a: "Archiving hides the session from active lists while preserving message records and token data; deleting permanently removes the conversation from SQLite."
  - q: "Can I restore an archived session later?"
    a: "Yes. You can filter for archived threads in the Sessions view and click Unarchive to restore the conversation to your active list."
  - q: "Does permanently deleting a session remove its token usage from aggregate billing?"
    a: "No. High-level usage metrics and dollar costs remain in workspace aggregate tables, but all message content and attachments are erased."
---

SuperConsole provides two distinct methods for managing completed bot conversations: archiving for audit preservation and permanent deletion for disk cleanup.

## Comparing Archive and Delete

| Characteristic | Archive Session | Permanently Delete Session |
| :--- | :--- | :--- |
| **Database Effect** | Sets `is_archived = true` and records `archived_at` timestamp. | Removes rows from `chat_sessions`, `chat_messages`, and attachments. |
| **Sidebar Visibility** | Hidden from active thread lists and tab dropdowns. | Erased from all lists and views. |
| **Searchability** | Searchable under the **Archived** filter in Sessions view. | Cannot be recovered or searched. |
| **Token Audit Trail** | Preserved for compliance and project cost attribution. | Aggregate totals preserved; granular messages erased. |
| **Reversibility** | Fully reversible with one click. | Irreversible. |

## How to Archive a Session

Archiving keeps your workspace organized without losing institutional memory:

1. Open the **Sessions** view or click the options menu (`...`) on an active chat tab.
2. Select **Archive Session**.
3. The session disappears from your primary sidebar and tab strip.

To review or restore archived conversations:

1. Navigate to **Sessions** in the sidebar.
2. Toggle the filter from **Active** to **Archived**.
3. Select any thread to review past messages, diffs, and compaction logs.
4. Click **Unarchive** to return the session to your active thread list.

## How to Permanently Delete a Session

When you want to remove scratch experiments or sensitive exploratory threads:

1. Open the **Sessions** panel.
2. Locate the target session and click the trash can icon or select **Delete Permanently**.
3. Confirm the deletion prompt.

SuperConsole purges the session ID and associated message chunks from your local SQLite database file, reclaiming storage space on your drive.

## Content / CMS HTML Export

```html
<p>SuperConsole provides distinct archiving and permanent deletion workflows for bot sessions, allowing developers to organize workspace histories while maintaining audit integrity.</p>

<h2>Archiving vs. Deletion</h2>
<table>
  <thead>
    <tr>
      <th>Feature</th>
      <th>Archiving</th>
      <th>Permanent Deletion</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Visibility</strong></td>
      <td>Hidden from active session lists; visible under Archived filter.</td>
      <td>Completely removed from the interface.</td>
    </tr>
    <tr>
      <td><strong>Database Records</strong></td>
      <td>Preserved in <code>chat_sessions</code> table with archived flag.</td>
      <td>Rows purged from SQLite; associated memory vectors deleted.</td>
    </tr>
    <tr>
      <td><strong>Restorability</strong></td>
      <td>One-click restoration to active state.</td>
      <td>Irreversible; cannot be recovered.</td>
    </tr>
    <tr>
      <td><strong>Audit Trail</strong></td>
      <td>Full conversation transcript preserved for compliance.</td>
      <td>Transcripts purged; aggregate billing rollups preserved.</td>
    </tr>
  </tbody>
</table>

<h2>Managing Session Lifecycle</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Navigate to Sessions View</h3>
    <p>In your workspace sidebar, click <strong>Sessions</strong> to view your active conversational threads.</p>
  </div>
  <div data-step="2">
    <h3>Select Archive or Delete</h3>
    <p>Hover over any session item and click <strong>Archive</strong> to declutter your list, or open the context menu and choose <strong>Delete Permanently</strong>.</p>
  </div>
  <div data-step="3">
    <h3>Confirm Action</h3>
    <p>Permanent deletions require confirmation to prevent accidental loss of code snippets and conversational context.</p>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What is the difference between archiving and deleting a session?" data-open="false">
    <p>Archiving hides the session from active lists while preserving message records and token data; deleting permanently removes the conversation from SQLite.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I restore an archived session later?" data-open="false">
    <p>Yes. You can filter for archived threads in the Sessions view and click Unarchive to restore the conversation to your active list.</p>
  </div>
  <div data-type="accordion-item" data-title="Does deleting a session affect billing summaries?" data-open="false">
    <p>No. Aggregate token counts and historical billing rollups in UsageDB remain intact even after individual session transcripts are deleted.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/core-features/chat-compaction-session-logs">Chat Compaction &amp; Session Logs</a>: Storing Markdown logs on disk.</li>
  <li><a href="/docs/superbots/bot-chat-and-context-seeding">Bot Chat &amp; Context Seeding</a>: Recalling past sessions.</li>
  <li><a href="/docs/usage-and-cost/resumed-session-deltas">Resumed Session Deltas</a>: Tracking token consumption across re-runs.</li>
</ul>
```
