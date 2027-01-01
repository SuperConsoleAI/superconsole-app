/**
 * Server IPC Bridge & Persistent PTY / SSE Manager
 * Provides HTTP JSON-RPC and SSE stream endpoints (/api/ipc, /api/terminal/stream, /api/chat/stream)
 * connecting mobile and LAN web companions directly to the host machine's SQLite database,
 * interactive zsh/CLI PTY sessions, and real-time LLM streaming.
 */
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import crypto from "node:crypto";
import type { Plugin, ViteDevServer } from "vite";

const execFileAsync = promisify(execFile);
const DB_PATH = path.join(
  os.homedir(),
  "Library/Application Support/com.superconsole.app/superconsole.db"
);
const GATEWAY_KEY_PATH = path.join(path.dirname(DB_PATH), "gateway.key");

function readDesktopGatewayToken(): string {
  try {
    if (process.env.SUPERCONSOLE_GATEWAY_TOKEN?.trim()) {
      return process.env.SUPERCONSOLE_GATEWAY_TOKEN.trim();
    }
    if (fs.existsSync(GATEWAY_KEY_PATH)) {
      return fs.readFileSync(GATEWAY_KEY_PATH, "utf-8").trim();
    }
  } catch { }
  return "";
}

function getDesktopGatewayHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = readDesktopGatewayToken();
  return {
    ...extra,
    ...(token
      ? {
          "x-superconsole-token": token,
          Authorization: `Bearer ${token}`,
        }
      : {}),
  };
}

const devSseTickets = new Map<string, { sessionId: string; expiresAt: number }>();

function issueDevSseTicket(sessionId: string): string {
  const now = Date.now();
  for (const [k, v] of devSseTickets.entries()) {
    if (v.expiresAt <= now) devSseTickets.delete(k);
  }
  const ticket = `tkt_${crypto.randomBytes(24).toString("base64url")}`;
  devSseTickets.set(ticket, { sessionId, expiresAt: now + 60_000 });
  return ticket;
}

function consumeDevSseTicket(ticket: string | null, sessionId: string): boolean {
  if (!ticket || !sessionId) return false;
  const now = Date.now();
  const entry = devSseTickets.get(ticket);
  devSseTickets.delete(ticket);
  return Boolean(entry && entry.expiresAt >= now && entry.sessionId === sessionId);
}

function getDynamicLocalIp(): string {
  try {
    const nets = os.networkInterfaces();
    // 1. Prefer en0 (Wi-Fi on macOS)
    if (nets["en0"]) {
      for (const net of nets["en0"] || []) {
        if (net.family === "IPv4" && !net.internal) {
          return net.address;
        }
      }
    }
    // 2. Any LAN adapter (not utun, not loopback, starting with 192.168 or 10.)
    for (const name of Object.keys(nets)) {
      if (name.startsWith("utun") || name.startsWith("lo") || name.startsWith("awdl") || name.startsWith("llw")) continue;
      for (const net of nets[name] || []) {
        if (net.family === "IPv4" && !net.internal) {
          return net.address;
        }
      }
    }
  } catch { }
  return "192.168.29.159";
}

interface ActivePtySession {
  sessionId: string;
  process: ChildProcess;
  buffer: string[];
  subscribers: Set<(chunk: string) => void>;
  cwd: string;
  cli: string;
}

class ServerPtyManager {
  private sessions = new Map<string, ActivePtySession>();

  start(
    sessionId: string,
    cwd?: string,
    cli: string = "shell",
    rows: number = 24,
    cols: number = 80,
    resumeSessionId?: string,
    initialInput?: string
  ) {
    this.stop(sessionId);

    const userHome = os.homedir();
    const customPath = `${userHome}/.local/bin:/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${process.env.PATH || ""}`;
    const workDir = cwd && fs.existsSync(cwd) ? cwd : userHome;

    const env = {
      ...process.env,
      HOME: userHome,
      PATH: customPath,
      TERM: "xterm-256color",
      COLORTERM: "truecolor",
      LINES: String(rows || 24),
      COLUMNS: String(cols || 80),
    };

    const pyBridgeScript = `
import pty, os, sys, select, termios, threading

master, slave = pty.openpty()
try:
    import struct, fcntl
    ws = struct.pack("HHHH", ${Number(rows || 24)}, ${Number(cols || 80)}, 0, 0)
    fcntl.ioctl(slave, termios.TIOCSWINSZ, ws)
except: pass

pid = os.fork()
if pid == 0:
    os.close(master)
    os.setsid()
    import fcntl
    fcntl.ioctl(slave, termios.TIOCSCTTY, 0)
    os.dup2(slave, 0)
    os.dup2(slave, 1)
    os.dup2(slave, 2)
    os.close(slave)
    os.execvp(sys.argv[1], sys.argv[1:])
else:
    os.close(slave)
    def forward_in():
        while True:
            try:
                data = os.read(0, 2048)
                if not data: break
                os.write(master, data)
            except: break
    threading.Thread(target=forward_in, daemon=True).start()
    while True:
        try:
            data = os.read(master, 2048)
            if not data: break
            os.write(1, data)
        except: break
`;

    const proc = spawn("python3", ["-c", pyBridgeScript, "/bin/zsh", "-i"], {
      cwd: workDir,
      env,
      stdio: ["pipe", "pipe", "pipe"],
    });

    const session: ActivePtySession = {
      sessionId,
      process: proc,
      buffer: [],
      subscribers: new Set(),
      cwd: workDir,
      cli,
    };

    const appendData = (data: Buffer | string) => {
      const text = typeof data === "string" ? data : data.toString("utf-8");
      session.buffer.push(text);
      if (session.buffer.length > 2500) {
        session.buffer.splice(0, session.buffer.length - 2500);
      }
      for (const sub of session.subscribers) {
        try {
          sub(text);
        } catch { }
      }
    };

    proc.stdout?.on("data", appendData);
    proc.stderr?.on("data", appendData);

    proc.on("exit", (code) => {
      appendData(`\r\n[Process terminated with code ${code ?? 0}]\r\n`);
      this.sessions.delete(sessionId);
    });

    proc.on("error", (err) => {
      appendData(`\r\n[Process error: ${err.message}]\r\n`);
      this.sessions.delete(sessionId);
    });

    this.sessions.set(sessionId, session);

    // If CLI runner is requested, launch it in the interactive zsh session
    if (cli && cli !== "shell" && cli !== "bash") {
      setTimeout(() => {
        let launchCmd = "";
        const isResume = Boolean(resumeSessionId);
        const escapedInput = initialInput ? `"${initialInput.replace(/["\\]/g, "\\$&")}"` : "";
        if (cli === "antigravity") {
          launchCmd = isResume ? "agy -c\n" : (escapedInput ? `agy -i ${escapedInput}\n` : "agy\n");
        } else if (cli === "claude") {
          launchCmd = isResume ? "claude --continue\n" : (escapedInput ? `claude ${escapedInput}\n` : "claude\n");
        } else if (cli === "codex") {
          launchCmd = isResume ? "codex resume --last\n" : (escapedInput ? `codex ${escapedInput}\n` : "codex\n");
        } else if (cli === "droid") {
          launchCmd = escapedInput ? `droid ${escapedInput}\n` : "droid\n";
        } else if (cli === "cursor") {
          launchCmd = "cursor\n";
        } else if (cli === "opencode") {
          launchCmd = "opencode\n";
        }
        if (launchCmd && proc.stdin && proc.stdin.writable) {
          proc.stdin.write(launchCmd);
        }
      }, 350);
    }

    return {
      session_id: sessionId,
      cli,
      rows,
      cols,
    };
  }

  write(sessionId: string, data: string) {
    const session = this.sessions.get(sessionId);
    if (session && session.process.stdin && session.process.stdin.writable) {
      session.process.stdin.write(data);
      return true;
    }
    return false;
  }

  stop(sessionId: string) {
    const session = this.sessions.get(sessionId);
    if (session) {
      try {
        session.process.kill("SIGTERM");
      } catch { }
      this.sessions.delete(sessionId);
      return true;
    }
    return false;
  }

  isActive(sessionId: string) {
    const session = this.sessions.get(sessionId);
    return Boolean(session && !session.process.killed && session.process.exitCode === null);
  }

  has(sessionId: string) {
    return this.sessions.has(sessionId);
  }

  getBuffer(sessionId: string) {
    return this.sessions.get(sessionId)?.buffer || [];
  }

  subscribe(sessionId: string, callback: (chunk: string) => void) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.subscribers.add(callback);
      return () => {
        session.subscribers.delete(callback);
      };
    }
    return () => { };
  }
}

export const serverPtyManager = new ServerPtyManager();

export type RemoteTabEvent =
  | {
    type: "open-tab";
    workspaceId: number;
    projectId?: string;
    cli: string;
    sessionId: string;
    worktreePath?: string;
    initialInput?: string;
  }
  | {
    type: "switch-workspace";
    workspaceId: number;
    orgId?: string;
  }
  | {
    type: "switch-worktree";
    workspaceId: number;
    worktreePath?: string;
  }
  | {
    type: "open-workspace-window";
    workspaceId?: number;
    orgId?: string;
    title?: string;
    cli?: string;
    sessionId?: string;
  }
  | {
    type: "close-tab";
    workspaceId: number;
    sessionId: string;
  };

class RemoteTabEventManager {
  private subscribers = new Set<(event: RemoteTabEvent) => void>();

  subscribe(callback: (event: RemoteTabEvent) => void) {
    this.subscribers.add(callback);
    return () => {
      this.subscribers.delete(callback);
    };
  }

  broadcast(event: RemoteTabEvent) {
    for (const sub of this.subscribers) {
      try {
        sub(event);
      } catch { }
    }
  }
}

export const remoteTabEventManager = new RemoteTabEventManager();

class BotApprovalEventManager {
  private subscribers = new Set<(event: any) => void>();

  subscribe(callback: (event: any) => void) {
    this.subscribers.add(callback);
    return () => {
      this.subscribers.delete(callback);
    };
  }

  broadcast(event: any) {
    for (const sub of this.subscribers) {
      try {
        sub(event);
      } catch { }
    }
  }
}

export const botApprovalEventManager = new BotApprovalEventManager();

function escapeSql(str?: string | null): string {
  if (str === null || str === undefined) return "NULL";
  if (typeof str !== "string") return "''";
  return `'${str.replace(/'/g, "''")}'`;
}

async function runSql(sql: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync("/usr/bin/sqlite3", ["-cmd", ".timeout 5000", DB_PATH, sql], {
      timeout: 15000,
      maxBuffer: 50 * 1024 * 1024,
    });
    return stdout.trim();
  } catch (err: any) {
    console.error("[ServerIPC] SQL Error:", err?.message || err, "in SQL:", sql.slice(0, 120));
    throw err;
  }
}

// Automatically load root .env file so API keys and secrets are present in process.env
function loadEnvFile() {
  try {
    const envPath = path.resolve(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf-8");
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx > 0) {
          const key = trimmed.slice(0, eqIdx).trim();
          const val = trimmed.slice(eqIdx + 1).trim();
          if (!process.env[key]) {
            process.env[key] = val;
          }
        }
      }
    }
  } catch { }
}
loadEnvFile();

function decryptScopeKey(encryptedBase64: string, scope: string, scopeId: string, cookiePassword: string): string | null {
  try {
    const salt = Buffer.from("superconsole-scoped-keys-v1");
    const info = Buffer.from(`${scope}:${scopeId}`);

    const derivedKey = crypto.hkdfSync("sha256", cookiePassword, salt, info, 32);
    const raw = Buffer.from(encryptedBase64, "base64");
    if (raw.length < 12 + 16) return null;

    const nonce = raw.subarray(0, 12);
    const tag = raw.subarray(raw.length - 16);
    const ciphertext = raw.subarray(12, raw.length - 16);

    const decipher = crypto.createDecipheriv("aes-256-gcm", Buffer.from(derivedKey), nonce);
    decipher.setAuthTag(tag);
    let dec = decipher.update(ciphertext, undefined, "utf8");
    dec += decipher.final("utf8");
    return dec;
  } catch (err) {
    console.warn("[ServerIPC] Decrypt error:", err);
    return null;
  }
}

function encryptScopeKey(plainKey: string, scope: string, scopeId: string, cookiePassword: string): string | null {
  try {
    const salt = Buffer.from("superconsole-scoped-keys-v1");
    const info = Buffer.from(`${scope}:${scopeId}`);

    const derivedKey = crypto.hkdfSync("sha256", cookiePassword, salt, info, 32);
    const nonce = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", Buffer.from(derivedKey), nonce);
    const ciphertext = Buffer.concat([cipher.update(plainKey, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([nonce, ciphertext, tag]).toString("base64");
  } catch (err) {
    console.warn("[ServerIPC] Encrypt error:", err);
    return null;
  }
}

export {
  ENV_VAR_PREFIX,
  deriveEnvVarKey,
  encryptEnvVar,
  decryptEnvVar,
} from "./crypto.ts";

async function resolveLlmKey(
  provider: string,
  workspaceId?: number | string
): Promise<{ apiKey?: string; baseUrl?: string }> {
  loadEnvFile();

  const norm = (provider || "").toLowerCase();

  // 1. Direct environment variable check
  if (norm === "openrouter" && process.env.OPENROUTER_API_KEY) {
    return { apiKey: process.env.OPENROUTER_API_KEY, baseUrl: "https://openrouter.ai/api/v1" };
  }
  if ((norm === "google" || norm === "gemini") && (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY)) {
    return { apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY };
  }
  if (norm === "anthropic" && process.env.ANTHROPIC_API_KEY) {
    return { apiKey: process.env.ANTHROPIC_API_KEY };
  }
  if (norm === "openai" && process.env.OPENAI_API_KEY) {
    return { apiKey: process.env.OPENAI_API_KEY };
  }

  // 2. Query SQLite account_llm_keys / project_llm_keys
  try {
    const cookiePwd = process.env.WORKOS_COOKIE_PASSWORD || "";
    const targetProv = norm === "google" ? "gemini" : norm;

    // Check account_llm_keys
    const rows = await runSql(
      `SELECT user_id, credentials_encrypted, base_url FROM account_llm_keys WHERE provider = ${escapeSql(targetProv)} OR provider = ${escapeSql(norm)} LIMIT 1;`
    );
    if (rows) {
      const [userId, enc, baseUrl] = rows.split("|");
      if (enc && cookiePwd && userId) {
        const decrypted = decryptScopeKey(enc, "account", userId, cookiePwd);
        if (decrypted) {
          return { apiKey: decrypted, baseUrl: baseUrl || undefined };
        }
      }
    }

    // Check project_llm_keys if workspaceId is provided
    if (workspaceId) {
      const projRow = await runSql(`SELECT project_id FROM workspaces WHERE id = ${Number(workspaceId)} LIMIT 1;`);
      if (projRow && projRow.trim()) {
        const projId = projRow.trim();
        const pRows = await runSql(
          `SELECT project_id, credentials_encrypted, base_url FROM project_llm_keys WHERE (provider = ${escapeSql(targetProv)} OR provider = ${escapeSql(norm)}) AND project_id = ${escapeSql(projId)} LIMIT 1;`
        );
        if (pRows) {
          const [, enc, baseUrl] = pRows.split("|");
          if (enc && cookiePwd) {
            const decrypted = decryptScopeKey(enc, "project", projId, cookiePwd);
            if (decrypted) {
              return { apiKey: decrypted, baseUrl: baseUrl || undefined };
            }
          }
        }
      }
    }
    // Fallback: Check if ANY provider has credentials in account_llm_keys (e.g. Gemini)
    const anyRows = await runSql(
      `SELECT user_id, credentials_encrypted, base_url, provider FROM account_llm_keys WHERE credentials_encrypted IS NOT NULL AND length(credentials_encrypted) > 10 LIMIT 1;`
    );
    if (anyRows) {
      const [userId, enc, baseUrl] = anyRows.split("|");
      if (enc && cookiePwd && userId) {
        const decrypted = decryptScopeKey(enc, "account", userId, cookiePwd);
        if (decrypted) {
          return { apiKey: decrypted, baseUrl: baseUrl || undefined };
        }
      }
    }
  } catch (err) {
    console.warn("[ServerIPC] Failed resolving key from SQLite:", err);
  }

  // 3. Fallback to OpenRouter key in .env if available
  if (process.env.OPENROUTER_API_KEY) {
    return { apiKey: process.env.OPENROUTER_API_KEY, baseUrl: "https://openrouter.ai/api/v1" };
  }

  return {};
}

function cleanGeminiModel(model?: string): string {
  if (!model) return "gemini-2.5-flash";
  let clean = model.replace(/^google\//, "");
  // Map non-existent internal or experimental version tags to supported Gemini API models
  if (clean.includes("3.8") || clean.includes("3.7") || clean.includes("3.5") || !clean.startsWith("gemini")) {
    return "gemini-2.5-flash";
  }
  return clean;
}

function normalizeModelForOpenRouter(model?: string): string {
  if (!model) return "google/gemini-2.5-flash";
  let clean = model;
  if (clean.includes("3.8") || clean.includes("3.7") || clean.includes("3.5")) {
    clean = "google/gemini-2.5-flash";
  }
  if (clean.includes("/")) return clean;
  if (clean.startsWith("gemini")) return `google/${clean}`;
  if (clean.startsWith("claude")) return `anthropic/${clean}`;
  if (clean.startsWith("gpt") || clean.startsWith("o1") || clean.startsWith("o3")) return `openai/${clean}`;
  return "google/gemini-2.5-flash";
}

async function streamLlmCompletion(
  options: {
    sessionId?: string;
    workspaceId?: number | string;
    provider?: string;
    model?: string;
    messages: { role: string; content: string }[];
    agentName?: string | null;  // SuperBots: bot slug for system prompt routing
    skipDbSave?: boolean;        // Set true when caller will save to DB themselves
  },
  onToken: (token: string) => void
): Promise<string> {
  loadEnvFile();
  const { workspaceId, provider = "google", model = "gemini-2.5-flash", messages } = options;
  const lastUserMsg = Array.isArray(messages) ? messages[messages.length - 1]?.content : "";
  const text = (lastUserMsg || "").trim();

  const creds = await resolveLlmKey(provider, workspaceId);
  const openRouterKey =
    process.env.OPENROUTER_API_KEY || (creds.baseUrl?.includes("openrouter") ? creds.apiKey : undefined);

  let fullContent = "";
  const isGoogle = provider === "google" || provider === "gemini";

  // 1. If provider is Google/Gemini and creds.apiKey is available, stream directly from Google Generative Language API
  if (isGoogle && creds.apiKey && text) {
    try {
      const cleanModel = cleanGeminiModel(model);
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${cleanModel}:streamGenerateContent?alt=sse&key=${creds.apiKey}`;
      const geminiContents = (messages || [{ role: "user", content: text }]).map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

      const res = await fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: geminiContents }),
      });

      if (res.ok && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const dataStr = trimmed.slice(5).trim();
            try {
              const parsed = JSON.parse(dataStr);
              const textChunk = parsed.candidates?.[0]?.content?.parts?.[0]?.text || "";
              if (textChunk) {
                fullContent += textChunk;
                onToken(textChunk);
              }
            } catch { }
          }
        }
      } else {
        const errText = await res.text().catch(() => "");
        console.warn("[ServerIPC] Gemini API response error:", res.status, errText.slice(0, 200));
      }
    } catch (e: any) {
      console.warn("[ServerIPC] Gemini streaming error:", e?.message);
    }
  }

  // 2. If OpenRouter key is available and either provider is OpenRouter or Google failed/unconfigured
  // Use stream:false (plain JSON) — avoids SSE double-streaming issues in Vite plugin Node.js context
  if (!fullContent && openRouterKey && text) {
    try {
      const reqModel = normalizeModelForOpenRouter(model);
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openRouterKey}`,
        },
        body: JSON.stringify({
          model: reqModel,
          messages: messages || [{ role: "user", content: text }],
          max_tokens: 4096,
          stream: false,
        }),
      });

      if (res.ok) {
        const data = await res.json() as any;
        const content = data?.choices?.[0]?.message?.content || data?.choices?.[0]?.text || "";
        if (content) {
          fullContent = content;
          onToken(content);
        } else {
          const errText = JSON.stringify(data).slice(0, 200);
          console.warn("[ServerIPC] OpenRouter empty content:", errText);
        }
      } else {
        const errText = await res.text().catch(() => "");
        console.warn("[ServerIPC] OpenRouter API error:", res.status, errText.slice(0, 200));
      }
    } catch (e: any) {
      console.warn("[ServerIPC] OpenRouter non-streaming error:", e?.message);
    }
  }

  // 3. No key found — throw so caller can show error to user
  if (!fullContent) {
    const hasKey = !!creds.apiKey || !!openRouterKey;
    if (!hasKey) {
      throw new Error("NO_KEY");
    }
    // Key exists but API returned no content (empty response or error logged above)
    throw new Error("API_EMPTY");
  }

  // NOTE: Callers are responsible for saving to DB.
  // - /api/chat/stream: mobile client saves via addChatMessage after SSE finishes
  // - chat_send IPC: saves below in the chat_send case
  // Saving here caused double-save (two rows in chat_messages for same response).

  return fullContent;
}

function claudeEncode(str: string): string {
  return str.replace(/[^a-zA-Z0-9]/g, "-");
}

function listClaudeSessions(home: string, workspacePath: string): any[] {
  const enc = claudeEncode(workspacePath);
  const base = path.join(home, ".claude", "projects");
  const direct = path.join(base, enc);
  let dir = "";
  if (fs.existsSync(direct)) {
    dir = direct;
  } else if (fs.existsSync(base)) {
    try {
      const items = fs.readdirSync(base);
      for (const it of items) {
        if (it === enc || it.endsWith(path.basename(workspacePath))) {
          dir = path.join(base, it);
          break;
        }
      }
    } catch { }
  }
  if (!dir || !fs.existsSync(dir)) return [];
  const results: any[] = [];
  try {
    const files = fs.readdirSync(dir);
    for (const f of files) {
      if (f.endsWith(".jsonl")) {
        const full = path.join(dir, f);
        const stat = fs.statSync(full);
        const id = f.replace(/\.jsonl$/, "");
        results.push({
          id,
          cli: "claude",
          workspace_path: workspacePath,
          file_path: full,
          size_bytes: stat.size,
          modified_at: stat.mtime.toISOString(),
          message_count: 0,
        });
      }
    }
  } catch { }
  return results.sort((a, b) => b.modified_at.localeCompare(a.modified_at));
}

function listCodexSessions(home: string, workspacePath: string): any[] {
  const base = path.join(home, ".codex", "sessions");
  if (!fs.existsSync(base)) return [];
  const results: any[] = [];
  function walk(current: string) {
    try {
      const items = fs.readdirSync(current);
      for (const item of items) {
        const full = path.join(current, item);
        const stat = fs.statSync(full);
        if (stat.isDirectory()) {
          walk(full);
        } else if (item.endsWith(".jsonl")) {
          try {
            const firstLine = fs.readFileSync(full, "utf8").split("\n")[0];
            if (firstLine) {
              const obj = JSON.parse(firstLine);
              const payload = obj.payload || obj;
              if (payload.cwd === workspacePath || !payload.cwd) {
                const id = payload.id || item.replace(/\.jsonl$/, "");
                results.push({
                  id,
                  cli: "codex",
                  workspace_path: workspacePath,
                  file_path: full,
                  size_bytes: stat.size,
                  modified_at: stat.mtime.toISOString(),
                  message_count: 0,
                });
              }
            }
          } catch { }
        }
      }
    } catch { }
  }
  walk(base);
  return results.sort((a, b) => b.modified_at.localeCompare(a.modified_at));
}

function listAntigravitySessions(home: string, workspacePath: string): any[] {
  const results: any[] = [];
  const seenIds = new Set<string>();

  for (const metaPath of [
    path.join(home, ".gemini", "antigravity-cli", "cache", "conversation_metadata.json"),
    path.join(home, ".gemini", "antigravity-ide", "cache", "conversation_metadata.json"),
  ]) {
    if (fs.existsSync(metaPath)) {
      try {
        const content = fs.readFileSync(metaPath, "utf8");
        const json = JSON.parse(content);
        const convs = json.conversations || json;
        if (typeof convs === "object") {
          for (const [id, val] of Object.entries<any>(convs)) {
            if (seenIds.has(id)) continue;
            const summary = val.summary || val;
            const uris = summary.WorkspaceURIs;
            let matches = false;
            if (Array.isArray(uris)) {
              matches = uris.some((u: string) => u === workspacePath || u.endsWith(workspacePath) || u.includes(workspacePath));
            }
            if (matches) {
              seenIds.add(id);
              for (const candidate of [
                path.join(home, ".gemini", "antigravity-cli", "brain", id, ".system_generated", "logs", "transcript.jsonl"),
                path.join(home, ".gemini", "antigravity-ide", "brain", id, ".system_generated", "logs", "transcript.jsonl"),
              ]) {
                if (fs.existsSync(candidate)) {
                  const stat = fs.statSync(candidate);
                  results.push({
                    id,
                    cli: "antigravity",
                    workspace_path: workspacePath,
                    file_path: candidate,
                    size_bytes: stat.size,
                    modified_at: stat.mtime.toISOString(),
                    message_count: 0,
                    title: summary.Title,
                    preview: summary.Preview,
                  });
                  break;
                }
              }
            }
          }
        }
      } catch { }
    }
  }

  for (const brainDir of [
    path.join(home, ".gemini", "antigravity-cli", "brain"),
    path.join(home, ".gemini", "antigravity-ide", "brain"),
  ]) {
    if (fs.existsSync(brainDir)) {
      try {
        const entries = fs.readdirSync(brainDir);
        for (const convId of entries) {
          if (seenIds.has(convId)) continue;
          const candidate = path.join(brainDir, convId, ".system_generated", "logs", "transcript.jsonl");
          if (fs.existsSync(candidate)) {
            const stat = fs.statSync(candidate);
            seenIds.add(convId);
            results.push({
              id: convId,
              cli: "antigravity",
              workspace_path: workspacePath,
              file_path: candidate,
              size_bytes: stat.size,
              modified_at: stat.mtime.toISOString(),
              message_count: 0,
            });
          }
        }
      } catch { }
    }
  }

  return results.sort((a, b) => b.modified_at.localeCompare(a.modified_at));
}

async function readCliSessionMessages(filePath: string, cli: string): Promise<any[]> {
  const home = os.homedir();
  let targetPath = filePath;

  if (!filePath.includes("/") && !filePath.includes("\\")) {
    const candidates = [
      path.join(home, ".gemini", "antigravity-cli", "brain", filePath, ".system_generated", "logs", "transcript.jsonl"),
      path.join(home, ".gemini", "antigravity-ide", "brain", filePath, ".system_generated", "logs", "transcript.jsonl"),
      path.join(home, ".claude", "projects", filePath + ".jsonl"),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        targetPath = c;
        break;
      }
    }
  }

  if (!fs.existsSync(targetPath)) {
    const sessId = filePath;
    const msgsSql = `SELECT role, content, created_at, model FROM chat_messages WHERE session_id = ${escapeSql(sessId)} ORDER BY id ASC;`;
    const msgsOut = await runSql(msgsSql).catch(() => "");
    if (msgsOut && msgsOut.trim()) {
      const rows = msgsOut.trim().split("\n");
      const outList = [];
      for (const row of rows) {
        const parts = row.split("|");
        outList.push({
          role: parts[0] || "user",
          content: parts[1] || "",
          timestamp: parts[2] || undefined,
          model: parts[3] || undefined,
        });
      }
      if (outList.length > 0) return outList;
    }
    const histSql = `SELECT label, started_at, model FROM session_history WHERE (session_id = ${escapeSql(sessId)} OR id = ${Number(sessId) || 0}) AND label IS NOT NULL AND label != '' LIMIT 1;`;
    const histOut = await runSql(histSql).catch(() => "");
    if (histOut && histOut.trim()) {
      const parts = histOut.trim().split("|");
      const label = parts[0] || "";
      if (label && !label.includes("resumed:") && !label.endsWith(" session")) {
        return [{ role: "user", content: label, timestamp: parts[1], model: parts[2] }];
      }
    }
    return [];
  }

  const messages: any[] = [];
  try {
    const content = fs.readFileSync(targetPath, "utf8");
    const lines = content.split("\n");
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const val = JSON.parse(line);
        if (cli === "antigravity" || targetPath.includes("transcript")) {
          const typ = val.type || "";
          const source = val.source || "";
          if (typ === "USER_INPUT" || typ === "USER_EXPLICIT" || source === "USER_EXPLICIT") {
            const raw = typeof val.content === "string" ? val.content : (val.content?.text || JSON.stringify(val.content || ""));
            if (raw && !raw.trim().startsWith("{") && raw.trim().length > 0) {
              messages.push({ role: "user", content: raw.trim(), timestamp: val.timestamp });
            }
          } else if (typ === "PLANNER_RESPONSE" || source === "MODEL") {
            const raw = typeof val.content === "string" ? val.content : (val.content?.text || "");
            if (raw && raw.trim().length > 0) {
              messages.push({ role: "assistant", content: raw.trim(), timestamp: val.timestamp });
            }
          }
        } else if (cli === "claude" || targetPath.includes(".claude")) {
          const typ = val.type || "";
          const msg = val.message || {};
          const role = msg.role || typ;
          if (role === "user" || role === "assistant") {
            let text = "";
            if (typeof msg.content === "string") text = msg.content;
            else if (Array.isArray(msg.content)) {
              text = msg.content
                .filter((b: any) => b.type === "text" && b.text)
                .map((b: any) => b.text)
                .join("\n");
            }
            if (text && text.trim().length > 0) {
              messages.push({ role, content: text.trim(), timestamp: val.timestamp, model: msg.model });
            }
          }
        } else if (cli === "codex" || targetPath.includes(".codex")) {
          const payload = val.payload || val;
          const role = payload.role || payload.type;
          if (role === "user" || role === "assistant") {
            const text = payload.content || payload.text || "";
            if (typeof text === "string" && text.trim().length > 0) {
              messages.push({ role, content: text.trim() });
            }
          }
        }
      } catch { }
    }
  } catch (err) {
    console.warn("[ServerIPC] Error reading CLI transcript:", err);
  }

  return messages;
}

async function handleIpc(cmd: string, args: any = {}): Promise<any> {
  switch (cmd) {
    case "auth_status": {
      return {
        user: {
          id: "mobile-companion-user",
          email: "companion@superconsole.local",
          user_metadata: {
            full_name: "2.O",
            avatar_url: "",
          },
        },
        orgs: [
          { id: 1, name: "Personal", org_id: "org-personal" },
          { id: 2, name: "test", org_id: "org-test" },
        ],
        offPlatform: false,
        goLocal: true,
      };
    }

    case "list_workspaces": {
      const sql = `SELECT json_group_array(json_object(
        'id', id,
        'name', name,
        'path', path,
        'cli', cli,
        'organization_id', organization_id,
        'org_id', org_id,
        'project_id', project_id,
        'default_run_mode', default_run_mode,
        'default_cli', default_cli,
        'default_provider', default_provider,
        'default_model', default_model,
        'script_setup', script_setup,
        'script_run', script_run,
        'script_teardown', script_teardown,
        'script_auto_run', script_auto_run,
        'repo_url', repo_url,
        'website', COALESCE(website, ''),
        'public_repo', COALESCE(public_repo, ''),
        'links', COALESCE(links, '[]'),
        'presets', COALESCE(presets, '[]'),
        'description', description,
        'env_files', env_files,
        'created_at', created_at
      )) FROM workspaces WHERE is_archived = 0;`;
      const out = await runSql(sql);
      return JSON.parse(out || "[]");
    }

    case "list_organizations": {
      const sql = `SELECT json_group_array(json_object(
        'id', id,
        'name', name,
        'org_id', org_id,
        'presets', COALESCE(presets, '[]'),
        'created_at', created_at
      )) FROM organizations;`;
      const out = await runSql(sql);
      return JSON.parse(out || "[]");
    }

    case "list_devices": {
      const sql = `SELECT json_group_array(json_object(
        'id', id,
        'org_id', org_id,
        'orgId', org_id,
        'user_id', user_id,
        'userId', user_id,
        'name', name,
        'os', os,
        'arch', arch,
        'ip_address', ip_address,
        'ipAddress', ip_address,
        'port', port,
        'status', CASE WHEN is_online = 1 THEN 'online' ELSE 'offline' END,
        'is_online', is_online,
        'is_current_machine', is_current_machine,
        'isCurrentMachine', CASE WHEN is_current_machine = 1 THEN 1 ELSE 0 END,
        'last_seen_at', last_seen_at,
        'lastSeenAt', last_seen_at,
        'created_at', created_at,
        'createdAt', created_at,
        'updated_at', updated_at,
        'updatedAt', updated_at
      )) FROM devices WHERE id NOT LIKE 'enc:%' ORDER BY is_current_machine DESC, last_seen_at DESC;`;
      const out = await runSql(sql);
      const rows = JSON.parse(out || "[]");
      return rows.map((r: any) => ({
        ...r,
        isCurrentMachine: Boolean(r.isCurrentMachine || r.is_current_machine),
        is_current_machine: Boolean(r.is_current_machine || r.isCurrentMachine),
        is_online: Boolean(r.is_online),
      }));
    }

    case "get_current_device_id": {
      const sql = `SELECT id FROM devices WHERE is_current_machine = 1 LIMIT 1;`;
      const out = await runSql(sql);
      return out.trim() || "current-machine";
    }

    case "list_jobs": {
      const wsClause = args.workspaceId ? `WHERE workspace_id = ${Number(args.workspaceId)}` : "";
      const sql = `SELECT json_group_array(json_object(
        'id', id,
        'workspace_id', workspace_id,
        'name', name,
        'command', command,
        'schedule', schedule,
        'run_mode', run_mode,
        'run_config', run_config,
        'is_enabled', enabled,
        'last_run', last_run,
        'last_status', CASE WHEN last_run IS NOT NULL THEN 'success' ELSE NULL END,
        'next_run', next_run
      )) FROM jobs ${wsClause} ORDER BY id DESC;`;
      const out = await runSql(sql);
      return JSON.parse(out || "[]");
    }

    case "add_job": {
      const { workspaceId, name, command, schedule, runMode, runConfig, triggerType } = args;
      const sql = `INSERT INTO jobs (workspace_id, name, command, schedule, run_mode, run_config, trigger_type, enabled)
        VALUES (${Number(workspaceId)}, ${escapeSql(name || "")}, ${escapeSql(command || "")}, ${escapeSql(schedule || "manual")}, ${escapeSql(runMode || "cli")}, ${escapeSql(runConfig || "{}")}, ${escapeSql(triggerType || "manual")}, 1);
        SELECT json_object('id', last_insert_rowid(), 'workspace_id', ${Number(workspaceId)}, 'name', ${escapeSql(name || "")}, 'command', ${escapeSql(command || "")}, 'schedule', ${escapeSql(schedule || "manual")}, 'run_mode', ${escapeSql(runMode || "cli")}, 'run_config', ${escapeSql(runConfig || "{}")}, 'is_enabled', 1, 'last_run', NULL, 'last_status', NULL, 'next_run', NULL);`;
      const out = await runSql(sql);
      return JSON.parse(out || "{}");
    }

    case "run_job_now": {
      const id = Number(args.id);
      const sessId = `job-${id}-${Date.now()}`;
      const sql = `
        SELECT json_object('workspace_id', workspace_id, 'command', command, 'name', name, 'run_mode', run_mode, 'run_config', run_config) FROM jobs WHERE id = ${id};
        UPDATE jobs SET last_run = datetime('now') WHERE id = ${id};
        INSERT INTO session_history (workspace_id, project_id, session_id, cli, job_id, started_at)
        SELECT workspace_id, project_id, ${escapeSql(sessId)}, CASE WHEN run_mode = 'chat' THEN 'chat' ELSE 'antigravity' END, ${id}, datetime('now')
        FROM workspaces WHERE id = (SELECT workspace_id FROM jobs WHERE id = ${id});
        INSERT INTO inbox (workspace_id, project_id, device_id, job_id, title, output, status, created_at)
        SELECT j.workspace_id, w.project_id, (SELECT id FROM devices WHERE is_current_machine = 1 LIMIT 1), ${id}, 'Dispatched: ' || j.name, 'Executed job "' || j.command || '" via mobile trigger.', 'read', datetime('now')
        FROM jobs j LEFT JOIN workspaces w ON j.workspace_id = w.id WHERE j.id = ${id};
      `;
      await runSql(sql);
      return { ok: true, session_id: sessId };
    }

    case "create_chat_session": {
      const sessId = `chat-${Date.now()}`;
      const projId = args.projectId || "default";
      const wsIdSql = args.workspaceId
        ? `${Number(args.workspaceId)}`
        : `(SELECT id FROM workspaces WHERE project_id = ${escapeSql(projId)} OR name = ${escapeSql(projId)} LIMIT 1)`;
      const sql = `
        INSERT INTO chat_sessions (id, project_id, workspace_id, created_at, updated_at)
        VALUES (${escapeSql(sessId)}, ${escapeSql(projId)}, ${wsIdSql}, datetime('now'), datetime('now'));
        SELECT json_object(
          'id', ${escapeSql(sessId)},
          'project_id', ${escapeSql(projId)},
          'workspace_id', ${wsIdSql},
          'name', NULL,
          'is_star', 0,
          'created_at', datetime('now'),
          'updated_at', datetime('now'),
          'message_count', 0,
          'last_at', datetime('now'),
          'preview', '',
          'first_user', '',
          'provider', NULL,
          'model', NULL
        );
      `;
      const out = await runSql(sql);
      return JSON.parse(out || "{}");
    }

    case "add_chat_message": {
      const { sessionId, role, content, provider, model } = args;
      const sql = `
        INSERT INTO chat_messages (project_id, session_id, role, content, provider, model, created_at)
        VALUES (
          COALESCE((SELECT project_id FROM chat_sessions WHERE id = ${escapeSql(sessionId)} LIMIT 1), 'default'),
          ${escapeSql(sessionId)},
          ${escapeSql(role)},
          ${escapeSql(content)},
          ${escapeSql(provider || "")},
          ${escapeSql(model || "")},
          datetime('now')
        );
        UPDATE chat_sessions SET updated_at = datetime('now') WHERE id = ${escapeSql(sessionId)};
        SELECT json_object(
          'id', last_insert_rowid(),
          'session_id', ${escapeSql(sessionId)},
          'role', ${escapeSql(role)},
          'content', ${escapeSql(content)},
          'provider', ${escapeSql(provider || "")},
          'model', ${escapeSql(model || "")},
          'created_at', datetime('now')
        );
      `;
      const out = await runSql(sql);

      // Notify desktop Mac Tauri window to refresh chat messages in real time!
      fetch("http://127.0.0.1:4665/api/remote/open-tab", {
        method: "POST",
        headers: getDesktopGatewayHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          cli: "chat",
          sessionId,
          workspaceId: args.workspaceId || 1,
        }),
      }).catch(() => { });

      return JSON.parse(out || "{}");
    }

    case "get_chat_session": {
      const sql = `SELECT json_object(
        'id', id,
        'project_id', project_id,
        'workspace_id', workspace_id,
        'name', name,
        'is_star', is_star,
        'created_at', created_at,
        'updated_at', updated_at,
        'message_count', (SELECT COUNT(*) FROM chat_messages WHERE session_id = chat_sessions.id),
        'last_at', updated_at,
        'preview', (SELECT content FROM chat_messages WHERE session_id = chat_sessions.id ORDER BY id DESC LIMIT 1),
        'first_user', (SELECT content FROM chat_messages WHERE session_id = chat_sessions.id AND role = 'user' ORDER BY id ASC LIMIT 1),
        'provider', provider,
        'model', model,
        'tokens_prompt', tokens_prompt,
        'tokens_completion', tokens_completion,
        'tokens_reasoning', tokens_reasoning,
        'cost_usd', cost_usd,
        'device_id', device_id,
        'rate_prompt_per_1m', rate_prompt_per_1m,
        'rate_cached_per_1m', rate_cached_per_1m,
        'rate_completion_per_1m', rate_completion_per_1m,
        'rate_reasoning_per_1m', rate_reasoning_per_1m
      ) FROM chat_sessions WHERE id = ${escapeSql(args.id)} LIMIT 1;`;
      const out = await runSql(sql);
      return JSON.parse(out || "null");
    }

    case "list_chat_sessions": {
      const proj = args.projectId ? escapeSql(args.projectId) : "";
      const wsId = Number(args.workspaceId || args.projectId);
      const wsMatch = !isNaN(wsId) && wsId > 0
        ? `OR workspace_id = ${wsId}`
        : (proj ? `OR workspace_id = (SELECT id FROM workspaces WHERE name = ${proj} OR project_id = ${proj} LIMIT 1)` : "");
      const projClause = proj
        ? `WHERE is_archived = 0 AND (project_id = ${proj} ${wsMatch})`
        : "WHERE is_archived = 0";
      const sql = `SELECT json_group_array(json_object(
        'id', id,
        'project_id', project_id,
        'workspace_id', workspace_id,
        'name', name,
        'is_star', is_star,
        'created_at', created_at,
        'updated_at', updated_at,
        'message_count', (SELECT COUNT(*) FROM chat_messages WHERE session_id = sub.id),
        'last_at', updated_at,
        'preview', (SELECT SUBSTR(content, 1, 200) FROM chat_messages WHERE session_id = sub.id ORDER BY id DESC LIMIT 1),
        'first_user', (SELECT SUBSTR(content, 1, 200) FROM chat_messages WHERE session_id = sub.id AND role = 'user' ORDER BY id ASC LIMIT 1),
        'provider', provider,
        'model', model,
        'tokens_prompt', tokens_prompt,
        'tokens_completion', tokens_completion,
        'tokens_reasoning', tokens_reasoning,
        'cost_usd', cost_usd,
        'device_id', device_id
      )) FROM (
        SELECT * FROM chat_sessions ${projClause} ORDER BY updated_at DESC LIMIT 100
      ) sub;`;
      const out = await runSql(sql);
      return JSON.parse(out || "[]");
    }

    case "list_openrouter_models": {
      const sql = `SELECT json_group_array(json_object(
        'id', model_id,
        'name', model_id,
        'context_length', 128000,
        'prompt_price', COALESCE(prompt_per_1m / 1000000.0, 0),
        'completion_price', COALESCE(completion_per_1m / 1000000.0, 0),
        'supports_reasoning', COALESCE(supports_reasoning, 0),
        'date', COALESCE(date, ''),
        'effort', COALESCE(effort, '[]'),
        'base_url', COALESCE(base_url, ''),
        'is_depricated', COALESCE(is_depricated, 0),
        'is_enabled', COALESCE(is_enabled, 1),
        'created', strftime('%s', 'now')
      )) FROM model_pricing_cache;`;
      const out = await runSql(sql);
      const list = JSON.parse(out || "[]");
      return list.map((m: any) => {
        let supported_efforts: string[] = [];
        try {
          if (m.effort && typeof m.effort === "string") {
            supported_efforts = JSON.parse(m.effort);
          }
        } catch { }
        const isLegacyNonThinkingHaiku =
          typeof m.id === "string" &&
          (m.id.toLowerCase().includes("3-5-haiku") || m.id.toLowerCase().includes("3.5-haiku") || m.id.toLowerCase().includes("3-haiku")) &&
          supported_efforts.length === 0;
        const hasReasoning = !isLegacyNonThinkingHaiku && (supported_efforts.length > 0 || m.supports_reasoning === 1);
        return {
          ...m,
          supports_reasoning: hasReasoning,
          reasoning: supported_efforts.length > 0 ? { supported_efforts } : null,
          supported_efforts,
        };
      });
    }

    case "local_db_get_table_data": {
      const table = (args.tableName || "model_pricing_cache").replace(/[^a-zA-Z0-9_]/g, "");
      const limit = Number(args.pageSize || 500);
      const pragmaSql = `PRAGMA table_info("${table}");`;
      const pragmaOut = await runSql(pragmaSql);
      const cols = pragmaOut.split("\n").filter(Boolean).map((line) => line.split("|")[1]);
      if (cols.length === 0) return { columns: [], rows: [], totalRows: 0 };
      const selectCols = cols.map((c) => `"${c}"`).join(", ");
      const dataSql = `SELECT json_group_array(json_array(${selectCols})) FROM "${table}" LIMIT ${limit};`;
      const dataOut = await runSql(dataSql);
      const countSql = `SELECT COUNT(*) FROM "${table}";`;
      const countOut = await runSql(countSql);
      return {
        columns: cols,
        rows: JSON.parse(dataOut || "[]"),
        totalRows: Number(countOut || 0),
      };
    }

    case "list_chat_messages": {
      const sql = `SELECT json_group_array(json_object(
        'id', id,
        'session_id', session_id,
        'role', role,
        'content', content,
        'provider', provider,
        'model', model,
        'created_at', created_at
      )) FROM (SELECT * FROM chat_messages WHERE session_id = ${escapeSql(args.sessionId)} ORDER BY id ASC LIMIT 500) sub;`;
      let out = await runSql(sql);
      let list = JSON.parse(out || "[]");
      if (list.length === 0 && args.sessionId) {
        // Fallback: check session_history for previous prompt
        const histSql = `SELECT label, started_at, model, cli FROM session_history WHERE (session_id = ${escapeSql(args.sessionId)} OR id = ${Number(args.sessionId) || 0}) AND label IS NOT NULL AND label != '' ORDER BY id DESC LIMIT 1;`;
        const histOut = await runSql(histSql);
        if (histOut && histOut.trim()) {
          const parts = histOut.trim().split("|");
          const label = parts[0] || "";
          if (label && !label.includes("resumed:") && !label.endsWith(" session")) {
            list.push({
              id: 1,
              session_id: args.sessionId,
              role: "user",
              content: label,
              provider: parts[3] || "cli",
              model: parts[2] || "",
              created_at: parts[1] || new Date().toISOString(),
            });
          }
        }
      }
      return list;
    }

    case "rename_chat_session": {
      const sql = `UPDATE chat_sessions SET name = ${escapeSql(args.name || "")} WHERE id = ${escapeSql(args.id)};`;
      await runSql(sql);
      return null;
    }

    case "delete_chat_session": {
      const sql = `
        DELETE FROM chat_messages WHERE session_id = ${escapeSql(args.id)};
        DELETE FROM chat_sessions WHERE id = ${escapeSql(args.id)};
      `;
      await runSql(sql);
      return null;
    }

    case "star_chat_session": {
      const sql = `UPDATE chat_sessions SET is_star = ${args.isStar ? 1 : 0} WHERE id = ${escapeSql(args.id)};`;
      await runSql(sql);
      return null;
    }

    case "list_session_history": {
      const wsClause = args.workspaceId ? `WHERE workspace_id = ${Number(args.workspaceId)}` : "";
      const sql = `SELECT json_group_array(json_object(
        'id', id,
        'workspace_id', workspace_id,
        'cli', cli,
        'started_at', started_at,
        'ended_at', ended_at,
        'label', label,
        'session_id', session_id,
        'tokens_prompt', tokens_prompt,
        'tokens_completion', tokens_completion,
        'tokens_reasoning', tokens_reasoning,
        'cost_usd', cost_usd,
        'model', model,
        'provider', provider,
        'project_id', project_id,
        'worktree_id', worktree_id,
        'device_id', device_id
      )) FROM (SELECT * FROM session_history ${wsClause} ORDER BY started_at DESC LIMIT 250);`;
      const out = await runSql(sql);
      return JSON.parse(out || "[]");
    }

    case "list_job_sessions": {
      const jobId = Number(args.jobId);
      const sql = `SELECT json_group_array(json_object(
        'id', sh.id,
        'session_id', sh.session_id,
        'workspace_id', sh.workspace_id,
        'workspace_name', w.name,
        'cli', sh.cli,
        'started_at', sh.started_at,
        'updated_at', sh.started_at,
        'tokens_total', 0,
        'cost_usd', 0,
        'session_type', 'cli',
        'resume_id', sh.session_id,
        'last_message_preview', sh.label
      )) FROM session_history sh JOIN workspaces w ON w.id = sh.workspace_id WHERE sh.job_id = ${jobId} ORDER BY sh.started_at DESC;`;
      const out = await runSql(sql);
      return JSON.parse(out || "[]");
    }

    case "list_all_job_sessions": {
      const sql = `SELECT json_group_array(json_object(
        'id', sh.id,
        'session_id', sh.session_id,
        'workspace_id', sh.workspace_id,
        'workspace_name', w.name,
        'cli', sh.cli,
        'started_at', sh.started_at,
        'updated_at', sh.started_at,
        'tokens_total', 0,
        'cost_usd', 0,
        'session_type', 'cli',
        'resume_id', sh.session_id,
        'last_message_preview', sh.label
      )) FROM session_history sh JOIN workspaces w ON w.id = sh.workspace_id WHERE sh.job_id IS NOT NULL ORDER BY sh.started_at DESC;`;
      const out = await runSql(sql);
      return JSON.parse(out || "[]");
    }

    case "save_session_log": {
      const { workspaceId, sessionId, agentName, model, costUsd, tokens, summary } = args;
      const devIdRow = await runSql(`SELECT id FROM devices WHERE is_current_machine = 1 LIMIT 1;`).catch(() => "");
      const devId = devIdRow?.trim() || "";
      const sql = `INSERT INTO session_history (workspace_id, project_id, session_id, cli, model, cost_usd, tokens_prompt, label, started_at, device_id)
        SELECT ${Number(workspaceId)}, project_id, ${escapeSql(sessionId || `cli-${Date.now()}`)}, ${escapeSql(agentName || "antigravity")}, ${escapeSql(model || "")}, ${Number(costUsd || 0)}, ${Number(tokens || 0)}, ${escapeSql(summary || "")}, datetime('now'), ${escapeSql(devId)}
        FROM workspaces WHERE id = ${Number(workspaceId)};`;
      await runSql(sql);
      return { ok: true };
    }

    case "list_inbox": {
      const sql = `SELECT json_group_array(json_object(
        'id', id,
        'workspace_id', workspace_id,
        'job_id', job_id,
        'title', title,
        'body', output,
        'output', output,
        'status', status,
        'created_at', created_at,
        'approval_id', approval_id,
        'project_id', project_id,
        'worktree_id', worktree_id,
        'device_id', device_id,
        'user_id', user_id
      )) FROM inbox ORDER BY id DESC LIMIT 50;`;
      const out = await runSql(sql);
      return JSON.parse(out || "[]");
    }

    case "mark_inbox_read": {
      const sql = `UPDATE inbox SET status = 'read' WHERE id = ${Number(args.id)};`;
      await runSql(sql);
      return null;
    }

    case "delete_inbox_item": {
      const sql = `DELETE FROM inbox WHERE id = ${Number(args.id)};`;
      await runSql(sql);
      return null;
    }

    case "clear_inbox": {
      const sql = args?.workspaceId
        ? `DELETE FROM inbox WHERE workspace_id = ${Number(args.workspaceId)};`
        : `DELETE FROM inbox;`;
      await runSql(sql);
      return null;
    }

    case "list_bots": {
      const wsId = Number(args.workspaceId);
      const sql = `SELECT json_group_array(json_object(
        'id', id,
        'workspaceId', workspace_id,
        'name', name,
        'description', description,
        'schedule', schedule,
        'defaultRunMode', default_run_mode,
        'defaultCli', default_cli,
        'defaultProvider', default_provider,
        'defaultModel', default_model,
        'skills', skills,
        'connectors', connectors,
        'isActive', is_active,
        'cloudId', cloud_id,
        'agentId', agent_id,
        'lastRun', last_run,
        'nextRun', next_run,
        'agentCatalogId', agent_catalog_id,
        'author', author,
        'createdAt', created_at,
        'updatedAt', updated_at,
        'isBot', is_bot,
        'displayName', display_name,
        'label', label,
        'paused', paused,
        'approvalMode', approval_mode,
        'memoryScope', memory_scope,
        'budgetUsdWeekly', budget_usd_weekly,
        'avatarColor', avatar_color,
        'avatarStyle', avatar_style,
        'projectId', project_id,
        'deviceId', device_id,
        'userId', user_id
      )) FROM agents WHERE workspace_id = ${wsId} AND is_bot = 1;`;
      try {
        const out = await runSql(sql);
        const parsed = JSON.parse(out || "[]");
        if (!Array.isArray(parsed)) return [];
        return parsed.map((b: any) => ({
          ...b,
          isActive: Boolean(b.isActive),
          isBot: Boolean(b.isBot),
          paused: Boolean(b.paused),
        }));
      } catch {
        return [];
      }
    }

    case "pause_bot": {
      const wsId = Number(args.workspaceId);
      const sql = `UPDATE agents SET paused = 1, updated_at = datetime('now') WHERE workspace_id = ${wsId} AND name = ${escapeSql(args.name)};`;
      await runSql(sql).catch(() => { });
      return null;
    }

    case "resume_bot": {
      const wsId = Number(args.workspaceId);
      const sql = `UPDATE agents SET paused = 0, updated_at = datetime('now') WHERE workspace_id = ${wsId} AND name = ${escapeSql(args.name)};`;
      await runSql(sql).catch(() => { });
      return null;
    }

    case "list_bot_approvals": {
      const sql = `SELECT json_group_array(json_object(
        'id', id,
        'agentId', agent_id,
        'sessionId', session_id,
        'jobId', job_id,
        'kind', kind,
        'summary', summary,
        'payload', payload,
        'status', status,
        'decidedBy', decided_by,
        'decidedVia', decided_via,
        'decidedAt', decided_at,
        'expiresAt', expires_at,
        'projectId', project_id,
        'userId', user_id,
        'createdAt', created_at
      )) FROM bot_approvals WHERE agent_id = ${escapeSql(args.agentName)} ORDER BY created_at DESC LIMIT 50;`;
      try {
        const out = await runSql(sql);
        return JSON.parse(out || "[]");
      } catch {
        return [];
      }
    }

    case "approve_bot_action":
    case "deny_bot_action": {
      const approved = cmd === "approve_bot_action";
      const approvalId = String(args.approvalId || "");
      const reason = args.reason ? String(args.reason) : (approved ? "Approved via mobile" : "Denied via mobile");
      const status = approved ? "approved" : "denied";
      const inboxStatus = approved ? "approved" : "rejected";

      const sql = `UPDATE bot_approvals SET status = '${status}', resolved_reason = ${escapeSql(reason)}, resolved_at = datetime('now'), decided_via = 'mobile' WHERE id = ${escapeSql(approvalId)} AND status = 'pending';
                   UPDATE inbox SET status = '${inboxStatus}' WHERE approval_id = ${escapeSql(approvalId)};`;
      try {
        await runSql(sql);
        botApprovalEventManager.broadcast({
          type: "bot-approval",
          id: approvalId,
          status,
          decidedVia: "mobile",
          reason,
        });
        return true;
      } catch {
        return false;
      }
    }

    case "bot_weekly_cost": {
      const wsId = Number(args.workspaceId);
      const sql = `SELECT COALESCE(SUM(cost_usd), 0.0) FROM session_history WHERE workspace_id = ${wsId} AND (label LIKE '% ' || ${escapeSql(args.agentName)} || ' %' OR label LIKE ${escapeSql(args.agentName)} || ' %' OR label = ${escapeSql(args.agentName)}) AND started_at >= datetime('now', '-7 days');`;
      try {
        const out = await runSql(sql);
        return parseFloat(out) || 0.0;
      } catch {
        return 0.0;
      }
    }

    case "update_workspace": {
      const { id, defaultRunMode, defaultCli, defaultProvider, defaultModel } = args;
      const sets: string[] = [];
      if (defaultRunMode) sets.push(`default_run_mode = ${escapeSql(defaultRunMode)}`);
      if (defaultCli) sets.push(`default_cli = ${escapeSql(defaultCli)}`);
      if (defaultProvider) sets.push(`default_provider = ${escapeSql(defaultProvider)}`);
      if (defaultModel !== undefined) sets.push(`default_model = ${escapeSql(defaultModel)}`);
      if (sets.length > 0) {
        const sql = `UPDATE workspaces SET ${sets.join(", ")} WHERE id = ${Number(id)};`;
        await runSql(sql);
      }
      return null;
    }

    case "update_workspace_cli": {
      const sql = `UPDATE workspaces SET cli = ${escapeSql(args.cli)}, default_cli = ${escapeSql(args.cli)} WHERE id = ${Number(args.id)};`;
      await runSql(sql);
      return null;
    }

    case "get_remote_gateway_info": {
      const activeIp = getDynamicLocalIp();
      let hostName = os.hostname() || "Host Machine";
      try {
        const raw = await runSql(`SELECT name FROM devices WHERE is_current_machine = 1 LIMIT 1;`);
        if (raw && raw.trim()) {
          hostName = raw.trim();
        }
      } catch { }
      return {
        enabled: true,
        port: 1420,
        local_ip: activeIp,
        tailscale_ip: null,
        pairing_url: `http://${activeIp}:1420/mobile`,
        hostname: hostName,
      };
    }

    case "log_session": {
      const wsId = Number(args.workspaceId || 1);
      const cli = args.cli || "antigravity";
      const label = args.label || "";
      const sessionId = args.sessionId || `cli-${Date.now()}`;
      const model = args.model || "";
      try {
        const count = await runSql(`SELECT COUNT(*) FROM session_history WHERE session_id = ${escapeSql(sessionId)};`);
        if (Number(count || 0) > 0) {
          await runSql(
            `UPDATE session_history SET label = CASE WHEN label IS NULL OR label = '' THEN ${escapeSql(label)} ELSE label END, model = CASE WHEN model IS NULL OR model = '' THEN ${escapeSql(model)} ELSE model END WHERE session_id = ${escapeSql(sessionId)};`
          );
        } else {
          const devIdRow = await runSql(`SELECT id FROM devices WHERE is_current_machine = 1 LIMIT 1;`).catch(() => "");
          const devId = devIdRow?.trim() || "";
          const projIdRow = await runSql(`SELECT project_id FROM workspaces WHERE id = ${wsId} LIMIT 1;`).catch(() => "");
          const projId = projIdRow?.trim() || "";
          const sql = `INSERT INTO session_history (workspace_id, project_id, cli, started_at, label, session_id, model, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, device_id)
            VALUES (${wsId}, ${escapeSql(projId)}, ${escapeSql(cli)}, datetime('now'), ${escapeSql(label)}, ${escapeSql(sessionId)}, ${escapeSql(model)}, 0, 0, 0, 0, ${escapeSql(devId)});`;
          await runSql(sql);
        }
      } catch { }
      return null;
    }

    case "stop_session": {
      const { sessionId } = args;
      if (sessionId) {
        serverPtyManager.stop(sessionId);
        try {
          await runSql(
            `UPDATE session_history SET ended_at = datetime('now') WHERE session_id = ${escapeSql(sessionId)};`
          );
        } catch { }
      }
      return null;
    }

    case "session_active": {
      const { sessionId } = args;
      if (!sessionId) return false;
      if (serverPtyManager.isActive(sessionId)) return true;
      const sql = `SELECT COUNT(*) FROM session_history WHERE session_id = ${escapeSql(sessionId)} AND ended_at IS NULL;`;
      const out = await runSql(sql);
      return Number(out || 0) > 0;
    }

    case "write_session": {
      const { sessionId, data } = args;
      const res = serverPtyManager.write(sessionId, data);
      // Forward to native Tauri port 4665 as well
      fetch("http://127.0.0.1:4665/api/terminal/input", {
        method: "POST",
        headers: getDesktopGatewayHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ sessionId, data }),
      }).catch(() => { });
      return res;
    }

    case "get_session_buffer": {
      const { sessionId } = args;
      if (serverPtyManager.has(sessionId)) {
        return serverPtyManager.getBuffer(sessionId);
      }
      try {
        const res = await fetch(`http://127.0.0.1:4665/api/terminal/buffer?sessionId=${encodeURIComponent(sessionId)}`, {
          headers: getDesktopGatewayHeaders(),
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) return data;
        }
      } catch { }
      return [];
    }

    case "list_cli_sessions": {
      const { workspacePath, cli } = args;
      const home = os.homedir();
      const ws = workspacePath || process.cwd();
      let sessions: any[] = [];
      if (cli === "claude") {
        sessions = listClaudeSessions(home, ws);
      } else if (cli === "codex") {
        sessions = listCodexSessions(home, ws);
      } else if (cli === "antigravity") {
        sessions = listAntigravitySessions(home, ws);
      } else {
        sessions = [
          ...listClaudeSessions(home, ws),
          ...listCodexSessions(home, ws),
          ...listAntigravitySessions(home, ws),
        ];
      }
      return sessions;
    }

    case "read_cli_session": {
      const { filePath, cli } = args;
      return await readCliSessionMessages(filePath || "", cli || "");
    }

    case "list_llm_keys": {
      const scope = String(args.scope || "account");
      const scopeId = String(args.scopeId || "");
      const table = scope === "account" ? "account_llm_keys" : scope === "org" ? "org_llm_keys" : "project_llm_keys";
      const idCol = scope === "account" ? "user_id" : scope === "org" ? "org_id" : "project_id";
      const out = await runSql(
        `SELECT provider, credentials_encrypted, base_url, model, effort, extra_env, synced_at FROM ${table} WHERE ${idCol} = ${escapeSql(scopeId)} ORDER BY provider;`
      );
      if (!out) return [];
      return out.split("\n").filter(Boolean).map((line) => {
        const [provider, enc, baseUrl, model, effort, extraEnv, updatedAt] = line.split("|");
        return {
          provider,
          has_key: Boolean(enc && enc.trim().length > 0),
          base_url: baseUrl || null,
          model: model || null,
          effort: effort || null,
          extra_env: extraEnv || null,
          updated_at: updatedAt || null,
        };
      });
    }

    case "set_llm_key": {
      const { scope, scopeId, provider, apiKey, baseUrl, model, effort, extraEnv } = args;
      const table = scope === "account" ? "account_llm_keys" : scope === "org" ? "org_llm_keys" : "project_llm_keys";
      const idCol = scope === "account" ? "user_id" : scope === "org" ? "org_id" : "project_id";
      const cookiePwd = process.env.WORKOS_COOKIE_PASSWORD || "";
      let enc: string | null = null;
      if (apiKey && apiKey.trim()) {
        enc = encryptScopeKey(apiKey.trim(), String(scope), String(scopeId), cookiePwd);
      }
      await runSql(
        `INSERT INTO ${table} (${idCol}, provider, credentials_encrypted, base_url, model, effort, extra_env, synced_at)
         VALUES (${escapeSql(scopeId)}, ${escapeSql(provider)}, ${escapeSql(enc)}, ${escapeSql(baseUrl)}, ${escapeSql(model)}, ${escapeSql(effort)}, ${escapeSql(extraEnv)}, datetime('now'))
         ON CONFLICT(${idCol}, provider) DO UPDATE SET
           credentials_encrypted = COALESCE(excluded.credentials_encrypted, ${table}.credentials_encrypted),
           base_url = excluded.base_url,
           model = excluded.model,
           effort = excluded.effort,
           extra_env = excluded.extra_env,
           synced_at = excluded.synced_at;`
      );
      return { success: true };
    }

    case "delete_llm_key": {
      const { scope, scopeId, provider } = args;
      const table = scope === "account" ? "account_llm_keys" : scope === "org" ? "org_llm_keys" : "project_llm_keys";
      const idCol = scope === "account" ? "user_id" : scope === "org" ? "org_id" : "project_id";
      await runSql(
        `DELETE FROM ${table} WHERE ${idCol} = ${escapeSql(scopeId)} AND provider = ${escapeSql(provider)};`
      );
      return { success: true };
    }

    case "chat_send": {
      const { sessionId, workspaceId, messages, provider, model, agentName } = args;

      // Call streamLlmCompletion directly — no Tauri proxy.
      // The old Tauri-proxy path sent Content-Length:0 responses that Node's fetch()
      // read as empty, causing fallback to also fire → two simultaneous LLM calls → double reply in DB.
      const reply = await streamLlmCompletion(
        {
          sessionId,
          workspaceId,
          provider,
          model,
          messages,
          agentName: agentName ?? null,
        },
        () => { }
      );
      return { reply };
    }

    case "exec_command": {
      const { command, cwd } = args;
      const workDir = cwd || process.cwd();
      const userHome = process.env.HOME || "/Users/2.o";
      const customPath = `${userHome}/.local/bin:/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${process.env.PATH || ""}`;
      try {
        let execBin = "/bin/zsh";
        let execArgs = ["-c", command];
        if (os.platform() === "darwin") {
          execBin = "/usr/bin/script";
          execArgs = ["-q", "/dev/null", "/bin/zsh", "-c", command];
        }
        const { stdout, stderr } = await execFileAsync(execBin, execArgs, {
          cwd: workDir,
          timeout: 45000,
          maxBuffer: 4 * 1024 * 1024,
          env: {
            ...process.env,
            PATH: customPath,
            HOME: userHome,
            TERM: "xterm-256color",
          },
        });
        return { stdout: stdout || "", stderr: stderr || "", exitCode: 0 };
      } catch (err: any) {
        return {
          stdout: err.stdout || "",
          stderr: err.stderr || err.message || String(err),
          exitCode: err.code || 1,
        };
      }
    }

    case "start_session": {
      const payload = args as any;
      let wsPath: string | undefined;
      if (payload?.workspaceId) {
        try {
          const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${Number(payload.workspaceId)} LIMIT 1;`);
          if (raw) wsPath = raw;
        } catch { }
      }

      // Notify desktop Mac to open the tab and show on screen in real time
      remoteTabEventManager.broadcast({
        type: "open-tab",
        workspaceId: Number(payload?.workspaceId || 1),
        cli: String(payload?.cli || "antigravity"),
        sessionId: String(payload?.sessionId),
        worktreePath: payload?.worktreePath,
        initialInput: payload?.initialInput,
      });

      fetch("http://127.0.0.1:4665/api/remote/open-tab", {
        method: "POST",
        headers: getDesktopGatewayHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          workspaceId: payload?.workspaceId,
          cli: payload?.cli,
          sessionId: payload?.sessionId,
          worktreePath: payload?.worktreePath,
          initialInput: payload?.initialInput,
        }),
      }).catch(() => { });

      return serverPtyManager.start(
        payload.sessionId,
        wsPath || process.env.HOME || "/Users/2.o",
        payload.cli || "shell",
        payload.rows || 24,
        payload.cols || 80,
        payload.resumeSessionId,
        payload.initialInput
      );
    }

    case "open_remote_tab": {
      const payload = args as any;
      if (payload?.workspaceId && payload?.cli) {
        remoteTabEventManager.broadcast({
          type: "open-tab",
          workspaceId: Number(payload.workspaceId),
          projectId: payload?.projectId,
          cli: String(payload.cli),
          sessionId: String(payload.sessionId || `${payload.workspaceId}:${payload.cli}-${Date.now()}`),
          worktreePath: payload?.worktreePath,
          initialInput: payload?.initialInput,
        });

        fetch("http://127.0.0.1:4665/api/remote/open-tab", {
          method: "POST",
          headers: getDesktopGatewayHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(payload),
        }).catch(() => { });
      }
      return { success: true };
    }

    case "remote_switch_worktree": {
      const payload = args as any;
      if (payload?.workspaceId) {
        remoteTabEventManager.broadcast({
          type: "switch-worktree",
          workspaceId: Number(payload.workspaceId),
          worktreePath: payload?.worktreePath,
        });
      }
      return { success: true };
    }

    case "open_remote_workspace": {
      const payload = args as any;
      if (payload?.workspaceId) {
        remoteTabEventManager.broadcast({
          type: "switch-workspace",
          workspaceId: Number(payload.workspaceId),
          orgId: payload?.orgId,
        });
      }
      return { success: true };
    }

    case "open_workspace_window": {
      const payload = args as any;
      remoteTabEventManager.broadcast({
        type: "open-workspace-window",
        workspaceId: payload?.workspaceId ? Number(payload.workspaceId) : undefined,
        orgId: payload?.orgId ? String(payload.orgId) : undefined,
        title: payload?.title ? String(payload.title) : undefined,
        cli: payload?.cli ? String(payload.cli) : undefined,
        sessionId: payload?.sessionId ? String(payload.sessionId) : undefined,
      });
      return { success: true };
    }

    case "close_remote_tab": {
      const payload = args as any;
      if (payload?.workspaceId && payload?.sessionId) {
        remoteTabEventManager.broadcast({
          type: "close-tab",
          workspaceId: Number(payload.workspaceId),
          sessionId: String(payload.sessionId),
        });
      }
      return { success: true };
    }

    case "git_info": {
      const wsId = Number(args.workspaceId);
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }

      if (!wsPath) {
        return { branch: null, insertions: 0, deletions: 0 };
      }

      let branch: string | null = null;
      try {
        const { stdout } = await execFileAsync("git", ["-C", wsPath, "rev-parse", "--abbrev-ref", "HEAD"]);
        branch = stdout.trim() || null;
      } catch { }

      let insertions = 0;
      let deletions = 0;
      try {
        const { stdout } = await execFileAsync("git", ["-C", wsPath, "diff", "HEAD", "--shortstat"]);
        if (stdout) {
          for (const part of stdout.split(",")) {
            const p = part.trim();
            const n = parseInt(p.split(/\s+/)[0], 10) || 0;
            if (p.includes("insertion")) insertions = n;
            else if (p.includes("deletion")) deletions = n;
          }
        }
      } catch { }

      return { branch, insertions, deletions };
    }

    case "git_status_cmd": {
      const wsId = Number(args.workspaceId);
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }

      if (!wsPath) return null;

      try {
        await execFileAsync("git", ["-C", wsPath, "rev-parse", "--git-dir"]);
      } catch {
        return null;
      }

      let hasCommits = false;
      try {
        await execFileAsync("git", ["-C", wsPath, "rev-parse", "HEAD"]);
        hasCommits = true;
      } catch { }

      let branch = "main";
      try {
        const { stdout } = await execFileAsync("git", [
          "-C",
          wsPath,
          ...(hasCommits ? ["rev-parse", "--abbrev-ref", "HEAD"] : ["symbolic-ref", "--short", "HEAD"]),
        ]);
        branch = stdout.trim() || "main";
      } catch { }

      let staged: string[] = [];
      let unstaged: string[] = [];
      let untracked: string[] = [];
      try {
        const { stdout } = await execFileAsync("git", ["-C", wsPath, "status", "--porcelain"], {
          maxBuffer: 25 * 1024 * 1024,
          timeout: 20000,
        });
        for (const line of stdout.split("\n")) {
          if (line.length < 3) continue;
          const x = line[0];
          const y = line[1];
          const file = line.slice(3).trim();
          if (x === "?" && y === "?") {
            if (untracked.length < 300) untracked.push(file);
          } else {
            if (x !== " " && staged.length < 300) staged.push(file);
            if (y !== " " && y !== "?" && unstaged.length < 300) unstaged.push(file);
          }
        }
      } catch { }

      let ahead = 0;
      let behind = 0;
      let hasRemote = false;
      try {
        const { stdout } = await execFileAsync("git", [
          "-C",
          wsPath,
          "rev-list",
          "--left-right",
          "--count",
          "HEAD...@{upstream}",
        ]);
        const parts = stdout.trim().split(/\s+/);
        if (parts.length >= 2) {
          ahead = parseInt(parts[0], 10) || 0;
          behind = parseInt(parts[1], 10) || 0;
          hasRemote = true;
        }
      } catch { }

      const isDirty = staged.length > 0 || unstaged.length > 0 || untracked.length > 0;

      return {
        branch,
        isDirty,
        staged,
        unstaged,
        untracked,
        ahead,
        behind,
        hasRemote,
        hasCommits,
      };
    }

    case "git_diff_summary": {
      const wsId = Number(args.workspaceId);
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }

      if (!wsPath) return null;

      let stat = "";
      let insertions = 0;
      let deletions = 0;
      try {
        const { stdout } = await execFileAsync("git", ["-C", wsPath, "diff", "HEAD", "--shortstat"], {
          maxBuffer: 10 * 1024 * 1024,
          timeout: 10000,
        });
        stat = stdout.trim();
        if (stat) {
          for (const part of stat.split(",")) {
            const p = part.trim();
            const n = parseInt(p.split(/\s+/)[0], 10) || 0;
            if (p.includes("insertion")) insertions = n;
            else if (p.includes("deletion")) deletions = n;
          }
        }
      } catch { }

      let filesChanged: Array<{ path: string; status: string; insertions: number; deletions: number }> = [];
      try {
        const { stdout: nameStatus } = await execFileAsync("git", ["-C", wsPath, "diff", "HEAD", "--name-status"], {
          maxBuffer: 25 * 1024 * 1024,
          timeout: 15000,
        });
        for (const line of nameStatus.split("\n")) {
          const parts = line.split("\t");
          if (parts.length === 2 && filesChanged.length < 200) {
            filesChanged.push({
              path: parts[1],
              status: parts[0][0] || "M",
              insertions: 0,
              deletions: 0,
            });
          }
        }
      } catch { }

      try {
        const { stdout: untracked } = await execFileAsync("git", [
          "-C",
          wsPath,
          "ls-files",
          "--others",
          "--exclude-standard",
          "--directory",
        ], {
          maxBuffer: 10 * 1024 * 1024,
          timeout: 10000,
        });
        for (const line of untracked.split("\n")) {
          const file = line.trim();
          if (file && !filesChanged.some((f) => f.path === file) && filesChanged.length < 200) {
            filesChanged.push({
              path: file,
              status: "A",
              insertions: 0,
              deletions: 0,
            });
          }
        }
      } catch { }

      return {
        summary: stat,
        filesChanged: filesChanged.slice(0, 100),
        insertions,
        deletions,
        totalFiles: filesChanged.length,
      };
    }

    case "list_dir": {
      const wsId = Number(args.workspaceId ?? args.workspace_id);
      const rel = String(args.rel || "").replace(/^\/+/, "");
      const worktreePath = String(args.worktreePath || args.worktree_path || "").trim();
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      const basePath = worktreePath || wsPath;
      if (!basePath) return [];

      const targetDir = path.resolve(basePath, rel);
      if (!targetDir.startsWith(path.resolve(basePath))) {
        return [];
      }

      const SKIP_DIRS = new Set([
        "node_modules",
        ".git",
        "target",
        "dist",
        ".next",
        "__pycache__",
        ".turbo",
        ".cache",
        ".gemini",
        ".antigravity",
        "build",
        ".output",
        ".parcel-cache",
        ".idea",
        ".vscode",
      ]);

      try {
        const dirents = await fs.promises.readdir(targetDir, { withFileTypes: true });
        const items = dirents
          .filter((d) => !SKIP_DIRS.has(d.name))
          .map((d) => ({
            name: d.name,
            rel_path: rel ? `${rel}/${d.name}` : d.name,
            is_dir: d.isDirectory(),
          }))
          .sort((a, b) => {
            if (a.is_dir === b.is_dir) return a.name.localeCompare(b.name);
            return a.is_dir ? -1 : 1;
          })
          .slice(0, 300);
        return items;
      } catch {
        return [];
      }
    }

    case "read_file": {
      const wsId = Number(args.workspaceId ?? args.workspace_id);
      const rel = String(args.rel || "").replace(/^\/+/, "");
      const worktreePath = String(args.worktreePath || args.worktree_path || "").trim();
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      const basePath = worktreePath || wsPath;
      if (!basePath) throw new Error("Workspace not found");

      const filePath = path.resolve(basePath, rel);
      if (!filePath.startsWith(path.resolve(basePath))) {
        throw new Error("Access denied: path traversal");
      }

      const stat = await fs.promises.stat(filePath);
      if (stat.size > 2 * 1024 * 1024) {
        return "File too large to edit in SuperConsole (> 2MB)";
      }
      return await fs.promises.readFile(filePath, "utf-8");
    }

    case "write_file": {
      const wsId = Number(args.workspaceId ?? args.workspace_id);
      const rel = String(args.rel || "").replace(/^\/+/, "");
      const content = String(args.content ?? "");
      const worktreePath = String(args.worktreePath || args.worktree_path || "").trim();
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      const basePath = worktreePath || wsPath;
      if (!basePath) throw new Error("Workspace not found");

      const filePath = path.resolve(basePath, rel);
      if (!filePath.startsWith(path.resolve(basePath))) {
        throw new Error("Access denied: path traversal");
      }

      await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
      await fs.promises.writeFile(filePath, content, "utf-8");
      return null;
    }

    case "create_entry": {
      const wsId = Number(args.workspaceId ?? args.workspace_id);
      const rel = String(args.rel || "").replace(/^\/+/, "");
      const isDir = Boolean(args.isDir ?? args.is_dir);
      const worktreePath = String(args.worktreePath || args.worktree_path || "").trim();
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      const basePath = worktreePath || wsPath;
      if (!basePath) throw new Error("Workspace not found");

      const target = path.resolve(basePath, rel);
      if (!target.startsWith(path.resolve(basePath))) {
        throw new Error("Access denied: path traversal");
      }

      if (isDir) {
        await fs.promises.mkdir(target, { recursive: true });
      } else {
        await fs.promises.mkdir(path.dirname(target), { recursive: true });
        await fs.promises.writeFile(target, "", "utf-8");
      }
      return null;
    }

    case "delete_entry": {
      const wsId = Number(args.workspaceId ?? args.workspace_id);
      const rel = String(args.rel || "").replace(/^\/+/, "");
      const worktreePath = String(args.worktreePath || args.worktree_path || "").trim();
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      const basePath = worktreePath || wsPath;
      if (!basePath) throw new Error("Workspace not found");

      const target = path.resolve(basePath, rel);
      if (!target.startsWith(path.resolve(basePath))) {
        throw new Error("Access denied: path traversal");
      }

      await fs.promises.rm(target, { recursive: true, force: true });
      return null;
    }

    case "git_get_extended_status": {
      const wsId = Number(args.workspaceId ?? args.workspace_id);
      const requestedWorktree = String(args.worktreePath || args.worktree_path || "").trim();
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      const targetPath = requestedWorktree || wsPath;
      if (!targetPath) {
        return {
          branch: "main",
          defaultBranch: "main",
          isDirty: false,
          hasCommits: false,
          isWorktree: false,
          worktreePath: null,
          hasRemote: false,
          ahead: 0,
          behind: 0,
          staged: [],
          unstaged: [],
          untracked: [],
          conflicted: [],
        };
      }

      try {
        await execFileAsync("git", ["-C", targetPath, "rev-parse", "--git-dir"]);
      } catch {
        return {
          branch: "main",
          defaultBranch: "main",
          isDirty: false,
          hasCommits: false,
          isWorktree: false,
          worktreePath: null,
          hasRemote: false,
          ahead: 0,
          behind: 0,
          staged: [],
          unstaged: [],
          untracked: [],
          conflicted: [],
        };
      }

      let branch = "main";
      let hasCommits = false;
      try {
        await execFileAsync("git", ["-C", targetPath, "rev-parse", "HEAD"]);
        hasCommits = true;
      } catch { }

      try {
        const { stdout } = await execFileAsync("git", [
          "-C",
          targetPath,
          ...(hasCommits ? ["rev-parse", "--abbrev-ref", "HEAD"] : ["symbolic-ref", "--short", "HEAD"]),
        ]);
        branch = stdout.trim() || "main";
      } catch { }

      let defaultBranch = "main";
      try {
        const { stdout } = await execFileAsync("git", [
          "-C",
          targetPath,
          "symbolic-ref",
          "--short",
          "refs/remotes/origin/HEAD",
        ]);
        const trimmed = stdout.trim();
        if (trimmed.startsWith("origin/")) {
          defaultBranch = trimmed.slice("origin/".length);
        }
      } catch {
        try {
          await execFileAsync("git", ["-C", targetPath, "show-ref", "--verify", "--quiet", "refs/heads/main"]);
          defaultBranch = "main";
        } catch {
          try {
            await execFileAsync("git", ["-C", targetPath, "show-ref", "--verify", "--quiet", "refs/heads/master"]);
            defaultBranch = "master";
          } catch {
            defaultBranch = "main";
          }
        }
      }

      let isWorktree = Boolean(requestedWorktree && wsPath && requestedWorktree !== wsPath);
      let worktreePath: string | null = requestedWorktree || null;
      try {
        const { stdout: gitDir } = await execFileAsync("git", ["-C", targetPath, "rev-parse", "--git-dir"]);
        const { stdout: commonDir } = await execFileAsync("git", ["-C", targetPath, "rev-parse", "--git-common-dir"]);
        if (commonDir.trim() && commonDir.trim() !== gitDir.trim()) {
          isWorktree = true;
          const { stdout: topLevel } = await execFileAsync("git", ["-C", targetPath, "rev-parse", "--show-toplevel"]);
          worktreePath = topLevel.trim();
        }
      } catch { }

      let staged: Array<{ path: string; status: string; oldPath?: string; additions: number; deletions: number }> = [];
      let unstaged: Array<{ path: string; status: string; oldPath?: string; additions: number; deletions: number }> = [];
      let untracked: string[] = [];

      try {
        const { stdout } = await execFileAsync("git", ["-C", targetPath, "status", "--porcelain=v1"], {
          maxBuffer: 25 * 1024 * 1024,
          timeout: 20000,
        });
        for (const line of stdout.split("\n")) {
          if (line.length < 3) continue;
          const x = line[0];
          const y = line[1];
          const rest = line.slice(3).trim();
          let filePath = rest;
          let oldPath: string | undefined = undefined;
          if (rest.includes(" -> ")) {
            const parts = rest.split(" -> ");
            oldPath = parts[0];
            filePath = parts[1] || rest;
          }
          if (x === "?" && y === "?") {
            if (untracked.length < 300) untracked.push(filePath);
          } else {
            if (x !== " " && x !== "?" && staged.length < 300) {
              staged.push({ path: filePath, status: x, oldPath, additions: 0, deletions: 0 });
            }
            if (y !== " " && y !== "?" && unstaged.length < 300) {
              unstaged.push({ path: filePath, status: y, oldPath, additions: 0, deletions: 0 });
            }
          }
        }
      } catch (err) {
        console.error("git status error:", err);
      }

      if (staged.length > 0 && staged.length <= 100) {
        try {
          const { stdout: numstat } = await execFileAsync("git", ["-C", targetPath, "diff", "--cached", "--numstat"], {
            maxBuffer: 10 * 1024 * 1024,
            timeout: 10000,
          });
          const numstatMap = new Map<string, { additions: number; deletions: number }>();
          for (const line of numstat.split("\n")) {
            const [add, del, f] = line.trim().split(/\s+/);
            if (f) {
              numstatMap.set(f, {
                additions: parseInt(add, 10) || 0,
                deletions: parseInt(del, 10) || 0,
              });
            }
          }
          for (const item of staged) {
            const stats = numstatMap.get(item.path);
            if (stats) {
              item.additions = stats.additions;
              item.deletions = stats.deletions;
            }
          }
        } catch { }
      }

      if (unstaged.length > 0 && unstaged.length <= 100) {
        try {
          const { stdout: numstat } = await execFileAsync("git", ["-C", targetPath, "diff", "--numstat"], {
            maxBuffer: 10 * 1024 * 1024,
            timeout: 10000,
          });
          const numstatMap = new Map<string, { additions: number; deletions: number }>();
          for (const line of numstat.split("\n")) {
            const [add, del, f] = line.trim().split(/\s+/);
            if (f) {
              numstatMap.set(f, {
                additions: parseInt(add, 10) || 0,
                deletions: parseInt(del, 10) || 0,
              });
            }
          }
          for (const item of unstaged) {
            const stats = numstatMap.get(item.path);
            if (stats) {
              item.additions = stats.additions;
              item.deletions = stats.deletions;
            }
          }
        } catch { }
      }

      let ahead = 0;
      let behind = 0;
      let hasRemote = false;
      try {
        const { stdout: remotes } = await execFileAsync("git", ["-C", targetPath, "remote"]);
        hasRemote = remotes.trim().length > 0;
      } catch { }

      if (hasCommits && hasRemote) {
        try {
          const { stdout } = await execFileAsync("git", [
            "-C",
            targetPath,
            "rev-list",
            "--left-right",
            "--count",
            "HEAD...@{upstream}",
          ]);
          const parts = stdout.trim().split(/\s+/);
          if (parts.length >= 2) {
            ahead = parseInt(parts[0], 10) || 0;
            behind = parseInt(parts[1], 10) || 0;
          }
        } catch { }
      }

      const isDirty = staged.length > 0 || unstaged.length > 0 || untracked.length > 0;

      return {
        branch,
        defaultBranch,
        isDirty,
        hasRemote,
        hasCommits,
        isWorktree,
        worktreePath,
        ahead,
        behind,
        staged,
        unstaged,
        untracked,
        conflicted: [],
      };
    }

    case "git_stage_paths_cmd": {
      const wsId = Number(args.workspaceId ?? args.workspace_id);
      const paths = (args.paths as string[]) || [];
      const worktreePath = String(args.worktreePath || args.worktree_path || "").trim();
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      const targetPath = worktreePath || wsPath;
      if (targetPath && paths.length > 0) {
        await execFileAsync("git", ["-C", targetPath, "add", "-A", "--", ...paths]);
      }
      return null;
    }

    case "git_unstage_paths_cmd": {
      const wsId = Number(args.workspaceId ?? args.workspace_id);
      const paths = (args.paths as string[]) || [];
      const worktreePath = String(args.worktreePath || args.worktree_path || "").trim();
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      const targetPath = worktreePath || wsPath;
      if (targetPath && paths.length > 0) {
        await execFileAsync("git", ["-C", targetPath, "restore", "--staged", "--", ...paths]).catch(async () => {
          await execFileAsync("git", ["-C", targetPath!, "reset", "HEAD", "--", ...paths]);
        });
      }
      return null;
    }

    case "git_discard_paths_cmd": {
      const wsId = Number(args.workspaceId ?? args.workspace_id);
      const paths = (args.paths as string[]) || [];
      const worktreePath = String(args.worktreePath || args.worktree_path || "").trim();
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      const targetPath = worktreePath || wsPath;
      if (targetPath && paths.length > 0) {
        await execFileAsync("git", ["-C", targetPath, "restore", "--", ...paths]).catch(async () => {
          await execFileAsync("git", ["-C", targetPath!, "checkout", "HEAD", "--", ...paths]);
        });
      }
      return null;
    }

    case "git_commit_and_push": {
      const wsId = Number(args.workspaceId);
      const message = String(args.message || "");
      const createPr = Boolean(args.createPr);
      const prTitle = args.prTitle ? String(args.prTitle) : message;
      const prBody = args.prBody ? String(args.prBody) : "";
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      if (!wsPath) throw new Error("Workspace not found");

      await execFileAsync("git", ["-C", wsPath, "commit", "-m", message]);

      let branch = "main";
      try {
        const { stdout } = await execFileAsync("git", ["-C", wsPath, "rev-parse", "--abbrev-ref", "HEAD"]);
        branch = stdout.trim() || "main";
      } catch { }

      let prUrl: string | null = null;
      try {
        await execFileAsync("git", ["-C", wsPath, "push", "origin", branch]);
      } catch {
        try {
          await execFileAsync("git", ["-C", wsPath, "push", "-u", "origin", branch]);
        } catch { }
      }

      if (createPr) {
        let remoteUrl = "";
        try {
          const { stdout } = await execFileAsync("git", ["-C", wsPath, "remote", "get-url", "origin"]);
          remoteUrl = stdout.trim();
        } catch { }
        if (remoteUrl.includes("github.com")) {
          const cleanUrl = remoteUrl.replace(/\.git$/, "");
          const match = cleanUrl.match(/github\.com[:/]([^\/]+\/[^\/]+)/);
          if (match) {
            const repo = match[1];
            prUrl = `https://github.com/${repo}/compare/main...${branch}?quick_pull=1&title=${encodeURIComponent(prTitle)}&body=${encodeURIComponent(prBody)}`;
          }
        }
      }

      return { branch, prUrl };
    }

    case "git_list_branches_detailed_cmd": {
      const wsId = Number(args.workspaceId ?? args.workspace_id);
      const worktreePath = String(args.worktreePath || args.worktree_path || "").trim();
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      const targetPath = worktreePath || wsPath;
      if (!targetPath) return [];

      let defaultBranch = "main";
      try {
        const { stdout } = await execFileAsync("git", ["-C", targetPath, "symbolic-ref", "--short", "refs/remotes/origin/HEAD"]);
        const trimmed = stdout.trim();
        if (trimmed.startsWith("origin/")) defaultBranch = trimmed.slice("origin/".length);
      } catch { }

      try {
        const { stdout } = await execFileAsync("git", [
          "-C",
          targetPath,
          "branch",
          "-a",
          "--format=%(refname:short)|%(HEAD)|%(upstream:short)|%(subject)|%(committerdate:raw)",
        ]);
        const branches = stdout
          .split("\n")
          .filter(Boolean)
          .map((line) => {
            const [name, head, _upstream, _lastCommit, dateRaw] = line.split("|");
            const isCurrent = head === "*";
            const isRemote = name.startsWith("origin/") || name.startsWith("remotes/");
            const cleanName = name.replace(/^remotes\//, "").replace(/^origin\//, "");
            const timestamp = parseInt((dateRaw || "").split(/\s+/)[0], 10) || 0;
            return {
              name,
              isCurrent,
              isRemote,
              isDefault: cleanName === defaultBranch || name === defaultBranch,
              worktreePath: null,
              lastCommitTimestamp: timestamp,
            };
          });
        return branches;
      } catch {
        return [];
      }
    }

    case "git_list_commits_ahead_cmd": {
      const wsId = Number(args.workspaceId ?? args.workspace_id);
      const baseBranch = String(args.baseBranch || "main");
      const worktreePath = String(args.worktreePath || args.worktree_path || "").trim();
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      const targetPath = worktreePath || wsPath;
      if (!targetPath) return [];

      try {
        const { stdout } = await execFileAsync("git", [
          "-C",
          targetPath,
          "log",
          `${baseBranch}..HEAD`,
          "--format=%H|%an|%ae|%s|%cI",
          "-n",
          "50",
        ]).catch(async () => {
          return await execFileAsync("git", ["-C", targetPath, "log", "-n", "10", "--format=%H|%an|%ae|%s|%cI"]);
        });

        return stdout
          .split("\n")
          .filter(Boolean)
          .map((line) => {
            const [hash, author, _email, message, date] = line.split("|");
            return {
              sha: hash || "",
              shortSha: hash?.slice(0, 7) || "",
              message: message || "",
              authorName: author || "",
              timestamp: date ? Math.floor(new Date(date).getTime() / 1000) : 0,
            };
          });
      } catch {
        return [];
      }
    }

    case "git_get_file_diff_cmd": {
      const wsId = Number(args.workspaceId ?? args.workspace_id);
      const filePath = String(args.path || "");
      const isStaged = Boolean(args.staged);
      const worktreePath = String(args.worktreePath || args.worktree_path || "").trim();
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      const targetPath = worktreePath || wsPath;
      if (!targetPath || !filePath) return null;

      try {
        const diffArgs = isStaged ? ["diff", "--cached", "--", filePath] : ["diff", "--", filePath];
        const { stdout: patch } = await execFileAsync("git", ["-C", targetPath, ...diffArgs], {
          maxBuffer: 15 * 1024 * 1024,
        });
        let additions = 0;
        let deletions = 0;
        for (const line of patch.split("\n")) {
          if (line.startsWith("+") && !line.startsWith("+++")) additions++;
          if (line.startsWith("-") && !line.startsWith("---")) deletions++;
        }
        return {
          path: filePath,
          status: "M",
          patch,
          additions,
          deletions,
          isStaged,
        };
      } catch {
        return null;
      }
    }

    case "git_get_pr_details": {
      const wsId = Number(args.workspaceId);
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      if (!wsPath) return { hasPr: false, checks: [], comments: [] };

      try {
        let branch = "main";
        try {
          const { stdout } = await execFileAsync("git", ["-C", wsPath, "rev-parse", "--abbrev-ref", "HEAD"]);
          branch = stdout.trim() || "main";
        } catch { }

        let defaultBranch = "main";
        try {
          const { stdout } = await execFileAsync("git", [
            "-C",
            wsPath,
            "symbolic-ref",
            "--short",
            "refs/remotes/origin/HEAD",
          ]);
          const trimmed = stdout.trim();
          if (trimmed.startsWith("origin/")) defaultBranch = trimmed.slice("origin/".length);
        } catch {
          try {
            await execFileAsync("git", ["-C", wsPath, "show-ref", "--verify", "--quiet", "refs/heads/main"]);
            defaultBranch = "main";
          } catch {
            defaultBranch = "master";
          }
        }

        let remoteUrl = "";
        try {
          const { stdout } = await execFileAsync("git", ["-C", wsPath, "remote", "get-url", "origin"]);
          remoteUrl = stdout.trim();
        } catch { }

        let repo: string | null = null;
        if (remoteUrl) {
          const cleanUrl = remoteUrl.replace(/\.git$/, "");
          const match = cleanUrl.match(/github\.com[:/]([^\/]+\/[^\/]+)/);
          if (match) repo = match[1];
        }

        const compareUrl = repo
          ? `https://github.com/${repo}/compare/${defaultBranch}...${branch}?expand=1`
          : null;

        const customPath = `${os.homedir()}/.local/bin:/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${process.env.PATH || ""}`;
        try {
          const { stdout } = await execFileAsync(
            "gh",
            [
              "pr",
              "view",
              "--json",
              "number,title,state,url,statusCheckRollup,reviews,comments,reviewDecision,isDraft",
            ],
            {
              cwd: wsPath,
              env: { ...process.env, PATH: customPath },
              timeout: 8000,
            }
          );

          const data = JSON.parse(stdout);
          const checks = (data.statusCheckRollup || []).map((c: any) => ({
            name: c.name || c.context || "Check",
            status: c.status || c.state || "UNKNOWN",
            conclusion: c.conclusion || (c.state === "SUCCESS" ? "SUCCESS" : null),
            detailsUrl: c.detailsUrl || c.targetUrl || null,
          }));

          const comments: any[] = [];
          for (const c of data.comments || []) {
            comments.push({
              id: c.id,
              author: c.author?.login || "anonymous",
              body: c.body || "",
              createdAt: c.createdAt || "",
            });
          }
          for (const r of data.reviews || []) {
            if (r.body) {
              comments.push({
                id: r.id,
                author: r.author?.login || "reviewer",
                body: r.body,
                createdAt: r.submittedAt || "",
              });
            }
          }

          return {
            hasPr: true,
            repo,
            compareUrl,
            prNumber: data.number,
            title: data.title,
            state: data.state,
            url: data.url,
            isDraft: Boolean(data.isDraft),
            reviewDecision: data.reviewDecision || null,
            checks,
            comments,
          };
        } catch {
          return {
            hasPr: false,
            repo,
            compareUrl,
            branch,
            defaultBranch,
            checks: [],
            comments: [],
          };
        }
      } catch {
        return { hasPr: false, checks: [], comments: [] };
      }
    }

    case "git_worktree_list_cmd": {
      const wsId = Number(args.workspaceId ?? args.workspace_id);
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      if (!wsPath) return [];

      try {
        const { stdout } = await execFileAsync("git", ["-C", wsPath, "worktree", "list", "--porcelain"]);
        const items: any[] = [];
        let currentItem: Partial<any> = {};

        for (const rawLine of stdout.split("\n")) {
          const line = rawLine.trim();
          if (line.startsWith("worktree ")) {
            if (currentItem.path) {
              items.push({
                path: currentItem.path,
                headSha: currentItem.headSha || "",
                branch: currentItem.branch || "",
                isBare: Boolean(currentItem.isBare),
                isLocked: Boolean(currentItem.isLocked),
                isCurrent: currentItem.path === wsPath,
                isActive: true,
                isArchived: false,
              });
            }
            currentItem = { path: line.slice(9).trim(), isBare: false, isLocked: false };
          } else if (line.startsWith("HEAD ")) {
            currentItem.headSha = line.slice(5).trim();
          } else if (line.startsWith("branch ")) {
            currentItem.branch = line.slice(7).trim().replace(/^refs\/heads\//, "");
          } else if (line === "bare") {
            currentItem.isBare = true;
          } else if (line.startsWith("locked")) {
            currentItem.isLocked = true;
          }
        }
        if (currentItem.path) {
          items.push({
            path: currentItem.path,
            headSha: currentItem.headSha || "",
            branch: currentItem.branch || "",
            isBare: Boolean(currentItem.isBare),
            isLocked: Boolean(currentItem.isLocked),
            isCurrent: currentItem.path === wsPath,
            isActive: true,
            isArchived: false,
          });
        }
        return items;
      } catch {
        return [];
      }
    }

    case "git_checkout_branch_cmd": {
      const wsId = Number(args.workspaceId);
      const branch = String(args.branch || "").trim();
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      if (!wsPath) throw new Error("Workspace not found");
      await execFileAsync("git", ["-C", wsPath, "checkout", branch]);
      return null;
    }

    case "git_create_and_checkout_branch_cmd": {
      const wsId = Number(args.workspaceId);
      const branch = String(args.branch || "").trim();
      const baseBranch = args.baseBranch ? String(args.baseBranch).trim() : null;
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      if (!wsPath) throw new Error("Workspace not found");
      const cmdArgs = ["-C", wsPath, "checkout", "-b", branch];
      if (baseBranch) cmdArgs.push(baseBranch);
      await execFileAsync("git", cmdArgs);
      return null;
    }

    case "git_worktree_create_cmd": {
      const wsId = Number(args.workspaceId);
      const branch = String(args.branch || "").trim();
      const baseBranch = args.baseBranch ? String(args.baseBranch).trim() : undefined;
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      if (!wsPath) throw new Error("Workspace not found");

      const sanitized = branch.replace(/[\/\\:]/g, "-");
      const targetPath = path.join(wsPath, ".superconsole", "worktrees", sanitized);
      await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });

      const createArgs = ["-C", wsPath, "worktree", "add", "-b", branch, targetPath];
      if (baseBranch) createArgs.push(baseBranch);
      await execFileAsync("git", createArgs);

      return {
        path: targetPath,
        branch,
        headSha: "",
        isBare: false,
        isLocked: false,
        lockReason: null,
      };
    }

    case "git_worktree_remove_cmd": {
      const wsId = Number(args.workspaceId);
      const worktreePath = String(args.worktreePath || "").trim();
      const force = Boolean(args.force);
      let wsPath: string | null = null;
      try {
        const raw = await runSql(`SELECT path FROM workspaces WHERE id = ${wsId} LIMIT 1;`);
        if (raw) wsPath = raw.trim();
      } catch { }
      if (!wsPath) throw new Error("Workspace not found");

      const removeArgs = ["-C", wsPath, "worktree", "remove"];
      if (force) removeArgs.push("--force");
      removeArgs.push(worktreePath);
      await execFileAsync("git", removeArgs);
      return null;
    }

    default:
      return { __unhandled: true };
  }
}

export function superconsoleApiPlugin(): Plugin {
  return {
    name: "superconsole-api-bridge",
    configureServer(server: ViteDevServer) {
      // Direct device-to-device handshake & sync endpoint
      server.middlewares.use("/api/remote/sync", async (req, res) => {
        if (req.method === "OPTIONS") {
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
          res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-superconsole-token");
          res.statusCode = 204;
          res.end();
          return;
        }

        let bodyStr = "";
        req.on("data", (chunk) => {
          bodyStr += chunk;
        });

        req.on("end", async () => {
          try {
            const payload = JSON.parse(bodyStr || "{}");
            const client = payload.client_device;

            const activeIp = getDynamicLocalIp();
            let hostDevice: any = {
              id: "host-machine",
              name: os.hostname() || "Host Machine",
              os: process.platform === "darwin" ? "macos" : process.platform,
              arch: process.arch,
              port: 1420,
              ip_address: activeIp,
              is_online: 1,
              is_current_machine: 0,
              user_id: "",
              org_id: "personal",
            };
            try {
              const rawHost = await runSql(`SELECT json_object('id', id, 'name', name, 'os', os, 'arch', arch, 'user_id', user_id, 'org_id', org_id, 'ip_address', ip_address) FROM devices WHERE is_current_machine = 1 LIMIT 1;`);
              if (rawHost) {
                const parsed = JSON.parse(rawHost);
                hostDevice = { ...hostDevice, ...parsed };
              }
            } catch { }

            if (client && client.id) {
              const devName = client.name || "Remote Companion";
              const devOs = client.os || "ios";
              const devArch = client.arch || "aarch64";
              const devIp = client.ip_address || (req.socket.remoteAddress || "").replace(/^.*:/, "");
              const devPort = Number(client.port || 4665);
              const assignedOrg = hostDevice.org_id || "personal";
              const assignedUser = hostDevice.user_id || "";

              await runSql(`
                INSERT INTO devices (id, org_id, user_id, name, os, arch, ip_address, port, is_online, is_current_machine, last_seen_at)
                VALUES (${escapeSql(client.id)}, ${escapeSql(assignedOrg)}, ${escapeSql(assignedUser)}, ${escapeSql(devName)}, ${escapeSql(devOs)}, ${escapeSql(devArch)}, ${escapeSql(devIp)}, ${devPort}, 1, 0, datetime('now'))
                ON CONFLICT(id) DO UPDATE SET
                  name = excluded.name,
                  os = excluded.os,
                  arch = excluded.arch,
                  ip_address = COALESCE(excluded.ip_address, devices.ip_address),
                  port = excluded.port,
                  org_id = excluded.org_id,
                  user_id = excluded.user_id,
                  is_online = 1,
                  last_seen_at = datetime('now');
              `);

              // 1b. Ingest client workspaces (if client created local projects)
              if (Array.isArray(payload.workspaces)) {
                for (const ws of payload.workspaces) {
                  if (!ws.project_id) continue;
                  const existing = await runSql(`SELECT id FROM workspaces WHERE project_id = ${escapeSql(ws.project_id)} LIMIT 1;`);
                  if (existing && existing.trim()) {
                    await runSql(`UPDATE workspaces SET name = ${escapeSql(ws.name)}, cli = ${escapeSql(ws.cli || 'claude')} WHERE project_id = ${escapeSql(ws.project_id)};`);
                  } else {
                    await runSql(`INSERT INTO workspaces (name, path, cli, organization_id, org_id, project_id, local_path_hint) VALUES (${escapeSql(ws.name)}, ${escapeSql(ws.path || ws.name)}, ${escapeSql(ws.cli || 'claude')}, 1, 'personal', ${escapeSql(ws.project_id)}, ${escapeSql(ws.path || ws.local_path_hint || ws.name)});`);
                  }
                }
              }

              // 1c. Ingest client inbox items with 2-way deletion reconciliation
              if (Array.isArray(payload.inbox)) {
                const clientSyncIds = payload.inbox.map((i: any) => i.sync_id ? escapeSql(i.sync_id) : null).filter(Boolean);
                const clientInboxIds = payload.inbox.map((i: any) => Number(i.id)).filter(Boolean);
                if (clientSyncIds.length > 0) {
                  await runSql(`DELETE FROM inbox WHERE device_id = ${escapeSql(client.id)} AND id NOT IN (SELECT local_pk FROM sync_row_ids WHERE table_name = 'inbox' AND sync_id IN (${clientSyncIds.join(',')}));`);
                } else if (clientInboxIds.length > 0) {
                  await runSql(`DELETE FROM inbox WHERE device_id = ${escapeSql(client.id)} AND id NOT IN (${clientInboxIds.join(',')});`);
                } else {
                  await runSql(`DELETE FROM inbox WHERE device_id = ${escapeSql(client.id)};`);
                }
                for (const item of payload.inbox) {
                  const wsIdSql = item.project_id
                    ? `COALESCE((SELECT id FROM workspaces WHERE project_id = ${escapeSql(item.project_id)} LIMIT 1), ${Number(item.workspace_id) || 1})`
                    : `${Number(item.workspace_id) || 1}`;
                  let existingPk: number | null = null;
                  if (item.sync_id) {
                    const sidRow = await runSql(`SELECT local_pk FROM sync_row_ids WHERE table_name = 'inbox' AND sync_id = ${escapeSql(item.sync_id)} LIMIT 1;`);
                    if (sidRow && sidRow.trim()) existingPk = Number(sidRow.trim());
                  }
                  if (!existingPk && item.approval_id) {
                    const apprRow = await runSql(`SELECT id FROM inbox WHERE approval_id = ${escapeSql(item.approval_id)} LIMIT 1;`);
                    if (apprRow && apprRow.trim()) existingPk = Number(apprRow.trim());
                  }

                  if (existingPk) {
                    await runSql(`UPDATE inbox SET workspace_id = ${wsIdSql}, job_id = ${item.job_id ? Number(item.job_id) : 'NULL'}, title = ${escapeSql(item.title || '')}, output = ${escapeSql(item.output || '')}, status = ${escapeSql(item.status || 'unread')}, approval_id = ${escapeSql(item.approval_id || null)}, project_id = ${escapeSql(item.project_id || null)}, worktree_id = ${escapeSql(item.worktree_id || null)}, device_id = ${escapeSql(client.id)}, user_id = ${escapeSql(item.user_id || null)} WHERE id = ${existingPk};`);
                  } else {
                    await runSql(`
                      INSERT INTO inbox (workspace_id, job_id, title, output, status, created_at, approval_id, project_id, worktree_id, device_id, user_id)
                      VALUES (${wsIdSql}, ${item.job_id ? Number(item.job_id) : 'NULL'}, ${escapeSql(item.title || '')}, ${escapeSql(item.output || '')}, ${escapeSql(item.status || 'unread')}, ${escapeSql(item.created_at || new Date().toISOString())}, ${escapeSql(item.approval_id || null)}, ${escapeSql(item.project_id || null)}, ${escapeSql(item.worktree_id || null)}, ${escapeSql(client.id)}, ${escapeSql(item.user_id || null)});
                    `);
                    if (item.sync_id) {
                      await runSql(`
                        INSERT OR REPLACE INTO sync_row_ids (table_name, local_pk, sync_id, created_at)
                        VALUES ('inbox', last_insert_rowid(), ${escapeSql(item.sync_id)}, CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER));
                      `);
                    }
                  }
                }
              }

              // 1d. Ingest client tasks with 2-way deletion reconciliation
              if (Array.isArray(payload.tasks)) {
                const clientTaskSyncIds = payload.tasks.map((t: any) => t.sync_id ? escapeSql(t.sync_id) : null).filter(Boolean);
                const clientTaskIds = payload.tasks.map((t: any) => Number(t.id)).filter(Boolean);
                if (clientTaskSyncIds.length > 0) {
                  await runSql(`DELETE FROM tasks WHERE device_id = ${escapeSql(client.id)} AND id NOT IN (SELECT local_pk FROM sync_row_ids WHERE table_name = 'tasks' AND sync_id IN (${clientTaskSyncIds.join(',')}));`);
                } else if (clientTaskIds.length > 0) {
                  await runSql(`DELETE FROM tasks WHERE device_id = ${escapeSql(client.id)} AND id NOT IN (${clientTaskIds.join(',')});`);
                } else {
                  await runSql(`DELETE FROM tasks WHERE device_id = ${escapeSql(client.id)};`);
                }
                for (const task of payload.tasks) {
                  const wsIdSql = task.project_id
                    ? `COALESCE((SELECT id FROM workspaces WHERE project_id = ${escapeSql(task.project_id)} LIMIT 1), ${Number(task.workspace_id) || 1})`
                    : `${Number(task.workspace_id) || 1}`;
                  let existingPk: number | null = null;
                  if (task.sync_id) {
                    const sidRow = await runSql(`SELECT local_pk FROM sync_row_ids WHERE table_name = 'tasks' AND sync_id = ${escapeSql(task.sync_id)} LIMIT 1;`);
                    if (sidRow && sidRow.trim()) existingPk = Number(sidRow.trim());
                  }
                  if (!existingPk && task.session_id) {
                    const sessRow = await runSql(`SELECT id FROM tasks WHERE session_id = ${escapeSql(task.session_id)} LIMIT 1;`);
                    if (sessRow && sessRow.trim()) existingPk = Number(sessRow.trim());
                  }

                  if (existingPk) {
                    await runSql(`UPDATE tasks SET workspace_id = ${wsIdSql}, title = ${escapeSql(task.title || '')}, description = ${escapeSql(task.description || '')}, status = ${escapeSql(task.status || 'backlog')}, priority = ${escapeSql(task.priority || 'medium')}, assignee = ${escapeSql(task.assignee || '')}, labels = ${escapeSql(task.labels || '[]')}, source = ${escapeSql(task.source || 'companion')}, target_mode = ${escapeSql(task.target_mode || 'direct')}, target_branch = ${escapeSql(task.target_branch || null)}, session_id = ${escapeSql(task.session_id || null)}, updated_at = ${escapeSql(task.updated_at || new Date().toISOString())}, worktree_id = ${escapeSql(task.worktree_id || null)}, run_mode = ${escapeSql(task.run_mode || 'cli')}, default_cli = ${escapeSql(task.default_cli || '')}, default_provider = ${escapeSql(task.default_provider || '')}, default_model = ${escapeSql(task.default_model || '')}, effort = ${escapeSql(task.effort || '')}, project_id = ${escapeSql(task.project_id || null)}, device_id = ${escapeSql(client.id)}, user_id = ${escapeSql(task.user_id || null)} WHERE id = ${existingPk};`);
                  } else {
                    await runSql(`
                      INSERT INTO tasks (workspace_id, title, description, status, priority, assignee, labels, source, target_mode, target_branch, session_id, created_at, updated_at, worktree_id, run_mode, default_cli, default_provider, default_model, effort, project_id, device_id, user_id)
                      VALUES (${wsIdSql}, ${escapeSql(task.title || '')}, ${escapeSql(task.description || '')}, ${escapeSql(task.status || 'backlog')}, ${escapeSql(task.priority || 'medium')}, ${escapeSql(task.assignee || '')}, ${escapeSql(task.labels || '[]')}, ${escapeSql(task.source || 'companion')}, ${escapeSql(task.target_mode || 'direct')}, ${escapeSql(task.target_branch || null)}, ${escapeSql(task.session_id || null)}, ${escapeSql(task.created_at || new Date().toISOString())}, ${escapeSql(task.updated_at || new Date().toISOString())}, ${escapeSql(task.worktree_id || null)}, ${escapeSql(task.run_mode || 'cli')}, ${escapeSql(task.default_cli || '')}, ${escapeSql(task.default_provider || '')}, ${escapeSql(task.default_model || '')}, ${escapeSql(task.effort || '')}, ${escapeSql(task.project_id || null)}, ${escapeSql(client.id)}, ${escapeSql(task.user_id || null)});
                    `);
                    if (task.sync_id) {
                      await runSql(`
                        INSERT OR REPLACE INTO sync_row_ids (table_name, local_pk, sync_id, created_at)
                        VALUES ('tasks', last_insert_rowid(), ${escapeSql(task.sync_id)}, CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER));
                      `);
                    }
                  }
                }
              }

              // 1e. Ingest client chat_sessions with 2-way deletion reconciliation
              if (Array.isArray(payload.chat_sessions)) {
                const clientCsIds = payload.chat_sessions.map((c: any) => escapeSql(c.id)).filter(Boolean);
                if (clientCsIds.length > 0) {
                  await runSql(`DELETE FROM chat_sessions WHERE device_id = ${escapeSql(client.id)} AND id NOT IN (${clientCsIds.join(',')});`);
                } else {
                  await runSql(`DELETE FROM chat_sessions WHERE device_id = ${escapeSql(client.id)};`);
                }
                for (const cs of payload.chat_sessions) {
                  if (!cs.id || !cs.project_id) continue;
                  const wsIdSql = `COALESCE((SELECT id FROM workspaces WHERE project_id = ${escapeSql(cs.project_id)} LIMIT 1), ${Number(cs.workspace_id) || 1})`;
                  await runSql(`
                    INSERT INTO chat_sessions (id, workspace_id, project_id, name, is_star, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, model, provider, user_id, device_id, created_at, updated_at)
                    VALUES (${escapeSql(cs.id)}, ${wsIdSql}, ${escapeSql(cs.project_id)}, ${escapeSql(cs.name || null)}, ${Number(cs.is_star) || 0}, ${Number(cs.tokens_prompt) || 0}, ${Number(cs.tokens_completion) || 0}, ${Number(cs.tokens_reasoning) || 0}, ${Number(cs.cost_usd) || 0.0}, ${escapeSql(cs.model || '')}, ${escapeSql(cs.provider || '')}, ${escapeSql(cs.user_id || null)}, ${escapeSql(client.id)}, ${escapeSql(cs.created_at || new Date().toISOString())}, ${escapeSql(cs.updated_at || new Date().toISOString())})
                    ON CONFLICT(id) DO UPDATE SET
                      name = COALESCE(excluded.name, chat_sessions.name),
                      is_star = excluded.is_star,
                      tokens_prompt = excluded.tokens_prompt,
                      tokens_completion = excluded.tokens_completion,
                      tokens_reasoning = excluded.tokens_reasoning,
                      cost_usd = excluded.cost_usd,
                      model = excluded.model,
                      provider = excluded.provider,
                      device_id = excluded.device_id,
                      updated_at = excluded.updated_at;
                  `);
                }
              }

              // 1f. Ingest client session_history with 2-way deletion reconciliation
              if (Array.isArray(payload.session_history)) {
                const clientShIds = payload.session_history.map((s: any) => escapeSql(s.session_id)).filter(Boolean);
                if (clientShIds.length > 0) {
                  await runSql(`DELETE FROM session_history WHERE device_id = ${escapeSql(client.id)} AND session_id NOT IN (${clientShIds.join(',')});`);
                } else {
                  await runSql(`DELETE FROM session_history WHERE device_id = ${escapeSql(client.id)};`);
                }
                for (const sh of payload.session_history) {
                  if (!sh.session_id) continue;
                  const wsIdSql = sh.project_id
                    ? `COALESCE((SELECT id FROM workspaces WHERE project_id = ${escapeSql(sh.project_id)} LIMIT 1), ${Number(sh.workspace_id) || 1})`
                    : `${Number(sh.workspace_id) || 1}`;
                  const existsRaw = await runSql(`SELECT id FROM session_history WHERE session_id = ${escapeSql(sh.session_id)} LIMIT 1;`);
                  const existingRow = JSON.parse(existsRaw || "[]")[0];
                  if (existingRow && existingRow.id) {
                    await runSql(`
                      UPDATE session_history SET
                        tokens_prompt = MAX(tokens_prompt, ${Number(sh.tokens_prompt) || 0}),
                        tokens_completion = MAX(tokens_completion, ${Number(sh.tokens_completion) || 0}),
                        tokens_reasoning = MAX(tokens_reasoning, ${Number(sh.tokens_reasoning) || 0}),
                        cost_usd = MAX(cost_usd, ${Number(sh.cost_usd) || 0.0}),
                        ended_at = COALESCE(${escapeSql(sh.ended_at || null)}, ended_at),
                        label = COALESCE(NULLIF(${escapeSql(sh.label || '')}, ''), label),
                        model = COALESCE(NULLIF(${escapeSql(sh.model || '')}, ''), model),
                        provider = COALESCE(NULLIF(${escapeSql(sh.provider || '')}, ''), provider)
                      WHERE id = ${existingRow.id};
                    `);
                  } else {
                    await runSql(`
                      INSERT INTO session_history (workspace_id, project_id, session_id, cli, label, tokens_prompt, tokens_completion, tokens_reasoning, cost_usd, model, provider, user_id, device_id, started_at, ended_at)
                      VALUES (${wsIdSql}, ${escapeSql(sh.project_id || null)}, ${escapeSql(sh.session_id)}, ${escapeSql(sh.cli || 'chat')}, ${escapeSql(sh.label || null)}, ${Number(sh.tokens_prompt) || 0}, ${Number(sh.tokens_completion) || 0}, ${Number(sh.tokens_reasoning) || 0}, ${Number(sh.cost_usd) || 0.0}, ${escapeSql(sh.model || '')}, ${escapeSql(sh.provider || '')}, ${escapeSql(sh.user_id || null)}, ${escapeSql(client.id)}, ${escapeSql(sh.started_at || new Date().toISOString())}, ${escapeSql(sh.ended_at || null)});
                    `);
                  }
                }
              }
            }

            // Get host workspaces
            const wsRaw = await runSql(`
              SELECT json_group_array(json_object(
                'id', id,
                'name', name,
                'path', path,
                'cli', cli,
                'organization_id', organization_id,
                'org_id', org_id,
                'project_id', project_id,
                'local_path_hint', path
              )) FROM workspaces WHERE is_archived = 0;
            `);
            const workspaces = JSON.parse(wsRaw || "[]");

            // Get host inbox
            await runSql(`
              INSERT OR IGNORE INTO sync_row_ids (table_name, local_pk, sync_id, created_at)
              SELECT 'inbox', id, lower(hex(randomblob(16))), CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) FROM inbox;
              INSERT OR IGNORE INTO sync_row_ids (table_name, local_pk, sync_id, created_at)
              SELECT 'tasks', id, lower(hex(randomblob(16))), CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) FROM tasks;
            `);
            const inboxRaw = await runSql(`
              SELECT json_group_array(json_object(
                'id', i.id,
                'workspace_id', i.workspace_id,
                'job_id', i.job_id,
                'title', i.title,
                'output', i.output,
                'status', i.status,
                'created_at', i.created_at,
                'approval_id', i.approval_id,
                'project_id', i.project_id,
                'worktree_id', i.worktree_id,
                'device_id', i.device_id,
                'user_id', i.user_id,
                'sync_id', COALESCE(s.sync_id, '')
              )) FROM inbox i LEFT JOIN sync_row_ids s ON s.table_name = 'inbox' AND s.local_pk = i.id ORDER BY i.created_at DESC LIMIT 200;
            `);
            const inbox = JSON.parse(inboxRaw || "[]");

            // Get host tasks
            const tasksRaw = await runSql(`
              SELECT json_group_array(json_object(
                'id', t.id,
                'workspace_id', t.workspace_id,
                'title', t.title,
                'description', t.description,
                'status', t.status,
                'priority', t.priority,
                'assignee', t.assignee,
                'labels', t.labels,
                'source', t.source,
                'target_mode', t.target_mode,
                'target_branch', t.target_branch,
                'session_id', t.session_id,
                'created_at', t.created_at,
                'updated_at', t.updated_at,
                'worktree_id', t.worktree_id,
                'run_mode', t.run_mode,
                'default_cli', t.default_cli,
                'default_provider', t.default_provider,
                'default_model', t.default_model,
                'effort', t.effort,
                'project_id', t.project_id,
                'device_id', t.device_id,
                'user_id', t.user_id,
                'sync_id', COALESCE(s.sync_id, '')
              )) FROM tasks t LEFT JOIN sync_row_ids s ON s.table_name = 'tasks' AND s.local_pk = t.id ORDER BY t.id DESC LIMIT 200;
            `);
            const tasks = JSON.parse(tasksRaw || "[]");

            // Get host chat_sessions
            const chatSessionsRaw = await runSql(`
              SELECT json_group_array(json_object(
                'id', id,
                'workspace_id', workspace_id,
                'project_id', project_id,
                'worktree_id', worktree_id,
                'name', name,
                'is_star', is_star,
                'job_id', job_id,
                'tokens_prompt', tokens_prompt,
                'tokens_completion', tokens_completion,
                'tokens_reasoning', tokens_reasoning,
                'cost_usd', cost_usd,
                'model', model,
                'provider', provider,
                'agent_id', agent_id,
                'channel', channel,
                'user_id', user_id,
                'device_id', COALESCE(NULLIF(device_id, ''), ${escapeSql(hostDevice.id || 'host-macbook')}),
                'created_at', created_at,
                'updated_at', updated_at,
                'is_archived', is_archived,
                'archived_at', archived_at
              )) FROM chat_sessions WHERE is_archived = 0 ORDER BY updated_at DESC LIMIT 150;
            `);
            const chat_sessions = JSON.parse(chatSessionsRaw || "[]");

            // Get host session_history (CLI / bot sessions)
            const sessionHistoryRaw = await runSql(`
              SELECT json_group_array(json_object(
                'id', id,
                'workspace_id', workspace_id,
                'project_id', project_id,
                'worktree_id', worktree_id,
                'session_id', session_id,
                'cli', cli,
                'label', label,
                'job_id', job_id,
                'tokens_prompt', tokens_prompt,
                'tokens_completion', tokens_completion,
                'tokens_reasoning', tokens_reasoning,
                'cost_usd', cost_usd,
                'model', model,
                'provider', provider,
                'last_output', SUBSTR(last_output, 1, 500),
                'agent_id', agent_id,
                'channel', channel,
                'user_id', user_id,
                'device_id', COALESCE(NULLIF(device_id, ''), ${escapeSql(hostDevice.id || 'host-macbook')}),
                'started_at', started_at,
                'ended_at', ended_at,
                'is_archived', is_archived,
                'archived_at', archived_at
              )) FROM session_history WHERE is_archived = 0 ORDER BY started_at DESC LIMIT 100;
            `);
            const session_history = JSON.parse(sessionHistoryRaw || "[]");

            res.setHeader("Content-Type", "application/json");
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.statusCode = 200;
            res.end(JSON.stringify({ ok: true, host_device: hostDevice, workspaces, inbox, tasks, chat_sessions, session_history }));
          } catch (err: any) {
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.statusCode = 500;
            res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
          }
        });
      });

      // Direct GET /api/inbox for companion device polling
      server.middlewares.use("/api/inbox", async (req, res) => {
        if (req.method === "OPTIONS") {
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
          res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-superconsole-token");
          res.statusCode = 204;
          res.end();
          return;
        }

        try {
          const inboxRaw = await runSql(`
            SELECT json_group_array(json_object(
              'id', id,
              'workspace_id', workspace_id,
              'job_id', job_id,
              'title', title,
              'output', output,
              'status', status,
              'created_at', created_at,
              'approval_id', approval_id,
              'project_id', project_id,
              'worktree_id', worktree_id,
              'device_id', device_id,
              'user_id', user_id
            )) FROM inbox ORDER BY created_at DESC LIMIT 200;
          `);
          const items = JSON.parse(inboxRaw || "[]");
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.statusCode = 200;
          res.end(JSON.stringify(items));
        } catch (e: any) {
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.statusCode = 500;
          res.end(JSON.stringify({ error: e?.message || String(e) }));
        }
      });

      server.middlewares.use("/api/sessions", async (req, res) => {
        if (req.method === "OPTIONS") {
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
          res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-superconsole-token");
          res.statusCode = 204;
          res.end();
          return;
        }

        try {
          const shRaw = await runSql(`
            SELECT json_group_array(json_object(
              'workspace_id', workspace_id,
              'project_id', project_id,
              'session_id', session_id,
              'cli', cli,
              'label', label,
              'tokens_prompt', tokens_prompt,
              'tokens_completion', tokens_completion,
              'tokens_reasoning', tokens_reasoning,
              'cost_usd', cost_usd,
              'model', model,
              'provider', provider,
              'user_id', user_id,
              'device_id', device_id,
              'started_at', started_at,
              'ended_at', ended_at
            )) FROM session_history WHERE is_archived = 0 ORDER BY started_at DESC LIMIT 100;
          `);
          const csRaw = await runSql(`
            SELECT json_group_array(json_object(
              'id', id,
              'workspace_id', workspace_id,
              'project_id', project_id,
              'name', name,
              'is_star', is_star,
              'tokens_prompt', tokens_prompt,
              'tokens_completion', tokens_completion,
              'tokens_reasoning', tokens_reasoning,
              'cost_usd', cost_usd,
              'model', model,
              'provider', provider,
              'user_id', user_id,
              'device_id', device_id,
              'created_at', created_at,
              'updated_at', updated_at
            )) FROM chat_sessions WHERE is_archived = 0 ORDER BY updated_at DESC LIMIT 100;
          `);
          const sessionHistory = JSON.parse(shRaw || "[]");
          const chatSessions = JSON.parse(csRaw || "[]");
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.statusCode = 200;
          res.end(JSON.stringify({ session_history: sessionHistory, chat_sessions: chatSessions }));
        } catch (e: any) {
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.statusCode = 500;
          res.end(JSON.stringify({ error: e?.message || String(e) }));
        }
      });

      // SSE endpoint for broadcasting remote tab events to desktop clients
      server.middlewares.use("/api/remote/tab-events", (req, res) => {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          "Connection": "keep-alive",
          "Access-Control-Allow-Origin": "*",
        });

        res.write(": connected\n\n");

        const unsubscribe = remoteTabEventManager.subscribe((evt) => {
          try {
            res.write(`data: ${JSON.stringify(evt)}\n\n`);
          } catch { }
        });

        const keepAlive = setInterval(() => {
          try {
            res.write(": keep-alive\n\n");
          } catch { }
        }, 15000);

        req.on("close", () => {
          clearInterval(keepAlive);
          unsubscribe();
        });
      });

      // HTTP endpoint for mobile devices to trigger tab opening on desktop app
      server.middlewares.use("/api/remote/open-tab", (req, res) => {
        if (req.method === "OPTIONS") {
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
          res.setHeader("Access-Control-Allow-Headers", "Content-Type");
          res.statusCode = 204;
          res.end();
          return;
        }

        let bodyStr = "";
        req.on("data", (chunk) => {
          bodyStr += chunk;
        });

        req.on("end", () => {
          try {
            const data = JSON.parse(bodyStr || "{}");
            if (data.workspaceId && data.cli) {
              remoteTabEventManager.broadcast({
                type: "open-tab",
                workspaceId: Number(data.workspaceId),
                projectId: data.projectId,
                cli: String(data.cli),
                sessionId: String(data.sessionId || `${data.workspaceId}:${data.cli}-${Date.now()}`),
                worktreePath: data.worktreePath,
                initialInput: data.initialInput,
              });

              fetch("http://127.0.0.1:4665/api/remote/open-tab", {
                method: "POST",
                headers: getDesktopGatewayHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify(data),
              }).catch(() => { });
            }
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true }));
          } catch (err: any) {
            res.statusCode = 400;
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.end(JSON.stringify({ error: err.message }));
          }
        });
      });

      // HTTP endpoint for mobile devices to trigger tab closing on desktop app
      server.middlewares.use("/api/remote/close-tab", (req, res) => {
        if (req.method === "OPTIONS") {
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
          res.setHeader("Access-Control-Allow-Headers", "Content-Type");
          res.statusCode = 204;
          res.end();
          return;
        }

        let bodyStr = "";
        req.on("data", (chunk) => {
          bodyStr += chunk;
        });

        req.on("end", () => {
          try {
            const data = JSON.parse(bodyStr || "{}");
            if (data.workspaceId && data.sessionId) {
              remoteTabEventManager.broadcast({
                type: "close-tab",
                workspaceId: Number(data.workspaceId),
                sessionId: String(data.sessionId),
              });
            }
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true }));
          } catch (err: any) {
            res.statusCode = 400;
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.end(JSON.stringify({ error: err.message }));
          }
        });
      });

      // Issue single-use 60s SSE tickets bound to sessionId (dev proxy mode)
      server.middlewares.use("/api/terminal/ticket", (req, res) => {
        if (req.method === "OPTIONS") {
          res.statusCode = 204;
          res.end();
          return;
        }
        let bodyStr = "";
        req.on("data", (chunk) => { bodyStr += chunk; });
        req.on("end", () => {
          try {
            const data = JSON.parse(bodyStr || "{}");
            const sessionId = String(data.sessionId || data.session_id || "").trim();
            if (!sessionId) {
              res.statusCode = 400;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: "Missing sessionId" }));
              return;
            }
            const ticket = issueDevSseTicket(sessionId);
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ ticket, sessionId, expiresIn: 60 }));
          } catch (err: any) {
            res.statusCode = 400;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: err.message }));
          }
        });
      });

      // SSE endpoint for live terminal PTY streaming to mobile and remote web clients
      server.middlewares.use("/api/terminal/stream", (req, res) => {
        const urlObj = new URL(req.url || "", `http://${req.headers.host || "localhost"}`);
        const sessionId = urlObj.searchParams.get("sessionId");
        const ticket = urlObj.searchParams.get("ticket");
        consumeDevSseTicket(ticket, sessionId || "");

        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          "Connection": "keep-alive",
        });

        if (!sessionId) {
          res.write(`data: ${JSON.stringify({ error: "Missing sessionId" })}\n\n`);
          res.end();
          return;
        }

        // 1. If running in local Node PTY manager, stream directly
        if (serverPtyManager.has(sessionId)) {
          const buffer = serverPtyManager.getBuffer(sessionId);
          if (buffer.length > 0) {
            res.write(`data: ${JSON.stringify({ text: buffer.join("") })}\n\n`);
          }

          const unsubscribe = serverPtyManager.subscribe(sessionId, (chunk) => {
            try {
              res.write(`data: ${JSON.stringify({ text: chunk })}\n\n`);
            } catch { }
          });

          const keepAlive = setInterval(() => {
            try {
              res.write(": keep-alive\n\n");
            } catch { }
          }, 15000);

          req.on("close", () => {
            clearInterval(keepAlive);
            unsubscribe();
          });
          return;
        }

        // 2. Otherwise proxy to native Tauri terminal stream on port 4665 (powers desktop UI)
        // We re-wrap each SSE event as { text: "..." } JSON so the mobile client
        // receives clean structured data instead of raw PTY bytes mixed into SSE lines.
        const controller = new AbortController();
        req.on("close", () => controller.abort());

        fetch(`http://127.0.0.1:4665/api/terminal/stream?sessionId=${encodeURIComponent(sessionId)}`, {
          headers: getDesktopGatewayHeaders({ "Accept": "text/event-stream" }),
          signal: controller.signal,
        }).then(async (tRes) => {
          if (tRes.ok && tRes.body) {
            const reader = tRes.body.getReader();
            const decoder = new TextDecoder();
            let lineBuffer = "";
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              lineBuffer += decoder.decode(value, { stream: true });
              // SSE lines end with \n; events end with \n\n
              // Extract complete lines and re-emit as { text } JSON
              const lines = lineBuffer.split("\n");
              lineBuffer = lines.pop() ?? ""; // keep incomplete last line
              for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed || trimmed.startsWith(":")) continue; // keep-alive or empty
                if (trimmed.startsWith("data:")) {
                  const payload = trimmed.slice(5).trimStart();
                  // If payload is already JSON with a "text" field, re-emit as-is
                  // Otherwise wrap raw PTY bytes in { text: "..." } JSON
                  let textToSend: string;
                  try {
                    const parsed = JSON.parse(payload);
                    if (typeof parsed?.text === "string") {
                      // already wrapped — pass through
                      textToSend = payload;
                    } else {
                      textToSend = JSON.stringify({ text: payload });
                    }
                  } catch {
                    // raw PTY bytes — wrap them
                    textToSend = JSON.stringify({ text: payload });
                  }
                  try {
                    res.write(`data: ${textToSend}\n\n`);
                  } catch { }
                }
              }
            }
            res.end();
            return;
          }
          res.end();
        }).catch(() => {
          res.end();
        });
      });

      // POST endpoint for sending keystrokes / commands to active PTY terminal
      server.middlewares.use("/api/terminal/input", async (req, res) => {
        if (req.method === "OPTIONS") {
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
          res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-superconsole-token");
          res.statusCode = 204;
          res.end();
          return;
        }

        let bodyStr = "";
        req.on("data", (chunk) => {
          bodyStr += chunk;
        });

        req.on("end", async () => {
          try {
            const data = JSON.parse(bodyStr || "{}");
            const sessionId = data.sessionId || data.session_id;
            const text = data.data || "";

            if (sessionId && text) {
              if (serverPtyManager.has(sessionId)) {
                serverPtyManager.write(sessionId, text);
              }

              // Also forward to native Tauri PTY on port 4665
              fetch("http://127.0.0.1:4665/api/terminal/input", {
                method: "POST",
                headers: getDesktopGatewayHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify({ sessionId, data: text }),
              }).catch(() => { });
            }

            res.setHeader("Content-Type", "application/json");
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.statusCode = 200;
            res.end(JSON.stringify({ ok: true }));
          } catch (err: any) {
            res.statusCode = 400;
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.end(JSON.stringify({ error: err.message }));
          }
        });
      });

      // SSE endpoint for live LLM chat token streaming to mobile and remote web clients
      server.middlewares.use("/api/chat/stream", async (req, res) => {
        // Handle CORS preflight
        if (req.method === "OPTIONS") {
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
          res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-superconsole-token");
          res.statusCode = 204;
          res.end();
          return;
        }

        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          "Connection": "keep-alive",
          "Access-Control-Allow-Origin": "*",
        });

        let bodyStr = "";
        req.on("data", (chunk) => {
          bodyStr += chunk;
        });

        req.on("end", async () => {
          let payload: any = {};
          try {
            payload = JSON.parse(bodyStr || "{}");
          } catch { }

          // Stream directly via local LLM completion — avoids double-LLM-call when
          // Tauri's upgrade-based SSE returns empty body to Node's fetch().
          try {
            const fullText = await streamLlmCompletion(payload, (token) => {
              res.write(`data: ${JSON.stringify({ token })}\n\n`);
            });
            res.write(`data: ${JSON.stringify({ done: true, fullText })}\n\n`);
            res.end();
          } catch (err: any) {
            res.write(`data: ${JSON.stringify({ error: err?.message || String(err), done: true })}\n\n`);
            res.end();
          }
        });
      });

      server.middlewares.use("/api/ipc", async (req, res) => {
        // Handle CORS preflight
        if (req.method === "OPTIONS") {
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
          res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
          res.statusCode = 204;
          res.end();
          return;
        }

        if (req.method !== "POST") {
          res.statusCode = 405;
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.end(JSON.stringify({ error: "Method not allowed" }));
          return;
        }

        let bodyStr = "";
        req.on("data", (chunk) => {
          bodyStr += chunk;
        });

        req.on("end", async () => {
          try {
            const { cmd, args } = JSON.parse(bodyStr || "{}");
            const result = await handleIpc(cmd, args);
            if (result && result.__unhandled) {
              res.setHeader("Content-Type", "application/json");
              res.setHeader("Access-Control-Allow-Origin", "*");
              res.statusCode = 404;
              res.end(JSON.stringify({ success: false, error: `Unhandled IPC command: ${cmd}` }));
              return;
            }
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, result }));
          } catch (err: any) {
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.statusCode = 500;
            res.end(JSON.stringify({ success: false, error: err?.message || String(err) }));
          }
        });
      });

      // POST endpoint for resolving bot approvals (companion / mobile / remote)
      server.middlewares.use("/api/bots/approve", async (req, res) => {
        if (req.method === "OPTIONS") {
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
          res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-superconsole-token");
          res.statusCode = 204;
          res.end();
          return;
        }

        if (req.method !== "POST") {
          res.statusCode = 405;
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.end(JSON.stringify({ error: "Method not allowed" }));
          return;
        }

        let bodyStr = "";
        req.on("data", (chunk) => { bodyStr += chunk; });
        req.on("end", async () => {
          try {
            const payload = JSON.parse(bodyStr || "{}");
            const approvalId = String(payload.approvalId || payload.approval_id || "");
            const approved = payload.approved !== false;
            const reason = payload.reason ? String(payload.reason) : (approved ? "Approved via mobile" : "Denied via mobile");
            const surface = payload.surface || "mobile";
            const status = approved ? "approved" : "denied";
            const inboxStatus = approved ? "approved" : "rejected";

            const checkSql = `SELECT status FROM bot_approvals WHERE id = ${escapeSql(approvalId)} LIMIT 1;`;
            const currentStatus = (await runSql(checkSql).catch(() => ""))?.trim();

            if (!currentStatus) {
              res.setHeader("Content-Type", "application/json");
              res.setHeader("Access-Control-Allow-Origin", "*");
              res.statusCode = 404;
              res.end(JSON.stringify({ ok: false, message: "Approval not found" }));
              return;
            }

            if (currentStatus !== "pending") {
              res.setHeader("Content-Type", "application/json");
              res.setHeader("Access-Control-Allow-Origin", "*");
              res.statusCode = 409;
              res.end(JSON.stringify({ ok: false, message: "Approval already decided" }));
              return;
            }

            const updateSql = `UPDATE bot_approvals SET status = '${status}', resolved_reason = ${escapeSql(reason)}, resolved_at = datetime('now'), decided_via = ${escapeSql(surface)} WHERE id = ${escapeSql(approvalId)} AND status = 'pending';
                               UPDATE inbox SET status = '${inboxStatus}' WHERE approval_id = ${escapeSql(approvalId)};`;
            await runSql(updateSql);

            botApprovalEventManager.broadcast({
              type: "bot-approval",
              id: approvalId,
              status,
              decidedVia: surface,
              reason,
            });

            res.setHeader("Content-Type", "application/json");
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.statusCode = 200;
            res.end(JSON.stringify({ ok: true, resolved: true }));
          } catch (e: any) {
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.statusCode = 500;
            res.end(JSON.stringify({ error: e?.message || String(e) }));
          }
        });
      });

      // GET endpoint for lightweight pending approvals polling (companion / mobile)
      server.middlewares.use("/api/bots/pending", async (req, res) => {
        if (req.method === "OPTIONS") {
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
          res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-superconsole-token");
          res.statusCode = 204;
          res.end();
          return;
        }

        if (req.method !== "GET") {
          res.statusCode = 405;
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.end(JSON.stringify({ error: "Method not allowed" }));
          return;
        }

        try {
          const sql = `SELECT json_group_array(json_object(
            'id', id,
            'workspaceId', workspace_id,
            'agentId', agent_id,
            'sessionId', session_id,
            'toolName', tool_name,
            'toolArgs', tool_args,
            'summary', summary,
            'status', status,
            'decidedVia', decided_via,
            'resolvedReason', resolved_reason,
            'resolvedAt', resolved_at,
            'createdAt', created_at
          )) FROM bot_approvals WHERE status = 'pending' ORDER BY created_at DESC LIMIT 50;`;
          const raw = (await runSql(sql))?.trim() || "[]";
          const list = JSON.parse(raw || "[]") || [];
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.statusCode = 200;
          res.end(JSON.stringify(list));
        } catch (err: any) {
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err?.message || String(err) }));
        }
      });

      // SSE endpoint for live bot approvals streaming to mobile / remote web clients
      server.middlewares.use("/api/bots/approvals/stream", async (req, res) => {
        if (req.method === "OPTIONS") {
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
          res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-superconsole-token");
          res.statusCode = 204;
          res.end();
          return;
        }

        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          "Connection": "keep-alive",
          "Access-Control-Allow-Origin": "*",
        });

        // Send initial list of pending approvals
        try {
          const sql = `SELECT json_group_array(json_object(
            'id', id,
            'agentId', agent_id,
            'sessionId', session_id,
            'jobId', job_id,
            'kind', kind,
            'summary', summary,
            'toolName', tool_name,
            'toolArgs', tool_args,
            'status', status,
            'createdAt', created_at
          )) FROM bot_approvals WHERE status = 'pending' ORDER BY created_at DESC LIMIT 50;`;
          const pending = JSON.parse((await runSql(sql)) || "[]");
          res.write(`data: ${JSON.stringify({ type: "init", approvals: pending })}\n\n`);
        } catch {
          res.write(`data: ${JSON.stringify({ type: "init", approvals: [] })}\n\n`);
        }

        const unsubscribe = botApprovalEventManager.subscribe((evt) => {
          try {
            res.write(`data: ${JSON.stringify(evt)}\n\n`);
          } catch { }
        });

        const keepAlive = setInterval(() => {
          try {
            res.write(": keep-alive\n\n");
          } catch { }
        }, 15000);

        req.on("close", () => {
          clearInterval(keepAlive);
          unsubscribe();
        });
      });
    },
  };
}
