---
title: "Browser Tab"
subtitle: "Embedded native webview inside your workspace"
seo_title: "Embedded Browser Tab in Workspace | SuperConsole"
slug: browser-tab
description: "View documentation, preview local development servers, and conduct web research inside SuperConsole with native embedded webviews powered by Tauri and Wry."
collection: core-features
type: concept
order: 8
updated: 2026-10-22
status: verified
faq:
  - q: "Is the browser tab an iframe or a native webview?"
    a: "It is a native WebKit webview managed by Tauri and Wry, bypassing iframe embedding restrictions and header blocks."
  - q: "Can I preview local web servers running on localhost?"
    a: "Yes. You can enter local addresses such as http://localhost:3000 or http://localhost:5173 to test applications running in your terminal tabs."
  - q: "Does the browser tab support forward and back navigation?"
    a: "Yes. The top navigation strip includes Back, Forward, Reload and URL address input controls."
---

SuperConsole includes an embedded native browser tab, allowing you to preview local development servers, inspect web documentation and perform online research alongside your code.

## Native Webview Architecture

Rather than using an HTML `<iframe>` (which breaks on sites with `X-Frame-Options` or Content Security Policy restrictions), SuperConsole creates a genuine native webview powered by Tauri and Wry:

- **Full Compatibility**: Loads external documentation sites, cloud consoles and API references without iframe restrictions.
- **Localhost Previewing**: Connects directly to local web servers running inside your terminal tabs (such as Vite on `:5173` or Next.js on `:3000`).
- **Layered Positioning**: Directly layered within the workspace tab strip, keeping the webview aligned with your terminal sessions and chat threads.

## Opening a Browser Tab

1. In your workspace tab strip, click the **+** button.
2. Select **Browser** from the tab options.
3. A new browser tab opens with an integrated address bar and navigation controls.
4. Enter a web address or local port (for example, `http://localhost:5173`) and press `Enter`.

## Navigation Controls

The browser tab header provides essential navigation tools:

- **Back and Forward**: Navigate through your session history.
- **Reload**: Refresh the active webpage to review local frontend updates.
- **Address Bar**: Inspect the active URL, paste endpoints or test redirect flows.
- **Open in Default Browser**: An external link button that opens the current page in your primary system browser when needed.

## Next

- [Workspaces](/core-features/workspaces): Manage panels and tab strips.
- [Terminal (PTY Sessions)](/core-features/terminal-pty-sessions): Run local web development servers.
- [Tasks](/core-features/tasks): Track tasks while building in your browser.

## Content / CMS HTML Export

```html
<p>SuperConsole includes an embedded native browser tab, allowing you to preview local development servers, inspect web documentation, and perform research alongside your code.</p>

<h2>Native Webview Architecture</h2>
<p>Unlike restrictive <code>&lt;iframe&gt;</code> embeds that fail on modern CSP or header restrictions, SuperConsole creates genuine native WebKit webviews powered by Tauri and Wry:</p>
<ul>
  <li><strong>Full Compatibility:</strong> Loads external cloud consoles, documentation portals, and SaaS dashboards without iframe embedding blocks.</li>
  <li><strong>Localhost Previews:</strong> Preview dev servers running on <code>http://localhost:3000</code>, <code>http://localhost:5173</code>, or custom local ports.</li>
  <li><strong>Navigation Controls:</strong> Back, Forward, Reload, and URL input controls directly integrated into the tab navigation strip.</li>
</ul>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="Is the browser tab an iframe or a native webview?" data-open="false">
    <p>It is a native WebKit webview managed by Tauri and Wry, bypassing iframe embedding restrictions and header blocks.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I preview local web servers running on localhost?" data-open="false">
    <p>Yes. You can enter local addresses such as http://localhost:3000 or http://localhost:5173 to test applications running in your terminal tabs.</p>
  </div>
  <div data-type="accordion-item" data-title="Does the browser tab support forward and back navigation?" data-open="false">
    <p>Yes. The top navigation strip includes Back, Forward, Reload, and URL address input controls.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/core-features/workspaces">Workspaces</a>: Managing workspace layouts.</li>
  <li><a href="/docs/core-features/terminal-pty-sessions">Terminal (PTY Sessions)</a>: Running local dev servers.</li>
  <li><a href="/docs/plugins-and-connectors/plugins-overview">Plugins &amp; Connectors</a>: Browser automation tools.</li>
</ul>
```
