---
title: "Environment Variable Reference"
subtitle: "System variables and session process injection"
seo_title: "Environment Variable Reference Guide | SuperConsole"
slug: environment-variable-reference
description: "Review the environment variables that SuperConsole reads from the system and injects into terminal sessions, CLI agents, and background automation jobs."
collection: reference
type: reference
order: 6
updated: 2026-10-23
status: verified
faq:
  - q: "Can I override system PATH inside SuperConsole?"
    a: "Yes. SuperConsole automatically enriches PATH with Homebrew and Cargo bin directories, and you can prepend additional paths in project environment settings."
  - q: "Are LLM API keys available to external CLI agents running in the terminal?"
    a: "Yes. Resolved keys such as ANTHROPIC_API_KEY or OPENAI_API_KEY are injected directly into the PTY process environment upon launch."
  - q: "Where does SuperConsole store its data if SUPERCONSOLE_DATA_DIR is unset?"
    a: "On macOS, SuperConsole defaults to ~/Library/Application Support/com.superconsole.app."
---

This reference lists the environment variables that SuperConsole reads from the host operating system, as well as the runtime variables it injects into terminal sessions, CLI agent runners, and background tasks.

## System Variables Read by SuperConsole

SuperConsole inspects these host variables during startup and runtime configuration:

| Variable | Required | Purpose | Default if unset |
| --- | --- | --- | --- |
| `SUPERCONSOLE_DATA_DIR` | No | Overrides the default filesystem location for the local database and app data. | `~/Library/Application Support/com.superconsole.app` |
| `TURSO_DATABASE_URL` | No | Connection URL for your personal Turso cloud database (`userdb`). | Configured in UI settings. |
| `TURSO_AUTH_TOKEN` | No | Authentication token for Turso cloud synchronization. | Configured in UI settings. |
| `WORKOS_CLIENT_ID` | No | Client identifier for optional WorkOS team authentication. | None |
| `WORKOS_API_KEY` | No | API key for WorkOS team authentication. | None |
| `SHELL` | No | Preferred user shell for spawned PTY terminal tabs. | `/bin/zsh` |
| `HOME` | Yes | User home directory used to locate CLI configurations and SSH keys. | System user directory |
| `PATH` | Yes | System binary search path. Enriched automatically with `/opt/homebrew/bin`, `/usr/local/bin`, and `~/.cargo/bin`. | System default |

## Variables Injected into Sessions

When launching a terminal tab, running a SuperBot, or starting a CLI runner (such as Claude Code or Droid), SuperConsole populates the process environment with these variables:

### SuperConsole Session Variables

| Variable | Description |
| --- | --- |
| `SUPERCONSOLE_WORKSPACE_ID` | The numeric ID of the active workspace. |
| `SUPERCONSOLE_TOKEN` | A temporary session token granting access to the SuperConsole MCP server and daemon. |
| `SUPERCONSOLE_PORT` | The local port where the companion gateway and trigger daemon listen (default `7331`). |

### Model Provider API Keys

Provider keys configured in project, org, or account settings are decrypted and exported into the session environment:

| Variable | Description |
| --- | --- |
| `ANTHROPIC_API_KEY` | API key for Anthropic models (`claude-3-7-sonnet`, `claude-3-5-haiku`). |
| `OPENAI_API_KEY` | API key for OpenAI models (`gpt-4o`, `o3-mini`, `o1`). |
| `GEMINI_API_KEY` | API key for Google Gemini models (`gemini-2.5-pro`, `gemini-2.0-flash`). |
| `OPENROUTER_API_KEY` | API key for routing queries through the OpenRouter gateway. |
| `OLLAMA_HOST` | Host address for local Ollama instances (default `http://localhost:11434`). |

### Scoped Project Variables

Any variable configured in **Settings -> Project Settings -> Environment Variables** or loaded from your workspace `.env` file is injected into the session process environment before execution begins.

## Frequently Asked Questions

### Can I override system PATH inside SuperConsole?
Yes. SuperConsole automatically enriches PATH with Homebrew and Cargo bin directories, and you can prepend additional paths in project environment settings.

### Are LLM API keys available to external CLI agents running in the terminal?
Yes. Resolved keys such as ANTHROPIC_API_KEY or OPENAI_API_KEY are injected directly into the PTY process environment upon launch.

### Where does SuperConsole store its data if SUPERCONSOLE_DATA_DIR is unset?
On macOS, SuperConsole defaults to ~/Library/Application Support/com.superconsole.app.

## Next- Learn how hierarchy and overriding work in [environment variables](/configuration/environment-variables).
- Read about disk mirroring in [project environment variables](/projects-and-scope/project-environment-variables-and-env-sync).
- Review MCP tool injection in [superconsole mcp server](/integrations/superconsole-mcp-server).
- Configure model credentials in [llm providers and api keys](/integrations/llm-providers-and-api-keys).

## Content / CMS HTML Export

```html
<p>This reference lists the environment variables that SuperConsole reads from the host operating system, as well as the runtime variables it injects into terminal sessions, CLI agent runners, and background tasks.</p>

<h2>System Variables Read by SuperConsole</h2>
<table>
  <thead>
    <tr>
      <th>Variable</th>
      <th>Required</th>
      <th>Purpose</th>
      <th>Default if Unset</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>SUPERCONSOLE_DATA_DIR</code></td>
      <td>No</td>
      <td>Overrides default directory for SQLite database and logs.</td>
      <td><code>~/Library/Application Support/com.superconsole.app</code></td>
    </tr>
    <tr>
      <td><code>TURSO_DATABASE_URL</code></td>
      <td>No</td>
      <td>Connection URL for personal Turso cloud sync (<code>userdb</code>).</td>
      <td>Configured in UI</td>
    </tr>
    <tr>
      <td><code>TURSO_AUTH_TOKEN</code></td>
      <td>No</td>
      <td>Authentication token for Turso cloud synchronization.</td>
      <td>Configured in UI</td>
    </tr>
    <tr>
      <td><code>SHELL</code></td>
      <td>No</td>
      <td>Preferred user shell for spawned PTY terminal tabs.</td>
      <td><code>/bin/zsh</code></td>
    </tr>
    <tr>
      <td><code>PATH</code></td>
      <td>Yes</td>
      <td>Enriched automatically with <code>/opt/homebrew/bin</code>, <code>/usr/local/bin</code>, and <code>~/.cargo/bin</code>.</td>
      <td>System default</td>
    </tr>
  </tbody>
</table>

<h2>Variables Injected into Sessions</h2>
<table>
  <thead>
    <tr>
      <th>Variable</th>
      <th>Category</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>SUPERCONSOLE_WORKSPACE_ID</code></td>
      <td>Session</td>
      <td>The numeric ID of the active workspace.</td>
    </tr>
    <tr>
      <td><code>SUPERCONSOLE_TOKEN</code></td>
      <td>Session</td>
      <td>Temporary session token granting access to the daemon and SuperConsole MCP server.</td>
    </tr>
    <tr>
      <td><code>SUPERCONSOLE_PORT</code></td>
      <td>Session</td>
      <td>Local port where companion gateway and HTTP trigger daemon listen (default 7331).</td>
    </tr>
    <tr>
      <td><code>ANTHROPIC_API_KEY</code></td>
      <td>Provider Keys</td>
      <td>Decrypted API key for Claude 3.5 Haiku and Claude 3.7 Sonnet.</td>
    </tr>
    <tr>
      <td><code>OPENAI_API_KEY</code></td>
      <td>Provider Keys</td>
      <td>Decrypted API key for GPT-4o, o3-mini, and o1.</td>
    </tr>
    <tr>
      <td><code>GEMINI_API_KEY</code></td>
      <td>Provider Keys</td>
      <td>Decrypted API key for Gemini 2.5 Pro and Gemini 2.0 Flash.</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I override system PATH inside SuperConsole?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. SuperConsole automatically enriches PATH with Homebrew and Cargo bin directories, and you can prepend additional paths in project environment settings.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Are LLM API keys available to external CLI agents running in the terminal?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. Resolved keys such as ANTHROPIC_API_KEY or OPENAI_API_KEY are injected directly into the PTY process environment upon launch.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Where does SuperConsole store its data if SUPERCONSOLE_DATA_DIR is unset?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>On macOS, SuperConsole defaults to ~/Library/Application Support/com.superconsole.app.</p>
    </div>
  </div>
</div>
```
