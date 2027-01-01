---
title: "Hand Off a Desktop Session to Your Phone"
subtitle: "Continue watching and controlling runs from mobile"
seo_title: "Hand Off Desktop Terminal Session to Phone | SuperConsole"
slug: hand-off-desktop-session-to-phone
description: "Hand off active terminal sessions from your desktop to your mobile phone with bidirectional PTY streaming, virtual accessory keys, and instant stop controls."
collection: recipes
type: how-to
order: 9
updated: 2026-10-22
status: verified
faq:
  - q: "Can I stop a runaway agent execution from my phone?"
    a: "Yes. The mobile shell features an inline stop button that immediately sends a SIGINT (\\x03) interrupt signal to the running host process on your Mac."
  - q: "Does the mobile shell run the CLI binary locally on my phone?"
    a: "No. The CLI processes run on your desktop Mac. The mobile shell streams the terminal display over HTTP Server-Sent Events (SSE) and sends touch inputs back."
  - q: "What happens if my phone loses connection during an execution?"
    a: "The session continues running safely on your desktop Mac. When you reconnect, the mobile terminal catches up with the latest output."
---

You will connect your mobile phone to your desktop SuperConsole gateway to monitor active CLI agent sessions, type commands and stop runs remotely.

## Requirements

- SuperConsole running on your Mac.
- A mobile phone or tablet connected to the same local network or reach URL.
- An active terminal session running on your desktop.

## Steps

1. In desktop SuperConsole, click the **Mobile / Companion** button on the bottom status footer to display your companion gateway URL and QR code.
2. Open your phone camera, scan the QR code (or navigate to `http://<your-mac-ip>:4666` in your mobile browser), and open the companion shell.
3. The mobile shell opens to your active workspace, displaying your open tabs.
4. Tap on the running terminal tab (such as **Claude Code** or **Codex**).
5. The touch terminal loads via xterm.js, streaming live ANSI terminal output over Server-Sent Events (`/api/terminal/stream`).
6. Tap the keyboard bar above the footer to access mobile accessory keys: `Ctrl+C`, `Tab`, `Esc`, `↑`, `↓`, `|`, `/`, `-` and `~`.
7. If an agent executes an unwanted command, tap the prominent red **Stop** button in the bottom input row to immediately issue a `\x03` SIGINT signal to the host process.

## Check It Worked

As you type into the mobile accessory input or press keys, the host PTY on your Mac responds instantly with matching characters. Tapping **Stop** halts the active execution on both your phone viewport and your desktop window simultaneously.

## Next

- [Touch Terminal & Accessory Keys](/across-devices/touch-terminal-accessory-keys): Full mobile keyboard features.
- [Stop a Running Agent from Your Phone](/across-devices/stop-running-agent-from-phone): Safety controls on mobile.
- [Cross-Device Tab Sync](/across-devices/cross-device-tab-sync): Synchronizing tabs across viewports.

## Content / CMS HTML Export

```html
<p>SuperConsole lets you hand off live desktop terminal sessions to your mobile phone with bidirectional PTY streaming, virtual accessory keys, and immediate remote interrupt controls.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole running on your Mac.</li>
  <li>A mobile phone or tablet connected to the same local network or companion gateway.</li>
  <li>An active terminal session running on your desktop.</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Open Companion QR Code</h3>
    <p>In desktop SuperConsole, click the <strong>Mobile / Companion</strong> button on the bottom status footer to display your companion gateway URL and QR code.</p>
  </div>
  <div data-step="2">
    <h3>Scan and Open Mobile Shell</h3>
    <p>Scan the QR code with your phone camera or navigate to the companion URL in your mobile browser. The companion shell displays your active workspaces and open tabs.</p>
  </div>
  <div data-step="3">
    <h3>Select Active Terminal Tab</h3>
    <p>Tap the running terminal tab (such as <strong>Claude Code</strong> or <strong>Codex</strong>). The touch terminal streams live ANSI output in real time.</p>
  </div>
  <div data-step="4">
    <h3>Interact with Accessory Keys</h3>
    <p>Use the touch accessory bar above your keyboard to access mobile-optimized control keys: <code>Ctrl+C</code>, <code>Tab</code>, <code>Esc</code>, <code>&uarr;</code>, <code>&darr;</code>, <code>|</code>, and <code>~</code>.</p>
  </div>
  <div data-step="5">
    <h3>Emergency Stop Control</h3>
    <p>Tap the red <strong>Stop</strong> button in the bottom input bar at any time to immediately send a SIGINT interrupt signal to the host process on your Mac.</p>
  </div>
</div>

<h2>Verification</h2>
<p>As you type into the mobile accessory input or press keys, the host PTY on your Mac responds instantly. Tapping <strong>Stop</strong> halts execution simultaneously on both your mobile viewport and desktop screen.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Can I stop a runaway agent execution from my phone?" data-open="false">
    <p>Yes. The mobile shell features an inline stop button that immediately sends a SIGINT interrupt signal to the running host process on your Mac.</p>
  </div>
  <div data-type="accordion-item" data-title="Does the mobile shell run CLI binaries locally on my phone?" data-open="false">
    <p>No. CLI processes run on your desktop Mac. The mobile shell streams the terminal display over Server-Sent Events (SSE) and returns touch inputs.</p>
  </div>
  <div data-type="accordion-item" data-title="What happens if my phone loses connection during execution?" data-open="false">
    <p>The session continues running safely on your desktop Mac. When you reconnect, the mobile terminal catches up with the latest output.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/across-devices/touch-terminal-accessory-keys">Touch Terminal &amp; Accessory Keys</a>: Full mobile keyboard features.</li>
  <li><a href="/docs/across-devices/stop-running-agent-from-phone">Stop a Running Agent from Your Phone</a>: Safety controls on mobile.</li>
  <li><a href="/docs/across-devices/cross-device-tab-sync">Cross-Device Tab Sync</a>: Synchronizing tabs across viewports.</li>
</ul>
```
