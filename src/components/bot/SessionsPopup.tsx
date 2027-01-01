/**
 * SessionsPopup & NewSessionDropdown Components
 *
 * SessionsPopup:
 * Opens a modal popup with two tabs (Chat | CLI), matching the project
 * chats list in ChatView.tsx with rich badges, cost/token stats, and quick-launch.
 *
 * NewSessionDropdown:
 * Quick-start dropdown matching TabStrip.tsx with Chat, active CLI presets,
 * Browser, and Terminal.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Globe,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  SquareTerminal,
  Terminal,
  GalleryHorizontalEnd,
  Archive,
  Trash2,
  MoreHorizontal,
  Save,
} from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import {
  api,
  CLI_PRESETS,
  modelDisplayName,
  type ChatSession,
  type SessionLog,
  type Workspace,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ProviderIcon } from "@/components/ProviderIcon";
import { PresetIcon } from "@/components/PresetIcon";
import { fmtTokens, fmtUsd } from "@/components/SessionUsageCost";
import { useAuth } from "@/lib/auth-context";
import { useWorkspaces } from "@/lib/workspace-context";
import { cn } from "@/lib/utils";

function fmtWhen(s: string | null | undefined): string {
  if (!s) return "";
  const d = new Date(s.replace(" ", "T") + (s.endsWith("Z") ? "" : "Z"));
  if (isNaN(d.getTime())) return "";
  const diff = Date.now() - d.getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function sessionTitle(s: ChatSession): string {
  const t = s.name?.trim() || s.first_user?.trim() || s.preview?.trim() || "Untitled chat";
  return t.length > 60 ? `${t.slice(0, 57)}...` : t;
}

export interface SessionsPopupProps {
  workspace?: Workspace | null;
  botName?: string | null;
  onSelectChat?: (sessionId: string) => void;
  onSelectCli?: (cli: string, sessionId: string) => void;
  onNewChat?: () => void;
  triggerClassName?: string;
}

export function SessionsPopup({
  workspace,
  botName,
  onSelectChat,
  onSelectCli,
  onNewChat,
  triggerClassName,
}: SessionsPopupProps) {
  const navigate = useNavigate();
  const { workspaces, openWorkspace, openChatSession, openTab, openResumeTab, newChatDraft } = useWorkspaces();
  const currentWs = workspace ?? workspaces[0] ?? null;

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"chat" | "cli">("chat");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [cliSessions, setCliSessions] = useState<SessionLog[]>([]);

  const loadData = useCallback(async () => {
    if (!currentWs) return;
    setLoading(true);
    try {
      const projId = (currentWs.project_id || currentWs.name || `proj-${currentWs.id}`) as string;
      const [chats, cliList] = await Promise.all([
        api.listChatSessions(projId).catch(() => [] as ChatSession[]),
        api.listSessionHistory(currentWs.id).catch(() => [] as SessionLog[]),
      ]);

      setChatSessions(Array.isArray(chats) ? chats : []);
      setCliSessions(Array.isArray(cliList) ? cliList : []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [currentWs?.id, currentWs?.project_id, currentWs?.name]);

  useEffect(() => {
    if (open) {
      loadData();
      setSearch("");
    }
  }, [open, loadData]);

  const filteredChats = useMemo(() => {
    let list = chatSessions.filter((s) => !s.is_archived);
    if (botName) {
      // Only show sessions with matching agent_id for this bot
      const bn = botName.toLowerCase();
      list = list.filter((s) => s.agent_id === botName || s.agent_id?.toLowerCase() === bn);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (s) =>
          (s.name || "").toLowerCase().includes(q) ||
          (s.first_user || "").toLowerCase().includes(q) ||
          (s.preview || "").toLowerCase().includes(q) ||
          (s.model || "").toLowerCase().includes(q)
      );
    }
    return list.slice(0, 30);
  }, [chatSessions, botName, search]);

  const filteredCli = useMemo(() => {
    let list = cliSessions.filter((c) => !c.is_archived);
    if (botName) {
      const bn = botName.toLowerCase();
      list = list.filter(
        (c) =>
          (c.agent_id && c.agent_id.toLowerCase() === bn) ||
          (c.cli && c.cli.toLowerCase() === bn) ||
          (c.session_id && c.session_id.toLowerCase().includes(`:bot:${bn}:`)),
      );
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (c) =>
          (c.cli || "").toLowerCase().includes(q) ||
          (c.label || "").toLowerCase().includes(q) ||
          (c.model || "").toLowerCase().includes(q)
      );
    }
    return list.slice(0, 30);
  }, [cliSessions, botName, search]);

  const handleArchiveChat = async (id: string) => {
    try {
      await api.archiveChatSession(id);
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const handlePermanentDeleteChat = async (id: string) => {
    if (!confirm("Permanently delete this session and its messages? This cannot be undone.")) return;
    try {
      await api.deleteChatSessionPermanently(id);
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleArchiveCli = async (sessionId: string) => {
    try {
      await api.archiveChatSession(sessionId);
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const handlePermanentDeleteCli = async (sessionId: string) => {
    if (!confirm("Permanently delete this session and its messages? This cannot be undone.")) return;
    try {
      await api.deleteChatSessionPermanently(sessionId);
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const handleSaveChatLog = async (s: ChatSession) => {
    if (!currentWs) return;
    try {
      const totalTok = (s.tokens_prompt || 0) + (s.tokens_completion || 0) + (s.tokens_reasoning || 0);
      const title = sessionTitle(s);
      const rawSlug = (s.name || s.first_user || s.agent_id || "chat")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const slug = rawSlug || "chat";
      await api.saveSessionLog(
        currentWs.id,
        s.id,
        s.agent_id || "chat",
        s.model || "",
        s.cost_usd || 0,
        totalTok,
        s.preview || title || "Chat session log",
        slug,
      );
    } catch (e) {
      console.error("Failed to save session log:", e);
    }
  };

  const handleSaveCliLog = async (c: SessionLog) => {
    if (!currentWs) return;
    try {
      const totalTok = (c.tokens_prompt || 0) + (c.tokens_completion || 0) + (c.tokens_reasoning || 0);
      const rawSlug = (c.label || c.cli || "cli")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const slug = rawSlug || "cli";
      await api.saveSessionLog(
        currentWs.id,
        c.session_id || String(c.id),
        c.agent_id || c.cli || "cli",
        c.model || "",
        c.cost_usd || 0,
        totalTok,
        c.label || "CLI session log",
        slug,
      );
    } catch (e) {
      console.error("Failed to save session log:", e);
    }
  };

  const handleChatClick = (s: ChatSession) => {
    setOpen(false);
    if (onSelectChat) {
      onSelectChat(s.id);
    } else if (currentWs) {
      openChatSession(currentWs.id, s.id, sessionTitle(s));
    }
  };

  const handleCliClick = (c: SessionLog) => {
    setOpen(false);
    if (onSelectCli) {
      onSelectCli(c.cli || "shell", c.session_id);
    } else if (currentWs) {
      openWorkspace(currentWs.id, c.cli || "shell");
      if (c.session_id) {
        openResumeTab(currentWs.id, c.cli || "shell", c.session_id);
      } else {
        openTab(currentWs.id, c.cli || "shell");
      }
      navigate({
        to: "/workspace/$workspaceId",
        params: { workspaceId: String(currentWs.id) },
        search: {},
      });
    }
  };

  const handleStartNewChat = () => {
    setOpen(false);
    if (onNewChat) {
      onNewChat();
    } else if (currentWs) {
      newChatDraft(currentWs.id);
    }
  };

  const handleStartNewCli = (cli: string = "shell") => {
    setOpen(false);
    if (onSelectCli) {
      onSelectCli(cli, "");
      return;
    }
    if (currentWs) {
      openWorkspace(currentWs.id, cli);
      openTab(currentWs.id, cli);
      navigate({
        to: "/workspace/$workspaceId",
        params: { workspaceId: String(currentWs.id) },
        search: {},
      });
    }
  };

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={cn(
              "flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-hover hover:text-foreground transition-colors cursor-pointer",
              triggerClassName
            )}
            title="Sessions (Chat | CLI)"
            aria-label="Sessions"
          >
            <GalleryHorizontalEnd className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Sessions (Chat & CLI)</TooltipContent>
      </Tooltip>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden border border-border/70 bg-card shadow-xl">
          {/* Header */}
          <DialogHeader className="p-3.5 pb-2 border-0">
            <div>
              <DialogTitle className="text-sm font-semibold flex items-center gap-2">
                <GalleryHorizontalEnd className="h-4 w-4 text-primary" strokeWidth={1.5} />
                <span>Sessions</span>
                {currentWs && (
                  <span className="text-[11px] font-normal text-muted-foreground px-2 py-0.5 rounded-full bg-muted">
                    {botName ? `${botName} · ${currentWs.name}` : currentWs.name}
                  </span>
                )}
              </DialogTitle>
            </div>

            {/* Search Filter + Chat/CLI toggle in one row without divider */}
            <div className="flex items-center gap-2 mt-2.5">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`Search ${tab === "chat" ? "chat" : "CLI"} sessions...`}
                  className="h-7 pl-8 text-xs bg-muted/40 border-0 focus-visible:ring-0 rounded-md"
                />
              </div>

              {/* Chat | CLI Toggle right next to search bar */}
              <div className="flex h-[28px] items-center gap-0.5 rounded-md bg-muted/50 p-[2px] shrink-0">
                <button
                  type="button"
                  onClick={() => setTab("chat")}
                  className={cn(
                    "flex h-[24px] items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors cursor-pointer",
                    tab === "chat"
                      ? "bg-background text-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <MessageSquare className="h-3 w-3" />
                  <span>Chat</span>
                  {filteredChats.length > 0 && (
                    <span className="text-[10px] opacity-70">({filteredChats.length})</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setTab("cli")}
                  className={cn(
                    "flex h-[24px] items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors cursor-pointer",
                    tab === "cli"
                      ? "bg-background text-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Terminal className="h-3 w-3" />
                  <span>CLI</span>
                  {filteredCli.length > 0 && (
                    <span className="text-[10px] opacity-70">({filteredCli.length})</span>
                  )}
                </button>
              </div>
            </div>
          </DialogHeader>

          {/* Body: Session list (no dividers between rows) */}
          <div className="flex max-h-[50vh] flex-col overflow-y-auto p-2 gap-0.5">
            {loading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : tab === "chat" ? (
              filteredChats.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  <p>No chat sessions found.</p>
                  <p className="mt-1 opacity-70">Start a new conversation below.</p>
                </div>
              ) : (
                filteredChats.slice(0, 30).map((s) => {
                  const totalTok = (s.tokens_prompt || 0) + (s.tokens_completion || 0) + (s.tokens_reasoning || 0);
                  const hasStats = (s.cost_usd && s.cost_usd > 0) || totalTok > 0;
                  return (
                    <div
                      key={s.id}
                      className="group flex items-center justify-between gap-1 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-accent/60 w-full"
                    >
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                        onClick={() => handleChatClick(s)}
                      >
                        <ProviderIcon provider={s.provider} className="h-4 w-4 shrink-0 opacity-80" />
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                          {sessionTitle(s)}
                        </span>
                        {s.channel && s.channel !== "app" && (
                          <span className="shrink-0 rounded bg-muted/80 text-muted-foreground px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide">
                            {s.channel}
                          </span>
                        )}
                        {hasStats && (
                          <span className="hidden sm:inline-flex opacity-0 group-hover:opacity-100 transition-opacity shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {fmtUsd(s.cost_usd ?? 0)} · {fmtTokens(totalTok)} tok
                          </span>
                        )}
                        {s.model && (
                          <span className="hidden md:inline-flex max-w-[30%] shrink-0 items-center gap-1 truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {modelDisplayName(s.model, s.provider)}
                          </span>
                        )}
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {fmtWhen(s.last_at ?? s.updated_at)}
                        </span>
                      </button>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground shrink-0"
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40 text-xs">
                          <DropdownMenuItem onClick={() => handleSaveChatLog(s)}>
                            <Save className="mr-2 h-3.5 w-3.5" />
                            <span>Save log</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleArchiveChat(s.id)}>
                            <Archive className="mr-2 h-3.5 w-3.5" />
                            <span>Archive</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => handlePermanentDeleteChat(s.id)}
                          >
                            <Trash2 className="mr-2 h-3.5 w-3.5" />
                            <span>Delete permanently</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  );
                })
              )
            ) : (
              /* CLI Tab */
              filteredCli.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  <p>No CLI sessions recorded yet.</p>
                  <p className="mt-1 opacity-70">Launch a CLI session or terminal below.</p>
                </div>
              ) : (
                filteredCli.slice(0, 30).map((c) => {
                  const totalTok = (c.tokens_prompt || 0) + (c.tokens_completion || 0) + (c.tokens_reasoning || 0);
                  const hasCost = c.cost_usd && c.cost_usd > 0;
                  const sessKey = c.session_id || String(c.id);
                  return (
                    <div
                      key={c.id || c.session_id}
                      className="group flex items-center justify-between gap-1 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-accent/60 w-full"
                    >
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                        onClick={() => handleCliClick(c)}
                      >
                        <PresetIcon preset={c.cli || "shell"} className="h-4 w-4 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="text-xs font-medium text-foreground capitalize">
                              {c.cli || "shell"}
                            </span>
                            {c.label && (
                              <span className="text-[11px] text-muted-foreground truncate opacity-80">
                                — {c.label}
                              </span>
                            )}
                          </div>
                        </div>
                        {(hasCost || totalTok > 0) && (
                          <span className="hidden sm:inline-flex opacity-0 group-hover:opacity-100 transition-opacity shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {hasCost ? fmtUsd(c.cost_usd) : ""}
                            {hasCost && totalTok > 0 ? " · " : ""}
                            {totalTok > 0 ? `${fmtTokens(totalTok)} tok` : ""}
                          </span>
                        )}
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {fmtWhen(c.started_at)}
                        </span>
                      </button>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground shrink-0"
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40 text-xs">
                          <DropdownMenuItem onClick={() => handleSaveCliLog(c)}>
                            <Save className="mr-2 h-3.5 w-3.5" />
                            <span>Save log</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleArchiveCli(sessKey)}>
                            <Archive className="mr-2 h-3.5 w-3.5" />
                            <span>Archive</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => handlePermanentDeleteCli(sessKey)}
                          >
                            <Trash2 className="mr-2 h-3.5 w-3.5" />
                            <span>Delete permanently</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  );
                })
              )
            )}
          </div>

          {/* Footer action bar (no divider) */}
          <div className="p-2.5 bg-muted/20 flex items-center justify-between gap-2">
            {tab === "chat" ? (
              <Button
                variant="secondary"
                size="sm"
                className="w-full justify-center text-xs h-7 gap-1.5 font-medium"
                onClick={handleStartNewChat}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Start new chat session</span>
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                className="w-full justify-center text-xs h-7 gap-1.5 font-medium"
                onClick={() => handleStartNewCli(currentWs?.default_cli || "claude")}
              >
                <Terminal className="h-3.5 w-3.5" />
                <span>New {currentWs?.default_cli || "CLI"} session</span>
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export interface NewSessionDropdownProps {
  workspace?: Workspace | null;
  onOpenSession?: (cli: string) => void;
  triggerClassName?: string;
}

export function NewSessionDropdown({
  workspace,
  onOpenSession,
  triggerClassName,
}: NewSessionDropdownProps) {
  const navigate = useNavigate();
  const { auth } = useAuth();
  const { workspaces, openWorkspace, openTab, newChatDraft } = useWorkspaces();
  const currentWs = workspace ?? workspaces[0] ?? null;

  // Filter presets to active user preferences matching TabStrip.tsx
  const activePresets = useMemo(() => {
    try {
      if (auth?.user?.presets) {
        const parsed = JSON.parse(auth.user.presets);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const set = new Set(parsed);
          const filtered = CLI_PRESETS.filter((p) => set.has(p.id));
          if (filtered.length > 0) return filtered;
        }
      }
    } catch {
      /* ignore JSON parse errors */
    }
    return CLI_PRESETS;
  }, [auth?.user?.presets]);

  const handleLaunch = (cli: string) => {
    if (onOpenSession) {
      onOpenSession(cli);
    } else if (currentWs) {
      if (cli === "chat") {
        newChatDraft(currentWs.id);
      } else {
        openWorkspace(currentWs.id, cli);
        openTab(currentWs.id, cli);
        navigate({
          to: "/workspace/$workspaceId",
          params: { workspaceId: String(currentWs.id) },
          search: {},
        });
      }
    }
  };

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(
                "flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-hover hover:text-foreground transition-colors cursor-pointer",
                triggerClassName
              )}
              title="New session"
              aria-label="New session"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">New session</TooltipContent>
      </Tooltip>

      <DropdownMenuContent align="start" className="w-48 text-xs">
        <DropdownMenuItem onClick={() => handleLaunch("chat")} className="gap-2 cursor-pointer">
          <MessageSquare className="h-3.5 w-3.5 text-primary" />
          <span>Chat</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {activePresets.map((preset) => (
          <DropdownMenuItem
            key={preset.id}
            onClick={() => handleLaunch(preset.id)}
            className="gap-2 cursor-pointer"
          >
            <PresetIcon preset={preset.id} className="h-3.5 w-3.5" />
            <span>{preset.label}</span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem onClick={() => handleLaunch("browser")} className="gap-2 cursor-pointer">
          <Globe className="h-3.5 w-3.5" />
          <span>Browser</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => handleLaunch("shell")} className="gap-2 cursor-pointer">
          <SquareTerminal className="h-3.5 w-3.5" />
          <span>New terminal</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
