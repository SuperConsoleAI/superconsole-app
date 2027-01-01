---
title: "Connect Your Own Turso and API Keys"
subtitle: "Step-by-step BYODB and BYOK setup"
seo_title: "Connect Your Own Turso and API Keys | SuperConsole"
slug: connect-turso-and-api-keys
description: "Connect your own Turso cloud database and add your personal LLM API keys in SuperConsole to activate multi-device replication and direct model billing."
collection: recipes
type: how-to
order: 13
updated: 2026-10-22
status: verified
faq:
  - q: "What permissions does the Turso token need?"
    a: "The token should have read and write permissions on your created database so the sync engine can provision tables and push outbox rows."
  - q: "Can I use multiple LLM providers simultaneously?"
    a: "Yes. You can add keys for Anthropic, OpenAI, Gemini and OpenRouter, switching between them from the status footer or chat model picker."
  - q: "Are Turso database credentials shared with teammates?"
    a: "No. Your userdb credentials remain on your device and are used only to synchronize your personal instances."
---

You will connect your own Turso cloud database (`userdb`) and configure direct LLM provider API keys to enable multi-device sync and pay-as-you-go model access.

## Requirements

- SuperConsole running on macOS.
- A free account on [turso.tech](https://turso.tech).
- At least one API key from an AI provider (such as Anthropic, OpenAI or Google Gemini).

## Steps

1. Create a Turso database and token using the Turso CLI:
   ```bash
   turso db create my-superconsole-db
   turso db tokens create my-superconsole-db
   ```
2. Copy the database URL (`libsql://my-superconsole-db-[user].turso.io`) and the auth token.
3. In SuperConsole, click **Settings** on the left sidebar rail and select the **Sync** tab.
4. Enter your Turso URL into the **Database URL** field and paste the token into **Auth Token**.
5. Click **Connect & Enable Sync**. The status badge updates to **Connected / Sync Active**.
6. Switch to the **Models** tab in **Settings**.
7. In the scope dropdown, select **Account** (to make keys available across all your workspaces).
8. Enter your provider keys (for example, paste your Anthropic `sk-ant-...` key or OpenAI `sk-...` key).
9. Click **Save**.

## Check It Worked

Navigate to your workspace, open a terminal or chat tab, and click the model picker chip in the status footer. Your configured providers display active checkmarks. Run a test prompt; the model streams immediately, and your usage metrics record with exact dollar estimates based on live pricing rates.

## Next

- [Bring Your Own Turso (userdb)](/your-data/bring-your-own-turso): In-depth guide to Turso replica architecture.
- [Share Env Vars Across a Team](/recipes/share-env-vars-across-a-team): Distribute environment variables.
- [Pick Up Work on a Second Device](/recipes/pick-up-work-second-device): Complete multi-device setup.

## Content / CMS HTML Export

```html
<p>SuperConsole lets you connect your own Turso cloud database and configure direct LLM provider API keys to enable private multi-device sync and pay-as-you-go model access.</p>

<h2>Requirements</h2>
<ul>
  <li>SuperConsole running on macOS.</li>
  <li>A free account on Turso (turso.tech).</li>
  <li>At least one API key from an AI provider (such as Anthropic, OpenAI, or Google Gemini).</li>
</ul>

<h2>Step-by-Step Guide</h2>
<div data-type="steps">
  <div data-step="1">
    <h3>Create Turso Database</h3>
    <p>Create a Turso database and authentication token using the Turso CLI:</p>
    <pre data-filename="terminal"><code>turso db create my-superconsole-db
turso db tokens create my-superconsole-db</code></pre>
  </div>
  <div data-step="2">
    <h3>Configure Sync in SuperConsole</h3>
    <p>In SuperConsole, click <strong>Settings</strong> on the left sidebar rail, select the <strong>Sync</strong> tab, and enter your database URL and auth token. Click <strong>Connect &amp; Enable Sync</strong>.</p>
  </div>
  <div data-step="3">
    <h3>Add LLM Provider Keys</h3>
    <p>Switch to the <strong>Models</strong> tab in <strong>Settings</strong>. Choose <strong>Account</strong> scope to make keys accessible across all workspaces, enter your provider keys, and click <strong>Save</strong>.</p>
  </div>
</div>

<h2>Verification</h2>
<p>Navigate to your workspace, open a terminal or chat tab, and click the model picker chip in the status footer. Your configured providers display active checkmarks. Run a test prompt; the model streams immediately, and your usage metrics record with exact dollar estimates based on live pricing rates.</p>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group">
  <div data-type="accordion-item" data-title="What permissions does the Turso token need?" data-open="false">
    <p>The token should have read and write permissions on your created database so the sync engine can provision tables and push outbox rows.</p>
  </div>
  <div data-type="accordion-item" data-title="Can I use multiple LLM providers simultaneously?" data-open="false">
    <p>Yes. You can add keys for Anthropic, OpenAI, Gemini, and OpenRouter, switching between them from the status footer or chat model picker.</p>
  </div>
  <div data-type="accordion-item" data-title="Are Turso credentials shared with teammates?" data-open="false">
    <p>No. Your userdb credentials remain on your device and are used only to synchronize your personal instances.</p>
  </div>
</div>

<h2>Next Steps</h2>
<ul>
  <li><a href="/docs/your-data/bring-your-own-turso">Bring Your Own Turso (userdb)</a>: In-depth guide to Turso replica architecture.</li>
  <li><a href="/docs/recipes/share-env-vars-across-a-team">Share Env Vars Across a Team</a>: Distribute environment variables.</li>
  <li><a href="/docs/recipes/pick-up-work-second-device">Work on Second Device</a>: Complete multi-device setup.</li>
</ul>
```
