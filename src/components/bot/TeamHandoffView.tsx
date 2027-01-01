/**
 * TeamHandoffView — Team-wide view of all bot-to-bot delegation activity.
 *
 * Phase 4: Shows every [handoff →] inbox item across all bots in the workspace,
 * plus headless run history per bot. Gives operators a real-time view of the
 * "bot team" — who delegated to whom, what's running, what succeeded/failed.
 */
import { useEffect, useState, useCallback } from "react";
import {
  Bot,
  ArrowRight,
  Clock,
  CheckCircle2,
  XCircle,
  Play,
  RefreshCw,
  Zap,
  Loader2,
} from "lucide-react";
import { api, type AgentRow, type HeadlessRunRow, type Workspace } from "@/lib/api";
import { BotAvatar } from "@/components/bot/BotAvatar";
import { cn } from "@/lib/utils";

interface TeamHandoffViewProps {
  workspace: Workspace;
}

interface HandoffEntry {
  id: number;
  title: string;
  targetBot: string;
  delegatedBy: string;
  task: string;
  createdAt: string;
}

function parseHandoffs(inbox: Awaited<ReturnType<typeof api.listInbox>>): HandoffEntry[] {
  return inbox
    .filter((i) => i.title?.startsWith("[handoff →") && i.workspace_id !== undefined)
    .map((i) => {
      const titleMatch = i.title?.match(/\[handoff → ([^\]]+)\]/);
      const target = titleMatch?.[1] ?? "Unknown";
      const taskPart = i.title?.replace(/\[handoff → [^\]]+\]\s*/, "") ?? "";
      const delegatorMatch = i.output?.match(/\*\*Delegated by:\*\* ([^\n]+)/);
      return {
        id: i.id,
        title: i.title,
        targetBot: target,
        delegatedBy: delegatorMatch?.[1]?.trim() ?? "agent",
        task: taskPart,
        createdAt: i.created_at,
      };
    });
}

function RunStatusBadge({ status }: { status: string }) {
  const cfg = {
    running: { icon: <Loader2 className="h-3 w-3 animate-spin" />, label: "Running", cls: "text-blue-400 bg-blue-400/10" },
    done: { icon: <CheckCircle2 className="h-3 w-3" />, label: "Done", cls: "text-emerald-400 bg-emerald-400/10" },
    failed: { icon: <XCircle className="h-3 w-3" />, label: "Failed", cls: "text-red-400 bg-red-400/10" },
  }[status] ?? { icon: <Clock className="h-3 w-3" />, label: status, cls: "text-muted-foreground bg-muted" };

  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium", cfg.cls)}>
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

function fmtRelative(ts: string): string {
  const d = new Date(ts.includes("T") ? ts : ts.replace(" ", "T") + "Z");
  if (isNaN(d.getTime())) return "";
  const diff = Date.now() - d.getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function TeamHandoffView({ workspace }: TeamHandoffViewProps) {
  const [bots, setBots] = useState<AgentRow[]>([]);
  const [handoffs, setHandoffs] = useState<HandoffEntry[]>([]);
  const [headlessRuns, setHeadlessRuns] = useState<Record<string, HeadlessRunRow[]>>({});
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const [botList, inbox] = await Promise.all([
        api.listBots(workspace.id).then((r) => r ?? []),
        api.listInbox().then((r) => r ?? []),
      ]);
      setBots(botList);
      setHandoffs(parseHandoffs(inbox));

      // Load headless runs for each bot
      const runsMap: Record<string, HeadlessRunRow[]> = {};
      await Promise.all(
        botList.map(async (bot) => {
          try {
            runsMap[bot.name] = await api.listBackgroundRuns(workspace.id, bot.name);
          } catch {
            runsMap[bot.name] = [];
          }
        }),
      );
      setHeadlessRuns(runsMap);
    } catch { /* silently ignore */ } finally {
      setLoading(false);
    }
  }, [workspace.id]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 10000);
    return () => clearInterval(id);
  }, [refresh]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-border/40 flex-shrink-0">
        <div>
          <h2 className="text-base font-bold text-foreground">Team Activity</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Bot delegation and background run history · {workspace.name}
          </p>
        </div>
        <button
          id="team-handoff-refresh"
          onClick={refresh}
          className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-muted transition-colors"
          title="Refresh"
        >
          <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 divide-y divide-border/30 lg:divide-y-0 lg:divide-x">

          {/* Left: Delegation handoffs */}
          <div className="p-5">
            <div className="flex items-center gap-2 mb-4">
              <ArrowRight className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold text-foreground">Delegations</h3>
              <span className="ml-auto text-xs text-muted-foreground">{handoffs.length} total</span>
            </div>

            {handoffs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Bot className="h-8 w-8 text-muted-foreground/40 mb-2" />
                <p className="text-xs text-muted-foreground">No delegations yet.</p>
                <p className="text-[10px] text-muted-foreground/60 mt-1">
                  Use the <code className="bg-muted px-1 rounded">delegate_to_bot</code> tool to hand off tasks.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {handoffs.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-xl border border-border/40 bg-muted/20 p-3 hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="text-xs font-medium text-muted-foreground truncate max-w-[80px]">{h.delegatedBy}</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                      <div className="flex items-center gap-1.5 flex-1 min-w-0">
                        <Bot className="h-3 w-3 text-primary flex-shrink-0" />
                        <span className="text-xs font-semibold text-foreground truncate">{h.targetBot}</span>
                      </div>
                      <span className="text-[10px] text-muted-foreground flex-shrink-0">{fmtRelative(h.createdAt)}</span>
                    </div>
                    <p className="text-xs text-foreground/70 line-clamp-2 leading-relaxed">{h.task}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Bot background run history */}
          <div className="p-5">
            <div className="flex items-center gap-2 mb-4">
              <Zap className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-foreground">Background Runs</h3>
              <span className="ml-auto text-xs text-muted-foreground">{bots.length} bots</span>
            </div>

            {bots.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Play className="h-8 w-8 text-muted-foreground/40 mb-2" />
                <p className="text-xs text-muted-foreground">No bots configured yet.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {bots.map((bot) => {
                  const runs = headlessRuns[bot.name] ?? [];
                  return (
                    <div key={bot.name}>
                      <div className="flex items-center gap-2 mb-2">
                        <BotAvatar
                          slug={bot.name}
                          displayName={bot.displayName}
                          avatarColor={bot.avatarColor}
                          size="sm"
                        />
                        <span className="text-xs font-medium text-foreground">
                          {bot.displayName || bot.name}
                        </span>
                        {bot.paused && (
                          <span className="text-[10px] text-muted-foreground bg-muted rounded-full px-2 py-0.5">Paused</span>
                        )}
                        <span className="ml-auto text-[10px] text-muted-foreground">{runs.length} run{runs.length !== 1 ? "s" : ""}</span>
                      </div>
                      {runs.length === 0 ? (
                        <p className="text-[10px] text-muted-foreground pl-9">No background runs yet.</p>
                      ) : (
                        <div className="pl-9 space-y-1.5">
                          {runs.slice(0, 3).map((run) => (
                            <div
                              key={run.id}
                              className="flex items-center gap-2 text-xs rounded-lg bg-muted/20 px-2.5 py-1.5"
                            >
                              <RunStatusBadge status={run.status} />
                              <span className="text-muted-foreground capitalize text-[10px]">{run.trigger}</span>
                              {run.costUsd != null && (
                                <span className="text-[10px] text-muted-foreground ml-auto">
                                  ${run.costUsd.toFixed(4)}
                                </span>
                              )}
                              <span className="text-[10px] text-muted-foreground">{fmtRelative(run.startedAt)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
