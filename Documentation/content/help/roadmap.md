---
title: "Roadmap"
subtitle: "Upcoming platform releases and integrations"
seo_title: "Product Roadmap and Upcoming Features | SuperConsole"
slug: roadmap
description: "Explore upcoming SuperConsole releases, including native Windows and Linux support, additional cloud service connectors, and expanded CLI agent runners."
collection: help
type: concept
order: 4
updated: 2026-10-23
status: verified
faq:
  - q: "When will SuperConsole be available on Windows?"
    a: "Windows support is actively in development on our roadmap, featuring native PTY terminal emulation and WSL2 integration."
  - q: "Will existing macOS project files work on Windows and Linux?"
    a: "Yes. The .superconsole/ folder structure and Turso cloud sync schemas are platform-independent and fully compatible across systems."
  - q: "How can I request a new connector or CLI runner?"
    a: "You can submit feature requests and vote on upcoming integrations on our public GitHub repository discussions."
---

SuperConsole is designed to evolve into a unified cross-platform hub for AI CLI agents, local automations, and multi-device development workflows. This roadmap outlines planned features, platform expansions, and upcoming architectural milestones.

## Platform Support

### Windows Desktop Build

While SuperConsole currently targets macOS (Apple Silicon), a native Windows version built with Tauri is under active development. Key capabilities will include:

- Native Windows console and PowerShell integration via ConPTY.
- Direct compatibility with Windows Subsystem for Linux (WSL2) workspace directories.
- Automated path discovery for Windows-installed CLI agent binaries.

### Linux Desktop Build

A native Linux desktop package (provided as AppImage and `.deb` bundles) will bring full SuperConsole capabilities to standard Linux distributions, including native Wayland support and systemd daemon integration.

## CLI Agent Runners and Tooling

- **Expanded CLI agent integrations:** Dedicated runner configurations and automatic MCP wiring for upcoming AI coding assistants and open-source agent frameworks.
- **Enhanced terminal session restore:** Improved scrollback restoration and terminal multiplexing for long-running agent workflows.

## Connectors and Plugins

- **Additional cloud service connectors:** Official connectors for Jira, Linear, GitHub Enterprise, Supabase, and Amazon Web Services.
- **Community plugin marketplace:** A public registry allowing developers to publish, discover, and install custom skills, agent profiles, and lifecycle hooks with one click.

## Teams and Enterprise

- **Granular team spend limits:** Automated budget capping and real-time webhook alerts when projects approach token thresholds.
- **Team-wide skill synchronization:** Organization-wide skill repositories that synchronize automatically across all engineer workstations.

## Frequently Asked Questions

### When will SuperConsole be available on Windows?
Windows support is actively in development on our roadmap, featuring native PTY terminal emulation and WSL2 integration.

### Will existing macOS project files work on Windows and Linux?
Yes. The .superconsole/ folder structure and Turso cloud sync schemas are platform-independent and fully compatible across systems.

### How can I request a new connector or CLI runner?
You can submit feature requests and vote on upcoming integrations on our public GitHub repository discussions.

## Next- Review current installation instructions in [install on macOS](/get-started/install-macos).
- Explore existing connectors in [browse and install plugins](/plugins-and-connectors/browse-and-install-plugins).
- Share feedback on the roadmap in [community and support](/help/community-and-support).
- Review common architectural questions in [frequently asked questions](/help/faq).

## Content / CMS HTML Export

```html
<p>SuperConsole is designed to evolve into a unified cross-platform hub for AI CLI agents, local automations, and multi-device development workflows. This roadmap outlines planned features, platform expansions, and upcoming architectural milestones.</p>

<h2>Platform Support</h2>
<table>
  <thead>
    <tr>
      <th>Platform</th>
      <th>Status</th>
      <th>Key Features</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Windows Desktop</strong></td>
      <td>In Development</td>
      <td>Native ConPTY integration, WSL2 environment bridging, and Windows Terminal theme alignment.</td>
    </tr>
    <tr>
      <td><strong>Linux Desktop &amp; Server</strong></td>
      <td>Planned</td>
      <td>Native GTK4/Wayland desktop shell, headless server daemon, and systemd integration.</td>
    </tr>
    <tr>
      <td><strong>macOS Apple Silicon</strong></td>
      <td>Stable</td>
      <td>Full native optimization, Metal GPU acceleration for local Ollama models.</td>
    </tr>
  </tbody>
</table>

<h2>CLI Agent Runners and Tooling</h2>
<ul>
  <li><strong>Expanded CLI agent integrations:</strong> Dedicated runner configurations and automatic MCP wiring for upcoming AI coding assistants.</li>
  <li><strong>Enhanced terminal session restore:</strong> Improved scrollback restoration and terminal multiplexing for long-running workflows.</li>
</ul>

<h2>Connectors and Plugins</h2>
<ul>
  <li><strong>Additional cloud service connectors:</strong> Official connectors for Jira, Linear, GitHub Enterprise, Supabase, and AWS.</li>
  <li><strong>Community plugin marketplace:</strong> A public registry allowing developers to publish, discover, and install custom skills and agent profiles.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">When will SuperConsole be available on Windows?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Windows support is actively in development on our roadmap, featuring native PTY terminal emulation and WSL2 integration.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Will existing macOS project files work on Windows and Linux?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. The .superconsole/ folder structure and Turso cloud sync schemas are platform-independent and fully compatible across systems.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">How can I request a new connector or CLI runner?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>You can submit feature requests and vote on upcoming integrations on our public GitHub repository discussions.</p>
    </div>
  </div>
</div>
```
