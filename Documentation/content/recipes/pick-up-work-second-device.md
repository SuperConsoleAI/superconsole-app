---
title: "Pick Up Work on a Second Device"
subtitle: "Continue tasks on a secondary computer"
seo_title: "Pick Up Work on a Second Machine or Mac | SuperConsole"
slug: pick-up-work-second-device
description: "Pick up work on a secondary Mac using SuperConsole's multi-device sync engine, managed root folders, and file body replication via your Turso database."
collection: recipes
type: how-to
order: 15
updated: 2026-10-22
status: verified
faq:
  - q: "What happens if the secondary machine doesn't have the Git repo cloned?"
    a: "SuperConsole creates a managed root folder in application support to hold .superconsole/ files so you can chat and inspect agents without a local checkout."
  - q: "How do I relink a managed workspace to a real local folder?"
    a: "Open the workspace context menu, select Relink to Local Folder, and choose the cloned repository directory on your disk."
  - q: "Are running processes migrated automatically between machines?"
    a: "No. Active child processes remain on the host machine where they started. Configuration, files, notes and task queues synchronize."
---

You will connect a secondary Mac to your personal Turso database (`userdb`) so you can resume work with your agents, bots, skills and project settings from another computer.

## Requirements

- SuperConsole installed on both your primary Mac and secondary Mac.
- A configured Turso cloud database URL and authorization token from your primary machine.

## Steps

1. On your secondary Mac, launch SuperConsole.
2. Click **Settings** on the left navigation rail and open the **Sync** tab.
3. In the **Database URL** and **Auth Token** fields, paste the same Turso credentials configured on your primary machine.
4. Click **Connect & Enable Sync**.
5. The sync engine contacts your Turso database over Hrana and begins pulling your change feed (`sync_changes`).
6. SuperConsole provisions the local SQLite tables and downloads your replicated workspaces, agents, skills, rules and environment variables.

## Folder Linking and Managed Roots

If the physical repository is not yet cloned on your secondary machine:

- SuperConsole creates a **managed root** directory inside application support to store replicated `.superconsole/` files.
- You can inspect bot definitions, review memory notes, check inbox items, and run native chat without the repository present.
- When you clone the repository onto your secondary Mac, open the workspace context menu, click **Relink to Local Folder**, and select the local path to bind the live checkout.

## Check It Worked

In the left sidebar rail, your workspaces and projects appear with their icons and custom settings. Open the **Agents** tab; all custom SuperBots, skills and markdown memory logs created on your primary Mac are ready for execution.

## Next

- [Bring Your Own Turso (userdb)](/your-data/bring-your-own-turso): Setup and connection reference.
- [What Syncs and What Never Leaves Your Device](/your-data/what-syncs-and-what-never-leaves): Boundaries of synchronized data.
- [How Multi-Device Sync Works](/cloud-and-sync/how-multi-device-sync-works): Technical overview of the sync architecture.

## Content / CMS HTML Export

```html
<p>SuperConsole lets you pick up active work on a secondary Mac using multi-device sync, managed workspace roots, and automatic file body replication.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole installed on both your primary Mac and secondary Mac.</li>
  <li>A configured personal database URL and authorization token from your primary machine.</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Launch on Secondary Mac</h3>
    <p>On your secondary Mac, launch SuperConsole.</p>
  </div>
  <div data-step="2">
    <h3>Open Sync Settings</h3>
    <p>Click <strong>Settings</strong> on the left navigation rail and open the <strong>Sync</strong> tab.</p>
  </div>
  <div data-step="3">
    <h3>Enter Sync Credentials</h3>
    <p>Paste the same database URL and authentication token configured on your primary machine into the respective fields.</p>
  </div>
  <div data-step="4">
    <h3>Connect and Synchronize</h3>
    <p>Click <strong>Connect &amp; Enable Sync</strong>. The sync engine contacts your database and pulls down workspace configurations, agent definitions, skills, rules, and environment variables.</p>
  </div>
</div>

<h2>Managed Workspace Roots</h2>
<p>If the physical repository is not yet cloned on your secondary machine:</p>
<ul>
  <li>SuperConsole creates a <strong>managed root</strong> directory inside application support to store replicated <code>.superconsole/</code> files.</li>
  <li>You can inspect bot definitions, review memory notes, check inbox items, and run native chat without the repository present on disk.</li>
  <li>When you clone the repository onto your secondary Mac, open the workspace context menu, click <strong>Relink to Local Folder</strong>, and select the local path to bind the live checkout.</li>
</ul>

<h2>Verification</h2>
<p>In the left sidebar rail, your workspaces and projects appear with their icons and custom settings. Open the <strong>Agents</strong> tab; all custom SuperBots, skills, and markdown memory logs created on your primary Mac are ready for execution.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What if the second machine has no Git clone?" data-open="false">
    <p>SuperConsole creates a managed root folder in application support to hold <code>.superconsole/</code> files so you can chat and inspect agents without a local checkout.</p>
  </div>
  <div data-type="accordion-item" data-title="How do I relink a managed workspace to a folder?" data-open="false">
    <p>Open the workspace context menu, select Relink to Local Folder, and choose the cloned repository directory on your disk.</p>
  </div>
  <div data-type="accordion-item" data-title="Are running processes migrated between machines?" data-open="false">
    <p>No. Active child processes remain on the host machine where they started. Configuration, files, notes, and task queues synchronize.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/your-data/bring-your-own-turso">Bring Your Own Turso (userdb)</a>: Setup and connection reference.</li>
  <li><a href="/docs/your-data/what-syncs-and-what-never-leaves">What Syncs Privately</a>: Boundaries of synchronized data.</li>
  <li><a href="/docs/cloud-and-sync/how-multi-device-sync-works">How Multi-Device Sync Works</a>: Technical overview of the sync architecture.</li>
</ul>
```
