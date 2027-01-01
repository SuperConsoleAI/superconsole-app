---
title: "Project Lifecycle Scripts"
subtitle: "Automate setup, run, and teardown commands"
seo_title: "Project Lifecycle Scripts in SuperConsole | SuperConsole"
slug: project-lifecycle-scripts
description: "Configure setup, run, and teardown lifecycle scripts for your SuperConsole projects. Automate environment preparation and run workflows from the top bar."
collection: configuration
type: how-to
order: 3
updated: 2026-10-23
status: verified
faq:
  - q: "Where do lifecycle script commands run?"
    a: "Scripts execute in a standard terminal tab inside your workspace directory, with all resolved environment variables applied."
  - q: "Can the run script start automatically after setup?"
    a: "Yes. Check the Auto-run after setup box in project settings to launch the run script as soon as the setup script finishes."
  - q: "Can I run these scripts manually without waiting for triggers?"
    a: "Yes. You can click the Run button in the top bar to trigger the run script, or use the Run button next to each script in project settings."
---

Project lifecycle scripts let you attach standard shell commands to key workspace events in SuperConsole. Instead of typing bootstrap steps into a terminal each time you clone or switch branches, you can configure setup, run, and teardown scripts per project.

Each script executes in a dedicated terminal tab within the workspace root folder, inheriting your project-scoped environment variables and paths.

## Available Lifecycle Scripts

SuperConsole supports three distinct lifecycle phases:

| Script | When it executes | Common commands |
| --- | --- | --- |
| **Setup script** | Runs automatically when a workspace is first created or opened. | `npm install`, `cargo build`, `db-migrate` |
| **Run script** | Runs when you click the **Run** button in the top bar. | `npm run dev`, `cargo watch -x run`, `docker compose up` |
| **Teardown script** | Runs before a workspace is archived or removed from SuperConsole. | `docker compose down`, `pkill -f redis-server`, `rm -rf tmp/` |

## Configure Lifecycle Scripts

You can configure lifecycle commands in project settings:

1. Click the gear icon in the sidebar or status footer to open **Settings**.
2. Select your project from the project dropdown.
3. Scroll to the **Project Scripts** section.
4. Enter your shell commands into the corresponding fields:
   - **Setup script:** Add commands required to install dependencies and configure local services.
   - **Run script:** Add the command that starts your primary development server or watcher.
   - **Teardown script:** Add commands to stop running containers or clean up local artifacts.
5. If you want your development server to start immediately after dependencies finish installing, check **Auto-run after setup**.
6. Changes save automatically as you edit each field.

## Run Scripts from the Top Bar

Once a run script is configured, the **Run** button in the window top bar becomes active:

- Click **Run** to execute the script in a new terminal tab labeled `Run`.
- If the script is already running, click the dropdown next to the button to open a custom run tab or restart the process.
- To execute your setup or teardown scripts on demand, click the **Run** button alongside each field in project settings.

## Frequently Asked Questions

### Where do lifecycle script commands run?
Scripts execute in a standard terminal tab inside your workspace directory, with all resolved environment variables applied.

### Can the run script start automatically after setup?
Yes. Check the **Auto-run after setup** box in project settings to launch the run script as soon as the setup script finishes.

### Can I run these scripts manually without waiting for triggers?
Yes. You can click the **Run** button in the top bar to trigger the run script, or use the **Run** button next to each script in project settings.

## Next

- Manage project folders in [workspaces overview](/core-features/workspaces).
- Work with interactive shells in [terminal sessions](/core-features/terminal).
- Customize workspace hooks in [the .superconsole directory](/configuration/the-superconsole-directory).
- Run automated tasks on a timer in [schedule a nightly audit](/recipes/schedule-a-nightly-audit).

## Content / CMS HTML Export

```html
<p>Project lifecycle scripts let you attach standard shell commands to key workspace events in SuperConsole. Instead of typing bootstrap steps into a terminal each time you clone or switch branches, you can configure setup, run, and teardown scripts per project.</p>

<h2>Available Lifecycle Scripts</h2>
<table>
  <thead>
    <tr>
      <th>Script</th>
      <th>When It Executes</th>
      <th>Common Commands</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Setup script</strong></td>
      <td>Runs automatically when a workspace is first created or opened.</td>
      <td><code>npm install</code>, <code>cargo build</code>, <code>db-migrate</code></td>
    </tr>
    <tr>
      <td><strong>Run script</strong></td>
      <td>Runs when you click the Run button in the top bar.</td>
      <td><code>npm run dev</code>, <code>cargo watch -x run</code>, <code>docker compose up</code></td>
    </tr>
    <tr>
      <td><strong>Teardown script</strong></td>
      <td>Runs before a workspace is archived or removed.</td>
      <td><code>docker compose down</code>, <code>pkill -f redis-server</code>, <code>rm -rf tmp/</code></td>
    </tr>
  </tbody>
</table>

<h2>Configure Lifecycle Scripts</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Project Settings</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click the gear icon in the sidebar or status footer to open <strong>Settings</strong>.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Enter Shell Commands</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Scroll to <strong>Project Scripts</strong> and enter commands for Setup, Run, and Teardown.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Enable Auto-Run (Optional)</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Check <strong>Auto-run after setup</strong> if your dev server should boot automatically upon setup completion.</p>
    </div>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Where do lifecycle script commands run?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Scripts execute in a standard terminal tab inside your workspace directory, with all resolved environment variables applied.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can the run script start automatically after setup?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Check the Auto-run after setup box in project settings to launch the run script as soon as the setup script finishes.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I run these scripts manually without waiting for triggers?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. You can click the Run button in the top bar to trigger the run script, or use the Run button next to each script in project settings.</p>
    </div>
  </div>
</div>
```
