---
title: "Teams, Orgs & Projects"
subtitle: "Hierarchy, membership and role permissions"
seo_title: "Teams Orgs and Projects in SuperConsole | SuperConsole"
slug: teams-orgs-and-projects
description: "Manage team organizations, role-based access permissions, and shared repositories in SuperConsole with multi-tiered project and account hierarchy."
collection: cloud-and-sync
type: concept
order: 2
updated: 2026-10-22
status: verified
faq:
  - q: "What roles are supported in SuperConsole organizations?"
    a: "Organizations support Owner, Admin, Member, and Viewer roles, governing administrative, project creation, and read-only privileges."
  - q: "Can a user belong to multiple organizations simultaneously?"
    a: "Yes. You can switch between personal workspaces, client organizations, and company accounts without logging in and out."
  - q: "Are project environment variables visible to Viewers?"
    a: "No. Secret values and connector credentials remain masked for users with read-only Viewer permissions."
---

SuperConsole organizes collaboration through a clear three-tier hierarchy: Accounts, Organizations, and Projects. This structure separates personal scratchpads from production company codebases.

## The Scope Hierarchy

```text
┌────────────────────────────────────────────────────────┐
│ ACCOUNT (Personal Developer Identity)                  │
│ • Personal settings, default theme, private keys       │
│ • Local SQLite database & private scratchpad projects  │
└────────────────────────────────────────────────────────┘
                           │ Belongs to one or more
                           ▼
┌────────────────────────────────────────────────────────┐
│ ORGANIZATION (Team Boundary & Billing Entity)          │
│ • Shared member directory & role-based permissions     │
│ • Organization LLM keys & weekly usage quotas          │
│ • Shared Library: reusable bots, skills, and context   │
└────────────────────────────────────────────────────────┘
                           │ Contains one or more
                           ▼
┌────────────────────────────────────────────────────────┐
│ PROJECT (Workspace Repository)                         │
│ • Scoped environment variables (.env synchronization)  │
│ • Decrypted project connectors (GitHub, Linear, etc.)  │
│ • Kanban task board, audit logs, and bot definitions   │
└────────────────────────────────────────────────────────┘
```

## Organization Roles

Organizations protect shared resources through four permission levels:

| Role | Permissions | Best For |
| :--- | :--- | :--- |
| **Owner** | Full administrative control, billing quotas, delete organization, manage Admins. | Engineering founders, VP of Engineering |
| **Admin** | Invite/remove team members, manage team connectors, configure org models. | Tech leads, engineering managers |
| **Member** | Create and manage projects, execute agents, update task boards, read library bots. | Core developers, software engineers |
| **Viewer** | Read-only access to projects, tasks, and audit logs; cannot view decrypted secrets. | Product managers, external auditors |

## Managing Team Members

To invite or manage collaborators:

1. Click **Settings** on the sidebar rail and navigate to the **Organization** tab.
2. Select the **Members** section.
3. Click **Invite Member** and enter their email address.
4. Assign an organization role (**Admin**, **Member**, or **Viewer**).
5. When the user accepts the invitation, they gain access to the organization's shared repositories and team bot library.

## Project-Level Isolation

Within an organization, projects remain compartmentalized:

- An engineer assigned to `Project A` cannot view credentials or secret keys configured in `Project B` unless granted access.
- Connector credentials and API keys stay scoped to the repository where they are configured.
- Team usage aggregates at the organization tier, giving managers clear visibility into collective model expenditures.

## Content / CMS HTML Export

```html
<p>SuperConsole organizes collaboration through a clear three-tier hierarchy: Accounts, Organizations, and Projects, separating personal scratchpads from production company codebases.</p>

<h2>The Scope Hierarchy</h2>
<ul>
  <li><strong>Account (Personal Developer Identity):</strong> Personal settings, default theme, private keys, local SQLite databases, and private scratchpads.</li>
  <li><strong>Organization (Team Boundary &amp; Billing Entity):</strong> Shared member directory, role-based permissions, org LLM keys, weekly usage quotas, and shared bot libraries.</li>
  <li><strong>Project (Workspace Repository):</strong> Scoped environment variables (<code>.env</code> sync), decrypted connectors, task boards, and bot definitions.</li>
</ul>

<h2>Organization Roles</h2>
<table>
  <thead>
    <tr>
      <th>Role</th>
      <th>Permissions</th>
      <th>Recommended For</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Owner</strong></td>
      <td>Full administrative control, billing quotas, delete organization, manage Admins.</td>
      <td>Engineering founders, VP of Engineering</td>
    </tr>
    <tr>
      <td><strong>Admin</strong></td>
      <td>Invite/remove team members, manage team connectors, configure org models.</td>
      <td>Tech leads, engineering managers</td>
    </tr>
    <tr>
      <td><strong>Member</strong></td>
      <td>Create and manage projects, execute agents, update task boards, read library bots.</td>
      <td>Core developers, software engineers</td>
    </tr>
    <tr>
      <td><strong>Viewer</strong></td>
      <td>Read-only access to projects, tasks, and audit logs; cannot view decrypted secrets.</td>
      <td>Product managers, external auditors</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What roles are supported in SuperConsole organizations?" data-open="false">
    <p>Organizations support Owner, Admin, Member, and Viewer roles, governing administrative, project creation, and read-only privileges.</p>
  </div>
  <div data-type="accordion-item" data-title="Can a user belong to multiple organizations simultaneously?" data-open="false">
    <p>Yes. You can switch between personal workspaces, client organizations, and company accounts without logging in and out.</p>
  </div>
  <div data-type="accordion-item" data-title="Are project environment variables visible to Viewers?" data-open="false">
    <p>No. Secret values and connector credentials remain masked for users with read-only Viewer permissions.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/projects-and-scope/project-org-account-scope">Project, Org &amp; Account Scope</a>: Resolution hierarchy rules.</li>
  <li><a href="/docs/cloud-and-sync/cloud-overview">Cloud Overview</a>: Accounts and collaboration.</li>
  <li><a href="/docs/across-devices/switch-organizations-on-mobile">Switch Organizations on Mobile</a>: Mobile organization switching.</li>
</ul>
```
