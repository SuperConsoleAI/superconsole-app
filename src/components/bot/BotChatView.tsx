/**
 * BotChatView — Chat interface scoped to a single bot.
 *
 * Manages bot sessions (resumes last session or creates new if none exists)
 * and renders ChatView with the bot's agentName so the backend uses build_bot_system_prompt.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, Loader2 } from "lucide-react";
import {
  api,
  type AgentRow,
  type BotApprovalRow,
  type ChatSession,
  type SessionLog,
  type SessionTab,
  type Workspace,
} from "@/lib/api";
import { ChatView } from "@/components/ChatView";
import { TerminalView } from "@/components/TerminalView";
import { BotAvatar } from "./BotAvatar";
import { ApprovalCard } from "./ApprovalCard";
import { HandoffCard, type HandoffData } from "./HandoffCard";
import { SessionsPopup, NewSessionDropdown } from "./SessionsPopup";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useWorkspaces } from "@/lib/workspace-context";
import { cn, parseUtcDate } from "@/lib/utils";
import { getGlobalDefaultProvider, getGlobalDefaultModel } from "@/components/settings/general";

interface BotChatViewProps {
  workspace: Workspace;
  bot: AgentRow;
  initialSessionId?: string | null;
  initialSessionType?: "chat" | "cli";
  initialCli?: string;
  onSessionChange?: (sessionId: string) => void;
  onToggleInspect?: () => void;
  onBack?: () => void;
}

export function BotChatView({
  workspace,
  bot,
  initialSessionId,
  initialSessionType,
  initialCli,
  onSessionChange,
  onToggleInspect,
  onBack,
}: BotChatViewProps) {
  const { setSessionState, setSessionInfo } = useWorkspaces();
  const [sessionType, setSessionType] = useState<"chat" | "cli">(initialSessionType ?? "chat");
  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    initialSessionType === "cli" ? null : (initialSessionId ?? null),
  );
  const [cliSession, setCliSession] = useState<{
    cli: string;
    sessionId: string;
    resumeId?: string;
    label?: string;
  } | null>(() => {
    if (initialSessionType === "cli") {
      const cli = initialCli || "shell";
      const sid = initialSessionId || `${workspace.id}:${cli}:bot:${bot.name}:${Date.now()}`;
      return {
        cli,
        sessionId: sid,
        resumeId: initialSessionId || undefined,
        label: `${bot.displayName || bot.name} (${cli})`,
      };
    }
    return null;
  });
  const [loading, setLoading] = useState(true);
  const [approvals, setApprovals] = useState<BotApprovalRow[]>([]);
  const [handoffs, setHandoffs] = useState<HandoffData[]>([]);
  const [activeChatSession, setActiveChatSession] = useState<ChatSession | null>(null);
  const [chatProviderInfo, setChatProviderInfo] = useState<{ provider: string; model: string }>(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem(`superconsole-chat-${workspace.id}`) : null;
    const parsed = saved ? JSON.parse(saved) : null;
    const p = bot.defaultProvider || parsed?.provider || getGlobalDefaultProvider();
    const m = bot.defaultModel || parsed?.model || getGlobalDefaultModel(p);
    return { provider: p, model: m };
  });
  const projectId = workspace.project_id || (workspace.id ? `proj-${workspace.id}` : "");

  const loadSessions = useCallback(
    async (preferredSessionId?: string | null, forceType?: "chat" | "cli", preferredCli?: string) => {
      if (!projectId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const bn = bot.name.toLowerCase();

        // 1. Fetch both Chat sessions and CLI sessions for this bot
        const [allChats, allCli] = await Promise.all([
          api.listChatSessions(projectId).catch(() => [] as ChatSession[]),
          api.listSessionHistory(workspace.id).catch(() => [] as SessionLog[]),
        ]);

        const botChats = (allChats || []).filter(
          (s) =>
            (s.agent_id === bot.name || s.agent_id?.toLowerCase() === bn) &&
            !s.is_archived,
        );

        const botClis = (allCli || []).filter(
          (c) =>
            ((c.agent_id && c.agent_id.toLowerCase() === bn) ||
              (c.cli && c.cli.toLowerCase() === bn) ||
              (c.session_id && c.session_id.toLowerCase().includes(`:bot:${bn}:`))) &&
            !c.is_archived,
        );

        // If a preferred session ID was specifically requested
        if (preferredSessionId) {
          if (forceType === "cli" || botClis.some((c) => c.session_id === preferredSessionId)) {
            const matchedCli = botClis.find((c) => c.session_id === preferredSessionId);
            const cli = preferredCli || matchedCli?.cli || "shell";
            setSessionType("cli");
            setCliSession({
              cli,
              sessionId: preferredSessionId,
              resumeId: preferredSessionId,
              label: matchedCli?.label || `${bot.displayName || bot.name} (${cli})`,
            });
            onSessionChange?.(preferredSessionId);
            return;
          }
          if (forceType === "chat" || botChats.some((s) => s.id === preferredSessionId)) {
            const matchChat = botChats.find((s) => s.id === preferredSessionId);
            setSessionType("chat");
            setActiveSessionId(preferredSessionId);
            if (matchChat) {
              setActiveChatSession(matchChat);
              if (matchChat.provider) {
                const prov = matchChat.provider;
                const mod = matchChat.model || getGlobalDefaultModel(prov);
                setChatProviderInfo((prev) => (prev.provider === prov && prev.model === mod ? prev : { provider: prov, model: mod }));
              }
            }
            onSessionChange?.(preferredSessionId);
            return;
          }
        }

        // Compare the most recent Chat session vs the most recent CLI session
        const latestChat = botChats[0] ?? null;
        const latestCli = botClis[0] ?? null;

        const chatTime = latestChat
          ? parseUtcDate(latestChat.updated_at || latestChat.created_at || latestChat.last_at)?.getTime() ?? 0
          : 0;
        const cliTime = latestCli
          ? parseUtcDate(latestCli.ended_at || latestCli.started_at)?.getTime() ?? 0
          : 0;

        // Whichever session occurred last (CLI or Chat), restore that session
        if (latestCli && (!latestChat || cliTime >= chatTime)) {
          setSessionType("cli");
          setCliSession({
            cli: latestCli.cli || "shell",
            sessionId: latestCli.session_id,
            resumeId: latestCli.session_id,
            label: latestCli.label || `${bot.displayName || bot.name} (${latestCli.cli || "shell"})`,
          });
          onSessionChange?.(latestCli.session_id);
        } else if (latestChat) {
          setSessionType("chat");
          setActiveSessionId(latestChat.id);
          setActiveChatSession(latestChat);
          if (latestChat.provider) {
            const prov = latestChat.provider;
            const mod = latestChat.model || getGlobalDefaultModel(prov);
            setChatProviderInfo((prev) => (prev.provider === prov && prev.model === mod ? prev : { provider: prov, model: mod }));
          }
          onSessionChange?.(latestChat.id);
        } else {
          // No prior sessions -> check bot's configured default runner
          if (bot.defaultRunMode === "cli") {
            const cli = bot.defaultCli || "claude";
            const id = `${workspace.id}:${cli}:bot:${bot.name}:${Date.now()}`;
            setSessionType("cli");
            setCliSession({
              cli,
              sessionId: id,
              label: `${bot.displayName || bot.name} (${cli})`,
            });
            api.logSession(workspace.id, id, cli, `${bot.displayName || bot.name} (${cli})`).catch(() => {});
            onSessionChange?.(id);
          } else {
            const newSess = await api.createBotChatSession(projectId, workspace.id, bot.name);
            setSessionType("chat");
            setActiveSessionId(newSess.id);
            setActiveChatSession(newSess);
            if (bot.defaultModel) {
              setChatProviderInfo((prev) => ({ ...prev, model: bot.defaultModel || prev.model }));
            }
            onSessionChange?.(newSess.id);
          }
        }
      } catch (e) {
        console.error("[BotChatView] loadSessions error:", e);
      } finally {
        setLoading(false);
      }
    },
    [projectId, bot.name, bot.displayName, bot.defaultRunMode, bot.defaultCli, bot.defaultModel, workspace.id, onSessionChange],
  );

  // Track the active session ID so loadSessions triggered by parent doesn't loop
  const activeSessionRef = useRef<string | null>(initialSessionId ?? null);
  activeSessionRef.current = activeSessionId || cliSession?.sessionId || null;

  // Reload and resume last session whenever the active bot changes
  useEffect(() => {
    loadSessions(initialSessionId ?? null, initialSessionType, initialCli);
  }, [bot.name, projectId]);

  // Sync if parent updates initialSessionId or initialSessionType (e.g. from activity tab)
  useEffect(() => {
    if (initialSessionId && initialSessionId !== activeSessionRef.current) {
      loadSessions(initialSessionId, initialSessionType, initialCli);
    }
  }, [initialSessionId, initialSessionType, initialCli]);

  const handleSelectChatSession = async (id: string) => {
    setSessionType("chat");
    setActiveSessionId(id);
    onSessionChange?.(id);
    try {
      const s = await api.getChatSession(id);
      if (s) {
        setActiveChatSession(s);
        if (s.provider) {
          const prov = s.provider;
          const mod = s.model || getGlobalDefaultModel(prov);
          setChatProviderInfo((prev) => (prev.provider === prov && prev.model === mod ? prev : { provider: prov, model: mod }));
        }
      }
    } catch {
      // ignore
    }
  };

  const handleSelectCliSession = (cli: string, sessId?: string) => {
    const id = sessId ? `${workspace.id}:${cli}:bot:${bot.name}:resume:${sessId}` : `${workspace.id}:${cli}:bot:${bot.name}:${Date.now()}`;
    setSessionType("cli");
    setCliSession({
      cli,
      sessionId: id,
      resumeId: sessId || undefined,
      label: `${bot.displayName || bot.name} (${cli})`,
    });
    api.logSession(workspace.id, id, cli, `${bot.displayName || bot.name} (${cli})`).catch(() => {});
    if (sessId) onSessionChange?.(sessId);
  };

  const handleStartCliSession = (cli: string) => {
    const id = `${workspace.id}:${cli}:bot:${bot.name}:${Date.now()}`;
    setSessionType("cli");
    setCliSession({
      cli,
      sessionId: id,
      label: `${bot.displayName || bot.name} (${cli})`,
    });
    api.logSession(workspace.id, id, cli, `${bot.displayName || bot.name} (${cli})`).catch(() => {});
    onSessionChange?.(id);
  };

  const handleNewChatSession = async () => {
    if (!projectId) return;
    try {
      const sess = await api.createBotChatSession(projectId, workspace.id, bot.name);
      setSessionType("chat");
      setActiveSessionId(sess.id);
      setActiveChatSession(sess);
      onSessionChange?.(sess.id);
    } catch (e) {
      console.error("[BotChatView] new session failed:", e);
    }
  };

  const handleModelChange = useCallback((p: string, m: string) => {
    setChatProviderInfo((prev) => {
      if (prev.provider === p && prev.model === m) return prev;
      return { provider: p, model: m };
    });
  }, []);

  // Build a synthetic tabId for ChatView: `{wsId}:chat:{sessionId}`
  // Only defined when activeSessionId is present so ChatView never falls into picker mode
  const tabId = useMemo(() => {
    if (activeSessionId) return `${workspace.id}:chat:${activeSessionId}`;
    return null;
  }, [workspace.id, activeSessionId]);

  // Poll for pending approvals on the active session every 4 seconds
  useEffect(() => {
    if (!activeSessionId) { setApprovals([]); return; }
    let active = true;
    const poll = async () => {
      try {
        const rows = await api.listBotApprovals(workspace.id, bot.name) ?? [];
        if (active) setApprovals(rows.filter((r) => r.sessionId === activeSessionId));
      } catch { /* silently ignore */ }
    };
    poll();
    const id = setInterval(poll, 4000);
    return () => { active = false; clearInterval(id); };
  }, [workspace.id, bot.name, activeSessionId]);

  const handleApprovalResolved = (approvalId: string, _approved: boolean) => {
    setApprovals((prev) =>
      prev.map((a) =>
        a.id === approvalId
          ? { ...a, status: _approved ? "approved" : "denied" }
          : a,
      ),
    );
  };

  // Poll for delegation handoffs from the inbox (items with [handoff →] prefix)
  useEffect(() => {
    if (!activeSessionId) { setHandoffs([]); return; }
    let active = true;
    const fetchHandoffs = async () => {
      try {
        const inbox = await api.listInbox() ?? [];
        const botHandoffs: HandoffData[] = inbox
          .filter((item) => item.title?.startsWith("[handoff →") && item.workspace_id === workspace.id)
          .map((item) => {
            const titleMatch = item.title?.match(/\[handoff → ([^\]]+)\]/);
            const targetDisplay = titleMatch?.[1] ?? "Unknown Bot";
            return {
              handoffId: String(item.id),
              targetBot: targetDisplay.toLowerCase().replace(/\s+/g, "-"),
              targetDisplayName: targetDisplay,
              task: item.title?.replace(/\[handoff → [^\]]+\]\s*/, "") ?? "",
              priority: "normal" as const,
              status: "delegated" as const,
              inboxId: item.id,
              delegatedAt: item.created_at,
            };
          });
        if (active) setHandoffs(botHandoffs.slice(0, 5));
      } catch { /* silently ignore */ }
    };
    fetchHandoffs();
    const id = setInterval(fetchHandoffs, 8000);
    return () => { active = false; clearInterval(id); };
  }, [workspace.id, bot.name, activeSessionId]);

  const displayName = bot.displayName || bot.name;

  const activeRunner = useMemo(() => {
    if (sessionType === "cli" && cliSession) {
      return {
        isCli: true,
        cli: cliSession.cli,
        provider: null,
        model: null,
        label: cliSession.cli,
      };
    }
    // Chat mode: resolve provider and model
    // 1. Session's provider/model if saved
    // 2. Live composer state (chatProviderInfo)
    // 3. Global default provider (defaults to "gemini")
    const rawProv =
      activeChatSession?.provider ||
      chatProviderInfo.provider ||
      getGlobalDefaultProvider();
    const isGoogle = rawProv === "gemini" || rawProv === "google";
    const prov = isGoogle ? "google" : rawProv;
    const mod =
      activeChatSession?.model ||
      chatProviderInfo.model ||
      getGlobalDefaultModel(prov);
    const label = isGoogle
      ? "Google"
      : prov === "anthropic"
        ? "Anthropic"
        : prov === "openai"
          ? "OpenAI"
          : prov;
    return {
      isCli: false,
      cli: null,
      provider: prov,
      model: mod,
      label,
    };
  }, [sessionType, cliSession, activeChatSession, chatProviderInfo]);

  const cliTab = useMemo<SessionTab | null>(() => {
    if (!cliSession) return null;
    return {
      id: cliSession.sessionId,
      cli: cliSession.cli,
      label: cliSession.label || `${displayName} (${cliSession.cli})`,
      resumeId: cliSession.resumeId,
      worktreePath: bot.worktreeId || undefined,
    };
  }, [cliSession, displayName, bot.worktreeId]);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Bot header bar (53px height) */}
      <div className="flex items-center justify-between gap-2.5 px-3 md:px-4 h-[53px] border-b border-border/40 flex-shrink-0">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="flex md:hidden h-8 w-8 -ml-1 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors shrink-0 cursor-pointer"
            title="Back to bots"
            aria-label="Back to bots"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        <button
          type="button"
          onClick={onToggleInspect}
          className="flex items-center gap-2.5 text-left group cursor-pointer hover:opacity-90 transition-opacity focus:outline-none flex-1 min-w-0"
          title="Inspect bot identity & configuration"
          aria-label="Inspect bot"
        >
          <BotAvatar slug={bot.name} displayName={bot.displayName} avatarColor={bot.avatarColor} size="md" />
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-semibold text-foreground leading-tight truncate group-hover:text-primary transition-colors">{displayName}</h2>
            {bot.label && (
              <p className="text-[10px] text-muted-foreground mt-0.5">{bot.label}</p>
            )}
          </div>
        </button>
        <div className="flex items-center gap-0.5">
          {activeRunner && (
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-foreground transition-colors cursor-default"
                  title={activeRunner.label}
                  aria-label={activeRunner.label}
                >
                  {activeRunner.isCli && activeRunner.cli ? (
                    <PresetIcon preset={activeRunner.cli} className="h-4 w-4" />
                  ) : (
                    <ProviderIcon
                      provider={activeRunner.provider}
                      preferProvider={true}
                      className="h-4 w-4"
                    />
                  )}
                </div>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="text-xs font-mono">
                {activeRunner.label}
              </TooltipContent>
            </Tooltip>
          )}
          <SessionsPopup
            workspace={workspace}
            botName={bot.name}
            onSelectChat={handleSelectChatSession}
            onSelectCli={handleSelectCliSession}
            onNewChat={handleNewChatSession}
            triggerClassName="h-7 w-7 text-muted-foreground hover:text-foreground"
          />
          <NewSessionDropdown
            workspace={workspace}
            onOpenSession={(cli) => {
              if (cli === "chat") {
                handleNewChatSession();
              } else {
                handleStartCliSession(cli);
              }
            }}
            triggerClassName="h-7 w-7 text-muted-foreground hover:text-foreground"
          />
        </div>
      </div>

      {/* Handoff strip — shows recent bot-to-bot delegations from this session */}
      {handoffs.length > 0 && (
        <div className="flex-shrink-0 overflow-x-auto px-3 py-2 border-b border-border/30 bg-background/20">
          <div className="flex gap-2" style={{ minWidth: "max-content" }}>
            {handoffs.map((h) => (
              <HandoffCard
                key={h.handoffId}
                handoff={h}
                className="w-64 flex-shrink-0"
              />
            ))}
          </div>
        </div>
      )}

      {/* Approval gate strip — shown when bot has requested human approval */}
      {approvals.length > 0 && (
        <div className="flex-shrink-0 overflow-y-auto max-h-60 px-3 py-2 space-y-2 border-b border-border/40 bg-background/40">
          {approvals.map((a) => (
            <ApprovalCard key={a.id} approval={a} onResolved={handleApprovalResolved} />
          ))}
        </div>
      )}

      {/* Main session area: CLI runner AND native ChatView (both kept mounted to avoid freeze/pointer on toggle) */}
      <div className="flex-1 min-h-0 relative">
        {cliTab && (
          <div
            className={cn(
              "absolute inset-0 bg-background flex flex-col",
              sessionType === "cli" ? "z-10 opacity-100" : "-z-10 opacity-0 pointer-events-none"
            )}
          >
            <TerminalView
              key={cliTab.id}
              workspace={workspace}
              tab={cliTab}
              visible={sessionType === "cli"}
              onSessionState={setSessionState}
              onSessionInfo={setSessionInfo}
              onOpenFiles={() => {}}
            />
          </div>
        )}
        <div
          className={cn(
            "absolute inset-0 bg-background flex flex-col",
            sessionType === "chat" ? "z-10 opacity-100" : "-z-10 opacity-0 pointer-events-none"
          )}
        >
          {!projectId ? (
            <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
              No cloud project linked. Configure in Settings → Account.
            </div>
          ) : loading || !tabId ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ChatView
              key={activeSessionId}
              workspace={workspace}
              visible={sessionType === "chat"}
              tabId={tabId}
              agentName={bot.name}
              agentDisplayName={displayName}
              agentAvatarColor={bot.avatarColor}
              agentDescription={bot.description || bot.label}
              onModelChange={handleModelChange}
              onRouteToPty={() => false}
              onOpenFiles={() => {}}
            />
          )}
        </div>
      </div>
    </div>
  );
}
