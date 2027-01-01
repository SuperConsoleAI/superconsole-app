import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  ArrowRight,
  Coins,
  Copy,
  MessageSquare,
  MoreVertical,
  Play,
  Plus,
  RefreshCw,
  Search,
  SquareTerminal,
  Terminal,
  Trash2,
} from "lucide-react";
import {
  api,
  CLI_PRESETS,
  getActiveRemoteHost,
  modelDisplayName,
  type ChatSession,
  type SessionFeedItem,
  type SessionLog,
  type SessionLogFile,
  type Workspace,
  type Device,
} from "@/lib/api";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SessionUsageCost, type SessionUsageData } from "@/components/SessionUsageCost";
import { extractCleanResumeId } from "@/lib/utils";
import { cn } from "@/lib/utils";

interface MobileSessionsViewProps {
  workspace?: Workspace;
  currentDevice?: Device;
  devices?: Device[];
  onResumeCliSession: (sessionId: string, cli: string, session?: SessionLog) => void;
  onSelectChatSession: (sessionId: string) => void;
  onNewSession?: () => void;
  onNewChatSession?: () => void;
  onNewCliSession?: (cli: string) => void;
  onNewTerminal?: () => void;
  onOpenFiles?: () => void;
}

function parseUtc(s: string | null): Date | null {
  if (!s) return null;
  const d = new Date(s.replace(" ", "T") + "Z");
  return isNaN(d.getTime()) ? null : d;
}


function fmtSessionDate(s: string | null): string {
  const d = parseUtc(s);
  if (!d) return "";
  const diff = Date.now() - d.getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  if (diff >= 0 && diff < dayMs) {
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function fmtUsd(n?: number): string {
  if (!n || n <= 0) return "$0.00";
  if (n < 0.0001) return "<$0.0001";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

function fmtTokens(n?: number): string {
  if (!n || n <= 0) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return `${n}`;
}

const cliLabel = (id: string) => CLI_PRESETS.find((p) => p.id === id)?.label ?? id;

function cliName(s: SessionLog): string {
  return s.label?.trim() || `${cliLabel(s.cli)} session`;
}

function chatTitle(s: ChatSession): string {
  const one = (s.first_user ?? s.preview ?? "").replace(/\s+/g, " ").trim();
  const preview = one.length > 50 ? one.slice(0, 50) + "..." : one;
  return s.name?.trim() || preview || "Untitled session";
}

export function MobileSessionsView({
  workspace,
  currentDevice,
  devices,
  onResumeCliSession,
  onSelectChatSession,
  onNewSession,
  onNewChatSession,
  onNewCliSession,
  onNewTerminal,
  onOpenFiles: _onOpenFiles,
}: MobileSessionsViewProps) {
  const [tab, setTab] = useState<"cli" | "chat">("cli");
  const [deviceFilter, setDeviceFilter] = useState<string>("all");
  const [cliSessions, setCliSessions] = useState<SessionLog[]>([]);
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [feedMap, setFeedMap] = useState<Record<string, SessionFeedItem>>({});
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeMenuId, setActiveMenuId] = useState<string | number | null>(null);
  const [usageSession, setUsageSession] = useState<SessionUsageData | null>(null);

  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);

  const startLongPress = (id: string | number) => {
    cancelLongPress();
    longPressTimerRef.current = setTimeout(() => {
      setActiveMenuId(id);
    }, 500);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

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

      const dev = currentDevice;
      const remoteHost = getActiveRemoteHost();
      let targetHostUrl: string | null = null;
      if (dev && !dev.isCurrentMachine) {
        if (remoteHost?.url) {
          targetHostUrl = remoteHost.url;
        } else if (dev.ipAddress) {
          const rawIp = dev.ipAddress.trim();
          targetHostUrl = rawIp.startsWith("http://") || rawIp.startsWith("https://")
            ? rawIp
            : `http://${rawIp}:${(dev as any).port || 1420}`;
        }
      }

      // Background P2P sync to keep local SQLite mirror fresh
      if (targetHostUrl) {
        api.syncToRemote(targetHostUrl, remoteHost?.token).catch(() => {});
      }

      // Live fetch from remote host if viewing a remote environment
      const fetchRemotePromise = targetHostUrl
        ? (async () => {
            try {
              const controller = new AbortController();
              const timeoutId = setTimeout(() => controller.abort(), 2500);
              const res = await fetch(`${targetHostUrl.replace(/\/$/, "")}/api/sessions`, {
                headers: remoteHost?.token ? { Authorization: `Bearer ${remoteHost.token}` } : {},
                signal: controller.signal,
              });
              clearTimeout(timeoutId);
              if (res.ok) {
                const data = await res.json();
                return {
                  session_history: Array.isArray(data.session_history) ? (data.session_history as SessionLog[]) : [],
                  chat_sessions: Array.isArray(data.chat_sessions) ? (data.chat_sessions as ChatSession[]) : [],
                };
              }
            } catch {}
            return { session_history: [], chat_sessions: [] };
          })()
        : Promise.resolve({ session_history: [], chat_sessions: [] });

      const [cliList, chatLists, feedItems, logFiles, remoteData] = await Promise.all([
        api.listSessionHistory(workspace.id).catch(() => [] as SessionLog[]),
        Promise.all(candidateIds.map((cid) => api.listChatSessions(cid).catch(() => [] as ChatSession[]))),
        api.listUserSessions().catch(() => [] as SessionFeedItem[]),
        api.listSessionLogFiles(workspace.id).catch(() => [] as SessionLogFile[]),
        fetchRemotePromise,
      ]);

      const mergedCli = [...(cliList || []), ...(remoteData.session_history || [])];
      const rawRows: SessionLog[] = mergedCli.filter((s) => {
        if (!s.workspace_id || s.workspace_id === workspace.id) return true;
        if (s.project_id && workspace.project_id && s.project_id === workspace.project_id) return true;
        return false;
      });

      const historyRows: SessionLog[] = [];
      for (const r of rawRows) {
        if (!r.cli || r.cli === "shell") continue;
        const sessId = r.session_id;
        const cleanId = extractCleanResumeId(sessId);
        let canonKey = sessId;
        while (canonKey.includes(":resume:")) {
          canonKey = canonKey.slice(canonKey.lastIndexOf(":resume:") + 8);
        }
        canonKey = canonKey.trim();

        const existing = historyRows.find(
          (x) =>
            x.session_id === sessId ||
            (canonKey && x.session_id === canonKey) ||
            (canonKey && x.session_id.includes(canonKey)) ||
            (cleanId && (x.session_id === cleanId || x.session_id.includes(cleanId)))
        );

        if (existing) {
          if ((!existing.label || existing.label.trim() === "" || existing.label.endsWith(" session")) && r.label && r.label.trim() !== "") {
            existing.label = r.label;
          }
          if (!existing.model && r.model) {
            existing.model = r.model;
          }
          if (!r.ended_at) {
            existing.ended_at = null;
          }
          const rTokens = (r.tokens_prompt || 0) + (r.tokens_completion || 0) + (r.tokens_reasoning || 0);
          const exTokens = (existing.tokens_prompt || 0) + (existing.tokens_completion || 0) + (existing.tokens_reasoning || 0);
          if (r.cost_usd && r.cost_usd > 0) {
            if (!existing.cost_usd || r.cost_usd > existing.cost_usd) {
              existing.cost_usd = r.cost_usd;
            }
          }
          if (rTokens > exTokens) {
            existing.tokens_prompt = r.tokens_prompt;
            existing.tokens_completion = r.tokens_completion;
            existing.tokens_reasoning = r.tokens_reasoning;
          }
          continue;
        }
        historyRows.push({ ...r });
      }

      const seenSessionIds = new Set(historyRows.map((r) => r.session_id));
      for (const file of logFiles || []) {
        const sessId = file.sessionId || file.id;
        if (!seenSessionIds.has(sessId) && file.agentName && file.agentName !== "shell") {
          seenSessionIds.add(sessId);
          historyRows.push({
            id: Number(file.id.replace(/\D/g, "")) || Date.now(),
            workspace_id: workspace.id,
            cli: file.agentName,
            started_at: file.date ? new Date(file.date).toISOString() : new Date().toISOString(),
            ended_at: null,
            label: file.summary || `${file.agentName} session`,
            session_id: sessId,
            tokens_prompt: file.tokens || 0,
            tokens_completion: 0,
            tokens_reasoning: 0,
            cost_usd: file.costUsd || 0,
            model: file.model || "",
            provider: "",
          });
        }
      }

      // Strictly isolate CLI sessions to this workspace, newest on top
      const filteredCli = historyRows.sort((a, b) => (b.started_at || "").localeCompare(a.started_at || ""));

      // Deduplicate chat sessions across candidate project queries
      const uniqueChatMap = new Map<string, ChatSession>();
      for (const cs of [...chatLists.flat(), ...(remoteData.chat_sessions || [])]) {
        if (!uniqueChatMap.has(cs.id)) {
          uniqueChatMap.set(cs.id, cs);
        }
      }
      const allChats = Array.from(uniqueChatMap.values());

      // Strictly isolate chat sessions to this workspace/project, newest on top
      const filteredChat = allChats
        .filter((s) => {
          // Direct workspace foreign key match
          if (s.workspace_id && s.workspace_id === workspace.id) return true;
          // Belongs to another workspace
          if (s.workspace_id && s.workspace_id !== workspace.id) return false;
          // Project ID matches any known workspace alias
          if (s.project_id) {
            const sPid = s.project_id.toLowerCase();
            return candidateIds.some((cid) => cid.toLowerCase() === sPid);
          }
          return true;
        })
        .sort((a, b) => {
          const timeA = a.last_at || a.updated_at || a.created_at || "";
          const timeB = b.last_at || b.updated_at || b.created_at || "";
          return timeB.localeCompare(timeA);
        });

      setCliSessions(filteredCli);
      setChatSessions(filteredChat);
      const map: Record<string, SessionFeedItem> = {};
      for (const item of feedItems || []) {
        if (!item.workspace_id || item.workspace_id === workspace.id) {
          map[item.resume_id] = item;
        }
      }
      setFeedMap(map);
    } catch (err) {
      console.warn("Failed to fetch sessions in MobileSessionsView:", err);
    } finally {
      setLoading(false);
    }
  }, [workspace?.id, workspace?.project_id, workspace?.name, workspace?.path, currentDevice?.id, currentDevice?.ipAddress]);

  useEffect(() => {
    setCliSessions([]);
    setChatSessions([]);
    fetchSessions();
    const handleRefresh = () => fetchSessions();
    window.addEventListener("sessions-refresh", handleRefresh);
    const unlistenChat = listen("chat-sessions-changed", handleRefresh);
    const unlistenCli = listen("session-history-changed", handleRefresh);
    return () => {
      window.removeEventListener("sessions-refresh", handleRefresh);
      unlistenChat.then((fn) => fn());
      unlistenCli.then((fn) => fn());
    };
  }, [fetchSessions]);

  const handleDeleteCli = async (id: number) => {
    try {
      await api.deleteCliSession(id);
      fetchSessions();
    } catch (err) {
      console.warn("Failed to delete CLI session:", err);
    }
  };

  const handleDeleteChat = async (id: string) => {
    try {
      await api.deleteChatSession(id);
      fetchSessions();
    } catch (err) {
      console.warn("Failed to delete chat session:", err);
    }
  };

  const q = searchQuery.trim().toLowerCase();

  const filteredCli = useMemo(() => {
    return cliSessions.filter((s) => {
      if (deviceFilter !== "all") {
        if (s.device_id && s.device_id !== deviceFilter) return false;
      }
      if (!q) return true;
      return (
        cliName(s).toLowerCase().includes(q) ||
        (s.cli || "").toLowerCase().includes(q) ||
        (s.model || "").toLowerCase().includes(q)
      );
    });
  }, [cliSessions, q, deviceFilter]);

  const filteredChat = useMemo(() => {
    return chatSessions.filter((s) => {
      if (deviceFilter !== "all") {
        if (s.device_id && s.device_id !== deviceFilter) return false;
      }
      if (!q) return true;
      return (
        chatTitle(s).toLowerCase().includes(q) ||
        (s.model || "").toLowerCase().includes(q) ||
        (s.provider || "").toLowerCase().includes(q)
      );
    });
  }, [chatSessions, q, deviceFilter]);

  const totalCost = useMemo(() => {
    const list = tab === "cli" ? filteredCli : filteredChat;
    return list.reduce((acc, s) => acc + (s.cost_usd || 0), 0);
  }, [tab, filteredCli, filteredChat]);

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">
      {/* Top Bar: Search + [CLI | Chat] (no count) + Refresh icon in ONE horizontal div (no bottom divider) */}
      <div className="p-2.5 bg-card/50 shrink-0 flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tab === "cli" ? "Search CLI sessions..." : "Search chat history..."}
            className="h-8 w-full pl-8 pr-2.5 text-xs bg-background/80 border-input rounded-md"
          />
        </div>

        {/* [CLI | Chat] segmented toggle - no count badges */}
        <div className="flex items-center rounded-lg bg-muted p-0.5 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setTab("cli")}
            className={cn(
              "px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer",
              tab === "cli"
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            CLI
          </button>
          <button
            type="button"
            onClick={() => setTab("chat")}
            className={cn(
              "px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer",
              tab === "chat"
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Chat
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* [+] New Session Dropdown (Chat + CLI presets + Terminal, same as TabStrip.tsx) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="h-8 w-8 rounded-md border border-input bg-background flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0 cursor-pointer"
                title="New session"
              >
                <Plus className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 bg-card border-border">
            <DropdownMenuItem
              onClick={() => {
                if (onNewChatSession) {
                  onNewChatSession();
                } else if (onNewSession) {
                  onNewSession();
                }
              }}
              className="text-xs gap-2 cursor-pointer font-medium"
            >
              <MessageSquare className="h-3.5 w-3.5 text-primary" />
              <span>New Chat Session</span>
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            {CLI_PRESETS.map((preset) => (
              <DropdownMenuItem
                key={preset.id}
                onClick={() => {
                  if (onNewCliSession) {
                    onNewCliSession(preset.id);
                  } else {
                    onResumeCliSession(`cli-${Date.now()}`, preset.id);
                  }
                }}
                className="text-xs gap-2 cursor-pointer"
              >
                <PresetIcon preset={preset.id} className="h-3.5 w-3.5" />
                <span>{preset.label}</span>
              </DropdownMenuItem>
            ))}

            <DropdownMenuSeparator />

            <DropdownMenuItem
              onClick={() => {
                if (onNewTerminal) {
                  onNewTerminal();
                } else {
                  onResumeCliSession(`term-${Date.now()}`, "shell");
                }
              }}
              className="text-xs gap-2 cursor-pointer"
            >
              <SquareTerminal className="h-3.5 w-3.5 text-muted-foreground" />
              <span>New Terminal</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        </div>

        {/* Refresh icon */}
        <button
          type="button"
          onClick={fetchSessions}
          disabled={loading}
          className="h-8 w-8 rounded-md border border-input bg-background flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0 cursor-pointer"
          title="Refresh Sessions"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
        </button>
      </div>

      {/* Device Filter Pills (when multiple devices are available) */}
      {devices && devices.length > 1 && (
        <div className="px-2.5 py-1 bg-muted/40 border-b border-border/40 flex items-center justify-between text-[11px] text-muted-foreground shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            <button
              type="button"
              onClick={() => setDeviceFilter("all")}
              className={cn(
                "px-2 py-0.5 rounded-full transition-colors font-medium cursor-pointer shrink-0 text-[10px]",
                deviceFilter === "all"
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "bg-background/80 hover:bg-accent text-muted-foreground hover:text-foreground border border-border/50"
              )}
            >
              All Devices
            </button>
            {devices.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDeviceFilter(d.id)}
                className={cn(
                  "px-2 py-0.5 rounded-full transition-colors font-medium cursor-pointer shrink-0 flex items-center gap-1 text-[10px]",
                  deviceFilter === d.id
                    ? "bg-primary text-primary-foreground font-semibold"
                    : "bg-background/80 hover:bg-accent text-muted-foreground hover:text-foreground border border-border/50"
                )}
              >
                <span>{d.name}</span>
                {d.isCurrentMachine && <span className="opacity-70 text-[9px]">(This)</span>}
              </button>
            ))}
          </div>
          {totalCost > 0 && (
            <span className="font-mono text-[10px] text-muted-foreground shrink-0 pl-2">
              {fmtUsd(totalCost)}
            </span>
          )}
        </div>
      )}

      {/* Session List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 no-scrollbar">
        {tab === "cli" ? (
          filteredCli.length === 0 ? (
            <div className="py-12 px-4 rounded-xl border border-dashed border-border text-center flex flex-col items-center justify-center">
              <Terminal className="h-8 w-8 text-muted-foreground/60 mb-2" strokeWidth={1.5} />
              <h4 className="text-xs font-semibold text-foreground mb-1">
                {searchQuery ? "No matching CLI sessions" : "No CLI sessions recorded yet"}
              </h4>
              <p className="text-[11px] text-muted-foreground max-w-[220px]">
                CLI agent tasks and terminal runs will appear here with token metrics and resume links.
              </p>
            </div>
          ) : (
            filteredCli.map((s) => {
              const isRunning = !s.ended_at;
              const feed = feedMap[s.session_id ?? ""];
              const cost = (feed && feed.cost_usd > 0) ? feed.cost_usd : (s.cost_usd ?? 0);
              const tokens = (feed && feed.tokens_total > 0)
                ? feed.tokens_total
                : ((s.tokens_prompt ?? 0) + (s.tokens_completion ?? 0) + (s.tokens_reasoning ?? 0));
              const candidateResumeId = extractCleanResumeId(feed?.resume_id || s.session_id);

              return (
                <div
                  key={s.id}
                  onTouchStart={() => startLongPress(s.id)}
                  onTouchEnd={cancelLongPress}
                  onTouchMove={cancelLongPress}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setActiveMenuId(s.id);
                  }}
                  className="rounded-xl border border-border bg-card/60 p-3 hover:border-border/80 transition-all space-y-2 shadow-xs select-none"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="shrink-0">
                        <PresetIcon preset={s.cli} className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-foreground truncate">
                            {cliName(s)}
                          </span>
                          {isRunning && (
                            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" title="Active session" />
                          )}
                        </div>

                        {s.model && (
                          <p className="text-[11px] font-mono text-muted-foreground truncate">
                            {s.model}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Actions: Time + Resume/Continue button + Long-press dropdown */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Time and date placed before resume/continue button */}
                      {s.started_at && (
                        <span className="text-[11px] text-muted-foreground font-mono shrink-0 mr-0.5">
                          {fmtSessionDate(s.started_at)}
                        </span>
                      )}

                      {/* Icon only on small screens; Play for resume, Arrow for continue */}
                      <button
                        type="button"
                        onClick={() => onResumeCliSession(s.session_id || candidateResumeId || String(s.id), s.cli, s)}
                        className={cn(
                          "h-7 px-2 sm:px-2.5 rounded-md text-xs font-medium flex items-center justify-center gap-1 transition-all cursor-pointer",
                          isRunning
                            ? "bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/30"
                            : "bg-primary/10 text-primary hover:bg-primary/20"
                        )}
                        title={isRunning ? "Continue Session" : "Resume Session"}
                      >
                        {isRunning ? (
                          <ArrowRight className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" />
                        )}
                        <span className="hidden sm:inline">{isRunning ? "Continue" : "Resume"}</span>
                      </button>

                      {/* Long press / More dropdown menu */}
                      <DropdownMenu
                        open={activeMenuId === s.id}
                        onOpenChange={(open) => setActiveMenuId(open ? s.id : null)}
                      >
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            className="h-7 w-7 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
                            title="More options"
                          >
                            <MoreVertical className="h-3.5 w-3.5" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44 bg-card border-border">
                          <DropdownMenuItem
                            onClick={() => {
                              navigator.clipboard.writeText(String(s.session_id || candidateResumeId || s.id));
                            }}
                            className="text-xs gap-2 cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                            <span>Copy Session ID</span>
                          </DropdownMenuItem>

                          <DropdownMenuItem
                            onClick={() => onResumeCliSession(s.session_id || candidateResumeId || String(s.id), s.cli, s)}
                            className="text-xs gap-2 cursor-pointer"
                          >
                            {isRunning ? (
                              <ArrowRight className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Play className="h-3.5 w-3.5 text-primary" />
                            )}
                            <span>{isRunning ? "Continue Session" : "Resume Session"}</span>
                          </DropdownMenuItem>

                          <DropdownMenuItem
                            onClick={() => {
                              setUsageSession({
                                id: s.id,
                                session_id: s.session_id,
                                resume_id: candidateResumeId,
                                session_type: "cli",
                                workspace_id: s.workspace_id,
                                workspace_name: workspace?.name,
                                wsName: workspace?.name,
                                cli: s.cli,
                                model: s.model,
                                label: cliName(s),
                                started_at: s.started_at,
                                ended_at: s.ended_at,
                                tokens_prompt: s.tokens_prompt,
                                tokens_completion: s.tokens_completion,
                                tokens_reasoning: s.tokens_reasoning,
                                tokens_total: tokens,
                                cost_usd: cost,
                              });
                            }}
                            className="text-xs gap-2 cursor-pointer"
                          >
                            <Coins className="h-3.5 w-3.5 text-muted-foreground" />
                            <span>View Usage & Cost</span>
                          </DropdownMenuItem>

                          <DropdownMenuSeparator />

                          <DropdownMenuItem
                            onClick={() => handleDeleteCli(s.id)}
                            variant="destructive"
                            className="text-xs gap-2 cursor-pointer text-destructive focus:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete Session</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>

                  {/* Footer metadata: cost & tokens */}
                  {(cost > 0 || tokens > 0 || s.device_id) && (
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-1 border-t border-border/50 font-mono">
                      <span>{fmtUsd(cost)} · {fmtTokens(tokens)} tok</span>
                      {s.device_id && (
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-muted text-muted-foreground/80 border border-border/40 font-sans">
                          {devices?.find((d) => d.id === s.device_id)?.name || (s.device_id.includes("ipad") ? "iPad" : "MacBook Air")}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )
        ) : filteredChat.length === 0 ? (
          <div className="py-12 px-4 rounded-xl border border-dashed border-border text-center flex flex-col items-center justify-center">
            <MessageSquare className="h-8 w-8 text-muted-foreground/60 mb-2" strokeWidth={1.5} />
            <h4 className="text-xs font-semibold text-foreground mb-1">
              {searchQuery ? "No matching chat sessions" : "No chat sessions recorded yet"}
            </h4>
            <p className="text-[11px] text-muted-foreground max-w-[220px]">
              Interactive chat sessions with models like Claude, Gemini, and GPT will appear here.
            </p>
          </div>
        ) : (
          filteredChat.map((t) => {
            const feed = feedMap[t.id];
            const cost = (t.cost_usd && t.cost_usd > 0) ? t.cost_usd : (feed?.cost_usd ?? 0);
            const tokens = (feed && feed.tokens_total > 0)
              ? feed.tokens_total
              : ((t.tokens_prompt ?? 0) + (t.tokens_completion ?? 0) + (t.tokens_reasoning ?? 0));

            return (
              <div
                key={t.id}
                onTouchStart={() => startLongPress(t.id)}
                onTouchEnd={cancelLongPress}
                onTouchMove={cancelLongPress}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setActiveMenuId(t.id);
                }}
                className="rounded-xl border border-border bg-card/60 p-3 hover:border-border/80 transition-all space-y-2 shadow-xs select-none"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="shrink-0">
                      <ProviderIcon provider={t.provider || "google"} className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-semibold text-foreground block truncate">
                        {chatTitle(t)}
                      </span>
                      {t.model && (
                        <p className="text-[11px] font-mono text-muted-foreground truncate">
                          {modelDisplayName(t.model, t.provider)}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Actions: Time + Continue button + Long-press dropdown */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* Date and time placed before continue button */}
                    {(t.last_at || t.updated_at || t.created_at) && (
                      <span className="text-[11px] text-muted-foreground font-mono shrink-0 mr-0.5">
                        {fmtSessionDate(t.last_at ?? t.updated_at ?? t.created_at)}
                      </span>
                    )}

                    {/* Continue button: Arrow icon, text hidden on small screens */}
                    <button
                      type="button"
                      onClick={() => onSelectChatSession(t.id)}
                      className="h-7 px-2 sm:px-2.5 rounded-md text-xs font-medium bg-primary/10 text-primary hover:bg-primary/20 flex items-center justify-center gap-1 transition-all cursor-pointer"
                      title="Continue Session"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Continue</span>
                    </button>

                    {/* Long press / More dropdown menu */}
                    <DropdownMenu
                      open={activeMenuId === t.id}
                      onOpenChange={(open) => setActiveMenuId(open ? t.id : null)}
                    >
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="h-7 w-7 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
                          title="More options"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44 bg-card border-border">
                        <DropdownMenuItem
                          onClick={() => {
                            navigator.clipboard.writeText(String(t.id));
                          }}
                          className="text-xs gap-2 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Copy Session ID</span>
                        </DropdownMenuItem>

                        <DropdownMenuItem
                          onClick={() => onSelectChatSession(t.id)}
                          className="text-xs gap-2 cursor-pointer"
                        >
                          <ArrowRight className="h-3.5 w-3.5 text-primary" />
                          <span>Continue Session</span>
                        </DropdownMenuItem>

                        <DropdownMenuItem
                          onClick={() => {
                            setUsageSession({
                              id: t.id,
                              session_id: t.id,
                              session_type: "chat",
                              workspace_id: workspace?.id,
                              workspace_name: workspace?.name,
                              wsName: workspace?.name,
                              provider: t.provider || undefined,
                              model: t.model || undefined,
                              label: chatTitle(t),
                              started_at: t.created_at,
                              ended_at: t.updated_at,
                              tokens_prompt: t.tokens_prompt,
                              tokens_completion: t.tokens_completion,
                              tokens_reasoning: t.tokens_reasoning,
                              tokens_total: tokens,
                              cost_usd: cost,
                            });
                          }}
                          className="text-xs gap-2 cursor-pointer"
                        >
                          <Coins className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>View Usage & Cost</span>
                        </DropdownMenuItem>

                        <DropdownMenuSeparator />

                        <DropdownMenuItem
                          onClick={() => handleDeleteChat(t.id)}
                          variant="destructive"
                          className="text-xs gap-2 cursor-pointer text-destructive focus:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete Session</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {/* Footer metadata: cost & tokens */}
                {(cost > 0 || tokens > 0 || t.device_id) && (
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-1 border-t border-border/50 font-mono">
                    <span>{fmtUsd(cost)} · {fmtTokens(tokens)} tok</span>
                    {t.device_id && (
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-muted text-muted-foreground/80 border border-border/40 font-sans">
                        {devices?.find((d) => d.id === t.device_id)?.name || (t.device_id.includes("ipad") ? "iPad" : "MacBook Air")}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Session Usage & Cost Dialog */}
      <SessionUsageCost
        open={!!usageSession}
        onOpenChange={(open) => !open && setUsageSession(null)}
        session={usageSession}
        onRename={() => fetchSessions()}
      />
    </div>
  );
}
