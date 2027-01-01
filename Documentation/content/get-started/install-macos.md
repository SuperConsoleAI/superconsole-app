---
title: "Install (macOS)"
subtitle: "Requirements, download and first launch"
seo_title: "Install SuperConsole on macOS Desktop | SuperConsole"
slug: install-macos
description: "Install SuperConsole on macOS. Download the Apple Silicon DMG, drag the application to Applications, and start running local AI coding agent workspaces."
collection: get-started
type: how-to
order: 2
updated: 2026-10-22
status: verified
faq:
  - q: "Does SuperConsole support Windows or Linux?"
    a: "Not yet. macOS is the supported platform today. Windows support is planned on the roadmap."
  - q: "Do I need to install Node.js or Rust to run the app?"
    a: "No. The packaged DMG includes the compiled native binary. You only need Node.js and Rust if you compile SuperConsole from source."
  - q: "Is Intel Mac hardware supported?"
    a: "The documented release bundle is an Apple Silicon DMG. Intel builds have not been confirmed in the release artifacts."
---

Install SuperConsole on macOS to run local terminal sessions, coding agents and autonomous bots in under two minutes.

## Requirements

Before installing, check that your computer meets these conditions:

- macOS 12 (Monterey) or later on Apple Silicon (M1, M2, M3 or M4).
- Under 30 MB of free disk space for the native application bundle.
- Your CLI agent tools (such as Claude Code, Codex, Factory Droid or Antigravity) installed in your shell path if you plan to launch them in workspace tabs.

## Download

Download the release disk image (`SuperConsole.dmg`) from your distribution source.

If you compile from source, you need Node.js, Rust and the Tauri CLI:

```bash
npm install
cargo tauri build
```

The output bundle appears in `src-tauri/target/release/bundle/dmg/`.

## Installation

1. Open the downloaded `SuperConsole.dmg` file in Finder.
2. Drag the **SuperConsole** icon into your `/Applications` folder.
3. Eject the disk image.

## First Launch

1. Open **SuperConsole** from your `/Applications` folder or Spotlight.
2. If macOS shows a security confirmation on first launch, click **Open** (or approve the binary in **System Settings > Privacy & Security**).
3. The **Sign in to SuperConsole** screen appears. Click **Sign in / Sign up** to authenticate in your browser and open your workspace.

## Next

- [Sign In](/get-started/sign-in): Complete authentication to load your organizations.
- [Your First Workspace](/get-started/your-first-workspace): Add an existing local folder or clone a repository.
- [Your First Terminal Session](/get-started/your-first-terminal-session): Launch a CLI agent in a real PTY tab.
