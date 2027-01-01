---
title: "Community and Support"
subtitle: "GitHub issues, discussions, and release notes"
seo_title: "Community Support and Issue Reporting | SuperConsole"
slug: community-and-support
description: "Connect with the SuperConsole developer community, report issues on GitHub, request product features, and view release notes for latest desktop builds."
collection: help
type: concept
order: 5
updated: 2026-10-23
status: verified
faq:
  - q: "Where can I report a bug or unexpected behavior in SuperConsole?"
    a: "Open an issue on the official SuperConsole GitHub repository and attach relevant log lines from your application support directory."
  - q: "Where are application logs saved on my Mac?"
    a: "Log files and local database records are located in ~/Library/Application Support/com.superconsole.app on macOS."
  - q: "How do I check if a new version of SuperConsole is available?"
    a: "Check the GitHub Releases page or click Check for Updates in the application menu to view recent changelogs and download updated DMGs."
---

SuperConsole is developed in the open with a focus on developer autonomy and local-first software. Whether you need help diagnosing a runtime problem, want to propose a new connector, or want to contribute to the documentation, use the channels below to get involved.

## Community Channels

- **GitHub Discussions:** The primary venue for sharing custom SuperBot workflows, discussing CLI agent prompt techniques, and proposing architectural improvements.
- **GitHub Issues:** Used exclusively for bug reports, reproducible runtime defects, and regressions.
- **GitHub Releases:** View detailed release notes, changelogs, and binary checksums for official macOS application packages.

## Submitting a Bug Report

When opening a bug report on GitHub, providing complete diagnostic details helps us reproduce and resolve the problem quickly:

1. **Environment details:** State your macOS version (for example, macOS 15 Sequoia) and Mac hardware architecture (Apple Silicon M1/M2/M3/M4).
2. **SuperConsole version:** Check your current version in **SuperConsole -> About SuperConsole** or via the `/health` endpoint.
3. **Reproduction steps:** Provide concise, numbered steps describing what actions trigger the defect.
4. **Relevant log lines:** Include non-sensitive log output.

### Locating Application Logs

On macOS, SuperConsole stores runtime logs and database files in your user application support folder:

```bash
cd ~/Library/Application\ Support/com.superconsole.app
ls -la
```

Always review log files before uploading to ensure they contain no personal secrets or confidential tokens.

## Feature Requests and Contributions

We welcome contributions from developers building novel CLI agents, MCP servers, and automation recipes:

- **Documentation:** Help expand guides, tutorials, and connector references by submitting pull requests to the docs repository.
- **Skill bundles:** Share reusable `SKILL.md` workflows and prompt packages with the community.
- **Connectors:** Contribute new service integrations or expand existing webhook handlers.

## Frequently Asked Questions

### Where can I report a bug or unexpected behavior in SuperConsole?
Open an issue on the official SuperConsole GitHub repository and attach relevant log lines from your application support directory.

### Where are application logs saved on my Mac?
Log files and local database records are located in ~/Library/Application Support/com.superconsole.app on macOS.

### How do I check if a new version of SuperConsole is available?
Check the GitHub Releases page or click Check for Updates in the application menu to view recent changelogs and download updated DMGs.

## Next- Troubleshoot common errors in [troubleshooting](/help/troubleshooting).
- Review architectural questions in [frequently asked questions](/help/faq).
- Explore upcoming releases in [product roadmap](/help/roadmap).
- Learn about setup procedures in [install on macOS](/get-started/install-macos).

## Content / CMS HTML Export

```html
<p>SuperConsole is developed in the open with a focus on developer autonomy and local-first software. Whether you need help diagnosing a runtime problem, want to propose a new connector, or want to contribute to the documentation, use the channels below to get involved.</p>

<h2>Community Channels</h2>
<ul>
  <li><strong>GitHub Discussions:</strong> The primary venue for sharing custom SuperBot workflows, discussing CLI agent prompt techniques, and proposing architectural improvements.</li>
  <li><strong>GitHub Issues:</strong> Used exclusively for bug reports, reproducible runtime defects, and regressions.</li>
  <li><strong>GitHub Releases:</strong> View detailed release notes, changelogs, and binary checksums for official macOS application packages.</li>
</ul>

<h2>Submitting a Bug Report</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Gather Environment Details</div>
    <div data-type="step-content" class="tech-step__content">
      <p>State your macOS version and hardware architecture (Apple Silicon M1–M4).</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Note SuperConsole Version</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Check your version in <strong>SuperConsole -> About SuperConsole</strong> or via <code>GET /health</code>.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Attach Non-Sensitive Logs</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Retrieve logs from <code>~/Library/Application Support/com.superconsole.app</code>.</p>
    </div>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Where can I report a bug or unexpected behavior in SuperConsole?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Open an issue on the official SuperConsole GitHub repository and attach relevant log lines from your application support directory.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Where are application logs saved on my Mac?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Log files and local database records are located in ~/Library/Application Support/com.superconsole.app on macOS.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">How do I check if a new version of SuperConsole is available?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Check the GitHub Releases page or click Check for Updates in the application menu to view recent changelogs and download updated DMGs.</p>
    </div>
  </div>
</div>
```
