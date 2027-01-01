/**
 * SessionsView Component — Cross-workspace & per-project chat session explorer
 * Supports filtering by workspace/search query, session resumption, renaming, and usage stats.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  BarChart3,
  FolderInput,
  GitPullRequest,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Search,
  Star,
  Terminal,
  Trash2,
} from "lucide-react";
import {
  api,
  CLI_PRESETS,
  modelDisplayName,
  type ChatSession,
  type Organization,
  type SessionFeedItem,
  type SessionLog,
  type SessionLogFile,
  type Workspace,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { SessionUsageCost, type SessionUsageData } from "@/components/SessionUsageCost";

import { parseUtcDate, extractCleanResumeId, getActiveWorkspaceFilter, setActiveWorkspaceFilter } from "@/lib/utils";

function fmtWhen(s: string | null): string {
  const d = parseUtcDate(s);
  if (!d) return "";
  return d.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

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

function duration(start: string, end: string | null): string {
  const a = parseUtcDate(start);
  const b = parseUtcDate(end);
  if (!a || !b) return "";
  const secs = Math.max(0, Math.round((b.getTime() - a.getTime()) / 1000));
  if (secs < 60) return `${secs}s`;
  if (secs < 3600) return `${Math.round(secs / 60)}m`;
  return `${Math.floor(secs / 3600)}h ${Math.round((secs % 3600) / 60)}m`;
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

interface CliRow extends SessionLog {
  wsName: string;
}

interface ChatRow extends ChatSession {
  workspaceId: number;
  wsName: string;
}

function snippet(s: string): string {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > 64 ? one.slice(0, 64) + "..." : one || "Untitled chat";
}

// Display name for a chat session: custom name, else first user message.
function chatTitle(s: ChatSession): string {
  return s.name?.trim() || snippet(s.first_user ?? s.preview ?? "");
}

const cliLabel = (id: string) => CLI_PRESETS.find((p) => p.id === id)?.label ?? id;

// Default display name for a CLI session when the user hasn't renamed it.
function cliName(s: SessionLog): string {
  return s.label?.trim() || `${cliLabel(s.cli)} session`;
}

export function SessionsView({
  initialWorkspaceId,
  workspaces,
  organizations: _organizations,
  activeOrgId,
  lastProjectId,
  onOpenChat,
  onResume,
}: {
  initialWorkspaceId?: number;
  workspaces: Workspace[];
  organizations: Organization[];
  activeOrgId: number;
  lastProjectId: number | null;
  onOpenChat: (workspaceId: number, sessionId?: string) => void;
  onResume: (workspaceId: number, cli: string, sessionId: string, worktreePath?: string) => void;
}) {
  const activeWsId = getActiveWorkspaceFilter(initialWorkspaceId) ?? lastProjectId;
  const targetWs = activeWsId ? workspaces.find((w) => w.id === activeWsId) : null;
  const [tab, setTab] = useState<"cli" | "chat">("cli");
  const [loaded, setLoaded] = useState(false);
  const userPickedTabRef = useRef(false);
  const [query, setQuery] = useState("");
  const [orgFilter, setOrgFilter] = useState<number | "all">(targetWs?.organization_id ?? activeOrgId);
  const [projFilter, setProjFilter] = useState<number | "all">(targetWs?.id ?? "all");
  const [cli, setCli] = useState<CliRow[]>([]);
  const [threads, setThreads] = useState<ChatRow[]>([]);
  const [feedMap, setFeedMap] = useState<Record<string, SessionFeedItem>>({});
  const [usageSession, setUsageSession] = useState<SessionUsageData | null>(null);

  useEffect(() => {
    if (projFilter !== "all" && typeof projFilter === "number") {
      setActiveWorkspaceFilter(projFilter);
    } else if (projFilter === "all") {
      setActiveWorkspaceFilter(null);
    }
  }, [projFilter]);

  // Workspaces under the current org filter drive the project list.
  const orgWorkspaces = useMemo(
    () =>
      orgFilter === "all"
        ? workspaces
        : workspaces.filter((w) => w.organization_id === orgFilter),
    [workspaces, orgFilter],
  );

  const load = useCallback(() => {
    const cliPromise = Promise.all(
      workspaces.map(async (w) => {
        const [history, logFiles] = await Promise.all([
          api.listSessionHistory(w.id).catch(() => [] as SessionLog[]),
          api.listSessionLogFiles(w.id).catch(() => [] as SessionLogFile[]),
        ]);
        const historyRows: CliRow[] = [];
        for (const r of history || []) {
          if (!r.cli || r.cli === "shell" || (r.agent_id && r.agent_id.trim() !== "")) continue;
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
          historyRows.push({ ...r, wsName: w.name });
        }

        const seenSessionIds = new Set(historyRows.map((x) => x.session_id));
        for (const file of logFiles || []) {
          const sessId = file.sessionId || file.id;
          if (!seenSessionIds.has(sessId) && file.agentName && file.agentName !== "shell") {
            seenSessionIds.add(sessId);
            historyRows.push({
              id: Number(file.id.replace(/\D/g, "")) || Date.now(),
              workspace_id: w.id,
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
              wsName: w.name,
            });
          }
        }
        return historyRows;
      }),
    );

    const chatPromise = Promise.all(
      workspaces.map(async (w): Promise<ChatRow[]> => {
        const projId = (w.project_id || w.name || `proj-${w.id}`) as string;
        try {
          const list = await api.listChatSessions(projId);
          return list
            .filter((s) => !s.agent_id || s.agent_id.trim() === "")
            .map((s) => ({ ...s, workspaceId: w.id, wsName: w.name }));
        } catch {
          return [];
        }
      }),
    );

    Promise.all([cliPromise, chatPromise])
      .then(([cliLists, chatLists]) => {
        const flatCli = cliLists.flat();
        flatCli.sort((a, b) => b.started_at.localeCompare(a.started_at));
        setCli(flatCli);

        const flatChat = chatLists.flat();
        flatChat.sort(
          (a, b) =>
            Number(b.is_star) - Number(a.is_star) ||
            (b.last_at ?? b.updated_at).localeCompare(a.last_at ?? a.updated_at),
        );
        setThreads(flatChat);
        setLoaded(true);
      })
      .catch(() => {
        setLoaded(true);
      });

    // Load feed items for cost/token metadata
    api
      .listUserSessions()
      .then((items) => {
        const map: Record<string, SessionFeedItem> = {};
        for (const item of items) map[item.resume_id] = item;
        setFeedMap(map);
      })
      .catch(() => {});
  }, [workspaces]);

  useEffect(() => {
    load();
  }, [load]);

  // Dynamic tab switcher: CLI is default, but if CLI is empty and chat sessions exist, dynamically open Chat tab
  useEffect(() => {
    if (!loaded) return;
    if (userPickedTabRef.current) return;

    const allowedSet = new Set(orgWorkspaces.map((w) => w.id));
    const currentCliCount = cli.filter(
      (r) => allowedSet.has(r.workspace_id) && (projFilter === "all" || r.workspace_id === projFilter),
    ).length;

    const currentChatCount = threads.filter(
      (t) => allowedSet.has(t.workspaceId) && (projFilter === "all" || t.workspaceId === projFilter),
    ).length;

    if (currentCliCount === 0 && currentChatCount > 0) {
      setTab("chat");
    } else if (currentCliCount > 0) {
      setTab("cli");
    }
  }, [loaded, cli, threads, projFilter, orgWorkspaces]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("sessions-tab-sync", { detail: tab }));
  }, [tab]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("sessions-org-sync", { detail: orgFilter }));
  }, [orgFilter]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("sessions-proj-sync", { detail: projFilter }));
  }, [projFilter]);

  useEffect(() => {
    const onTab = (e: any) => {
      userPickedTabRef.current = true;
      setTab(e.detail);
    };
    const onOrg = (e: any) => {
      userPickedTabRef.current = false;
      setOrgFilter(e.detail);
      setProjFilter("all");
    };
    const onProj = (e: any) => {
      userPickedTabRef.current = false;
      setProjFilter(e.detail);
    };
    const onNavMounted = () => {
      window.dispatchEvent(new CustomEvent("sessions-tab-sync", { detail: tab }));
      window.dispatchEvent(new CustomEvent("sessions-org-sync", { detail: orgFilter }));
      window.dispatchEvent(new CustomEvent("sessions-proj-sync", { detail: projFilter }));
    };

    window.addEventListener("sessions-tab-change", onTab);
    window.addEventListener("sessions-org-change", onOrg);
    window.addEventListener("sessions-proj-change", onProj);
    window.addEventListener("sessions-nav-mounted", onNavMounted);
    window.addEventListener("sessions-refresh", load);

    return () => {
      window.removeEventListener("sessions-tab-change", onTab);
      window.removeEventListener("sessions-org-change", onOrg);
      window.removeEventListener("sessions-proj-change", onProj);
      window.removeEventListener("sessions-nav-mounted", onNavMounted);
      window.removeEventListener("sessions-refresh", load);
    };
  }, [tab, orgFilter, projFilter, load]);

  const [renameTarget, setRenameTarget] = useState<ChatRow | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [moveTarget, setMoveTarget] = useState<ChatRow | null>(null);
  const [cliRenameTarget, setCliRenameTarget] = useState<CliRow | null>(null);
  const [cliRenameValue, setCliRenameValue] = useState("");

  const deleteCli = (id: number) => {
    api.deleteCliSession(id).then(load).catch(console.error);
  };
  const submitCliRename = () => {
    if (!cliRenameTarget) return;
    api
      .renameCliSession(cliRenameTarget.id, cliRenameValue.trim() || null)
      .then(() => {
        setCliRenameTarget(null);
        load();
      })
      .catch(console.error);
  };
  const toggleStar = (t: ChatRow) => {
    api.starChatSession(t.id, !t.is_star).then(load).catch(console.error);
  };
  const deleteChat = (t: ChatRow) => {
    api.deleteChatSession(t.id).then(load).catch(console.error);
  };
  const submitRename = () => {
    if (!renameTarget) return;
    api
      .renameChatSession(renameTarget.id, renameValue.trim())
      .then(() => {
        setRenameTarget(null);
        load();
      })
      .catch(console.error);
  };
  const submitMove = (toWorkspaceId: number) => {
    const dest = workspaces.find((w) => w.id === toWorkspaceId);
    if (!moveTarget || !dest?.project_id) return;
    api
      .moveChatSession(moveTarget.id, dest.project_id)
      .then(() => {
        setMoveTarget(null);
        load();
      })
      .catch(console.error);
  };

  const allowedWs = useMemo(() => new Set(orgWorkspaces.map((w) => w.id)), [orgWorkspaces]);
  const matches = (wsId: number) => {
    if (projFilter !== "all") {
      return wsId === projFilter;
    }
    if (orgFilter !== "all") {
      return allowedWs.has(wsId);
    }
    return true;
  };
  const q = query.trim().toLowerCase();

  const filteredCli = useMemo(
    () =>
      cli.filter(
        (r) =>
          (!r.agent_id || r.agent_id.trim() === "") &&
          matches(r.workspace_id) &&
          (!q ||
            r.wsName.toLowerCase().includes(q) ||
            r.cli.toLowerCase().includes(q) ||
            (r.label ?? "").toLowerCase().includes(q)),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cli, allowedWs, projFilter, orgFilter, q],
  );
  const filteredThreads = useMemo(
    () =>
      threads.filter(
        (t) =>
          (!t.agent_id || t.agent_id.trim() === "") &&
          matches(t.workspaceId) &&
          (!q ||
            chatTitle(t).toLowerCase().includes(q) ||
            t.wsName.toLowerCase().includes(q) ||
            (t.preview ?? "").toLowerCase().includes(q) ||
            (t.provider ?? "").toLowerCase().includes(q)),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [threads, allowedWs, projFilter, orgFilter, q],
  );

  const [cliLimit, setCliLimit] = useState(30);
  const [chatLimit, setChatLimit] = useState(30);

  useEffect(() => {
    setCliLimit(30);
    setChatLimit(30);
  }, [query, orgFilter, projFilter]);

  const visibleCli = useMemo(() => filteredCli.slice(0, cliLimit), [filteredCli, cliLimit]);
  const visibleThreads = useMemo(() => filteredThreads.slice(0, chatLimit), [filteredThreads, chatLimit]);

  return (
    <div className="flex h-full flex-col">
      <div className="w-full px-5 pt-4 flex items-center">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" strokeWidth={1} />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === "cli" ? "Search CLI sessions..." : "Search chat history..."}
            className="h-8 w-full pl-8 text-sm"
          />
        </div>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col px-5 py-3">
          {tab === "cli" ? (
            filteredCli.length === 0 ? (
              <Empty
                icon={<Terminal />}
                text="No CLI sessions recorded yet."
                action={
                  filteredThreads.length > 0 ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        userPickedTabRef.current = true;
                        setTab("chat");
                      }}
                      className="gap-1.5 text-xs"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      View {filteredThreads.length} chat {filteredThreads.length === 1 ? "session" : "sessions"} →
                    </Button>
                  ) : null
                }
              />
            ) : (
              <>
                <div className="divide-y divide-border">
                  {visibleCli.map((s) => {
                  const feed = feedMap[s.session_id ?? ""];
                  const cost = (feed && feed.cost_usd > 0) ? feed.cost_usd : (s.cost_usd ?? 0);
                  const tokens = (feed && feed.tokens_total > 0)
                    ? feed.tokens_total
                    : ((s.tokens_prompt ?? 0) + (s.tokens_completion ?? 0) + (s.tokens_reasoning ?? 0));
                  const candidateResumeId = extractCleanResumeId(feed?.resume_id || s.session_id) || s.session_id;

                  return (
                    <div
                      key={s.id}
                      className="group flex items-center gap-1 rounded-md pr-1 transition-colors hover:bg-accent/50"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-2.5 text-left">
                        <PresetIcon preset={s.cli} className="h-4 w-4 shrink-0" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {cliName(s)}
                        </span>
                        {s.worktree_id && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted/80 text-foreground/80 font-mono text-[10px] border border-border/50 shrink-0">
                            <GitPullRequest className="h-2.5 w-2.5 text-primary shrink-0" />
                            <span className="truncate max-w-[120px]">
                              {s.worktree_id.includes("/") ? s.worktree_id.split("/").pop() : s.worktree_id}
                            </span>
                          </span>
                        )}
                        {!s.ended_at && (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                        )}
                        <button
                          type="button"
                          className="shrink-0 rounded px-2 py-0.5 text-xs font-medium text-primary opacity-0 transition-opacity hover:bg-accent group-hover:opacity-100"
                          onClick={() => onResume(s.workspace_id, s.cli, candidateResumeId, s.worktree_id || undefined)}
                        >
                          {!s.ended_at ? "Continue →" : "Resume →"}
                        </button>
                        {(cost > 0 || tokens > 0) && (
                          <span className="hidden shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-flex">
                            {fmtUsd(cost)} · {fmtTokens(tokens)} tok
                          </span>
                        )}
                        {s.model && (
                          <span className="hidden max-w-[28%] shrink-0 items-center gap-1 truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground md:inline-flex">
                            <ProviderIcon model={s.model} className="h-3 w-3 shrink-0 opacity-50" />
                            {modelDisplayName(s.model, s.provider)}
                          </span>
                        )}
                        <span className="hidden max-w-[26%] shrink-0 truncate text-xs text-muted-foreground sm:inline">
                          {s.wsName}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {fmtWhen(s.started_at)}
                          {s.ended_at && ` · ${duration(s.started_at, s.ended_at)}`}
                        </span>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button className="shrink-0 rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-accent group-hover:opacity-100 data-[state=open]:opacity-100">
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => {
                              setUsageSession({
                                ...s,
                                ...(feed || {}),
                                tokens_prompt: s.tokens_prompt ?? feed?.tokens_prompt,
                                tokens_completion: s.tokens_completion ?? feed?.tokens_completion,
                                tokens_reasoning: s.tokens_reasoning ?? feed?.tokens_reasoning,
                                tokens_total: tokens,
                                cost_usd: cost,
                                rate_prompt_per_1m: s.rate_prompt_per_1m ?? feed?.rate_prompt_per_1m,
                                rate_cached_per_1m: s.rate_cached_per_1m ?? feed?.rate_cached_per_1m,
                                rate_completion_per_1m: s.rate_completion_per_1m ?? feed?.rate_completion_per_1m,
                                rate_reasoning_per_1m: s.rate_reasoning_per_1m ?? feed?.rate_reasoning_per_1m,
                                wsName: s.wsName,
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
                          <DropdownMenuSeparator />
                          {s.agent_id ? (
                            <>
                              <DropdownMenuItem
                                onClick={() => {
                                  const id = s.session_id || String(s.id);
                                  api.archiveChatSession(id).then(load).catch(console.error);
                                }}
                              >
                                <Archive className="mr-2 h-3.5 w-3.5" /> Archive
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => {
                                  if (window.confirm("Permanently delete this bot session and its messages? Usage and cost records will be preserved.")) {
                                    const id = s.session_id || String(s.id);
                                    api.deleteChatSessionPermanently(id).then(load).catch(console.error);
                                  }
                                }}
                              >
                                <Trash2 className="mr-2 h-3.5 w-3.5" /> Delete permanently
                              </DropdownMenuItem>
                            </>
                          ) : (
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => deleteCli(s.id)}
                            >
                              <Trash2 className="mr-2 h-3.5 w-3.5" /> Delete
                            </DropdownMenuItem>
                          )}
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
          ) : filteredThreads.length === 0 ? (
            <Empty
              icon={<MessageSquare />}
              text="No chat history yet."
              action={
                filteredCli.length > 0 ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      userPickedTabRef.current = true;
                      setTab("cli");
                    }}
                    className="gap-1.5 text-xs"
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    View {filteredCli.length} CLI {filteredCli.length === 1 ? "session" : "sessions"} →
                  </Button>
                ) : null
              }
            />
          ) : (
            <>
              <div className="divide-y divide-border">
                {visibleThreads.map((t) => {
                return (
                  <div
                    key={t.id}
                    className="group flex items-center gap-1 rounded-md pr-1 transition-colors hover:bg-accent/50"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-2.5 text-left">
                      <ProviderIcon
                        provider={t.provider}
                        className="h-4 w-4 shrink-0 opacity-80"
                      />
                      {t.is_star && (
                        <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
                      )}
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {chatTitle(t)}
                      </span>
                      {t.worktree_id && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted/80 text-foreground/80 font-mono text-[10px] border border-border/50 shrink-0">
                          <GitPullRequest className="h-2.5 w-2.5 text-primary shrink-0" />
                          <span className="truncate max-w-[120px]">
                            {t.worktree_id.includes("/") ? t.worktree_id.split("/").pop() : t.worktree_id}
                          </span>
                        </span>
                      )}
                      <button
                        type="button"
                        className="shrink-0 rounded px-2 py-0.5 text-xs font-medium text-primary opacity-0 transition-opacity hover:bg-accent group-hover:opacity-100"
                        onClick={() => onOpenChat(t.workspaceId, t.id)}
                      >
                        Resume →
                      </button>
                      {(() => {
                        const feed = feedMap[t.id];
                        const cost = (t.cost_usd && t.cost_usd > 0) ? t.cost_usd : (feed?.cost_usd ?? 0);
                        const tokens = (feed && feed.tokens_total > 0)
                          ? feed.tokens_total
                          : ((t.tokens_prompt ?? 0) + (t.tokens_completion ?? 0) + (t.tokens_reasoning ?? 0));
                        if (cost <= 0 && tokens <= 0) return null;
                        return (
                          <span className="hidden shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-flex">
                            {fmtUsd(cost)} · {fmtTokens(tokens)} tok
                          </span>
                        );
                      })()}
                      {t.model && (
                        <span className="hidden max-w-[28%] shrink-0 items-center gap-1 truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground md:inline-flex">
                          <ProviderIcon model={t.model} className="h-3 w-3 shrink-0 opacity-50" />
                          {modelDisplayName(t.model, t.provider)}
                        </span>
                      )}
                      <span className="hidden max-w-[26%] shrink-0 truncate text-xs text-muted-foreground sm:inline">
                        {t.wsName}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {fmtRelative(t.last_at ?? t.updated_at)}
                      </span>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="shrink-0 rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-accent group-hover:opacity-100 data-[state=open]:opacity-100">
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() => {
                            const feed = feedMap[t.id];
                            const cost = (t.cost_usd && t.cost_usd > 0) ? t.cost_usd : (feed?.cost_usd ?? 0);
                            const tokens = (feed && feed.tokens_total > 0)
                              ? feed.tokens_total
                              : ((t.tokens_prompt ?? 0) + (t.tokens_completion ?? 0) + (t.tokens_reasoning ?? 0));
                            setUsageSession({
                              ...(feed || {}),
                              id: t.id,
                              session_id: t.id,
                              session_type: "chat",
                              cli: "chat",
                              provider: t.provider || feed?.provider,
                              model: t.model || feed?.model,
                              tokens_prompt: t.tokens_prompt ?? feed?.tokens_prompt,
                              tokens_completion: t.tokens_completion ?? feed?.tokens_completion,
                              tokens_reasoning: t.tokens_reasoning ?? feed?.tokens_reasoning,
                              tokens_total: tokens,
                              cost_usd: cost,
                              rate_prompt_per_1m: (t.rate_prompt_per_1m && t.rate_prompt_per_1m > 0) ? t.rate_prompt_per_1m : feed?.rate_prompt_per_1m,
                              rate_cached_per_1m: (t.rate_cached_per_1m && t.rate_cached_per_1m > 0) ? t.rate_cached_per_1m : feed?.rate_cached_per_1m,
                              rate_completion_per_1m: (t.rate_completion_per_1m && t.rate_completion_per_1m > 0) ? t.rate_completion_per_1m : feed?.rate_completion_per_1m,
                              rate_reasoning_per_1m: (t.rate_reasoning_per_1m && t.rate_reasoning_per_1m > 0) ? t.rate_reasoning_per_1m : feed?.rate_reasoning_per_1m,
                              label: t.name || "Chat Session",
                              workspace_id: t.workspaceId,
                              wsName: t.wsName,
                            });
                          }}
                        >
                          <BarChart3 className="mr-2 h-3.5 w-3.5" /> Usage & Cost
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => toggleStar(t)}>
                          <Star className="mr-2 h-3.5 w-3.5" />
                          {t.is_star ? "Unstar" : "Star"}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => {
                            setRenameValue(t.name ?? "");
                            setRenameTarget(t);
                          }}
                        >
                          <Pencil className="mr-2 h-3.5 w-3.5" /> Rename
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setMoveTarget(t)}>
                          <FolderInput className="mr-2 h-3.5 w-3.5" /> Change project
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {t.agent_id ? (
                          <>
                            <DropdownMenuItem
                              onClick={() => {
                                api.archiveChatSession(t.id).then(load).catch(console.error);
                              }}
                            >
                              <Archive className="mr-2 h-3.5 w-3.5" /> Archive
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => {
                                if (window.confirm("Permanently delete this bot session and its messages? Usage and cost records will be preserved.")) {
                                  api.deleteChatSessionPermanently(t.id).then(load).catch(console.error);
                                }
                              }}
                            >
                              <Trash2 className="mr-2 h-3.5 w-3.5" /> Delete permanently
                            </DropdownMenuItem>
                          </>
                        ) : (
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => deleteChat(t)}
                          >
                            <Trash2 className="mr-2 h-3.5 w-3.5" /> Delete
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                );
              })}
              </div>
              {filteredThreads.length > visibleThreads.length && (
                <div className="flex justify-center pt-3 pb-3">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs font-medium text-muted-foreground hover:text-foreground"
                    onClick={() => setChatLimit((prev) => prev + 30)}
                  >
                    Show more ({filteredThreads.length - visibleThreads.length} remaining)
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </ScrollArea>

      <Dialog open={!!renameTarget} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename chat</DialogTitle>
          </DialogHeader>
          <Input
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            placeholder="Chat name"
            onKeyDown={(e) => e.key === "Enter" && submitRename()}
            autoFocus
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button onClick={submitRename} disabled={!renameValue.trim()}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!cliRenameTarget} onOpenChange={(o) => !o && setCliRenameTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename session</DialogTitle>
          </DialogHeader>
          <Input
            value={cliRenameValue}
            onChange={(e) => setCliRenameValue(e.target.value)}
            placeholder="Session name (leave blank to clear)"
            onKeyDown={(e) => e.key === "Enter" && submitCliRename()}
            autoFocus
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCliRenameTarget(null)}>
              Cancel
            </Button>
            <Button onClick={submitCliRename}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!moveTarget} onOpenChange={(o) => !o && setMoveTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Move chat to project</DialogTitle>
          </DialogHeader>
          <div className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
            {workspaces
              .filter((w) => w.project_id && w.id !== moveTarget?.workspaceId)
              .map((w) => (
                <button
                  key={w.id}
                  className="flex items-center gap-2 rounded-md px-2 py-2 text-left text-sm transition-colors hover:bg-accent"
                  onClick={() => submitMove(w.id)}
                >
                  <PresetIcon preset={w.cli} className="h-4 w-4 shrink-0" />
                  <span className="truncate">{w.name}</span>
                </button>
              ))}
          </div>
        </DialogContent>
      </Dialog>

      <SessionUsageCost
        open={!!usageSession}
        onOpenChange={(open) => !open && setUsageSession(null)}
        session={usageSession}
        onRename={() => load()}
      />
    </div>
  );
}

function Empty({
  icon,
  text,
  action,
}: {
  icon: React.ReactNode;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-16 text-center">
      <div className="mx-auto flex h-8 w-8 items-center justify-center text-muted-foreground/40 [&_svg]:h-8 [&_svg]:w-8">
        {icon}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">{text}</p>
      {action && <div className="mt-3 flex justify-center">{action}</div>}
    </div>
  );
}
