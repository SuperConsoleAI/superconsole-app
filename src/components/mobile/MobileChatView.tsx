/**
 * MobileChatView Component
 * Native streaming AI chat conversation view for mobile companions.
 * Supports bidirectional real-time LLM token streaming via /api/chat/stream SSE
 * (in browser companion mode) and native Tauri IPC events (in desktop/embedded mode),
 * auto-response generation for new prompts, markdown code rendering, and model selection.
 */
import { useState, useEffect, useRef, useCallback } from "react";
import { listen } from "@tauri-apps/api/event";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowLeft,
  Copy,
  Check,
  Sparkles,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import {
  api,
  getActiveRemoteHost,
  isMobileClient,
  modelDisplayName,
  type ChatMessage,
  type ChatSession,
  type Workspace,
} from "@/lib/api";
import { ProviderIcon } from "@/components/ProviderIcon";
import { MobileKeyboardAccessory } from "./MobileKeyboardAccessory";
import { MobileMessageInput } from "./MobileMessageInput";
import { cn } from "@/lib/utils";

interface MobileChatViewProps {
  sessionId: string;
  workspace: Workspace;
  onBack: () => void;
  activeModelName?: string;
  activeProviderName?: string;
  onOpenModelPicker?: (sessionModel?: string, sessionProvider?: string) => void;
  onOpenTerminal?: () => void;
  onOpenFiles?: () => void;
  onOpenGitSheet?: () => void;
  onOpenDiffSheet?: () => void;
  className?: string;
}

export function MobileChatView({
  sessionId,
  workspace,
  onBack,
  activeModelName = "gemini-3.7-flash",
  activeProviderName = "google",
  onOpenModelPicker,
  onOpenTerminal: _onOpenTerminal,
  onOpenFiles: _onOpenFiles,
  onOpenGitSheet: _onOpenGitSheet,
  onOpenDiffSheet: _onOpenDiffSheet,
  className,
}: MobileChatViewProps) {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [session, setSession] = useState<ChatSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [streaming, setStreaming] = useState<string | null>(null);
  const [inputMessage, setInputMessage] = useState("");
  const [messageHistory, setMessageHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const reqRef = useRef<string | null>(null);
  const bufRef = useRef<string>("");
  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;
  const lastDispatchedUserMsgIdRef = useRef<number | null>(null);
  // Track if we already fired the initial auto-dispatch for this session
  const autoDispatchedRef = useRef(false);

  const currentProvider = session?.provider || activeProviderName;
  const currentModel = session?.model || activeModelName;

  // Stable refs — updated every render, read by callbacks so they never go stale
  const currentProviderRef = useRef(currentProvider);
  currentProviderRef.current = currentProvider;
  const currentModelRef = useRef(currentModel);
  currentModelRef.current = currentModel;
  const workspaceIdRef = useRef(workspace.id);
  workspaceIdRef.current = workspace.id;

  // Setup Tauri streaming listeners for native desktop mode.
  // Runs once on mount ([] deps) — stable refs keep provider/model current.
  useEffect(() => {
    const unToken = listen<{ request_id: string; content: string }>("chat-token", (e) => {
      if (e.payload.request_id !== reqRef.current) return;
      bufRef.current += e.payload.content;
      setStreaming(bufRef.current);
    });

    const unDone = listen<{
      request_id: string;
      tokens_prompt: number;
      tokens_completion: number;
      tokens_reasoning?: number;
      cost_usd: number;
    }>("chat-done", async (e) => {
      if (e.payload.request_id !== reqRef.current) return;
      const content = bufRef.current;
      reqRef.current = null;
      setStreaming(null);
      setSending(false);
      const sid = sessionIdRef.current;
      if (content && sid) {
        try {
          const msg = await api.addChatMessage(sid, "assistant", content, currentProviderRef.current, currentModelRef.current);
          setMessages((prev) => [...prev, msg]);
          window.dispatchEvent(new CustomEvent("sessions-refresh"));
        } catch {
          // ignore
        }
      }
    });

    const unError = listen<{ request_id: string; message: string }>("chat-error", (e) => {
      if (e.payload.request_id !== reqRef.current) return;
      reqRef.current = null;
      setStreaming(null);
      setSending(false);
    });

    return () => {
      unToken.then((fn) => fn());
      unDone.then((fn) => fn());
      unError.then((fn) => fn());
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // mount-once; stable refs above keep values current

  // Core AI call — stable [] deps so it never changes reference, eliminating
  // the loadSessionAndMessages re-fire cascade when session.provider loads.
  const dispatchAssistantTurn = useCallback(
    async (history: ChatMessage[]) => {
      if (history.length === 0) return;
      const reqId = crypto.randomUUID();
      reqRef.current = reqId;
      bufRef.current = "";
      setStreaming("");
      setSending(true);
      setErrorMsg(null);

      // Resolve effective provider/model: prefer last message's saved values,
      // fall back to current stable refs (which update each render).
      const lastMsg = history[history.length - 1];
      const effProvider = lastMsg?.provider || currentProviderRef.current;
      const effModel = lastMsg?.model || currentModelRef.current;
      const sid = sessionIdRef.current;
      const wsId = workspaceIdRef.current;

      const modelMessages = history.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const isTauri = typeof window !== "undefined" && Boolean((window as any).__TAURI_INTERNALS__);
      const remoteHost = getActiveRemoteHost();
      const isMobile = isMobileClient();

      if (!isTauri || isMobile || remoteHost?.url) {
        const baseHost = (
          (typeof window !== "undefined" && window.location.origin.includes("1420") ? window.location.origin : null) ||
          (remoteHost?.url && !remoteHost.url.includes("localhost") && !remoteHost.url.includes("127.0.0.1") ? remoteHost.url : null) ||
          "http://192.168.29.159:1420"
        ).replace(/\/$/, "");

        // PRIMARY: use blocking /api/ipc chat_send — survives mobile Safari SSE quirks
        // and browser-tab-close mid-stream. Falls back to SSE only if IPC path is unavailable.
        let ipcReply: string | null = null;
        try {
          const ipcRes = await fetch(`${baseHost}/api/ipc`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(remoteHost?.token ? { "x-superconsole-token": remoteHost.token, Authorization: `Bearer ${remoteHost.token}` } : {}),
            },
            body: JSON.stringify({
              cmd: "chat_send",
              args: { requestId: reqId, workspaceId: wsId, sessionId: sid, provider: effProvider, model: effModel, messages: modelMessages },
            }),
          });
          if (ipcRes.ok) {
            const ipcData = await ipcRes.json();
            const r = ipcData?.result ?? ipcData;
            ipcReply = typeof r === "string" ? r : (r?.reply ?? r?.fullText ?? null);
          }
        } catch (err: any) {
          console.warn("[MobileChat] /api/ipc chat_send failed:", err?.message || err);
        }

        if (ipcReply) {
          reqRef.current = null;
          setStreaming(null);
          setSending(false);
          try {
            const msg = await api.addChatMessage(sid, "assistant", ipcReply, effProvider, effModel);
            setMessages((prev) => [...prev, msg]);
          } catch {
            setMessages((prev) => [...prev, {
              id: Date.now(), session_id: sid, project_id: "",
              role: "assistant", content: ipcReply!,
              provider: effProvider, model: effModel,
              created_at: new Date().toISOString(),
            }]);
          }
          window.dispatchEvent(new CustomEvent("sessions-refresh"));
          return;
        }

        // FALLBACK: SSE streaming (shows live tokens but can break on mobile Safari / tab close)
        try {
          let token = remoteHost?.token || "";
          if (!token && typeof window !== "undefined" && Boolean((window as any).__TAURI_INTERNALS__)) {
            token = await api.getApiToken().catch(() => "");
          }
          const res = await fetch(`${baseHost}/api/chat/stream`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { "x-superconsole-token": token, Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              workspaceId: wsId,
              sessionId: sid,
              provider: effProvider,
              model: effModel,
              messages: modelMessages,
            }),
          });

          if (res.ok && res.body) {
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let accumulated = "";
            let finished = false;
            let streamError: string | null = null;
            let sseBuffer = "";

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              sseBuffer += decoder.decode(value, { stream: true });
              const lines = sseBuffer.split("\n");
              sseBuffer = lines.pop() ?? "";
              for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed.startsWith("data:")) continue;
                try {
                  const data = JSON.parse(trimmed.slice(5).trim());
                  if (data.token) { accumulated += data.token; setStreaming(accumulated); }
                  if (data.error) { streamError = String(data.error); }
                  if (data.done) { finished = true; }
                } catch {}
              }
              if (finished) break;
            }

            reqRef.current = null;
            setStreaming(null);
            setSending(false);

            if (accumulated) {
              try {
                const assistantMsg = await api.addChatMessage(sid, "assistant", accumulated, effProvider, effModel);
                setMessages((prev) => [...prev, assistantMsg]);
              } catch {
                setMessages((prev) => [...prev, {
                  id: Date.now(), session_id: sid, project_id: "",
                  role: "assistant", content: accumulated,
                  provider: effProvider, model: effModel,
                  created_at: new Date().toISOString(),
                }]);
              }
              window.dispatchEvent(new CustomEvent("sessions-refresh"));
              return;
            }

            if (streamError) {
              const errText = streamError === "NO_KEY"
                ? "⚠️ No API key. Add your Gemini API key in Settings → Models."
                : streamError === "API_EMPTY"
                ? "⚠️ Empty response from AI. Try again."
                : `⚠️ ${streamError}`;
              setErrorMsg(errText);
              reqRef.current = null;
              setStreaming(null);
              setSending(false);
              return;
            }
          }
        } catch (err: any) {
          console.warn("[MobileChat] /api/chat/stream failed:", err?.message || err);
        }

        // Both paths failed
        reqRef.current = null;
        setStreaming(null);
        setSending(false);
        setErrorMsg("⚠️ Could not reach AI. Check your connection.");
        return;
      }

      // Tauri desktop native runtime — fires chat-token/chat-done Tauri events
      try {
        await api.chatSend(reqId, wsId, sid, effProvider, effModel, modelMessages, "auto", "low");
      } catch (err: any) {
        reqRef.current = null;
        setStreaming(null);
        setSending(false);
        setErrorMsg(`⚠️ ${err?.message || String(err)}`);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [] // stable — all values read from refs; never re-registers
  );

  // Load messages once per sessionId change. Does NOT depend on dispatchAssistantTurn
  // (stable [] ref), so it won't re-fire when provider/model load from session data.
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    setLoading(true);
    autoDispatchedRef.current = false;

    const loadAll = async () => {
      const [msgs, sessList] = await Promise.all([
        api.listChatMessages(sessionId).catch(() => [] as ChatMessage[]),
        api.listChatSessions(workspace.project_id || `proj-${workspace.id}`).catch(() => [] as ChatSession[]),
      ]);
      if (cancelled) return;
      const loadedMsgs = msgs || [];
      setMessages(loadedMsgs);
      const matched = (sessList || []).find((s) => s.id === sessionId);
      if (matched) setSession(matched);
      setLoading(false);

      const lastMsg = loadedMsgs.length > 0 ? loadedMsgs[loadedMsgs.length - 1] : null;

      // If last message is unanswered user prompt, start polling for assistant reply
      // (MobileShell fires the AI call in background; we just wait for it to arrive in DB)
      if (lastMsg?.role === "user" && !autoDispatchedRef.current) {
        autoDispatchedRef.current = true;
        setSending(true);

        // Poll DB every 1.5s until assistant reply appears
        pollTimer = setInterval(async () => {
          if (cancelled) { if (pollTimer) clearInterval(pollTimer); return; }
          try {
            const refreshed = await api.listChatMessages(sessionId);
            if (cancelled) return;
            const last = refreshed.length > 0 ? refreshed[refreshed.length - 1] : null;
            if (last?.role === "assistant") {
              setMessages(refreshed);
              setSending(false);
              if (pollTimer) clearInterval(pollTimer);
              pollTimer = null;
              window.dispatchEvent(new CustomEvent("sessions-refresh"));
            }
          } catch {}
        }, 1500);

        // Also try dispatching the AI call directly as a backup (in case MobileShell's
        // background call failed or the session was opened from the sessions list)
        if (!cancelled) {
          dispatchAssistantTurn(loadedMsgs).then(() => {
            if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
          }).catch(() => {});
        }
      }
    };

    loadAll().catch((err) => {
      if (!cancelled) { console.warn("Failed to load chat messages:", err); setLoading(false); }
    });

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]); // only re-runs when sessionId changes; dispatchAssistantTurn is stable

  const loadSessionAndMessages = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      const msgs = await api.listChatMessages(sessionId).catch(() => [] as ChatMessage[]);
      setMessages(msgs || []);
    } catch {}
    setLoading(false);
  }, [sessionId]);

  const handleSend = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setMessageHistory((prev) => [trimmed, ...prev.filter((m) => m !== trimmed)]);
    setHistoryIndex(-1);
    setInputMessage("");
    setErrorMsg(null);

    // 1. Save and display user message immediately
    let userMsg: ChatMessage;
    try {
      userMsg = await api.addChatMessage(sessionId, "user", trimmed, currentProvider, currentModel);
    } catch {
      userMsg = {
        id: Date.now(),
        session_id: sessionId,
        project_id: "",
        role: "user",
        content: trimmed,
        provider: currentProvider,
        model: currentModel,
        created_at: new Date().toISOString(),
      };
    }

    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    lastDispatchedUserMsgIdRef.current = userMsg.id;
    window.dispatchEvent(new CustomEvent("sessions-refresh"));

    // Sync to desktop Mac in real time: ensure desktop Mac is showing this chat tab and refreshes!
    const remoteHost = getActiveRemoteHost();
    const baseHost = (
      (typeof window !== "undefined" && window.location.origin.includes("1420") ? window.location.origin : null) ||
      (remoteHost?.url && !remoteHost.url.includes("localhost") && !remoteHost.url.includes("127.0.0.1") ? remoteHost.url : null) ||
      "http://192.168.29.159:1420"
    ).replace(/\/$/, "");
    const tabId = `${workspace.id}:chat:${sessionId}`;
    api.openRemoteTab(workspace.id, "chat", tabId, undefined, workspace.project_id || undefined, baseHost).catch(() => {});

    // 2. Dispatch assistant turn
    await dispatchAssistantTurn(updatedMessages);
  };

  const handleStop = async () => {
    if (reqRef.current) {
      try {
        await api.stopChat(reqRef.current);
      } catch {}
    }
    reqRef.current = null;
    setStreaming(null);
    setSending(false);
  };

  const handleKeyAccessory = (key: string) => {
    if (key === "ArrowUp") {
      if (messageHistory.length === 0) return;
      const nextIdx = Math.min(historyIndex + 1, messageHistory.length - 1);
      setHistoryIndex(nextIdx);
      setInputMessage(messageHistory[nextIdx]);
    } else if (key === "ArrowDown") {
      if (historyIndex > 0) {
        const nextIdx = historyIndex - 1;
        setHistoryIndex(nextIdx);
        setInputMessage(messageHistory[nextIdx]);
      } else if (historyIndex === 0) {
        setHistoryIndex(-1);
        setInputMessage("");
      }
    } else if (key === "Escape" || key === "\u0003") {
      setInputMessage("");
      setHistoryIndex(-1);
    } else if (key === "\n") {
      if (inputMessage.trim()) {
        handleSend(inputMessage);
      }
    } else if (key === "\t") {
      setInputMessage((prev) => prev + "  ");
    }
  };

  const handleCopyMessage = (id: number, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const sessionTitle = session?.name || session?.first_user || session?.preview || "Chat Session";

  return (
    <div className={cn("flex flex-col h-full bg-background text-foreground select-none", className)}>
      {/* Top Header */}
      <div className="shrink-0 px-3 py-2 border-b border-border bg-background flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="h-7 w-7 rounded-md border border-input bg-background flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer shrink-0 shadow-sm"
            title="Back to Sessions"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 truncate">
              <span className="text-xs font-semibold text-foreground truncate">
                {sessionTitle}
              </span>
            </div>
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-mono truncate">
              <ProviderIcon model={currentModel} className="h-3 w-3 shrink-0" />
              <span className="truncate">{modelDisplayName(currentModel, currentProvider)}</span>
            </div>
          </div>
        </div>

        {/* Action button */}
        <div className="flex items-center gap-1 shrink-0">
          {onOpenModelPicker && (
            <button
              type="button"
              onClick={() => onOpenModelPicker(currentModel, currentProvider)}
              className="h-7 px-2 text-[11px] font-medium rounded-md border border-input bg-background hover:bg-accent text-muted-foreground hover:text-foreground shadow-sm flex items-center gap-1 transition-colors cursor-pointer"
              title="Change Model"
            >
              <Sparkles className="h-3 w-3 text-primary" />
              <span className="hidden sm:inline">Model</span>
            </button>
          )}

          <button
            type="button"
            onClick={loadSessionAndMessages}
            className="h-7 w-7 rounded-md border border-input bg-background flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer shadow-sm"
            title="Refresh messages"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* Messages Thread Container */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3.5 py-4 space-y-3.5 select-text"
      >
        {/* Temporary debug banner — remove after fix confirmed */}
        {sending && (
          <div className="text-[9px] font-mono text-yellow-500 bg-yellow-500/10 rounded px-2 py-1 break-all">
            {sessionStorage?.getItem?.("last_ai_debug") || "⏳ waiting for AI…"}
          </div>
        )}
        {loading && messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-muted-foreground gap-2">
            <RefreshCw className="h-5 w-5 animate-spin text-primary" />
            <span className="text-xs font-mono">Loading conversation history...</span>
          </div>
        ) : messages.length === 0 && !streaming ? (
          <div className="py-16 px-4 rounded-xl border border-dashed border-border text-center flex flex-col items-center justify-center space-y-2">
            <MessageSquare className="h-8 w-8 text-primary/60" strokeWidth={1.5} />
            <h4 className="text-xs font-semibold text-foreground">
              Conversation Ready
            </h4>
            <p className="text-[11px] text-muted-foreground max-w-[240px]">
              Type a prompt below to plan, ask questions, or build in this workspace.
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const isUser = m.role === "user";
            return (
              <div
                key={m.id}
                className={cn(
                  "flex flex-col gap-1 max-w-[90%]",
                  isUser ? "ml-auto items-end" : "mr-auto items-start"
                )}
              >
                <div
                  className={cn(
                    "rounded-2xl px-3.5 py-2 text-xs leading-relaxed break-words",
                    isUser
                      ? "bg-primary text-primary-foreground font-sans shadow-xs"
                      : "bg-card border border-border text-foreground font-sans shadow-xs"
                  )}
                >
                  {isUser ? (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  ) : (
                    <div className="prose prose-xs dark:prose-invert max-w-none break-words [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-secondary/60 [&_pre]:p-2.5 [&_pre]:border [&_pre]:border-border [&_code]:font-mono [&_code]:text-[11px]">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {m.content}
                      </ReactMarkdown>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 px-1 text-[10px] text-muted-foreground font-mono">
                  {m.created_at && (
                    <span>
                      {new Date(m.created_at.replace(" ", "T") + (m.created_at.includes("Z") ? "" : "Z")).toLocaleTimeString([], {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopyMessage(m.id, m.content)}
                    className="p-0.5 hover:text-foreground transition-colors cursor-pointer"
                    title="Copy text"
                  >
                    {copiedId === m.id ? (
                      <Check className="h-2.5 w-2.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-2.5 w-2.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}

        {/* Live streaming turn */}
        {streaming !== null && (
          <div className="mr-auto items-start max-w-[90%] flex flex-col gap-1">
            <div className="rounded-2xl px-3.5 py-2 text-xs leading-relaxed bg-card border border-border text-foreground font-sans shadow-xs">
              <div className="prose prose-xs dark:prose-invert max-w-none break-words">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {streaming || "Thinking..."}
                </ReactMarkdown>
              </div>
            </div>
            <span className="px-1 text-[10px] text-primary animate-pulse font-mono">Streaming response...</span>
          </div>
        )}

        {/* Error display */}
        {errorMsg && !sending && (
          <div className="mr-auto items-start max-w-[90%] flex flex-col gap-1">
            <div className="rounded-2xl px-3.5 py-2 text-xs leading-relaxed bg-destructive/10 border border-destructive/20 text-destructive font-sans">
              {errorMsg}
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="px-1 text-[10px] text-muted-foreground hover:text-foreground font-mono"
            >
              dismiss
            </button>
          </div>
        )}
      </div>

      {/* Bottom Area: Keyboard accessory + Input form */}
      <div className="shrink-0 pb-3 pt-2 bg-gradient-to-t from-background via-background to-transparent px-4 space-y-2">
        <MobileKeyboardAccessory onInsertKey={handleKeyAccessory} />

        <MobileMessageInput
          value={inputMessage}
          onChange={setInputMessage}
          placeholder="Ask or instruct model..."
          onSend={handleSend}
          onModelClick={() => onOpenModelPicker?.(currentModel, currentProvider)}
          selectedRunner="native-chat"
          selectedRunnerLabel="Native Chat"
          selectedModelName={currentModel}
          selectedProvider={currentProvider}
          sending={sending}
          onStop={handleStop}
        />
      </div>
    </div>
  );
}
