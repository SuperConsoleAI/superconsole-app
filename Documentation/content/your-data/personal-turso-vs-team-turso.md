---
title: "Personal Turso vs Team Turso"
subtitle: "Comparing private userdb and shared team sync"
seo_title: "Personal Turso vs Team Turso Databases | SuperConsole"
slug: personal-turso-vs-team-turso
description: "Compare private personal Turso databases with team-hosted Turso sync in SuperConsole. Choose between solo multi-device replication and team collaboration."
collection: your-data
type: concept
order: 7
updated: 2026-10-22
status: verified
faq:
  - q: "Can I use both personal Turso and team sync at the same time?"
    a: "Yes. Your personal Turso instance mirrors your local database across your private devices, while team organizations sync shared project assets through the central cloud layer."
  - q: "Does a team member get access to my personal Turso database?"
    a: "No. Your personal userdb credentials stay local to your machines. Team members only access repositories and settings within the shared organization."
  - q: "Who pays for the Turso database hosting?"
    a: "For personal userdb, you connect your own free or paid Turso account. For team organizations, database hosting is managed through the platform plan."
---

SuperConsole supports two distinct database sync patterns: a private personal Turso database (`userdb`) for multi-device sync, and team-managed organizations for team collaboration.

## Personal Turso (userdb)

Personal Turso is a Bring Your Own Database (BYODB) connection intended for a single developer working across multiple machines:

- **Purpose**: Mirrors your personal `superconsole.db` across your Mac, secondary computers and mobile companion shell.
- **Ownership**: You register the database on your own Turso account. You control the authentication tokens and database location.
- **Scope**: Replicates all syncable tables, including personal environment variables, custom bots, local job definitions and scratchpad notes.
- **Privacy**: No team member or central administrator has access to your `userdb` credentials.
- **Cost**: Uses Turso's free tier (5 GB storage, 500 databases, 1B reads/month) with zero subscription fees.

## Team Turso (Central Organization)

Team Turso is managed through the central platform layer (`centraldb`) and account authentication:

- **Purpose**: Synchronizes shared project configurations, team environment variables and shared connector credentials among multiple developers.
- **Access Control**: Role-based permissions via `org_members` and `project_members`. Members log in using team email invitations.
- **Separation**: Opens in an isolated desktop window labeled with `org-<id>`, keeping team projects and tab strips separated from your personal workspaces.
- **Coordination**: Provides a shared catalog for internal plugins, approved agent definitions and team usage rollups.

## Key Differences

| Feature | Personal Turso (`userdb`) | Team Turso (Organization) |
| --- | --- | --- |
| Account type | Your personal Turso account | Team organization membership |
| Intended user | Individual developer | Multi-seat engineering team |
| Setup step | Enter database URL and token in Settings | Accept email invite and sign in |
| Workspace isolation | Mirrors all personal workspaces | Scoped to team projects |
| Data location | In your private Turso cloud instance | In hosted team database |

## Frequently Asked Questions

### Can I use both personal Turso and team sync at the same time?
Yes. Your personal Turso instance mirrors your local database across your private devices, while team organizations sync shared project assets through the central cloud layer.

### Does a team member get access to my personal Turso database?
No. Your personal userdb credentials stay local to your machines. Team members only access repositories and settings within the shared organization.

### Who pays for the Turso database hosting?
For personal userdb, you connect your own free or paid Turso account. For team organizations, database hosting is managed through the platform plan.

## Next

- [Bring Your Own Turso (userdb)](/your-data/bring-your-own-turso): Set up your private replica database.
- [Teams, Orgs & Projects](/cloud-and-sync/teams-orgs-projects): Configure team organization memberships.
- [Share a Project with Your Team](/projects-and-scope/share-project-with-team): Practical workflows for team projects.

## Content / CMS HTML Export

```html
<p>SuperConsole supports two distinct database sync patterns: a private personal Turso database for multi-device sync, and team-managed organizations for collaborative projects.</p>

<h2>Personal Turso (userdb)</h2>
<p>Personal Turso is a Bring Your Own Database (BYODB) connection intended for a single developer working across multiple machines:</p>
<ul>
  <li><strong>Purpose:</strong> Mirrors your personal database across your Mac, secondary computers, and mobile companion shell.</li>
  <li><strong>Ownership:</strong> You register the database on your own Turso account. You control the authentication tokens and database location.</li>
  <li><strong>Scope:</strong> Replicates all syncable tables, including personal environment variables, custom bots, local job definitions, and scratchpad notes.</li>
  <li><strong>Privacy:</strong> No team member or central administrator has access to your private database credentials.</li>
  <li><strong>Cost:</strong> Uses Turso's free tier (5 GB storage, 500 databases, 1B reads/month) with zero subscription fees.</li>
</ul>

<h2>Team Turso (Central Organization)</h2>
<p>Team Turso is managed through the central platform layer and account authentication:</p>
<ul>
  <li><strong>Purpose:</strong> Synchronizes shared project configurations, team environment variables, and shared connector credentials among multiple developers.</li>
  <li><strong>Access Control:</strong> Role-based permissions manage project access. Members log in using team email invitations.</li>
  <li><strong>Separation:</strong> Opens in an isolated desktop window labeled with your organization identifier, keeping team projects and tab strips separated from your personal workspaces.</li>
  <li><strong>Coordination:</strong> Provides a shared catalog for internal plugins, approved agent definitions, and team usage rollups.</li>
</ul>

<h2>Key Differences</h2>
<table>
  <thead>
    <tr>
      <th>Feature</th>
      <th>Personal Turso (userdb)</th>
      <th>Team Turso (Organization)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Account Type</strong></td>
      <td>Your personal Turso account</td>
      <td>Team organization membership</td>
    </tr>
    <tr>
      <td><strong>Intended User</strong></td>
      <td>Individual developer</td>
      <td>Multi-seat engineering team</td>
    </tr>
    <tr>
      <td><strong>Setup Step</strong></td>
      <td>Enter database URL and token in Settings</td>
      <td>Accept email invite and sign in</td>
    </tr>
    <tr>
      <td><strong>Workspace Isolation</strong></td>
      <td>Mirrors all personal workspaces</td>
      <td>Scoped to team projects</td>
    </tr>
    <tr>
      <td><strong>Data Location</strong></td>
      <td>In your private Turso cloud instance</td>
      <td>In hosted team database</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I use both personal Turso and team sync at the same time?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Your personal Turso instance mirrors your local database across your private devices, while team organizations sync shared project assets through the central cloud layer.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does a team member get access to my personal Turso database?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. Your personal userdb credentials stay local to your machines. Team members only access repositories and settings within the shared organization.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Who pays for the Turso database hosting?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>For personal userdb, you connect your own free or paid Turso account. For team organizations, database hosting is managed through the platform plan.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/your-data/bring-your-own-turso">Bring Your Own Turso (userdb)</a>: Set up your private replica database.</li>
  <li><a href="/docs/cloud-and-sync/teams-orgs-projects">Teams, Orgs &amp; Projects</a>: Configure team organization memberships.</li>
  <li><a href="/docs/projects-scope/share-project-with-team">Share a Project with Your Team</a>: Practical workflows for team projects.</li>
</ul>
```
