---
title: "Switch Organizations on Mobile"
subtitle: "Navigating multi-org accounts from handheld devices"
seo_title: "Switch Organizations on Mobile Guide | SuperConsole"
slug: switch-organizations-on-mobile
description: "Learn how to switch organizations and team scopes on mobile devices in SuperConsole using the mobile menu sheet, workspace picker, and account switcher."
collection: across-devices
type: how-to
order: 10
updated: 2026-10-22
status: verified
faq:
  - q: "Can I be a member of multiple organizations in SuperConsole?"
    a: "Yes. SuperConsole supports multi-organization accounts, allowing you to participate in company teams, client repositories, and personal workspaces."
  - q: "Does switching organizations on mobile log me out of my desktop app?"
    a: "No. Each client device controls its own active organization focus independently without interrupting desktop sessions."
  - q: "How do role-based permissions behave on mobile devices?"
    a: "Your organization role (Owner, Admin, Member, or Viewer) applies identically across mobile and desktop, restricting settings and billing access as defined."
---

SuperConsole allows developers to navigate multiple organizations, client repositories, and personal projects from a mobile device without repeatedly logging in and out.

## The Mobile Organization Selector

You can switch team contexts through the `MobileMenuSheet`:

1. Tap the menu icon (`≡`) in the upper-left corner of the mobile header.
2. The menu sheet slides up, displaying your user avatar, email address, and active organization.
3. Tap the organization selector dropdown to reveal all organizations you belong to:
   - **Personal Account**: Private repositories and personal bots.
   - **Company Workspaces**: Shared team repositories, shared bot libraries, and pooled billing quotas.
   - **Client Organizations**: Isolated client projects with custom connector credentials.
4. Tap the target organization.

SuperConsole switches your active context, updates role permissions, and populates the workspace list with projects belonging to that organization.

```text
┌────────────────────────────────────────┐
│ [Avatar] Alex Rivers (Developer)       │
├────────────────────────────────────────┤
│ Active Organization:                   │
│ ┌────────────────────────────────────┐ │
│ │ Acme Corp (Team Org)            [▼]│ │
│ └────────────────────────────────────┘ │
│   • Personal Workspace                 │
│   ✓ Acme Corp (Active)                 │
│   • Client Alpha Studio                │
├────────────────────────────────────────┤
│ Projects:                              │
│ • core-api                             │
│ • mobile-frontend                      │
│ • infra-terraform                      │
└────────────────────────────────────────┘
```

## Selecting Workspaces within an Organization

Once your target organization is selected:

1. Tap the project selector in the mobile top navigation pill.
2. The `MobileWorkspaceSheet` displays available repositories within the organization.
3. Tap any project to open its mobile dashboard, view active tasks, or initiate a new chat session.

## Scoped Data Isolation

Switching organizations cleanly isolates your workspace data:

- **Connectors & Keys**: API credentials and third-party integrations re-bind to the selected organization.
- **Bot Libraries**: Only bots and skills shared with that specific organization appear in your agent list.
- **Budget Tracking**: Token consumption attributes to the active organization's billing quotas.

## Frequently Asked Questions

### Can I be a member of multiple organizations in SuperConsole?
Yes. SuperConsole supports multi-organization accounts, allowing you to participate in company teams, client repositories, and personal workspaces.

### Does switching organizations on mobile log me out of my desktop app?
No. Each client device controls its own active organization focus independently without interrupting desktop sessions.

### How do role-based permissions behave on mobile devices?
Your organization role (Owner, Admin, Member, or Viewer) applies identically across mobile and desktop, restricting settings and billing access as defined.

## Content / CMS HTML Export

```html
<p>SuperConsole Mobile includes a dedicated organization switcher, allowing developers to pivot between enterprise workspaces, client contracts, and personal projects from a mobile device.</p>

<h2>Organization Switching Workflow</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Organization Sheet</div>
    <div data-type="step-content" class="tech-step__content">
      <p>In the mobile top bar, tap the organization pill or avatar to open the <code>MobileOrgSheet</code> slideover.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Select Organization</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Choose your target organization from the list of paired teams and personal accounts.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Scoped Workspace Transition</div>
    <div data-type="step-content" class="tech-step__content">
      <p>The mobile shell immediately switches context, reloading scoped repositories, project backlogs, agent lists, and inbox alerts.</p>
    </div>
  </div>
</div>

<h2>Scoped Data Isolation</h2>
<p>Switching organizations cleanly isolates your workspace data: API keys, third-party connectors, custom bot libraries, and token billing quotas re-bind strictly to the selected organization boundary.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I be a member of multiple organizations in SuperConsole?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. SuperConsole supports multi-organization accounts, allowing you to participate in company teams, client repositories, and personal workspaces.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does switching organizations on mobile log me out of my desktop app?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. Each client device controls its own active organization focus independently without interrupting desktop sessions.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">How do role-based permissions behave on mobile devices?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Your organization role (Owner, Admin, Member, or Viewer) applies identically across mobile and desktop, restricting settings and billing access as defined.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/core-features/multiple-windows-organizations">Multiple Windows &amp; Organizations</a>: Desktop multi-organization features.</li>
  <li><a href="/docs/projects-and-scope/project-org-account-scope">Project, Org &amp; Account Scope</a>: Configuration resolution hierarchy.</li>
  <li><a href="/docs/across-devices/tasks-diffs-environments-on-mobile">Tasks &amp; Environments on Mobile</a>: Scoped mobile controls.</li>
</ul>
```
