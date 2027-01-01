/**
 * BotActivityView — Displays sessions list strictly scoped to bots.
 * Mirrors SessionsView UX with Chat & CLI tabs, cost/token metrics,
 * resumption into BotChatView, rename, and usage breakdowns.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  BarChart3,
  GitPullRequest,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Terminal,
  Trash2,
} from "lucide-react";
import {
  api,
  modelDisplayName,
  type AgentRow,
  type ChatSession,
  type SessionFeedItem,
  type SessionLog,
  type SessionLogFile,
  type Workspace,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import { SessionUsageCost, type SessionUsageData } from "@/components/SessionUsageCost";
import { BotAvatar } from "./BotAvatar";
import { useWorkspaces } from "@/lib/workspace-context";
import { cn, extractCleanResumeId, parseUtcDate } from "@/lib/utils";

function fmtRelative(s: string | null): string {
  const d = parseUtcDate(s);
  if (!d) return "";
  const diff = Date.now() - d.getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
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

function snippet(s: string): string {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > 64 ? one.slice(0, 64) + "..." : one || "Untitled bot chat";
}

function chatTitle(s: ChatSession): string {
  return s.name?.trim() || snippet(s.first_user ?? s.preview ?? "");
}

interface CliRow extends SessionLog {
  wsName: string;
}

interface ChatRow extends ChatSession {
  workspaceId: number;
  wsName: string;
}

interface BotActivityViewProps {
  workspace: Workspace;
  onOpenBotChat: (botSlug: string, sessionId: string, sessionType?: "chat" | "cli", cli?: string) => void;
}

export function BotActivityView({ workspace, onOpenBotChat }: BotActivityViewProps) {
  const { workspaces } = useWorkspaces();
  const [tab, setTab] = useState<"chat" | "cli" | "archived">("chat");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [chatSessions, setChatSessions] = useState<ChatRow[]>([]);
  const [cliSessions, setCliSessions] = useState<CliRow[]>([]);
  const [archivedChatSessions, setArchivedChatSessions] = useState<ChatRow[]>([]);
  const [archivedCliSessions, setArchivedCliSessions] = useState<CliRow[]>([]);
  const [botsMap, setBotsMap] = useState<Map<string, AgentRow>>(new Map());
  const [feedMap, setFeedMap] = useState<Record<string, SessionFeedItem>>({});
  const [usageSession, setUsageSession] = useState<SessionUsageData | null>(null);

  // Filters synced with BotNavbar
  const [projFilter, setProjFilter] = useState<number | "all">(workspace.id ?? "all");
  const [orgFilter, setOrgFilter] = useState<number | "all">(workspace.organization_id ?? "all");

  const [chatLimit, setChatLimit] = useState(30);
  const [cliLimit, setCliLimit] = useState(30);

  // Rename states
  const [renameTarget, setRenameTarget] = useState<ChatRow | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [cliRenameTarget, setCliRenameTarget] = useState<CliRow | null>(null);
  const [cliRenameValue, setCliRenameValue] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Gather all bots across workspaces
      const allBots = await Promise.all(
        workspaces.map((w) => api.listBots(w.id).catch(() => [] as AgentRow[])),
      );
      const bMap = new Map<string, AgentRow>();
      for (const list of allBots) {
        for (const b of list) {
          bMap.set(b.name, b);
          bMap.set(b.name.toLowerCase(), b);
        }
      }
      setBotsMap(bMap);
      const knownBotNames = new Set(Array.from(bMap.keys()));

      // 2. Fetch Chat Sessions across relevant workspaces (active & archived)
      const chatPromises = workspaces.map(async (w): Promise<ChatRow[]> => {
        const projId = (w.project_id || w.name || `proj-${w.id}`) as string;
        try {
          const list = await api.listChatSessions(projId);
          return list
            .filter((s) => Boolean(s.agent_id && s.agent_id.trim() !== ""))
            .map((s) => ({ ...s, workspaceId: w.id, wsName: w.name }));
        } catch {
          return [];
        }
      });
      const archivedChatPromises = workspaces.map(async (w): Promise<ChatRow[]> => {
        const projId = (w.project_id || w.name || `proj-${w.id}`) as string;
        try {
          const list = await api.listArchivedChatSessions(projId);
          return list
            .filter((s) => Boolean(s.agent_id && s.agent_id.trim() !== ""))
            .map((s) => ({ ...s, workspaceId: w.id, wsName: w.name }));
        } catch {
          return [];
        }
      });

      // 3. Fetch CLI Sessions across relevant workspaces (active & archived)
      const cliPromises = workspaces.map(async (w): Promise<CliRow[]> => {
        try {
          const [history, logFiles] = await Promise.all([
            api.listSessionHistory(w.id).catch(() => [] as SessionLog[]),
            api.listSessionLogFiles(w.id).catch(() => [] as SessionLogFile[]),
          ]);
          const rows: CliRow[] = [];
          for (const r of history || []) {
            const isBot = Boolean(
              (r.agent_id && r.agent_id.trim() !== "") ||
              (r.cli && knownBotNames.has(r.cli.toLowerCase())),
            );
            if (!isBot) continue;
            rows.push({ ...r, wsName: w.name });
          }

          const seen = new Set(rows.map((x) => x.session_id));
          for (const f of logFiles || []) {
            const sessId = f.sessionId || f.id;
            const isBot = Boolean(
              (f.agentName && knownBotNames.has(f.agentName.toLowerCase())) ||
              (f.summary && f.summary.toLowerCase().includes("bot")),
            );
            if (isBot && !seen.has(sessId)) {
              seen.add(sessId);
              rows.push({
                id: Number(f.id.replace(/\D/g, "")) || Date.now(),
                workspace_id: w.id,
                cli: f.agentName || "bot",
                started_at: f.date ? new Date(f.date).toISOString() : new Date().toISOString(),
                ended_at: null,
                label: f.summary || `${f.agentName} session`,
                session_id: sessId,
                tokens_prompt: f.tokens || 0,
                tokens_completion: 0,
                tokens_reasoning: 0,
                cost_usd: f.costUsd || 0,
                model: f.model || "",
                provider: "",
                agent_id: f.agentName,
                wsName: w.name,
              });
            }
          }
          return rows;
        } catch {
          return [];
        }
      });
      const archivedCliPromises = workspaces.map(async (w): Promise<CliRow[]> => {
        try {
          const history = await api.listArchivedSessionHistory(w.id).catch(() => [] as SessionLog[]);
          const rows: CliRow[] = [];
          for (const r of history || []) {
            const isBot = Boolean(
              (r.agent_id && r.agent_id.trim() !== "") ||
              (r.cli && knownBotNames.has(r.cli.toLowerCase())),
            );
            if (!isBot) continue;
            rows.push({ ...r, wsName: w.name });
          }
          return rows;
        } catch {
          return [];
        }
      });

      const [chatResults, archivedChatResults, cliResults, archivedCliResults] = await Promise.all([
        Promise.all(chatPromises),
        Promise.all(archivedChatPromises),
        Promise.all(cliPromises),
        Promise.all(archivedCliPromises),
      ]);

      const flatChat = chatResults.flat().sort(
        (a, b) =>
          Number(b.is_star) - Number(a.is_star) ||
          (b.last_at ?? b.updated_at).localeCompare(a.last_at ?? a.updated_at),
      );
      setChatSessions(flatChat);

      const flatArchivedChat = archivedChatResults.flat().sort(
        (a, b) => (b.archived_at ?? b.updated_at).localeCompare(a.archived_at ?? a.updated_at),
      );
      setArchivedChatSessions(flatArchivedChat);

      const flatCli = cliResults.flat().sort((a, b) => b.started_at.localeCompare(a.started_at));
      setCliSessions(flatCli);

      const flatArchivedCli = archivedCliResults.flat().sort(
        (a, b) => (b.archived_at ?? b.started_at).localeCompare(a.archived_at ?? a.started_at),
      );
      setArchivedCliSessions(flatArchivedCli);
    } catch (e) {
      console.error("[BotActivityView] load error:", e);
    } finally {
      setLoading(false);
    }

    // Load feed items for token/cost metrics
    api.listUserSessions()
      .then((items) => {
        const map: Record<string, SessionFeedItem> = {};
        for (const item of items) map[item.resume_id] = item;
        setFeedMap(map);
      })
      .catch(() => {});
  }, [workspaces]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Sync with BotNavbar events
  useEffect(() => {
    const onProj = (e: any) => {
      if (e.detail !== undefined) setProjFilter(e.detail);
    };
    const onOrg = (e: any) => {
      if (e.detail !== undefined) setOrgFilter(e.detail);
    };
    window.addEventListener("bots-proj-change", onProj);
    window.addEventListener("bots-org-change", onOrg);
    return () => {
      window.removeEventListener("bots-proj-change", onProj);
      window.removeEventListener("bots-org-change", onOrg);
    };
  }, []);

  const allowedWs = useMemo(() => {
    return new Set(
      workspaces
        .filter((w) => orgFilter === "all" || w.organization_id === orgFilter)
        .map((w) => w.id),
    );
  }, [workspaces, orgFilter]);

  const matches = (wsId: number) => {
    if (projFilter !== "all") return wsId === projFilter;
    if (orgFilter !== "all") return allowedWs.has(wsId);
    return true;
  };

  const q = query.trim().toLowerCase();

  const filteredChat = useMemo(() => {
    return chatSessions.filter((t) => {
      if (!matches(t.workspaceId)) return false;
      if (!q) return true;
      return (
        chatTitle(t).toLowerCase().includes(q) ||
        (t.agent_id ?? "").toLowerCase().includes(q) ||
        t.wsName.toLowerCase().includes(q) ||
        (t.preview ?? "").toLowerCase().includes(q) ||
        (t.provider ?? "").toLowerCase().includes(q) ||
        (t.model ?? "").toLowerCase().includes(q)
      );
    });
  }, [chatSessions, projFilter, orgFilter, allowedWs, q]);

  const filteredCli = useMemo(() => {
    return cliSessions.filter((r) => {
      if (!matches(r.workspace_id)) return false;
      if (!q) return true;
      return (
        (r.label ?? "").toLowerCase().includes(q) ||
        (r.agent_id ?? "").toLowerCase().includes(q) ||
        r.cli.toLowerCase().includes(q) ||
        r.wsName.toLowerCase().includes(q)
      );
    });
  }, [cliSessions, projFilter, orgFilter, allowedWs, q]);

  const filteredArchivedChat = useMemo(() => {
    return archivedChatSessions.filter((t) => {
      if (!matches(t.workspaceId)) return false;
      if (!q) return true;
      return (
        chatTitle(t).toLowerCase().includes(q) ||
        (t.agent_id ?? "").toLowerCase().includes(q) ||
        t.wsName.toLowerCase().includes(q) ||
        (t.preview ?? "").toLowerCase().includes(q) ||
        (t.provider ?? "").toLowerCase().includes(q) ||
        (t.model ?? "").toLowerCase().includes(q)
      );
    });
  }, [archivedChatSessions, projFilter, orgFilter, allowedWs, q]);

  const filteredArchivedCli = useMemo(() => {
    return archivedCliSessions.filter((r) => {
      if (!matches(r.workspace_id)) return false;
      if (!q) return true;
      return (
        (r.label ?? "").toLowerCase().includes(q) ||
        (r.agent_id ?? "").toLowerCase().includes(q) ||
        r.cli.toLowerCase().includes(q) ||
        r.wsName.toLowerCase().includes(q)
      );
    });
  }, [archivedCliSessions, projFilter, orgFilter, allowedWs, q]);

  const visibleChat = useMemo(() => filteredChat.slice(0, chatLimit), [filteredChat, chatLimit]);
  const visibleCli = useMemo(() => filteredCli.slice(0, cliLimit), [filteredCli, cliLimit]);

  const handleToggleStar = async (t: ChatRow) => {
    try {
      await api.starChatSession(t.id, !t.is_star);
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleArchiveChat = async (id: string) => {
    try {
      await api.archiveChatSession(id);
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeletePermanentlyChat = async (id: string) => {
    if (!window.confirm("Permanently delete this session and its messages? Usage and cost records will be preserved.")) return;
    try {
      await api.deleteChatSessionPermanently(id);
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleRestore = async (id: string) => {
    try {
      await api.restoreChatSession(id);
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const submitRenameChat = async () => {
    if (!renameTarget) return;
    try {
      await api.renameChatSession(renameTarget.id, renameValue.trim());
      setRenameTarget(null);
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleArchiveCli = async (s: CliRow) => {
    try {
      const id = s.session_id || String(s.id);
      await api.archiveChatSession(id);
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeletePermanentlyCli = async (s: CliRow) => {
    if (!window.confirm("Permanently delete this session and its messages? Usage and cost records will be preserved.")) return;
    try {
      const id = s.session_id || String(s.id);
      await api.deleteChatSessionPermanently(id);
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const submitRenameCli = async () => {
    if (!cliRenameTarget) return;
    try {
      await api.renameCliSession(cliRenameTarget.id, cliRenameValue.trim() || null);
      setCliRenameTarget(null);
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const archivedCount = filteredArchivedChat.length + filteredArchivedCli.length;

  return (
    <div className="flex h-full flex-col bg-background">
      {/* ── Top Bar: Search + Tab Switcher (Chat | CLI | Archived) + Refresh ── */}
      <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-border/60 bg-card/30">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              tab === "chat"
                ? "Search bot chat sessions..."
                : tab === "cli"
                ? "Search bot CLI sessions..."
                : "Search archived bot sessions..."
            }
            className="h-8 w-full pl-8 text-xs bg-background/80"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Sub-tabs: Chat vs CLI vs Archived */}
          <div className="flex h-[28px] items-center gap-0.5 rounded-md border border-border/80 bg-background/80 p-[1px]">
            <button
              type="button"
              onClick={() => setTab("chat")}
              className={cn(
                "flex h-[24px] items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors leading-none",
                tab === "chat"
                  ? "bg-accent text-accent-foreground font-semibold shadow-2xs"
                  : "text-muted-foreground hover:bg-hover hover:text-foreground",
              )}
            >
              <MessageSquare className="h-3 w-3" />
              <span>Chat</span>
              <span className="ml-0.5 rounded-full px-1.5 py-0.2 text-[10px] bg-muted text-muted-foreground font-mono">
                {filteredChat.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab("cli")}
              className={cn(
                "flex h-[24px] items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors leading-none",
                tab === "cli"
                  ? "bg-accent text-accent-foreground font-semibold shadow-2xs"
                  : "text-muted-foreground hover:bg-hover hover:text-foreground",
              )}
            >
              <Terminal className="h-3 w-3" />
              <span>CLI</span>
              <span className="ml-0.5 rounded-full px-1.5 py-0.2 text-[10px] bg-muted text-muted-foreground font-mono">
                {filteredCli.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab("archived")}
              className={cn(
                "flex h-[24px] items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors leading-none",
                tab === "archived"
                  ? "bg-accent text-accent-foreground font-semibold shadow-2xs"
                  : "text-muted-foreground hover:bg-hover hover:text-foreground",
              )}
            >
              <Archive className="h-3 w-3" />
              <span>Archived</span>
              <span className="ml-0.5 rounded-full px-1.5 py-0.2 text-[10px] bg-muted text-muted-foreground font-mono">
                {archivedCount}
              </span>
            </button>
          </div>

          {/* Refresh Button */}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            onClick={loadData}
            title="Refresh bot sessions"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* ── Sessions List ScrollArea ── */}
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col px-5 py-3">
          {tab === "chat" ? (
            filteredChat.length === 0 ? (
              <EmptyState
                icon={<MessageSquare className="h-6 w-6 text-muted-foreground/60" />}
                title="No bot chat sessions found"
                subtitle="Chat sessions created with SuperBots will appear here."
              />
            ) : (
              <>
                <div className="divide-y divide-border/60">
                  {visibleChat.map((t) => {
                    const bot = t.agent_id ? botsMap.get(t.agent_id) ?? botsMap.get(t.agent_id.toLowerCase()) : null;
                    const botDisplayName = bot?.displayName || t.agent_id || "Bot";
                    const feed = feedMap[t.id];
                    const cost = t.cost_usd && t.cost_usd > 0 ? t.cost_usd : feed?.cost_usd ?? 0;
                    const tokens = feed && feed.tokens_total > 0
                      ? feed.tokens_total
                      : (t.tokens_prompt ?? 0) + (t.tokens_completion ?? 0) + (t.tokens_reasoning ?? 0);

                    return (
                      <div
                        key={t.id}
                        className="group flex items-center gap-1 rounded-md pr-1 transition-colors hover:bg-accent/40"
                      >
                        <div
                          className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-2.5 text-left cursor-pointer"
                          onClick={() => onOpenBotChat(t.agent_id || "bot", t.id, "chat")}
                        >
                          {/* Bot Avatar */}
                          <div className="shrink-0">
                            <BotAvatar
                              slug={bot?.name ?? t.agent_id}
                              displayName={botDisplayName}
                              avatarColor={bot?.avatarColor}
                              size="sm"
                            />
                          </div>

                          {t.is_star && (
                            <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
                          )}

                          {/* Chat Title / Preview */}
                          <div className="flex flex-col min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-medium text-foreground">
                                {chatTitle(t)}
                              </span>
                              {t.agent_id && (
                                <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-medium bg-primary/10 text-primary shrink-0">
                                  @{botDisplayName}
                                </span>
                              )}
                            </div>
                            {t.preview && t.preview !== chatTitle(t) && (
                              <span className="truncate text-xs text-muted-foreground mt-0.5 max-w-lg">
                                {t.preview}
                              </span>
                            )}
                          </div>

                          {/* Worktree tag */}
                          {t.worktree_id && (
                            <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted/80 text-foreground/80 font-mono text-[10px] border border-border/50 shrink-0">
                              <GitPullRequest className="h-2.5 w-2.5 text-primary shrink-0" />
                              <span className="truncate max-w-[120px]">
                                {t.worktree_id.includes("/") ? t.worktree_id.split("/").pop() : t.worktree_id}
                              </span>
                            </span>
                          )}

                          {/* Resume Button */}
                          <button
                            type="button"
                            className="shrink-0 rounded px-2.5 py-1 text-xs font-medium bg-primary/10 text-primary opacity-0 transition-opacity hover:bg-primary hover:text-primary-foreground group-hover:opacity-100"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenBotChat(t.agent_id || "bot", t.id, "chat");
                            }}
                            title="Open this bot session in SuperBots"
                          >
                            Resume →
                          </button>

                          {/* Tokens & Cost */}
                          {(cost > 0 || tokens > 0) && (
                            <span className="hidden shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground md:inline-flex">
                              {fmtUsd(cost)} · {fmtTokens(tokens)} tok
                            </span>
                          )}

                          {/* Model Pill */}
                          {t.model && (
                            <span className="hidden max-w-[20%] shrink-0 items-center gap-1 truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground lg:inline-flex">
                              <ProviderIcon model={t.model} className="h-3 w-3 shrink-0 opacity-50" />
                              <span className="truncate">{modelDisplayName(t.model, t.provider)}</span>
                            </span>
                          )}

                          {/* Workspace Name */}
                          <span className="hidden max-w-[18%] shrink-0 truncate text-xs text-muted-foreground sm:inline">
                            {t.wsName}
                          </span>

                          {/* Time */}
                          <span className="shrink-0 text-right font-mono text-[11px] text-muted-foreground">
                            {fmtRelative(t.last_at ?? t.updated_at)}
                          </span>
                        </div>

                        {/* 3-dots Context Menu */}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground opacity-0 hover:text-foreground group-hover:opacity-100"
                            >
                              <MoreHorizontal className="h-3.5 w-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44 text-xs">
                            <DropdownMenuItem onClick={() => handleToggleStar(t)}>
                              <Star className="mr-2 h-3.5 w-3.5" />
                              {t.is_star ? "Unstar" : "Star"}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setUsageSession({
                                  id: t.id,
                                  session_id: t.id,
                                  session_type: "chat",
                                  workspace_id: t.workspaceId,
                                  workspace_name: t.wsName,
                                  wsName: t.wsName,
                                  provider: t.provider ?? undefined,
                                  model: t.model ?? undefined,
                                  label: chatTitle(t),
                                  started_at: t.created_at,
                                  ended_at: t.updated_at,
                                  tokens_prompt: t.tokens_prompt,
                                  tokens_completion: t.tokens_completion,
                                  tokens_reasoning: t.tokens_reasoning,
                                  tokens_total: tokens,
                                  cost_usd: cost,
                                  rate_prompt_per_1m: t.rate_prompt_per_1m ?? feed?.rate_prompt_per_1m,
                                  rate_cached_per_1m: t.rate_cached_per_1m ?? feed?.rate_cached_per_1m,
                                  rate_completion_per_1m: t.rate_completion_per_1m ?? feed?.rate_completion_per_1m,
                                  rate_reasoning_per_1m: t.rate_reasoning_per_1m ?? feed?.rate_reasoning_per_1m,
                                });
                              }}
                            >
                              <BarChart3 className="mr-2 h-3.5 w-3.5" /> Usage & Cost
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setRenameTarget(t);
                                setRenameValue(t.name ?? "");
                              }}
                            >
                              <Pencil className="mr-2 h-3.5 w-3.5" /> Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleArchiveChat(t.id)}>
                              <Archive className="mr-2 h-3.5 w-3.5" /> Archive
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => handleDeletePermanentlyChat(t.id)}
                            >
                              <Trash2 className="mr-2 h-3.5 w-3.5" /> Delete permanently
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    );
                  })}
                </div>

                {filteredChat.length > visibleChat.length && (
                  <div className="flex justify-center pt-3 pb-3">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs font-medium text-muted-foreground hover:text-foreground"
                      onClick={() => setChatLimit((prev) => prev + 30)}
                    >
                      Show more ({filteredChat.length - visibleChat.length} remaining)
                    </Button>
                  </div>
                )}
              </>
            )
          ) : tab === "cli" ? (
            filteredCli.length === 0 ? (
            <EmptyState
              icon={<Terminal className="h-6 w-6 text-muted-foreground/60" />}
              title="No bot CLI sessions recorded yet"
              subtitle="CLI runs executed by bots will appear here."
            />
          ) : (
            <>
              <div className="divide-y divide-border/60">
                {visibleCli.map((s) => {
                  const botSlug = s.agent_id || s.cli;
                  const bot = botsMap.get(botSlug) ?? botsMap.get(botSlug.toLowerCase());
                  const botDisplayName = bot?.displayName || botSlug;
                  const feed = feedMap[s.session_id ?? ""];
                  const cost = feed && feed.cost_usd > 0 ? feed.cost_usd : s.cost_usd ?? 0;
                  const tokens = feed && feed.tokens_total > 0
                    ? feed.tokens_total
                    : (s.tokens_prompt ?? 0) + (s.tokens_completion ?? 0) + (s.tokens_reasoning ?? 0);
                  const candidateResumeId = extractCleanResumeId(feed?.resume_id || s.session_id) || s.session_id;

                  return (
                    <div
                      key={s.id}
                      className="group flex items-center gap-1 rounded-md pr-1 transition-colors hover:bg-accent/40"
                    >
                      <div
                        className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-2.5 text-left cursor-pointer"
                        onClick={() => onOpenBotChat(botSlug, candidateResumeId, "cli", s.cli)}
                      >
                        {bot ? (
                          <BotAvatar
                            slug={bot.name}
                            displayName={botDisplayName}
                            avatarColor={bot.avatarColor}
                            size="sm"
                          />
                        ) : (
                          <PresetIcon preset={s.cli} className="h-4 w-4 shrink-0" />
                        )}

                        <div className="flex flex-col min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-foreground">
                              {s.label?.trim() || `${botDisplayName} CLI run`}
                            </span>
                            <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-medium bg-primary/10 text-primary shrink-0">
                              @{botDisplayName}
                            </span>
                          </div>
                        </div>

                        {s.worktree_id && (
                          <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted/80 text-foreground/80 font-mono text-[10px] border border-border/50 shrink-0">
                            <GitPullRequest className="h-2.5 w-2.5 text-primary shrink-0" />
                            <span className="truncate max-w-[120px]">
                              {s.worktree_id.includes("/") ? s.worktree_id.split("/").pop() : s.worktree_id}
                            </span>
                          </span>
                        )}

                        {!s.ended_at && (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500 animate-pulse" title="Active session" />
                        )}

                        <button
                          type="button"
                          className="shrink-0 rounded px-2.5 py-1 text-xs font-medium bg-primary/10 text-primary opacity-0 transition-opacity hover:bg-primary hover:text-primary-foreground group-hover:opacity-100"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenBotChat(botSlug, candidateResumeId, "cli", s.cli);
                          }}
                          title="Open this bot session in SuperBots"
                        >
                          {!s.ended_at ? "Continue →" : "Resume →"}
                        </button>

                        {(cost > 0 || tokens > 0) && (
                          <span className="hidden shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground md:inline-flex">
                            {fmtUsd(cost)} · {fmtTokens(tokens)} tok
                          </span>
                        )}

                        {s.model && (
                          <span className="hidden max-w-[20%] shrink-0 items-center gap-1 truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground lg:inline-flex">
                            <ProviderIcon model={s.model} className="h-3 w-3 shrink-0 opacity-50" />
                            <span className="truncate">{s.model}</span>
                          </span>
                        )}

                        <span className="hidden max-w-[18%] shrink-0 truncate text-xs text-muted-foreground sm:inline">
                          {s.wsName}
                        </span>

                        <span className="shrink-0 text-right font-mono text-[11px] text-muted-foreground">
                          {fmtRelative(s.started_at)}
                        </span>
                      </div>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground opacity-0 hover:text-foreground group-hover:opacity-100"
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44 text-xs">
                          <DropdownMenuItem
                            onClick={() => {
                              setUsageSession({
                                id: s.id,
                                session_id: s.session_id,
                                resume_id: candidateResumeId,
                                session_type: "cli",
                                workspace_id: s.workspace_id,
                                workspace_name: s.wsName,
                                wsName: s.wsName,
                                cli: s.cli,
                                model: s.model,
                                label: s.label ?? `${s.cli} session`,
                                started_at: s.started_at,
                                ended_at: s.ended_at,
                                tokens_prompt: s.tokens_prompt,
                                tokens_completion: s.tokens_completion,
                                tokens_reasoning: s.tokens_reasoning,
                                tokens_total: tokens,
                                cost_usd: cost,
                                rate_prompt_per_1m: s.rate_prompt_per_1m ?? feed?.rate_prompt_per_1m,
                                rate_cached_per_1m: s.rate_cached_per_1m ?? feed?.rate_cached_per_1m,
                                rate_completion_per_1m: s.rate_completion_per_1m ?? feed?.rate_completion_per_1m,
                                rate_reasoning_per_1m: s.rate_reasoning_per_1m ?? feed?.rate_reasoning_per_1m,
                              });
                            }}
                          >
                            <BarChart3 className="mr-2 h-3.5 w-3.5" /> Usage & Cost
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => {
                              setCliRenameTarget(s);
                              setCliRenameValue(s.label ?? "");
                            }}
                          >
                            <Pencil className="mr-2 h-3.5 w-3.5" /> Rename
                          </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleArchiveCli(s)}>
                              <Archive className="mr-2 h-3.5 w-3.5" /> Archive
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => handleDeletePermanentlyCli(s)}
                            >
                              <Trash2 className="mr-2 h-3.5 w-3.5" /> Delete permanently
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    );
                  })}
                </div>

                {filteredCli.length > visibleCli.length && (
                  <div className="flex justify-center pt-3 pb-3">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs font-medium text-muted-foreground hover:text-foreground"
                      onClick={() => setCliLimit((prev) => prev + 30)}
                    >
                      Show more ({filteredCli.length - visibleCli.length} remaining)
                    </Button>
                  </div>
                )}
              </>
            )
          ) : (
            filteredArchivedChat.length === 0 && filteredArchivedCli.length === 0 ? (
              <EmptyState
                icon={<Archive className="h-6 w-6 text-muted-foreground/60" />}
                title="No archived bot sessions"
                subtitle="Archived chat and CLI sessions will appear here with a restore option."
              />
            ) : (
              <div className="divide-y divide-border/60">
                {filteredArchivedChat.map((t) => {
                  const bot = t.agent_id ? botsMap.get(t.agent_id) ?? botsMap.get(t.agent_id.toLowerCase()) : null;
                  const botDisplayName = bot?.displayName || t.agent_id || "Bot";
                  const feed = feedMap[t.id];
                  const cost = t.cost_usd && t.cost_usd > 0 ? t.cost_usd : feed?.cost_usd ?? 0;
                  const tokens = feed && feed.tokens_total > 0
                    ? feed.tokens_total
                    : (t.tokens_prompt ?? 0) + (t.tokens_completion ?? 0) + (t.tokens_reasoning ?? 0);

                  return (
                    <div
                      key={"archived-chat-" + t.id}
                      className="group flex items-center gap-1 rounded-md pr-1 transition-colors hover:bg-accent/40"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-2.5 text-left">
                        {bot ? (
                          <BotAvatar
                            slug={bot.name}
                            displayName={botDisplayName}
                            avatarColor={bot.avatarColor}
                            size="sm"
                          />
                        ) : (
                          <MessageSquare className="h-4 w-4 text-muted-foreground" />
                        )}

                        <div className="flex flex-col min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-foreground">
                              {chatTitle(t)}
                            </span>
                            <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-medium bg-muted text-muted-foreground shrink-0 uppercase tracking-wide">
                              chat
                            </span>
                            <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-medium bg-primary/10 text-primary shrink-0">
                              @{botDisplayName}
                            </span>
                          </div>
                          {t.preview && (
                            <span className="truncate text-xs text-muted-foreground/80 mt-0.5">
                              {snippet(t.preview)}
                            </span>
                          )}
                        </div>

                        {(cost > 0 || tokens > 0) && (
                          <span className="hidden shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground md:inline-flex">
                            {fmtUsd(cost)} · {fmtTokens(tokens)} tok
                          </span>
                        )}

                        <span className="hidden max-w-[18%] shrink-0 truncate text-xs text-muted-foreground sm:inline">
                          {t.wsName}
                        </span>

                        <span className="shrink-0 text-right font-mono text-[11px] text-muted-foreground" title={t.archived_at ? `Archived at ${t.archived_at}` : undefined}>
                          Archived {fmtRelative(t.archived_at ?? t.updated_at)}
                        </span>

                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs font-medium gap-1 text-primary border-primary/30 hover:bg-primary/10 hover:text-primary ml-2 shrink-0"
                          onClick={() => handleRestore(t.id)}
                          title="Restore this session to active"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restore
                        </Button>
                      </div>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground opacity-0 hover:text-foreground group-hover:opacity-100"
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44 text-xs">
                          <DropdownMenuItem
                            onClick={() => {
                              setUsageSession({
                                id: t.id,
                                session_id: t.id,
                                session_type: "chat",
                                workspace_id: t.workspaceId,
                                workspace_name: t.wsName,
                                wsName: t.wsName,
                                provider: t.provider ?? undefined,
                                model: t.model ?? undefined,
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
                          >
                            <BarChart3 className="mr-2 h-3.5 w-3.5" /> Usage & Cost
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => handleDeletePermanentlyChat(t.id)}
                          >
                            <Trash2 className="mr-2 h-3.5 w-3.5" /> Delete permanently
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  );
                })}

                {filteredArchivedCli.map((s) => {
                  const botSlug = s.agent_id || s.cli;
                  const bot = botsMap.get(botSlug) ?? botsMap.get(botSlug.toLowerCase());
                  const botDisplayName = bot?.displayName || botSlug;
                  const feed = feedMap[s.session_id ?? ""];
                  const cost = feed && feed.cost_usd > 0 ? feed.cost_usd : s.cost_usd ?? 0;
                  const tokens = feed && feed.tokens_total > 0
                    ? feed.tokens_total
                    : (s.tokens_prompt ?? 0) + (s.tokens_completion ?? 0) + (s.tokens_reasoning ?? 0);
                  const sid = s.session_id || String(s.id);

                  return (
                    <div
                      key={"archived-cli-" + s.id}
                      className="group flex items-center gap-1 rounded-md pr-1 transition-colors hover:bg-accent/40"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-2.5 text-left">
                        {bot ? (
                          <BotAvatar
                            slug={bot.name}
                            displayName={botDisplayName}
                            avatarColor={bot.avatarColor}
                            size="sm"
                          />
                        ) : (
                          <Terminal className="h-4 w-4 text-muted-foreground" />
                        )}

                        <div className="flex flex-col min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-foreground">
                              {s.label?.trim() || `${botDisplayName} CLI run`}
                            </span>
                            <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-medium bg-muted text-muted-foreground shrink-0 uppercase tracking-wide">
                              cli
                            </span>
                            <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-medium bg-primary/10 text-primary shrink-0">
                              @{botDisplayName}
                            </span>
                          </div>
                        </div>

                        {(cost > 0 || tokens > 0) && (
                          <span className="hidden shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground md:inline-flex">
                            {fmtUsd(cost)} · {fmtTokens(tokens)} tok
                          </span>
                        )}

                        <span className="hidden max-w-[18%] shrink-0 truncate text-xs text-muted-foreground sm:inline">
                          {s.wsName}
                        </span>

                        <span className="shrink-0 text-right font-mono text-[11px] text-muted-foreground" title={s.archived_at ? `Archived at ${s.archived_at}` : undefined}>
                          Archived {fmtRelative(s.archived_at ?? s.started_at)}
                        </span>

                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs font-medium gap-1 text-primary border-primary/30 hover:bg-primary/10 hover:text-primary ml-2 shrink-0"
                          onClick={() => handleRestore(sid)}
                          title="Restore this session to active"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restore
                        </Button>
                      </div>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground opacity-0 hover:text-foreground group-hover:opacity-100"
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44 text-xs">
                          <DropdownMenuItem
                            onClick={() => {
                              setUsageSession({
                                id: s.id,
                                session_id: s.session_id,
                                session_type: "cli",
                                workspace_id: s.workspace_id,
                                workspace_name: s.wsName,
                                wsName: s.wsName,
                                cli: s.cli,
                                model: s.model,
                                label: s.label ?? `${s.cli} session`,
                                started_at: s.started_at,
                                ended_at: s.ended_at,
                                tokens_prompt: s.tokens_prompt,
                                tokens_completion: s.tokens_completion,
                                tokens_reasoning: s.tokens_reasoning,
                                tokens_total: tokens,
                                cost_usd: cost,
                              });
                            }}
                          >
                            <BarChart3 className="mr-2 h-3.5 w-3.5" /> Usage & Cost
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => handleDeletePermanentlyCli(s)}
                          >
                            <Trash2 className="mr-2 h-3.5 w-3.5" /> Delete permanently
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  );
                })}
              </div>
            )
          )}
        </div>
      </ScrollArea>

      {/* ── Dialogs: Rename Chat ── */}
      <Dialog open={!!renameTarget} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Rename Chat Session</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <Input
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              placeholder="Session name..."
              className="text-sm"
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && submitRenameChat()}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button size="sm" onClick={submitRenameChat}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Dialogs: Rename CLI ── */}
      <Dialog open={!!cliRenameTarget} onOpenChange={(open) => !open && setCliRenameTarget(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Rename CLI Session</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <Input
              value={cliRenameValue}
              onChange={(e) => setCliRenameValue(e.target.value)}
              placeholder="Session label..."
              className="text-sm"
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && submitRenameCli()}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setCliRenameTarget(null)}>
              Cancel
            </Button>
            <Button size="sm" onClick={submitRenameCli}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Dialog: Usage & Cost Breakdown ── */}
      <SessionUsageCost
        open={!!usageSession}
        onOpenChange={(open) => !open && setUsageSession(null)}
        session={usageSession}
      />
    </div>
  );
}

function EmptyState({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center gap-2">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted/60 mb-1">
        {icon}
      </div>
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="text-xs text-muted-foreground max-w-sm">{subtitle}</p>
    </div>
  );
}
