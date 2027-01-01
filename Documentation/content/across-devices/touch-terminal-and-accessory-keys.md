---
title: "Touch Terminal & Accessory Keys"
subtitle: "Touch-friendly shell controls and modifier keys"
seo_title: "Touch Terminal and Accessory Keys Guide | SuperConsole"
slug: touch-terminal-and-accessory-keys
description: "Navigate terminal sessions on mobile devices using SuperConsole Touch Terminal and virtual accessory keys including Escape, Tab, Control, and Interrupt."
collection: across-devices
type: how-to
order: 5
updated: 2026-10-22
status: verified
faq:
  - q: "How do I send special shell keys like Control or Tab on a phone?"
    a: "SuperConsole provides a dedicated virtual accessory bar above the mobile keyboard with one-tap buttons for Tab, Escape, Control, and Interrupt."
  - q: "Can I stop a runaway terminal process from mobile?"
    a: "Yes. Tap the ^C accessory button in the mobile toolbar to dispatch a SIGINT interrupt signal directly to the remote pseudo-terminal."
  - q: "Does the mobile terminal support text selection and copying?"
    a: "Yes. Standard touch press-and-hold gestures allow you to highlight, select, and copy terminal text into your mobile clipboard."
---

Typing command-line syntax on a touchscreen can be frustrating due to the lack of hardware modifiers like `Tab`, `Escape`, or `Control`. SuperConsole solves this with a purpose-built touch terminal and virtual keyboard accessory bar.

## The Virtual Accessory Bar

Whenever you focus the mobile terminal input, SuperConsole renders a persistent accessory bar directly above your mobile operating system keyboard:

```text
┌────────────────────────────────────────────────────────┐
│ [ esc ] [  ↵  ] [ tab ] [ ctrl ] [  ↑  ] [  ↓  ] [ ^C ]│
└────────────────────────────────────────────────────────┘
```

These virtual keys map directly to terminal control sequences:

- **`esc` (Escape)**: Cancels shell prompt autocompletions, closes curses dialogues, and switches modes in modal editors like Vim.
- **`↵` (Return)**: Sends a newline carriage return to execute the current command line.
- **`tab` (Tab)**: Triggers shell path autocomplete for directory paths, git branch names, and command flags.
- **`ctrl` (Control)**: Acts as a sticky modifier to compose chords such as `Ctrl+D` (exit/EOF) or `Ctrl+L` (clear screen).
- **`↑` and `↓` (Arrow Keys)**: Cycles backward and forward through your shell command history.
- **`^C` (SIGINT Interrupt)**: Dispatches byte `\u0003` to immediately abort running scripts, halt runaway build processes, or terminate active agents.

## Mobile Terminal Controls

Beyond the accessory bar, `MobileTerminalView` includes touch-optimized controls:

- **Auto-Scroll Locking**: The terminal viewport tracks incoming streaming output automatically until you scroll upward to read historical logs.
- **Clear Buffer Action**: Tap the trash icon in the mobile terminal header to clear the screen without affecting the background process.
- **Monospace Font Scaling**: Uses bundled JetBrains Mono Nerd Font with responsive sizing to maintain legibility on compact displays.
- **Connection Indicator**: An active indicator chip displays gateway round-trip latency and remote host status in real time.

## Frequently Asked Questions

### How do I send special shell keys like Control or Tab on a phone?
SuperConsole provides a dedicated virtual accessory bar above the mobile keyboard with one-tap buttons for Tab, Escape, Control, and Interrupt.

### Can I stop a runaway terminal process from mobile?
Yes. Tap the ^C accessory button in the mobile toolbar to dispatch a SIGINT interrupt signal directly to the remote pseudo-terminal.

### Does the mobile terminal support text selection and copying?
Yes. Standard touch press-and-hold gestures allow you to highlight, select, and copy terminal text into your mobile clipboard.

## Content / CMS HTML Export

```html
<p>SuperConsole solves mobile typing constraints with a purpose-built touch terminal featuring a persistent virtual accessory bar for special shell modifiers.</p>

<h2>The Virtual Accessory Bar</h2>
<p>When you focus the terminal input on mobile, SuperConsole renders a dedicated accessory toolbar directly above your software keyboard:</p>
<table>
  <thead>
    <tr>
      <th>Key</th>
      <th>Function</th>
      <th>Usage</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><kbd class="tech-kbd">esc</kbd></td>
      <td>Escape</td>
      <td>Cancels autocomplete, closes dialogs, and exits modal insert modes in Vim.</td>
    </tr>
    <tr>
      <td><kbd class="tech-kbd">&crarr;</kbd></td>
      <td>Return</td>
      <td>Dispatches a newline carriage return to execute active commands.</td>
    </tr>
    <tr>
      <td><kbd class="tech-kbd">tab</kbd></td>
      <td>Tab</td>
      <td>Triggers shell path autocomplete for directory paths, branch names, and flags.</td>
    </tr>
    <tr>
      <td><kbd class="tech-kbd">ctrl</kbd></td>
      <td>Control Modifier</td>
      <td>Sticky modifier to compose chords such as <code>Ctrl+D</code> or <code>Ctrl+L</code>.</td>
    </tr>
    <tr>
      <td><kbd class="tech-kbd">&uarr;</kbd> / <kbd class="tech-kbd">&darr;</kbd></td>
      <td>History Arrows</td>
      <td>Cycles backward and forward through command history.</td>
    </tr>
    <tr>
      <td><kbd class="tech-kbd">^C</kbd></td>
      <td>SIGINT Interrupt</td>
      <td>Sends interrupt signal <code></code> to immediately abort running scripts or agents.</td>
    </tr>
  </tbody>
</table>

<h2>Mobile Terminal Capabilities</h2>
<ul>
  <li><strong>Auto-Scroll Locking:</strong> Tracks live streaming logs automatically until you scroll up to inspect history.</li>
  <li><strong>Clear Buffer:</strong> One-tap screen clearing without terminating the underlying background process.</li>
  <li><strong>Font Scaling:</strong> Bundled JetBrains Mono Nerd Font with responsive sizing optimized for small touch screens.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">How do I send special shell keys like Control or Tab on a phone?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>SuperConsole provides a dedicated virtual accessory bar above the mobile keyboard with one-tap buttons for Tab, Escape, Control, and Interrupt.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I stop a runaway terminal process from mobile?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Tap the ^C accessory button in the mobile toolbar to dispatch a SIGINT interrupt signal directly to the remote pseudo-terminal.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does the mobile terminal support text selection and copying?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Standard touch press-and-hold gestures allow you to highlight, select, and copy terminal text into your mobile clipboard.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/across-devices/stop-a-running-agent-from-your-phone">Stop a Running Agent from Your Phone</a>: Emergency halting techniques.</li>
  <li><a href="/docs/across-devices/mobile-shell">Mobile Shell</a>: Controlling desktop runners.</li>
  <li><a href="/docs/core-features/terminal-pty-sessions">Terminal PTY Sessions</a>: Desktop terminal architecture.</li>
</ul>
```
