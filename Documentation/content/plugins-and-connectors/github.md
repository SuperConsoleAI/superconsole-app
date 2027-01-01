---
title: "GitHub"
subtitle: "Repository and API access for agents"
seo_title: "Connect GitHub to SuperConsole Agents | SuperConsole"
slug: github
description: "Connect a GitHub personal access token to SuperConsole so CLI agents can read repositories, file issues, and call the GitHub REST API at api.github.com."
collection: plugins-and-connectors
type: how-to
order: 7
updated: 2026-10-23
status: verified
faq:
  - q: "What token scopes does the GitHub connector need?"
    a: "That depends on what your agents need to do. Read-only repo access needs the repo scope. Opening issues or PRs needs write access. Create the token in your GitHub developer settings with the scopes your agents require."
  - q: "Can I set a shared token for the whole org?"
    a: "Yes. Connect the token at org scope and all projects in that org inherit it. A project-level connector overrides the org token for that project."
---

The GitHub connector stores a personal access token and makes it available to agents via the `GITHUB_TOKEN` environment variable and through `connector_request` calls to `https://api.github.com`.

## Requirements

- A GitHub personal access token (classic or fine-grained) with the scopes your agents need.
- A SuperConsole project open on your Mac.

## Connect

1. Open **Settings > Connectors** in the project sidebar.
2. Find **GitHub** and click **Connect**.
3. Paste your token into the `token` field.
4. Click **Save**. The token is encrypted and stored locally.

## What Gets Injected

| Variable | Value |
| --- | --- |
| `GITHUB_TOKEN` | Your personal access token |

CLI agents such as Claude Code and Droid read `GITHUB_TOKEN` directly from the environment, so they can authenticate to GitHub without any additional setup.

## Using connector_request

An agent can also call the GitHub API through `connector_request`:

```
service: "github"
method: "GET"
path: "/repos/owner/repo/issues"
```

The tool adds `Authorization: Bearer YOUR_TOKEN` and uses `https://api.github.com` as the base.

## Next

## Next

- [Connectors Overview](connectors-overview) for scope and approval gate details.
- [CLI Agents](../cli-agents/cli-agents-overview) to run an agent that accesses your repositories.

## Frequently Asked Questions

### What token scopes does the GitHub connector need?

That depends on what your agents need to do. Read-only repo access needs the `repo` scope. Opening issues or PRs needs write access. Create the token in your GitHub developer settings with the scopes your agents require.

### Can I set a shared token for the whole org?

Yes. Connect the token at org scope and all projects in that org inherit it. A project-level connector overrides the org token for that project.

## Content / CMS HTML Export

```html
<p>The GitHub connector stores a personal access token and makes it available to agents via the <code>GITHUB_TOKEN</code> environment variable and through <code>connector_request</code> calls to <code>https://api.github.com</code>.</p>

<h2>Requirements</h2>
<ul>
  <li>A GitHub personal access token (classic or fine-grained) with required repository scopes.</li>
  <li>A SuperConsole project open on your Mac.</li>
</ul>

<h2>Connect</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Connectors Settings</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Open <strong>Settings &gt; Connectors</strong> in the project sidebar.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Enter GitHub Token</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Find <strong>GitHub</strong>, click <strong>Connect</strong>, and paste your token into the <code>token</code> field.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Save</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Click <strong>Save</strong> to securely encrypt and store the token locally.</p>
    </div>
  </div>
</div>

<h2>What Gets Injected</h2>
<table>
  <thead>
    <tr>
      <th>Variable</th>
      <th>Value</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>GITHUB_TOKEN</code></td>
      <td>Your personal access token</td>
    </tr>
  </tbody>
</table>

<p>CLI agents such as Claude Code and Droid read <code>GITHUB_TOKEN</code> directly from the environment without extra setup.</p>

<h2>Using connector_request</h2>
<pre data-filename="connector_request_github.json"><code>service: "github"
method: "GET"
path: "/repos/owner/repo/issues"</code></pre>

<p>The tool adds <code>Authorization: Bearer YOUR_TOKEN</code> and calls <code>https://api.github.com/repos/owner/repo/issues</code>.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">What token scopes does the GitHub connector need?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>That depends on what your agents need to do. Read-only repo access needs the repo scope. Opening issues or PRs needs write access. Create the token in your GitHub developer settings with the scopes your agents require.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I set a shared token for the whole org?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Connect the token at org scope and all projects in that org inherit it. A project-level connector overrides the org token for that project.</p>
    </div>
  </div>
</div>
```
