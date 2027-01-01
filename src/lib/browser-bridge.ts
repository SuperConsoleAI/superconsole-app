/**
 * Browser Bridge Polyfill for SuperConsole
 * Allows testing the web & mobile views directly in standard web browsers (like Mobile Safari, Chrome)
 * without crashing on @tauri-apps/api/core IPC invokes.
 * 
 * When connected to the SuperConsole host machine over LAN (e.g. http://192.168.29.43:1420),
 * it proxies IPC calls directly to the Vite /api/ipc server plugin which communicates with
 * the real SQLite database on macOS.
 * If offline, it seamlessly falls back to persistent localStorage mocks.
 */
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";

function loadLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const s = localStorage.getItem(`sc_${key}`);
    if (s) return JSON.parse(s);
  } catch {}
  return fallback;
}

function saveLocal(key: string, val: any) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`sc_${key}`, JSON.stringify(val));
  } catch {}
}

export function initBrowserBridge() {
  if (typeof window === "undefined") return;

  // If running inside native Tauri runtime, native IPC is already active
  if ((window as any).__TAURI_INTERNALS__) return;

  console.info("[SuperConsole] Running in mobile/web browser mode — initializing browser bridge");

  mockWindows("main");

  // Default workspaces matching the real SuperConsole SQLite database
  const defaultWorkspaces = loadLocal("workspaces", [
    {
      id: 1,
      name: "untitled00",
      path: "/Users/2.o/Documents/untitled00",
      cli: "antigravity",
      organization_id: 1,
      org_id: "org-personal",
      created_at: new Date().toISOString(),
      project_id: "01KV3SMGRCCVBBBKM3MWVJ827H",
      default_run_mode: "chat",
      default_cli: "antigravity",
      default_provider: "google",
      default_model: "gemini-3.8-flash",
      script_setup: "",
      script_run: "",
      script_teardown: "",
      script_auto_run: false,
      repo_url: "",
      description: "untitled00 workspace",
      env_files: "",
    },
    {
      id: 6,
      name: "ruflo",
      path: "/Users/2.o/Documents/ruflo",
      cli: "antigravity",
      organization_id: 1,
      org_id: "org-personal",
      created_at: new Date().toISOString(),
      project_id: "01KW733R2D4EN6BY5ETYHFTV7D",
      default_run_mode: "cli",
      default_cli: "antigravity",
      default_provider: "google",
      default_model: "gemini-3.8-flash",
      script_setup: "",
      script_run: "",
      script_teardown: "",
      script_auto_run: false,
      repo_url: "",
      description: "ruflo workspace",
      env_files: "",
    },
    {
      id: 7,
      name: "test1",
      path: "/Users/2.o/Documents/test1",
      cli: "claude",
      organization_id: 2,
      org_id: "org-personal",
      created_at: new Date().toISOString(),
      project_id: "01M3KTF8AVGSAMS640QANNZV6T",
      default_run_mode: "chat",
      default_cli: "claude",
      default_provider: "anthropic",
      default_model: "claude-3-7-sonnet",
      script_setup: "",
      script_run: "",
      script_teardown: "",
      script_auto_run: false,
      repo_url: "",
      description: "test1 project",
      env_files: "",
    },
    {
      id: 5,
      name: "Shopify-AI-Toolkit",
      path: "/Users/2.o/Documents/Shopify-AI-Toolkit",
      cli: "codex",
      organization_id: 1,
      org_id: "org-personal",
      created_at: new Date().toISOString(),
      project_id: "01KVN0FAXW53RN95VZWBF5PTJF",
      default_run_mode: "cli",
      default_cli: "claude",
      default_provider: "anthropic",
      default_model: "claude-3-7-sonnet",
      script_setup: "",
      script_run: "",
      script_teardown: "",
      script_auto_run: false,
      repo_url: "",
      description: "Shopify-AI-Toolkit",
      env_files: "",
    },
    {
      id: 2,
      name: "create-blog-post",
      path: "/Users/2.o/Documents/create-blog-post",
      cli: "codex",
      organization_id: 1,
      org_id: "org-personal",
      created_at: new Date().toISOString(),
      project_id: "01KVKHXTHJ2T1CSSKD7S746V69",
      default_run_mode: "cli",
      default_cli: "claude",
      default_provider: "anthropic",
      default_model: "claude-3-7-sonnet",
      script_setup: "",
      script_run: "",
      script_teardown: "",
      script_auto_run: false,
      repo_url: "",
      description: "create-blog-post",
      env_files: "",
    },
  ]);

  const defaultChatSessions: any[] = [];

  const rawLocalChats = loadLocal<any[]>("chat_sessions", []);
  const chatMap = new Map<string, any>();
  for (const s of defaultChatSessions) {
    chatMap.set(s.id, s);
  }
  for (const s of rawLocalChats) {
    chatMap.set(s.id, s);
  }
  const chatSessions: any[] = Array.from(chatMap.values()).sort((a, b) =>
    (b.updated_at || b.created_at || "").localeCompare(a.updated_at || a.created_at || "")
  );

  const chatMessages: any[] = loadLocal("chat_messages", []);
  const sessionHistory: any[] = loadLocal("session_history", []);
  const jobs: any[] = loadLocal("jobs", []);

  mockIPC(
    async (cmd, args) => {
      // 1. Try real server API bridge first (communicates with SQLite on host Mac)
      try {
        const resp = await fetch("/api/ipc", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cmd, args }),
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.success) {
            // Keep local cache synced with real backend responses
            if (cmd === "list_workspaces" && Array.isArray(data.result)) {
              saveLocal("workspaces", data.result);
            }
            if (cmd === "list_jobs" && Array.isArray(data.result)) {
              saveLocal("jobs", data.result);
            }
            if (cmd === "list_chat_sessions" && Array.isArray(data.result) && data.result.length > 0) {
              for (const s of data.result) {
                chatMap.set(s.id, s);
              }
              const merged = Array.from(chatMap.values()).sort((a, b) =>
                (b.updated_at || b.created_at || "").localeCompare(a.updated_at || a.created_at || "")
              );
              saveLocal("chat_sessions", merged);
            }
            return data.result;
          }
        }
      } catch (err) {
        console.warn("[BrowserBridge] fetch /api/ipc error, falling back to local state:", err);
      }

      // 2. Client-side fallback handler
      switch (cmd) {
        case "auth_status":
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
              { id: "org-personal", name: "Personal" },
              { id: "org-team", name: "Team" },
            ],
            offPlatform: false,
            goLocal: true,
          };

        case "sign_in":
          return "/mobile";

        case "sign_out":
          return null;

        case "list_workspaces":
          return defaultWorkspaces;

        case "list_organizations":
          return [
            { id: 1, name: "Personal", org_id: "org-personal", created_at: "", logo_url: null },
            { id: 2, name: "Team", org_id: "org-team", created_at: "", logo_url: null },
          ];

        case "list_devices":
          return [];

        case "get_current_device_id":
          return "current-machine";

        case "run_job_here":
          return;

        case "get_remote_gateway_info": {
          const host = typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1" ? window.location.hostname : "127.0.0.1";
          const port = typeof window !== "undefined" && window.location.port ? Number(window.location.port) : 1420;
          return {
            enabled: true,
            port,
            local_ip: host,
            tailscale_ip: null,
            pairing_url: `${typeof window !== "undefined" ? window.location.origin : "http://localhost:1420"}/mobile`,
            hostname: host !== "127.0.0.1" ? host : "SuperConsole Host",
          };
        }

        case "sync_to_remote_cmd": {
          return { ok: true };
        }

        case "list_inbox":
          return [];

        case "list_openrouter_models":
          return [
            // Anthropic
            { id: "claude-3-7-sonnet", name: "Anthropic: Claude 3.7 Sonnet", context_length: 200000, prompt_price: 3e-6, completion_price: 15e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "claude-3-5-sonnet", name: "Anthropic: Claude 3.5 Sonnet", context_length: 200000, prompt_price: 3e-6, completion_price: 15e-6, supports_reasoning: false, created: Date.now() / 1000 },
            { id: "claude-sonnet-4-5", name: "Anthropic: Claude Sonnet 4.5", context_length: 200000, prompt_price: 3e-6, completion_price: 15e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "claude-opus-4-1", name: "Anthropic: Claude Opus 4.1", context_length: 200000, prompt_price: 15e-6, completion_price: 75e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "claude-opus-4-6", name: "Anthropic: Claude Opus 4.6", context_length: 200000, prompt_price: 15e-6, completion_price: 75e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "claude-sonnet-4.6", name: "Anthropic: Claude Sonnet 4.6", context_length: 200000, prompt_price: 3e-6, completion_price: 15e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "claude-3-5-haiku", name: "Anthropic: Claude 3.5 Haiku", context_length: 200000, prompt_price: 0.8e-6, completion_price: 4e-6, supports_reasoning: false, created: Date.now() / 1000 },

            // Google Gemini
            { id: "gemini-3.8-flash", name: "Google: Gemini 3.8 Flash", context_length: 1000000, prompt_price: 0.15e-6, completion_price: 0.6e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "gemini-3.7-flash", name: "Google: Gemini 3.7 Flash", context_length: 1000000, prompt_price: 0.15e-6, completion_price: 0.6e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "gemini-3.6-flash", name: "Google: Gemini 3.6 Flash", context_length: 1000000, prompt_price: 0.15e-6, completion_price: 0.6e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "gemini-3.1-pro", name: "Google: Gemini 3.1 Pro", context_length: 1000000, prompt_price: 1.25e-6, completion_price: 5.0e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "gemini-2.5-pro", name: "Google: Gemini 2.5 Pro", context_length: 1000000, prompt_price: 1.25e-6, completion_price: 5.0e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "gemini-2.5-flash", name: "Google: Gemini 2.5 Flash", context_length: 1000000, prompt_price: 0.15e-6, completion_price: 0.6e-6, supports_reasoning: false, created: Date.now() / 1000 },
            { id: "gemini-2.5-flash-lite", name: "Google: Gemini 2.5 Flash Lite", context_length: 1000000, prompt_price: 0.075e-6, completion_price: 0.3e-6, supports_reasoning: false, created: Date.now() / 1000 },

            // OpenAI
            { id: "gpt-5", name: "OpenAI: GPT-5", context_length: 128000, prompt_price: 2.5e-6, completion_price: 10e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "gpt-4o", name: "OpenAI: GPT-4o", context_length: 128000, prompt_price: 2.5e-6, completion_price: 10e-6, supports_reasoning: false, created: Date.now() / 1000 },
            { id: "gpt-4o-mini", name: "OpenAI: GPT-4o Mini", context_length: 128000, prompt_price: 0.15e-6, completion_price: 0.6e-6, supports_reasoning: false, created: Date.now() / 1000 },
            { id: "o3", name: "OpenAI: o3", context_length: 200000, prompt_price: 10e-6, completion_price: 40e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "o3-mini", name: "OpenAI: o3-mini", context_length: 200000, prompt_price: 1.1e-6, completion_price: 4.4e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "o1", name: "OpenAI: o1", context_length: 200000, prompt_price: 15e-6, completion_price: 60e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "o1-mini", name: "OpenAI: o1-mini", context_length: 128000, prompt_price: 3e-6, completion_price: 12e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "codex-5-6-sol", name: "OpenAI: Codex 5.6 Sol", context_length: 128000, prompt_price: 2.5e-6, completion_price: 10e-6, supports_reasoning: true, created: Date.now() / 1000 },

            // xAI Grok
            { id: "x-ai/grok-3", name: "xAI: Grok 3", context_length: 131072, prompt_price: 3e-6, completion_price: 15e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "x-ai/grok-3-mini", name: "xAI: Grok 3 Mini", context_length: 131072, prompt_price: 1e-6, completion_price: 5e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "x-ai/grok-3-beta", name: "xAI: Grok 3 Beta", context_length: 131072, prompt_price: 3e-6, completion_price: 15e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "x-ai/grok-2", name: "xAI: Grok 2", context_length: 131072, prompt_price: 2e-6, completion_price: 10e-6, supports_reasoning: false, created: Date.now() / 1000 },
            { id: "x-ai/grok-2-vision", name: "xAI: Grok 2 Vision", context_length: 131072, prompt_price: 2e-6, completion_price: 10e-6, supports_reasoning: false, created: Date.now() / 1000 },
            { id: "grok-3", name: "xAI: Grok 3 (Direct)", context_length: 131072, prompt_price: 3e-6, completion_price: 15e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "grok-3-mini", name: "xAI: Grok 3 Mini (Direct)", context_length: 131072, prompt_price: 1e-6, completion_price: 5e-6, supports_reasoning: true, created: Date.now() / 1000 },

            // OpenRouter / Open Source Flagships
            { id: "deepseek/deepseek-r1", name: "DeepSeek: DeepSeek R1", context_length: 128000, prompt_price: 0.55e-6, completion_price: 2.19e-6, supports_reasoning: true, created: Date.now() / 1000 },
            { id: "deepseek/deepseek-chat", name: "DeepSeek: DeepSeek V3", context_length: 128000, prompt_price: 0.14e-6, completion_price: 0.28e-6, supports_reasoning: false, created: Date.now() / 1000 },
            { id: "meta-llama/llama-3.3-70b-instruct", name: "Meta: Llama 3.3 70B Instruct", context_length: 128000, prompt_price: 0.35e-6, completion_price: 0.4e-6, supports_reasoning: false, created: Date.now() / 1000 },
            { id: "meta-llama/llama-3.1-405b-instruct", name: "Meta: Llama 3.1 405B Instruct", context_length: 128000, prompt_price: 2.5e-6, completion_price: 2.5e-6, supports_reasoning: false, created: Date.now() / 1000 },
            { id: "mistralai/mistral-large-2411", name: "Mistral: Mistral Large 2411", context_length: 128000, prompt_price: 2e-6, completion_price: 6e-6, supports_reasoning: false, created: Date.now() / 1000 },
            { id: "mistralai/codestral-2501", name: "Mistral: Codestral 2501", context_length: 256000, prompt_price: 0.3e-6, completion_price: 0.9e-6, supports_reasoning: false, created: Date.now() / 1000 },
            { id: "qwen/qwen-2.5-coder-32b-instruct", name: "Qwen: Qwen 2.5 Coder 32B", context_length: 128000, prompt_price: 0.2e-6, completion_price: 0.2e-6, supports_reasoning: false, created: Date.now() / 1000 },
          ];

        case "inbox_unread_count":
          return 0;

        case "list_jobs": {
          const payload = args as { workspaceId?: number } | undefined;
          return jobs.filter((j) => !payload?.workspaceId || j.workspace_id === payload.workspaceId);
        }

        case "add_job": {
          const payload = args as any;
          const newJob = {
            id: Date.now(),
            workspace_id: payload.workspaceId,
            name: payload.name,
            command: payload.command,
            schedule: payload.schedule,
            run_mode: payload.runMode || "cli",
            run_config: payload.runConfig || null,
            trigger_type: payload.triggerType || "manual",
            trigger_config: payload.triggerConfig || null,
            allowed_connectors: payload.allowedConnectors || null,
            exit_condition: payload.exitCondition || null,
            max_attempts: payload.maxAttempts || 1,
            is_enabled: true,
            last_run: null,
            last_status: null,
            next_run: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          jobs.unshift(newJob);
          saveLocal("jobs", jobs);
          return newJob;
        }

        case "run_job_now": {
          const payload = args as { id: number };
          const targetJob = jobs.find((j: any) => j.id === payload.id);
          if (targetJob) {
            targetJob.last_run = new Date().toISOString();
            targetJob.last_status = "success";
            saveLocal("jobs", jobs);
          }
          const item = {
            id: Date.now(),
            workspace_id: targetJob?.workspace_id || 1,
            cli: targetJob?.run_mode === "chat" ? "chat" : "antigravity",
            started_at: new Date().toISOString(),
            ended_at: null,
            label: targetJob?.name || targetJob?.command || "Dispatched Task",
            session_id: `job-${payload.id}-${Date.now()}`,
            tokens_prompt: 150,
            tokens_completion: 45,
            tokens_reasoning: 0,
            cost_usd: 0.002,
            model: "gemini-3.8-flash",
            provider: "google",
            user_id: null,
            job_id: payload.id,
          };
          sessionHistory.unshift(item);
          saveLocal("session_history", sessionHistory);
          return { ok: true, session_id: item.session_id };
        }

        case "create_chat_session": {
          const payload = args as { projectId: string };
          const sess = {
            id: `chat-${Date.now()}`,
            workspace_id: null,
            project_id: payload.projectId,
            name: null,
            is_star: false,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            message_count: 0,
            last_at: new Date().toISOString(),
            preview: "",
            first_user: "",
            provider: null,
            model: null,
          };
          chatSessions.unshift(sess);
          saveLocal("chat_sessions", chatSessions);
          return sess;
        }

        case "list_chat_sessions": {
          const payload = args as { projectId?: string; workspaceId?: number };
          const p = (payload.projectId || "").toLowerCase();
          const wId = Number(payload.workspaceId || payload.projectId);
          return chatSessions.filter((s) => {
            if (!p && !wId) return true;
            if (wId && s.workspace_id === wId) return true;
            if (s.project_id && s.project_id.toLowerCase() === p) return true;
            if (p === "untitled00" && s.project_id === "01KV3SMGRCCVBBBKM3MWVJ827H") return true;
            if (p === "test1" && s.project_id === "01M3KTF8AVGSAMS640QANNZV6T") return true;
            if (p === "shopify-ai-toolkit" && s.project_id === "01KVN0FAXW53RN95VZWBF5PTJF") return true;
            if (p === "ruflo" && s.project_id === "01KW733R2D4EN6BY5ETYHFTV7D") return true;
            if (p === "create-blog-post" && s.project_id === "01KVKHXTHJ2T1CSSKD7S746V69") return true;
            return false;
          });
        }

        case "get_chat_session": {
          const payload = args as { id: string };
          return chatSessions.find((s) => s.id === payload.id) || null;
        }

        case "rename_chat_session": {
          const payload = args as { id: string; name: string };
          const target = chatSessions.find((s) => s.id === payload.id);
          if (target) {
            target.name = payload.name;
            saveLocal("chat_sessions", chatSessions);
          }
          return null;
        }

        case "add_chat_message": {
          const payload = args as {
            sessionId: string;
            role: string;
            content: string;
            provider: string | null;
            model: string | null;
          };
          const msg = {
            id: Date.now(),
            session_id: payload.sessionId,
            project_id: "",
            role: payload.role,
            content: payload.content,
            provider: payload.provider,
            model: payload.model,
            created_at: new Date().toISOString(),
          };
          chatMessages.push(msg);
          saveLocal("chat_messages", chatMessages);
          const targetSession = chatSessions.find((s) => s.id === payload.sessionId);
          if (targetSession) {
            targetSession.message_count += 1;
            targetSession.last_at = new Date().toISOString();
            if (!targetSession.first_user && payload.role === "user") {
              targetSession.first_user = payload.content;
            }
            targetSession.preview = payload.content;
            targetSession.provider = payload.provider;
            targetSession.model = payload.model;
            saveLocal("chat_sessions", chatSessions);
          }
          return msg;
        }

        case "list_chat_messages": {
          const payload = args as { sessionId: string };
          return chatMessages.filter((m) => m.session_id === payload.sessionId);
        }

        case "chat_send": {
          const payload = args as any;
          const lastMsg = Array.isArray(payload?.messages)
            ? payload.messages[payload.messages.length - 1]?.content
            : "";
          return {
            reply: `I received your message: "${lastMsg || ""}". Connected to workspace and ready to assist.`,
          };
        }

        case "list_session_history": {
          const payload = args as { workspaceId: number };
          return sessionHistory.filter((s) => !payload?.workspaceId || s.workspace_id === payload.workspaceId);
        }

        case "list_job_sessions": {
          const payload = args as { jobId: number };
          return sessionHistory
            .filter((s: any) => s.job_id === payload.jobId)
            .map((s: any) => ({
              id: s.id,
              session_id: s.session_id,
              workspace_id: s.workspace_id,
              workspace_name: "Workspace",
              cli: s.cli,
              started_at: s.started_at,
              updated_at: s.started_at,
              tokens_total: s.tokens_prompt || 0,
              cost_usd: s.cost_usd || 0,
              session_type: s.cli === "chat" ? "chat" : "cli",
              resume_id: s.session_id,
              last_message_preview: s.label,
            }));
        }

        case "list_all_job_sessions": {
          return sessionHistory;
        }

        case "list_session_logs": {
          const payload = args as { workspaceId: number };
          const logs = loadLocal("session_log_files", []);
          return logs.filter((l: any) => !payload?.workspaceId || l.workspaceId === payload.workspaceId);
        }

        case "log_session": {
          const payload = args as any;
          const existing = sessionHistory.find((s) => s.session_id === payload.sessionId);
          if (existing) {
            if (payload.label) existing.label = payload.label;
            if (payload.model) existing.model = payload.model;
          } else {
            const item = {
              id: Date.now(),
              workspace_id: payload.workspaceId,
              cli: payload.cli || "antigravity",
              started_at: new Date().toISOString(),
              ended_at: null,
              label: payload.label || `${payload.cli} session`,
              session_id: payload.sessionId || `cli-${Date.now()}`,
              tokens_prompt: 0,
              tokens_completion: 0,
              tokens_reasoning: 0,
              cost_usd: 0,
              model: payload.model || "",
              provider: "",
              user_id: null,
            };
            sessionHistory.unshift(item);
          }
          saveLocal("session_history", sessionHistory);
          return null;
        }

        case "save_session_log": {
          const payload = args as any;
          const existing = sessionHistory.find((s) => s.session_id === payload.sessionId);
          const item = existing || {
            id: Date.now(),
            workspace_id: payload.workspaceId,
            cli: payload.agentName || "antigravity",
            started_at: new Date().toISOString(),
            ended_at: null,
            label: payload.summary || `${payload.agentName} session`,
            session_id: payload.sessionId || `sess-${Date.now()}`,
            tokens_prompt: payload.tokens || 0,
            tokens_completion: 0,
            tokens_reasoning: 0,
            cost_usd: payload.costUsd || 0,
            model: payload.model || "",
            provider: "",
            user_id: null,
          };
          if (existing) {
            item.label = payload.summary || item.label;
            item.model = payload.model || item.model;
          } else {
            sessionHistory.unshift(item);
          }
          saveLocal("session_history", sessionHistory);

          const logFiles: any[] = loadLocal("session_log_files", []);
          const existingLogIndex = logFiles.findIndex((l: any) => l.sessionId === payload.sessionId);
          const logFileItem = {
            id: payload.slug || `log-${Date.now()}`,
            workspaceId: payload.workspaceId,
            filePath: `.superconsole/sessions/${new Date().toISOString().slice(0, 10)}-${payload.slug || "cli"}.md`,
            sessionId: payload.sessionId,
            date: new Date().toISOString(),
            agentName: payload.agentName || "antigravity",
            model: payload.model || "",
            costUsd: payload.costUsd || 0,
            tokens: payload.tokens || 0,
            summary: payload.summary || "",
          };
          if (existingLogIndex >= 0) {
            logFiles[existingLogIndex] = logFileItem;
          } else {
            logFiles.unshift(logFileItem);
          }
          saveLocal("session_log_files", logFiles);

          return logFileItem;
        }

        case "start_session": {
          const payload = args as any;
          const info = {
            session_id: payload.sessionId || `cli-${Date.now()}`,
            workspace_id: payload.workspaceId,
            cli: payload.cli || "antigravity",
            rows: payload.rows || 24,
            cols: payload.cols || 80,
          };
          if (info.cli && info.cli !== "shell") {
            const existing = sessionHistory.find((s) => s.session_id === info.session_id);
            if (!existing) {
              const item = {
                id: Date.now(),
                workspace_id: info.workspace_id,
                cli: info.cli,
                started_at: new Date().toISOString(),
                ended_at: null,
                label: `${info.cli} session`,
                session_id: info.session_id,
                tokens_prompt: 0,
                tokens_completion: 0,
                tokens_reasoning: 0,
                cost_usd: 0,
                model: "",
                provider: "",
                user_id: null,
              };
              sessionHistory.unshift(item);
              saveLocal("session_history", sessionHistory);
            }
          }
          return info;
        }

        case "stop_session": {
          const payload = args as { sessionId?: string };
          if (payload?.sessionId) {
            const s = sessionHistory.find((x) => x.session_id === payload.sessionId);
            if (s) {
              s.ended_at = new Date().toISOString();
              saveLocal("session_history", sessionHistory);
            }
          }
          return null;
        }

        case "write_session":
          return null;

        case "open_remote_tab":
        case "open_remote_workspace":
        case "register_window_org":
        case "open_workspace_window":
          return null;

        case "update_workspace": {
          const payload = args as any;
          const ws = defaultWorkspaces.find((w: any) => w.id === payload.id);
          if (ws) {
            if (payload.defaultRunMode) ws.default_run_mode = payload.defaultRunMode;
            if (payload.defaultCli) ws.default_cli = payload.defaultCli;
            if (payload.defaultProvider) ws.default_provider = payload.defaultProvider;
            if (payload.defaultModel !== undefined) ws.default_model = payload.defaultModel;
            saveLocal("workspaces", defaultWorkspaces);
          }
          return null;
        }

        case "update_workspace_cli": {
          const payload = args as { id: number; cli: string };
          const ws = defaultWorkspaces.find((w: any) => w.id === payload.id);
          if (ws) {
            ws.cli = payload.cli;
            ws.default_cli = payload.cli;
            saveLocal("workspaces", defaultWorkspaces);
          }
          return null;
        }

        case "list_user_sessions":
        case "list_agents":
        case "list_workspace_connectors":
        case "list_workspace_agents":
        case "list_cli_sessions":
        case "list_llm_keys":
        case "list_bots":
        case "list_bot_approvals":
        case "list_pending_approvals":
        case "list_bot_templates":
        case "list_headless_runs":
        case "list_background_runs":
          return [];

        case "approve_bot_action":
        case "deny_bot_action": {
          const approved = cmd === "approve_bot_action";
          const payload = (args && typeof args === "object" && !Array.isArray(args) ? args : {}) as Record<string, any>;
          const approvalId = payload.approvalId;
          const reason = payload.reason;
          const always = payload.always;
          let token = "";
          try {
            const rawHost = localStorage.getItem("superconsole_remote_host");
            if (rawHost) {
              const parsed = JSON.parse(rawHost);
              if (!parsed?.expiresAt || new Date(parsed.expiresAt).getTime() > Date.now()) {
                token = parsed?.token || "";
              }
            }
          } catch {}
          try {
            const res = await fetch("/api/bots/approve", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(token ? { "Authorization": `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({ approvalId, approved, reason, always, surface: "mobile" }),
            });
            return res.ok;
          } catch {
            return false;
          }
        }

        case "bot_weekly_cost":
          return 0;

        case "set_llm_key":
        case "delete_llm_key":
          return null;

        case "session_active":
          return false;

        case "update_workspace_flags":
        case "set_inbox_status":
        case "mark_inbox_read":
        case "delete_inbox_item":
          return null;

        case "plugin:opener|open_url": {
          const payload = args as Record<string, any> | undefined;
          if (payload?.url) {
            window.open(payload.url, "_blank");
          }
          return null;
        }

        case "reveal_item_in_workspace":
          return null;

        case "exec_command": {
          const payload = args as { command: string; cwd?: string };
          return {
            stdout: `[local shell] Executed: ${payload?.command || ""}`,
            stderr: "",
            exitCode: 0,
          };
        }

        case "git_info":
          return { branch: null, insertions: 0, deletions: 0 };

        case "list_dir": {
          const payload = args as { workspaceId: number; rel?: string };
          if (payload?.rel === "src") {
            return [
              { name: "components", rel_path: "src/components", is_dir: true },
              { name: "lib", rel_path: "src/lib", is_dir: true },
              { name: "main.tsx", rel_path: "src/main.tsx", is_dir: false },
              { name: "App.tsx", rel_path: "src/App.tsx", is_dir: false },
            ];
          }
          return [
            { name: "src", rel_path: "src", is_dir: true },
            { name: "public", rel_path: "public", is_dir: true },
            { name: "package.json", rel_path: "package.json", is_dir: false },
            { name: "README.md", rel_path: "README.md", is_dir: false },
            { name: "tsconfig.json", rel_path: "tsconfig.json", is_dir: false },
          ];
        }

        case "read_file": {
          const payload = args as { workspaceId: number; rel: string };
          if (payload?.rel?.endsWith(".md")) {
            return `# ${payload.rel}\n\nWelcome to **SuperConsole** mobile file explorer.\n\n- Real-time file viewing\n- GFM Markdown preview\n- Code editing`;
          }
          if (payload?.rel?.endsWith(".json")) {
            return `{\n  "name": "superconsole",\n  "version": "1.0.0",\n  "private": true\n}`;
          }
          return `// File: ${payload?.rel || "file"}\nexport function main() {\n  console.log("Hello from SuperConsole");\n}\n`;
        }

        case "write_file":
        case "create_entry":
        case "delete_entry":
          return null;

        case "git_get_extended_status":
          return {
            branch: "main",
            defaultBranch: "main",
            hasRemote: true,
            remoteName: "origin",
            ahead: 0,
            behind: 0,
            staged: [],
            unstaged: [],
            untracked: [],
          };

        case "git_list_branches_detailed":
          return [
            { name: "main", isHead: true, isRemote: false, upstream: "origin/main", ahead: 0, behind: 0 },
          ];

        case "git_list_commits_ahead":
          return [];

        case "git_get_file_diff":
          return {
            path: (args as any)?.rel || "",
            isStaged: false,
            patch: "@@ -1,3 +1,3 @@\n- old line\n+ new line\n",
            additions: 1,
            deletions: 1,
          };

        default:
          return null;
      }
    },
    { shouldMockEvents: true }
  );
}
