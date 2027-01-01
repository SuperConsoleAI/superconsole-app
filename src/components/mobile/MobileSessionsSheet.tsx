import { useState, useEffect, useCallback } from "react";
import {
  History,
  Terminal,
  MessageSquare,
  RefreshCw,
  Loader2,
  ChevronRight,
  Plus,
} from "lucide-react";
import { api, type SessionLog, type ChatSession, type Workspace } from "@/lib/api";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import { cn } from "@/lib/utils";
import { useAppleSheetDrag, SheetGrabHandle } from "./MobileBottomSheet";

interface MobileSessionsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  workspace?: Workspace;
  onResumeCliSession?: (sessionId: string, cli: string) => void;
  onSelectChatSession?: (sessionId: string) => void;
  onNewSession?: () => void;
}

function formatRelativeTime(dateStr?: string | null): string {
  if (!dateStr) return "Recently";
  try {
    const date = new Date(dateStr.replace(" ", "T") + "Z");
    if (isNaN(date.getTime())) return dateStr;
    const diffMs = Date.now() - date.getTime();
    if (diffMs < 0) return "Just now";
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return "Just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    return `${diffDay}d ago`;
  } catch {
    return dateStr;
  }
}

export function MobileSessionsSheet({
  isOpen,
  onClose,
  workspace,
  onResumeCliSession,
  onSelectChatSession,
  onNewSession,
}: MobileSessionsSheetProps) {
  const [tab, setTab] = useState<"cli" | "chat">("cli");
  const [cliSessions, setCliSessions] = useState<SessionLog[]>([]);
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [loading, setLoading] = useState(false);

  const { toggleExpanded, handleProps, sheetStyle } = useAppleSheetDrag({
    onClose,
    compactHeight: "65vh",
    expandedHeight: "90vh",
  });

  const fetchSessions = useCallback(async () => {
    if (!workspace?.id) return;
    setLoading(true);
    try {
      const candidateIds = Array.from(
        new Set(
          [
            workspace.project_id,
            workspace.name,
            `proj-${workspace.id}`,
            String(workspace.id),
            workspace.path ? workspace.path.split(/[/\\]/).pop() : null,
          ].filter(Boolean) as string[]
        )
      );

      const [cliList, chatLists] = await Promise.all([
        api.listSessionHistory(workspace.id).catch(() => [] as SessionLog[]),
        Promise.all(candidateIds.map((cid) => api.listChatSessions(cid).catch(() => [] as ChatSession[]))),
      ]);

      const uniqueChatMap = new Map<string, ChatSession>();
      for (const cs of chatLists.flat()) {
        if (!uniqueChatMap.has(cs.id)) {
          uniqueChatMap.set(cs.id, cs);
        }
      }

      setCliSessions(cliList || []);
      setChatSessions(Array.from(uniqueChatMap.values()));
    } catch (err) {
      console.warn("Failed to fetch sessions in MobileSessionsSheet:", err);
    } finally {
      setLoading(false);
    }
  }, [workspace?.id, workspace?.project_id, workspace?.name, workspace?.path]);

  useEffect(() => {
    if (isOpen) {
      fetchSessions();
    }
  }, [isOpen, fetchSessions]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm transition-opacity"
      onClick={onClose}
    >
      <div
        style={sheetStyle}
        className="relative z-10 w-[calc(100%-0.5rem)] max-w-lg mx-auto mb-0 rounded-t-3xl rounded-b-none border-t border-x border-b-0 border-border/40 bg-card pb-6 shadow-2xl animate-in slide-in-from-bottom duration-200 text-card-foreground flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Apple Grab Pill Handle line */}
        <SheetGrabHandle handleProps={handleProps} onToggleExpanded={toggleExpanded} />

        <div className="px-2 flex-1 flex flex-col overflow-hidden">
          {/* Header (No divider, no X icon) */}
        <div className="flex items-center justify-between pb-3 px-1 shrink-0">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            <div>
              <h3 className="text-sm font-semibold tracking-tight text-white flex items-center gap-2">
                Workspace Sessions
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-neutral-800 text-neutral-400 font-mono">
                  {cliSessions.length + chatSessions.length}
                </span>
              </h3>
              <p className="text-[10px] text-neutral-500 font-mono">
                Project: {workspace?.name || "Workspace"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={fetchSessions}
              disabled={loading}
              className="p-1 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin text-primary")} />
            </button>
            {onNewSession && (
              <button
                type="button"
                onClick={() => {
                  onNewSession();
                  onClose();
                }}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30 transition-colors cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>New</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab switch: CLI vs Chat */}
        <div className="flex items-center p-1 rounded-xl bg-neutral-950 border border-neutral-800 my-3 shrink-0">
          <button
            type="button"
            onClick={() => setTab("cli")}
            className={cn(
              "flex-1 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer",
              tab === "cli"
                ? "bg-neutral-800 text-white shadow-xs font-semibold"
                : "text-neutral-400 hover:text-neutral-200"
            )}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>CLI Sessions</span>
            <span className="text-[10px] px-1 rounded bg-neutral-900 font-mono">
              {cliSessions.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab("chat")}
            className={cn(
              "flex-1 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer",
              tab === "chat"
                ? "bg-neutral-800 text-white shadow-xs font-semibold"
                : "text-neutral-400 hover:text-neutral-200"
            )}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Chat Sessions</span>
            <span className="text-[10px] px-1 rounded bg-neutral-900 font-mono">
              {chatSessions.length}
            </span>
          </button>
        </div>

        {/* Sessions List Content */}
        <div className="flex-1 overflow-y-auto no-scrollbar space-y-2">
          {loading && (tab === "cli" ? cliSessions.length === 0 : chatSessions.length === 0) ? (
            <div className="flex flex-col items-center justify-center py-12 text-neutral-500 space-y-2">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <p className="text-xs">Loading sessions…</p>
            </div>
          ) : tab === "cli" ? (
            cliSessions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-neutral-500 space-y-2 px-4">
                <Terminal className="h-8 w-8 text-neutral-600 mb-1" />
                <p className="text-xs font-medium text-neutral-300">No CLI sessions recorded</p>
                <p className="text-[11px] text-neutral-500 max-w-xs">
                  CLI runs with Antigravity, Claude Code, or Codex will appear here.
                </p>
              </div>
            ) : (
              cliSessions.map((s) => (
                <div
                  key={s.id || s.session_id}
                  className="p-3 rounded-2xl bg-neutral-950/70 border border-neutral-800/80 hover:border-neutral-700/80 transition-all flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PresetIcon preset={s.cli} className="h-4 w-4 shrink-0" />
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-neutral-200 truncate">
                        {s.label || `${s.cli} session`}
                      </h4>
                      <div className="flex items-center gap-2 text-[10px] text-neutral-500 font-mono mt-0.5">
                        <span className="capitalize">{s.cli}</span>
                        {s.tokens_prompt ? (
                          <>
                            <span>•</span>
                            <span>{Math.round(s.tokens_prompt / 1000)}k tok</span>
                          </>
                        ) : null}
                        <span>•</span>
                        <span>{formatRelativeTime(s.started_at)}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onResumeCliSession?.(s.session_id, s.cli);
                      onClose();
                    }}
                    className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-white transition-colors cursor-pointer"
                  >
                    <span>Resume</span>
                    <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
              ))
            )
          ) : (
            chatSessions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-neutral-500 space-y-2 px-4">
                <MessageSquare className="h-8 w-8 text-neutral-600 mb-1" />
                <p className="text-xs font-medium text-neutral-300">No chat sessions yet</p>
                <p className="text-[11px] text-neutral-500 max-w-xs">
                  Native chat conversations for this project will appear here.
                </p>
              </div>
            ) : (
              chatSessions.map((cs) => (
                <div
                  key={cs.id}
                  className="p-3 rounded-2xl bg-neutral-950/70 border border-neutral-800/80 hover:border-neutral-700/80 transition-all flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ProviderIcon provider={cs.provider || "anthropic"} className="h-4 w-4 shrink-0 opacity-80" />
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-neutral-200 truncate">
                        {cs.name || cs.preview || cs.first_user || "Chat conversation"}
                      </h4>
                      <div className="flex items-center gap-2 text-[10px] text-neutral-500 font-mono mt-0.5">
                        <span className="px-1.5 py-0.2 rounded bg-neutral-900 border border-neutral-800">
                          {cs.message_count} msg
                        </span>
                        <span>•</span>
                        <span>{formatRelativeTime(cs.last_at || cs.updated_at)}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectChatSession?.(cs.id);
                      onClose();
                    }}
                    className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-white transition-colors cursor-pointer"
                  >
                    <span>Continue</span>
                    <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
              ))
            )
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
