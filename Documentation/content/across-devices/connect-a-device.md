---
title: "Connect a Device"
subtitle: "Pairing mobile devices and workstations"
seo_title: "Connect a Device in SuperConsole Guide | SuperConsole"
slug: connect-a-device
description: "Learn how to connect mobile phones, tablets, and secondary laptops in SuperConsole using QR codes, remote gateway tokens, or shared Turso databases."
collection: across-devices
type: how-to
order: 4
updated: 2026-10-22
status: needs-confirmation
faq:
  - q: "How do I pair my phone with my desktop workstation?"
    a: "You can scan the QR code displayed in Device Manager under Host Mode or sign in to the same organization account on both devices."
  - q: "What port does the desktop remote gateway use?"
    a: "By default, the gateway server listens on port 4665, which you can customize in Settings under Device Manager."
  - q: "Do both devices need to be on the same local Wi-Fi network?"
    a: "For direct gateway streaming, both devices must share a local network. When syncing via Turso userdb, devices connect over the internet."
---

SuperConsole allows you to pair smartphones, tablets, and secondary laptops with your primary workstation to monitor terminal runs, authorize approvals, and chat with project bots.

> [!NOTE]
> Device pairing operates through two complementary mechanisms: direct local network gateway streaming and cloud database synchronization via Turso. Future releases will add automated peer-to-peer relay tunnels.

## Connection Methods

Depending on your network environment, you can connect devices using two primary workflows:

1. **Remote Gateway (Local Network / Direct Stream)**: Connects your phone directly to your running desktop instance via HTTP and WebSockets for real-time terminal streaming.
2. **Turso UserDB Mirror (Internet / Asynchronous Sync)**: Synchronizes workspace files, inbox items, and approval gates over secure cloud database replicas.

## Pairing via Remote Gateway (Host Mode)

To stream terminal sessions directly from your desktop to your mobile device:

1. On your desktop workstation, click **Settings** and select **Device Manager**.
2. Locate the **Remote Gateway (Host Mode)** section and enable the gateway server.
3. Note the displayed port (default: `4665`) and security token.
4. A pairing QR code appears on your screen containing the connection URL and authentication token.
5. On your mobile phone, open the camera or SuperConsole mobile app and scan the QR code.
6. The Mobile Shell launches immediately, connected to your desktop session.

```text
Desktop (Gateway Host:4665) ───[ Wi-Fi / LAN ]─── Mobile Phone (Client Mode)
```

## Connecting via Cloud Account (Turso UserDB)

When you are away from your home or office network:

1. Sign in to your SuperConsole account or connect your personal Turso database mirror in **Settings → UserDB**.
2. On your mobile device, open the SuperConsole web app and sign in with the same organization credentials.
3. Your workspaces, project definitions, inbox approvals, and bot files synchronize automatically over Turso Hrana websockets.

## Managing Connected Devices

In **Settings → Device Manager**, you can inspect all paired hardware:

- **Device Name**: Identifies each computer or mobile handset.
- **Device ID**: Unique ULID assigned to the physical installation.
- **Last Seen**: Timestamp indicating the most recent database sync event.
- **Disconnect**: Revoke access for any lost or decommissioned device with one click.

## Frequently Asked Questions

### How do I pair my phone with my desktop workstation?
You can scan the QR code displayed in Device Manager under Host Mode or sign in to the same organization account on both devices.

### What port does the desktop remote gateway use?
By default, the gateway server listens on port 4665, which you can customize in Settings under Device Manager.

### Do both devices need to be on the same local Wi-Fi network?
For direct gateway streaming, both devices must share a local network. When syncing via Turso userdb, devices connect over the internet.

## Content / CMS HTML Export

```html
<p>SuperConsole allows developers to pair mobile phones, tablets, and secondary laptops using local QR code pairing or encrypted cloud database synchronization.</p>

<h2>Pairing Methods</h2>
<ul>
  <li><strong>Local Gateway Pairing:</strong> Direct peer-to-peer connection over Wi-Fi or LAN using dynamic QR codes and authentication tokens.</li>
  <li><strong>Cloud Database Pairing:</strong> Sign in with your organization account or connect your personal Turso mirror (<code>userdb</code>) for automated multi-device sync over Hrana websockets.</li>
</ul>

<h2>Pairing via QR Code</h2>
<div data-type="steps" class="tech-steps">
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 1: Open Device Manager</div>
    <div data-type="step-content" class="tech-step__content">
      <p>On your desktop workstation, open <strong>Settings</strong> and select <strong>Device Manager</strong>.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 2: Enable Gateway Host</div>
    <div data-type="step-content" class="tech-step__content">
      <p>Toggle <strong>Remote Gateway (Host Mode)</strong> on. A QR code appears with the local connection URL and security token.</p>
    </div>
  </div>
  <div data-type="step-item" class="tech-step">
    <div data-type="step-title" class="tech-step__title">Step 3: Scan with Mobile Device</div>
    <div data-type="step-content" class="tech-step__content">
      <p>On your phone, scan the QR code with your camera. Mobile Shell launches instantly, connected to your desktop session.</p>
    </div>
  </div>
</div>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">How do I pair my phone with my desktop workstation?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>You can scan the QR code displayed in Device Manager under Host Mode or sign in to the same organization account on both devices.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">What port does the desktop remote gateway use?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>By default, the gateway server listens on port 4665, which you can customize in Settings under Device Manager.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Do both devices need to be on the same local Wi-Fi network?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>For direct gateway streaming, both devices must share a local network. When syncing via Turso userdb, devices connect over the internet.</p>
    </div>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/across-devices/mobile-shell">Mobile Shell</a>: Controlling desktop runners remotely.</li>
  <li><a href="/docs/recipes/pick-up-work-second-device">Work on a Second Device</a>: Cross-workstation workflows.</li>
  <li><a href="/docs/your-data/bring-your-own-turso">Bring Your Own Turso</a>: Cloud database setup.</li>
</ul>
```
