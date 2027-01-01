---
title: "Companion Gateway Endpoints"
subtitle: "HTTP daemon routes for mobile and remote tools"
seo_title: "Companion Gateway Endpoints Reference | SuperConsole"
slug: companion-gateway-endpoints
description: "Inspect the local HTTP daemon endpoints that power mobile companion pairing, system resource monitoring, workspace listings, and remote bot approvals."
collection: reference
type: reference
order: 2
updated: 2026-10-23
status: verified
faq:
  - q: "Does the health check endpoint require an API token?"
    a: "No. The /health and /api/handshake endpoints are open so companion devices can discover your desktop instance on your local network before authenticating."
  - q: "Can companion devices approve SuperBot actions over this gateway?"
    a: "Yes. The companion app calls POST /api/bots/approve with the approval ID and decision to resolve pending gates without touching your desktop."
  - q: "What port does the companion gateway listen on?"
    a: "The gateway binds to port 7331 by default. You can change this port in your Remote Access settings."
---

The companion gateway is an HTTP service running inside the SuperConsole desktop application. It exposes endpoints that allow paired mobile devices and local integrations to check instance health, query resource metrics, list active workspaces, and resolve SuperBot approval gates.

All endpoints except the initial handshake require an authorization token provided in the `Authorization: Bearer <token>` or `x-superconsole-token: <token>` header.

## Endpoint Summary

| Method | Endpoint | Auth required | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` or `/api/handshake` | No | Verifies daemon status, machine identifier, and version. |
| `GET` | `/api/resources` | Yes | Returns current CPU, memory, and disk usage statistics. |
| `GET` | `/api/quotas` | Yes | Retrieves current subscription and model usage quotas. |
| `GET` | `/api/workspaces` | Yes | Lists all registered projects and workspace directories. |
| `GET` | `/api/bots/approvals` | Yes | Returns the queue of pending bot actions requiring decisions. |
| `POST` | `/api/bots/approve` | Yes | Approves or rejects a pending tool invocation. |

## Handshake and Discovery

### Check Health

```http
GET /health
```

#### Response

```json
{
  "ok": true,
  "machineId": "mac-studio-m2",
  "hostname": "kumar-workstation.local",
  "os": "macos",
  "version": "0.0.6",
  "serverTime": "2026-10-23T00:50:00Z"
}
```

Mobile devices scan your local Wi-Fi network for this endpoint when scanning the pairing QR code.

## System and Workspace Information

### Get System Resources

```http
GET /api/resources
Authorization: Bearer YOUR_TRIGGER_TOKEN
```

Returns current CPU percentage, memory pressure, and available disk space so your companion screen can show system load during long-running tasks.

### List Workspaces

```http
GET /api/workspaces
Authorization: Bearer YOUR_TRIGGER_TOKEN
```

Returns an array of configured workspace objects, including their unique IDs, display names, filesystem paths, and active status.

## Bot Approvals

### List Pending Approvals

```http
GET /api/bots/approvals
Authorization: Bearer YOUR_TRIGGER_TOKEN
```

#### Response

```json
[
  {
    "id": "appr_99812",
    "workspaceId": 2,
    "agentId": "audit-bot",
    "sessionId": "sess_411",
    "toolName": "execute_shell",
    "toolArgs": "{\"command\":\"rm -rf build/\"}",
    "summary": "Clean build directory",
    "status": "pending",
    "createdAt": "2026-10-23T00:48:12Z"
  }
]
```

### Resolve an Approval Gate

```http
POST /api/bots/approve
Content-Type: application/json
Authorization: Bearer YOUR_TRIGGER_TOKEN

{
  "approvalId": "appr_99812",
  "approved": true,
  "reason": "Approved from mobile companion",
  "always": false
}
```

Setting `"always": true` adds an automatic permission rule for this specific tool during the remainder of the session.

## Frequently Asked Questions

### Does the health check endpoint require an API token?
No. The /health and /api/handshake endpoints are open so companion devices can discover your desktop instance on your local network before authenticating.

### Can companion devices approve SuperBot actions over this gateway?
Yes. The companion app calls POST /api/bots/approve with the approval ID and decision to resolve pending gates without touching your desktop.

### What port does the companion gateway listen on?
The gateway binds to port 7331 by default. You can change this port in your Remote Access settings.

## Next- Run shell commands remotely via [HTTP trigger API](/reference/http-trigger-api).
- See the approval workflow in [approve a bot action from your phone](/recipes/approve-bot-action-from-phone).
- Learn about syncing state in [multi-device sync](/cloud-and-sync/multi-device-sync).
- Review database storage in [database tables](/reference/database-tables).

## Content / CMS HTML Export

```html
<p>The companion gateway is an HTTP service running inside the SuperConsole desktop application. It exposes endpoints that allow paired mobile devices and local integrations to check instance health, query resource metrics, list active workspaces, and approve pending SuperBot actions.</p>

<h2>Gateway Configuration</h2>
<table>
  <thead>
    <tr>
      <th>Property</th>
      <th>Default Value</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Default Port</strong></td>
      <td><code>7331</code></td>
      <td>Configurable in Settings under Remote Access.</td>
    </tr>
    <tr>
      <td><strong>Network Binding</strong></td>
      <td><code>0.0.0.0</code></td>
      <td>Listens across local interfaces to allow mobile pairing on the same Wi-Fi subnet.</td>
    </tr>
    <tr>
      <td><strong>Authentication</strong></td>
      <td>Bearer Token / QR Handshake</td>
      <td>Paired devices exchange encrypted session tokens during initial setup.</td>
    </tr>
  </tbody>
</table>

<h2>Core Gateway Endpoints</h2>

<h3>Health and Handshake</h3>
<pre data-filename="GET /health"><code>GET /health

Response (200 OK):
{
  "status": "ok",
  "version": "1.0.0",
  "device_name": "MacBook-Pro.local"
}</code></pre>

<h3>System Metrics</h3>
<p>Query real-time CPU, memory, and active process telemetry:</p>
<pre data-filename="GET /api/metrics"><code>GET /api/metrics
Authorization: Bearer COMPANION_TOKEN

Response (200 OK):
{
  "cpu_percent": 14.2,
  "memory_used_mb": 4210,
  "active_terminals": 3
}</code></pre>

<h3>SuperBot Approvals</h3>
<p>Resolve pending tool executions or gate approvals remotely:</p>
<pre data-filename="POST /api/bots/approve"><code>POST /api/bots/approve
Content-Type: application/json
Authorization: Bearer COMPANION_TOKEN

{
  "approval_id": "appr_98234",
  "decision": "approved"
}</code></pre>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Does the health check endpoint require an API token?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>No. The /health and /api/handshake endpoints are open so companion devices can discover your desktop instance on your local network before authenticating.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can companion devices approve SuperBot actions over this gateway?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. The companion app calls POST /api/bots/approve with the approval ID and decision to resolve pending gates without touching your desktop.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">What port does the companion gateway listen on?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The gateway binds to port 7331 by default. You can change this port in your Remote Access settings.</p>
    </div>
  </div>
</div>
```
