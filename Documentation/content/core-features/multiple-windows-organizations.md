---
title: "Multiple Windows & Organizations"
subtitle: "Isolate client and team workspaces on screen"
seo_title: "Multiple Windows & Organizations in App | SuperConsole"
slug: multiple-windows-organizations
description: "Organize projects into distinct organizations in SuperConsole, spawning isolated native windows to separate client work, settings, and team workspaces."
collection: core-features
type: concept
order: 2
updated: 2026-10-22
status: verified
faq:
  - q: "Can I open multiple organizations at the same time?"
    a: "Yes. Each organization opens in its own native macOS window, allowing you to view and interact with different team workspaces side by side."
  - q: "Do workspaces in different organizations share environment variables?"
    a: "No. Organization-level environment variables, team credentials and active workspace tabs are partitioned by organization ID."
  - q: "How does SuperConsole prevent window focus loops?"
    a: "The window manager uses deterministic window labels with event debouncing to open or focus organization windows without interface freezes."
---

Organizations group related projects, team members and shared policies. SuperConsole isolates each organization into its own native desktop window so different clients or teams remain separated on screen.

## Organization Structure

A default installation includes one organization called **Personal**. You can create additional organizations for different teams, companies or client accounts:

- Each organization holds its own list of workspaces and repositories.
- Organization-scoped environment variables and shared connector credentials apply only to projects within that organization.
- Team member permissions and cloud synchronization settings are managed per organization.

## Multi-Window Desktop Isolation

When you switch between organizations in the sidebar, SuperConsole opens or focuses a dedicated native window labeled `org-<id>`:

- **Isolated Window State**: Each window maintains its own active workspace selection, open tab strip and process tree.
- **Side-by-Side Multitasking**: You can position personal projects on one desktop space or monitor while keeping client or team projects open on another.
- **Debounced Window Creation**: Window creation uses deterministic labeling and event debouncing to prevent recursive focus triggers when navigating between spaces.

## Switching Organizations

1. Click the organization switcher at the top of the left sidebar.
2. Select the organization you want to access from the dropdown menu (or click **New Organization** to create one).
3. If a window for that organization is already open, SuperConsole brings it to the foreground. If not, it spawns a fresh window with that organization's workspaces.

## Next

- [Workspaces](/core-features/workspaces): Manage individual repository workspaces.
- [Teams, Orgs & Projects](/cloud-and-sync/teams-orgs-projects): Configure team memberships and cloud sync.
- [Project, Org & Account Scope](/projects-and-scope/project-org-account-scope): How settings resolve across tiers.

## Content / CMS HTML Export

```html
<p>SuperConsole allows developers to organize independent projects into separate desktop windows, each scoped to an isolated team or organization.</p>

<h2>Window and Organization Isolation</h2>
<p>Multi-window capabilities provide strict organizational boundaries across complex engineering setups:</p>
<ul>
  <li><strong>Team Scoping:</strong> Isolate enterprise repositories, client engagements, and personal side projects into dedicated top-level windows.</li>
  <li><strong>Scoped Configurations:</strong> Each organization maintains independent LLM provider keys, Turso database connections, and environment variables.</li>
  <li><strong>Independent State:</strong> Terminal tabs, open workspaces, and active chat threads operate in independent memory spaces per window.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Can I open multiple SuperConsole windows simultaneously?" data-open="false">
    <p>Yes. Use the window menu or keyboard shortcuts to launch new desktop windows scoped to different organizations or workspace collections.</p>
  </div>
  <div data-type="accordion-item" data-title="Are credentials shared across windows?" data-open="false">
    <p>Organization and project credentials remain strictly isolated to the active window scope, preventing accidental data leakage across clients.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I switch organizations on mobile?" data-open="false">
    <p>Yes. The mobile companion shell includes an organization switcher to access synced projects and inboxes remotely.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/projects-and-scope/project-org-account-scope">Project, Org &amp; Account Scope</a>: Resolution hierarchy rules.</li>
  <li><a href="/docs/across-devices/switch-organizations-on-mobile">Switch Organizations on Mobile</a>: Mobile organization management.</li>
  <li><a href="/docs/core-features/workspaces">Workspaces</a>: Managing open project directories.</li>
</ul>
```
