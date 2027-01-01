---
title: "Themes and Fonts"
subtitle: "Charcoal, Cream, and monospace typography"
seo_title: "Themes and Typography in SuperConsole | SuperConsole"
slug: themes-and-fonts
description: "Switch between Charcoal dark mode and Cream light mode in SuperConsole, and understand the built-in monospace typography stack for terminals and code editor."
collection: configuration
type: concept
order: 4
updated: 2026-10-23
status: verified
faq:
  - q: "Where is my selected theme saved?"
    a: "Your theme selection is saved in your local app storage on each device. Switching themes on desktop does not alter the theme on your mobile companion."
  - q: "Can I install custom fonts for the terminal?"
    a: "SuperConsole checks for JetBrainsMono Nerd Font and JetBrains Mono Variable first. If they are installed on your Mac, terminal sessions and code editors render with them automatically."
  - q: "Does SuperConsole support system light/dark switching?"
    a: "You can toggle explicitly between Cream (light) and Charcoal (dark) in Appearance settings. It defaults to Charcoal dark mode."
---

SuperConsole provides a streamlined appearance system designed for extended terminal and coding sessions. You can switch between two high-contrast palettes, Charcoal and Cream, and rely on a curated monospace font stack across all code and terminal views.

Appearance settings apply across all windows and tabs on your device without requiring an application restart.

## Available Themes

SuperConsole includes two built-in themes:

| Theme | Tone | Purpose |
| --- | --- | --- |
| **Charcoal** | Dark | The default interface. Uses deep slate backgrounds and high-contrast text to reduce eye fatigue in low-light environments. |
| **Cream** | Light | A warm, off-white palette with soft borders designed for daylight work and high-ambient-light settings. |

### Change Your Theme

1. Click the gear icon in the status footer or sidebar to open **Settings**.
2. Select **Appearance** in the left navigation.
3. Click either **Charcoal** or **Cream**.
4. The window updates immediately, and your preference persists across future launches.

## Typography Stack

SuperConsole separates interface navigation from code readability by using two font stacks:

### System Sans-Serif

All navigation elements, menus, sidebar trees, and status dialogs use native system sans-serif fonts:

- `ui-sans-serif`, `-apple-system`, `BlinkMacSystemFont`, `"Segoe UI"`, `Roboto`

This ensures that labels, dialog titles, and tooltips render cleanly at any display scale.

### Terminal and Code Monospace

Terminal tabs, diff viewers, memory documents, and the embedded code editor use a dedicated monospace fallback cascade:

```css
"JetBrainsMono Nerd Font", "JetBrains Mono Variable", ui-monospace, SFMono-Regular, monospace
```

If you have **JetBrainsMono Nerd Font** installed on your macOS system, SuperConsole renders powerline glyphs, Git status icons, and programming ligatures natively. If neither JetBrains Mono variant is present, the app falls back to Apple's native `SFMono-Regular` and system monospaced fonts.

## Frequently Asked Questions

### Where is my selected theme saved?
Your theme selection is saved in your local app storage on each device. Switching themes on desktop does not alter the theme on your mobile companion.

### Can I install custom fonts for the terminal?
SuperConsole checks for JetBrainsMono Nerd Font and JetBrains Mono Variable first. If they are installed on your Mac, terminal sessions and code editors render with them automatically.

### Does SuperConsole support system light/dark switching?
You can toggle explicitly between Cream (light) and Charcoal (dark) in Appearance settings. It defaults to Charcoal dark mode.

## Next

- Learn about application setup in [install on macOS](/get-started/install-macos).
- Inspect command outputs in [terminal sessions](/core-features/terminal).
- View project files and diffs in [editor and files](/core-features/editor-and-files).
- Review common setup questions in [troubleshooting display issues](/help/troubleshooting).

## Content / CMS HTML Export

```html
<p>SuperConsole provides a streamlined appearance system designed for extended terminal and coding sessions. You can switch between two high-contrast palettes, Charcoal and Cream, and rely on a curated monospace font stack across all code and terminal views.</p>

<h2>Available Themes</h2>
<table>
  <thead>
    <tr>
      <th>Theme</th>
      <th>Tone</th>
      <th>Purpose</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Charcoal</strong></td>
      <td>Dark</td>
      <td>The default interface. Uses deep slate backgrounds and high-contrast text to reduce eye fatigue in low-light environments.</td>
    </tr>
    <tr>
      <td><strong>Cream</strong></td>
      <td>Light</td>
      <td>A warm, off-white palette with soft borders designed for daylight work and high-ambient-light settings.</td>
    </tr>
  </tbody>
</table>

<h2>Typography Stack</h2>
<p>SuperConsole separates interface navigation from code readability by using two font stacks:</p>

<ul>
  <li><strong>System Sans-Serif</strong>: Navigation menus, dialogs, and toolbars render cleanly using native system fonts.</li>
  <li><strong>Terminal &amp; Code Monospace</strong>: Terminal tabs, diffs, and the code editor cascade from <code>JetBrainsMono Nerd Font</code> to <code>SFMono-Regular</code> and system monospaced fallbacks.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Where is my selected theme saved?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Your theme selection is saved in your local app storage on each device. Switching themes on desktop does not alter the theme on your mobile companion.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I install custom fonts for the terminal?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>SuperConsole checks for JetBrainsMono Nerd Font and JetBrains Mono Variable first. If they are installed on your Mac, terminal sessions and code editors render with them automatically.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Does SuperConsole support system light/dark switching?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>You can toggle explicitly between Cream (light) and Charcoal (dark) in Appearance settings. It defaults to Charcoal dark mode.</p>
    </div>
  </div>
</div>
```
