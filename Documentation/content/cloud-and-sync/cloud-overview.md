---
title: "Cloud Overview (Accounts, Teams & Turso)"
subtitle: "Optional cloud sync and team collaboration"
seo_title: "Cloud Overview in SuperConsole Guide | SuperConsole"
slug: cloud-overview
description: "Learn how SuperConsole Cloud connects accounts, teams, and private Turso databases to synchronize project configurations across all your devices."
collection: cloud-and-sync
type: concept
order: 1
updated: 2026-10-22
status: verified
faq:
  - q: "Is creating a cloud account mandatory to use SuperConsole?"
    a: "No. SuperConsole is local-first. You can run terminals, chat with local models, and build bots offline without creating an account."
  - q: "What does signing in to a cloud account provide?"
    a: "Signing in provides team organization workspaces, shared bot libraries, role-based access control, and cross-device database synchronization."
  - q: "How is data synced across team members?"
    a: "Team data synchronizes over encrypted Hrana database connections to your cloud database mirror, keeping keys and project metadata aligned."
---

SuperConsole is built on a local-first philosophy with an optional cloud collaboration layer. You can use the application entirely offline, or sign in to synchronize projects across devices and collaborate with your team.

## The Cloud Collaboration Model

When you choose to enable cloud features, SuperConsole connects your local SQLite engine to a distributed database mirror:

```text
┌────────────────────────────────────────────────────────┐
│ LOCAL-FIRST DESKTOP (localdb in SQLite)                │
│ • Runs PTY terminals, local compilers, and git worktrees│
│ • All changes write immediately to local disk          │
│ • Fully functional without internet connectivity       │
└────────────────────────────────────────────────────────┘
                           ▲
                           │ Encrypted Hrana Websockets
                           ▼
┌────────────────────────────────────────────────────────┐
│ CLOUD SYNCHRONIZATION (Turso Database Mirror)          │
│ • Synchronizes project definitions and task boards     │
│ • Manages organization teams and role-based permissions│
│ • Mirrors bot files (.superconsole/) across devices    │
│ • Relays inbox notifications and approval gates        │
└────────────────────────────────────────────────────────┘
```

## What Cloud Accounts Provide

Signing in to SuperConsole unlocks team coordination capabilities:

- **Organizations & Teams**: Group developers into shared organizations with Owner, Admin, Member, and Viewer roles.
- **Shared Bot Libraries**: Publish specialized SuperBots and skills to an organization library so your entire team uses identical standards.
- **Cross-Device Continuity**: Pick up tasks on a secondary laptop or mobile companion device with identical project bookmarks and task boards.
- **Encrypted Connector Credentials**: Store team API keys in encrypted project vaults, providing team members access without sharing plaintext secrets.

## Local-First Reliability

Even with cloud synchronization enabled, your workstation retains complete autonomy:

- **Zero Network Blocking**: Terminal commands, agent tool calls, and local file edits do not block waiting for cloud responses.
- **Offline Buffering**: When working offline, all database changes buffer into a local change journal.
- **Automatic Reconnection**: As soon as network connectivity restores, changes reconcile in the background using conflict-free timestamp ordering.

## Content / CMS HTML Export

```html
<p>SuperConsole is built on a local-first philosophy with an optional cloud collaboration layer, allowing you to run entirely offline or sign in to synchronize projects across devices.</p>

<h2>The Cloud Collaboration Model</h2>
<p>When you enable cloud features, SuperConsole connects your local SQLite engine to a distributed Turso database mirror:</p>
<ul>
  <li><strong>Local-First Desktop:</strong> Runs terminal PTYs, local compilers, and git worktrees with zero network blocking.</li>
  <li><strong>Cloud Synchronization:</strong> Replicates project definitions, task boards, organization memberships, bot files, and inbox approvals over encrypted Hrana websockets.</li>
</ul>

<h2>What Cloud Accounts Provide</h2>
<ul>
  <li><strong>Organizations &amp; Teams:</strong> Group engineers into shared organizations with Owner, Admin, Member, and Viewer role-based access controls.</li>
  <li><strong>Shared Bot Libraries:</strong> Publish specialized SuperBots and skills to an organization library for consistent engineering standards.</li>
  <li><strong>Cross-Device Continuity:</strong> Pick up tasks on secondary laptops or mobile companion devices with synchronized bookmarks and Kanban boards.</li>
  <li><strong>Encrypted Connector Credentials:</strong> Store team API keys in encrypted project vaults without sharing plaintext secrets.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Is creating a cloud account mandatory to use SuperConsole?" data-open="false">
    <p>No. SuperConsole is local-first. You can run terminals, chat with local models, and build bots offline without creating an account.</p>
  </div>
  <div data-type="accordion-item" data-title="What does signing in to a cloud account provide?" data-open="false">
    <p>Signing in provides team organization workspaces, shared bot libraries, role-based access control, and cross-device database synchronization.</p>
  </div>
  <div data-type="accordion-item" data-title="How is data synced across team members?" data-open="false">
    <p>Team data synchronizes over encrypted Hrana database connections to your cloud database mirror, keeping keys and project metadata aligned.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/cloud-and-sync/how-multi-device-sync-works">How Multi-Device Sync Works</a>: Technical sync architecture.</li>
  <li><a href="/docs/cloud-and-sync/teams-orgs-and-projects">Teams, Orgs &amp; Projects</a>: Organizational hierarchy and roles.</li>
  <li><a href="/docs/cloud-and-sync/working-offline">Working Offline</a>: Operating without internet access.</li>
</ul>
```
