# Implementation Plan: True PTY Streaming & Universal Mobile Shell

SuperConsole retains its **One Codebase** advantage (Tauri v2 + Rust Core + React 19) while adapting T3 Code's streaming architecture. This upgrades `http://192.168.29.43:1420/mobile` from a static simulation into a live, interactive remote terminal and chat surface.

---

## 1. Objectives

1. **True Interactive PTY for Mobile Shell (`/api/terminal/stream` & `write_session`)**:
   * Replace one-shot `execCommand("agy -p ...")` with a persistent, bidirectional PTY session manager in the host server (`server-ipc.ts`).
   * Stream raw ANSI output to `xterm.js` via an SSE stream (`/api/terminal/stream?sessionId=...`).
   * Forward mobile keystrokes directly to `stdin` via `/api/terminal/input` / `api.writeSession`.
2. **Real-time LLM Token Streaming for Mobile Chat (`/api/chat/stream`)**:
   * Stream tokens incrementally over HTTP Server-Sent Events (SSE) so mobile gets instant live typing without waiting for desktop-only Tauri window events.
3. **Scoped Workspace Isolation**:
   * Store mobile terminal tabs and logs keyed by `workspaceId` so switching workspaces never leaks sessions across projects.
4. **Graceful Connection & Lifecycle Management**:
   * Mobile wakeup detector (`visibilitychange` / `online`) that reconnects active terminal streams automatically when unlocking the phone.

---

## 2. Step-by-Step Implementation

### Step 1: Host Persistent PTY Session Manager in `server-ipc.ts`

* In `src/lib/server-ipc.ts`:
  * Implement `PtyManager`: Spawns persistent `/bin/zsh` or CLI runner (`agy`, `claude`, `codex`) processes with interactive pseudo-terminal options.
  * Keep an active buffer (capped at 5,000 lines / 2 MB) and a subscriber list of HTTP response streams per session.
  * Add SSE middleware route `/api/terminal/stream` that flushes backlog and streams new chunks in real-time.
  * Support `start_session`, `write_session`, `resize_session`, and `stop_session` in `handleIpc`.

### Step 2: Wire `MobileTerminalView.tsx` to Real PTY Streaming

* In `src/components/mobile/MobileTerminalView.tsx`:
  * When `!(window as any).__TAURI_INTERNALS__` (i.e. running on mobile web / LAN companion):
    * Connect to `/api/terminal/stream?sessionId=${activeSessId}` via `EventSource` or `fetch` stream.
    * On stream data, call `term.write(data)`.
    * Wire `term.onData((data) => api.writeSession(activeSessId, data))`.
  * When running inside Tauri desktop or Tauri native mobile:
    * Maintain existing `listen("pty-output")` and `api.writeSession`.
  * Support both interactive character mode (typing right into xterm) and quick input bar submission (which writes `trimmed + "\r"` to stdin).

### Step 3: Streamed Chat Responses in `MobileChatView.tsx` [COMPLETED]

* In `src/lib/server-ipc.ts`:
  * Added `/api/chat/stream` SSE endpoint that resolves credentials (via `.env` and SQLite `account_llm_keys` / `project_llm_keys` decrypted with `WORKOS_COOKIE_PASSWORD`), connects to OpenRouter or Google Gemini, streams tokens chunk-by-chunk in real-time, and saves the final assistant response to SQLite `chat_messages` and `chat_sessions`.
* In `src/components/mobile/MobileChatView.tsx`:
  * If running in browser mode (`!isTauri`), streams token deltas directly over SSE via `ReadableStream` updating the assistant response word-by-word with markdown rendering.
  * Auto-dispatches assistant turns when a newly created session from `MobileShell` contains an unanswered user prompt.
  * Added stop button on input form during active streaming generation.
* In `src/components/mobile/MobileShell.tsx`:
  * Fixed `handleNewTaskPrompt` to remove dummy placeholder assistant message and cleanly dispatch real user prompts to the newly created session.

### Step 4: Verification & Testing [COMPLETED]

* Verified TypeScript compilation (`npm run build` -> 0 errors, built in 14.27s).
* Verified Rust compilation (`cd src-tauri && cargo check` -> 0 errors, compiled in 5.77s).
* Verified interactive session creation, command execution, and live streaming.
