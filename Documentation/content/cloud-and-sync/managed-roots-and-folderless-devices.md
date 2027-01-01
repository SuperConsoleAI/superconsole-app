---
title: "Managed Roots & Folderless Devices"
subtitle: "Virtual repository trees on mobile and tablets"
seo_title: "Managed Roots and Folderless Devices | SuperConsole"
slug: managed-roots-and-folderless-devices
description: "Learn how SuperConsole supports folderless mobile devices using managed roots and database-backed file bodies to browse and edit repositories without a disk."
collection: cloud-and-sync
type: concept
order: 6
updated: 2026-10-22
status: verified
faq:
  - q: "What is a folderless device in SuperConsole?"
    a: "A folderless device is a smartphone, tablet, or web client that interacts with projects without cloning the repository to a local hard drive."
  - q: "How do folderless devices access project markdown files?"
    a: "SuperConsole mirrors file contents inside the file_bodies database table, creating a virtual file tree accessible without filesystem storage."
  - q: "When I edit a file on mobile, how does it reach the desktop disk?"
    a: "Your edit syncs to your Turso database mirror. Your desktop instance detects the update and writes the new content directly to the physical file."
---

SuperConsole allows you to review, edit, and manage repository files from mobile phones, tablets, and lightweight machines that do not have local git clones or compilers installed.

## The Folderless Computing Challenge

Standard developer tools assume access to a POSIX filesystem with a local `git clone`. On mobile phones or tablets, however:

- Sandboxed mobile operating systems restrict arbitrary filesystem writes.
- Mobile storage is limited, making it impractical to clone large repositories and `node_modules` folders.
- Compilers, linters, and language servers cannot execute natively.

SuperConsole resolves this using **Managed Roots** and virtual database file trees.

## How Managed Roots Operate

Instead of requiring a local directory on disk, folderless devices store and read project files through the database:

```text
┌────────────────────────────────────────────────────────┐
│ DESKTOP WORKSTATION (Physical Root)                    │
│ • Local repository at `/Users/alex/projects/my-api/`   │
│ • Edits write to physical files on the drive           │
│ • Background watcher updates `file_bodies` in SQLite   │
└────────────────────────────────────────────────────────┘
                           ▲
                           │ Encrypted Database Sync
                           ▼
┌────────────────────────────────────────────────────────┐
│ MOBILE DEVICE (Managed Virtual Root)                   │
│ • No local git clone or filesystem path required       │
│ • Reads and writes virtual tree via `file_bodies`      │
│ • Inspects wiki pages, bot SOUL.md files, and diffs    │
└────────────────────────────────────────────────────────┘
```

## The `file_bodies` Table

On folderless devices, files in `.superconsole/` (including bot configurations, skills, rules, and memory entries) are mapped to rows in the `file_bodies` table:

- **`rel_path`**: Relative repository path (such as `agents/reviewer/SOUL.md`).
- **`body`**: Text content of the file.
- **`kind`**: Asset classification (such as `bot-file`, `skill`, or `wiki`).
- **`owner`**: Originating device or bot identifier.

Large files are chunked into sequential rows to maintain database throughput and comply with sync row limits.

## Editing Files from Mobile to Disk

When you update a bot definition or wiki page on your phone:

1. You edit the markdown text in the mobile interface and tap **Save**.
2. The mutation updates `file_bodies` and appends a record to the sync journal.
3. The change propagates to your Turso cloud mirror.
4. Your desktop workstation receives the sync event.
5. The desktop core writes the updated text directly to the physical file on your Mac's drive, updating your git working directory automatically.

## Content / CMS HTML Export

```html
<p>SuperConsole enables smartphones, tablets, and web companion clients to inspect and edit repository files without cloning Git repositories to local hardware.</p>

<h2>Managed Roots Architecture</h2>
<p>Traditional developer tools require a physical hard drive with a cloned Git folder. SuperConsole bridges this gap for folderless mobile devices using database-backed file mirrors:</p>
<ul>
  <li><strong>Database File Bodies:</strong> File contents for <code>.superconsole/</code> markdown files, tasks, and wiki pages replicate into the <code>file_bodies</code> table.</li>
  <li><strong>Virtual File Trees:</strong> Mobile companion clients construct virtual repository directories directly from database records.</li>
  <li><strong>Seamless Desktop Sync:</strong> Edits made on mobile commit to <code>file_bodies</code>, prompting your desktop workstation to write modifications directly to disk.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What is a folderless device in SuperConsole?" data-open="false">
    <p>A folderless device is a smartphone, tablet, or web client that interacts with projects without cloning the repository to a local hard drive.</p>
  </div>
  <div data-type="accordion-item" data-title="How do folderless devices access project markdown files?" data-open="false">
    <p>SuperConsole mirrors file contents inside the file_bodies database table, creating a virtual file tree accessible without filesystem storage.</p>
  </div>
  <div data-type="accordion-item" data-title="When I edit a file on mobile, how does it reach disk?" data-open="false">
    <p>The mobile edit syncs via userdb to your connected desktop workstation, which writes the updated content to your physical repository worktree.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/across-devices/tasks-diffs-environments-on-mobile">Tasks &amp; Environments on Mobile</a>: Mobile file tools.</li>
  <li><a href="/docs/across-devices/how-multi-device-works">How Multi-Device Works</a>: Cross-device design.</li>
  <li><a href="/docs/cloud-and-sync/sync-modes">Sync Modes</a>: Mode S file body rules.</li>
</ul>
```
