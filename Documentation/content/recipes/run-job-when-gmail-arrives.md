---
title: "Run a Job When a Gmail Arrives"
subtitle: "Automate agent tasks triggered by incoming emails"
seo_title: "Run a Workspace Job When a Gmail Arrives | SuperConsole"
slug: run-job-when-gmail-arrives
description: "Automate agent workflows when specific emails arrive in Gmail. Use SuperConsole connectors to poll inbox filters, parse content, and trigger coding tasks."
collection: recipes
type: how-to
order: 5
updated: 2026-10-22
status: verified
faq:
  - q: "How often does SuperConsole poll for new emails?"
    a: "When an email trigger is active, the background polling loop checks for matching unread messages every 60 seconds."
  - q: "Can I filter triggers by email subject or sender?"
    a: "Yes. You can specify sender addresses, label tags or subject keywords in the trigger configuration."
  - q: "Does the connector expose my full email inbox to the agent?"
    a: "Only messages matching your configured search filter are retrieved and passed into the job context."
---

You will configure SuperConsole to monitor your Gmail inbox for specific incoming messages and automatically trigger an agent workflow when a matching email arrives.

## Requirements

- SuperConsole running on macOS.
- An active Google account with the Gmail connector configured.
- A workspace job designed to process incoming email requests.

## Steps

1. In SuperConsole, open **Settings** on the left navigation rail and click **Connectors**.
2. Select **Gmail** and complete the OAuth authorization flow or provide your credentials.
3. Open your project workspace and navigate to the **Jobs** tab.
4. Click **New Job** (or edit an existing one).
5. In the **Trigger Type** dropdown, select **Email / Gmail**.
6. Set your filter query in the **Search Query** field (for example, `from:alerts@example.com subject:"Bug Report"`).
7. In the **Prompt Template** field, instruct the agent how to handle the message (for example: `An incoming bug report was received. Analyze the description in {{email.body}} and prepare a fix on a feature branch`).
8. Click **Save Job**.

## Check It Worked

Send a test email matching your search query to your connected Gmail account. Within 60 seconds, SuperConsole detects the message, marks it as read, and kicks off the execution in your workspace. You can watch the run in the active terminal or check the completed resolution in your **Inbox**.

## Next

- [Gmail Connector](/plugins-and-connectors/gmail): Full configuration options for Gmail integration.
- [Build Your First SuperBot](/recipes/build-your-first-superbot): Construct autonomous bots to process tasks.
- [Approve a Bot Action from Your Phone](/recipes/approve-bot-action-from-phone): Gate sensitive tools triggered by emails.

## Content / CMS HTML Export

```html
<p>SuperConsole lets you monitor Gmail for specific incoming messages and automatically trigger agentic workflows, parsing incoming content to initiate background coding and debugging tasks.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole running on macOS.</li>
  <li>An active Google account with the Gmail connector configured.</li>
  <li>A workspace job designed to process incoming email requests.</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Configure Gmail Connector</h3>
    <p>In SuperConsole, open <strong>Settings</strong> on the left navigation rail and click <strong>Connectors</strong>. Select <strong>Gmail</strong> and complete the authorization flow.</p>
  </div>
  <div data-step="2">
    <h3>Create or Edit Job</h3>
    <p>Open your project workspace and navigate to the <strong>Jobs</strong> tab. Click <strong>New Job</strong>.</p>
  </div>
  <div data-step="3">
    <h3>Configure Trigger Query</h3>
    <p>In the <strong>Trigger Type</strong> dropdown, select <strong>Email / Gmail</strong>. Specify your filter query (e.g., <code>from:alerts@example.com subject:"Bug Report"</code>).</p>
  </div>
  <div data-step="4">
    <h3>Define Action Prompt</h3>
    <p>In the <strong>Prompt Template</strong> field, instruct the agent how to handle the message (e.g., <code>An incoming bug report was received. Analyze {{email.body}} and prepare a fix on a feature branch</code>).</p>
  </div>
  <div data-step="5">
    <h3>Save Job</h3>
    <p>Click <strong>Save Job</strong> to activate email monitoring.</p>
  </div>
</div>

<h2>Verification</h2>
<p>Send a test email matching your search query to your connected Gmail account. Within 60 seconds, SuperConsole detects the message, marks it as read, and kicks off the execution in your workspace. You can watch the run in the active terminal or check the completed resolution in your <strong>Inbox</strong>.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="How often does SuperConsole poll for new emails?" data-open="false">
    <p>When an email trigger is active, the background polling loop checks for matching unread messages every 60 seconds.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I filter triggers by email subject or sender?" data-open="false">
    <p>Yes. You can specify sender addresses, label tags, or subject keywords in the trigger configuration.</p>
  </div>
  <div data-type="accordion-item" data-title="Does the connector expose my full email inbox to the agent?" data-open="false">
    <p>Only messages matching your configured search filter are retrieved and passed into the job context.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/plugins-and-connectors/gmail">Gmail Connector</a>: Full configuration options for Gmail integration.</li>
  <li><a href="/docs/recipes/build-your-first-superbot">Build Your First SuperBot</a>: Construct autonomous bots to process tasks.</li>
  <li><a href="/docs/recipes/approve-bot-action-from-phone">Approve a Bot Action from Your Phone</a>: Gate sensitive tools triggered by emails.</li>
</ul>
```
