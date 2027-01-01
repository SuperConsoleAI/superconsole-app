import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { BotAvatar } from "@/components/bot/BotAvatar";
import { Coins, Layers, BarChart3, Brain, Copy, Check, Loader2, ArrowUpRight } from "lucide-react";
import { useState, useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { api, type AgentRow, type Workspace, type BotUsageSessionItem, type BotUsageSummary } from "@/lib/api";
import { fmtUsd, fmtTokens } from "@/components/SessionUsageCost";
import { cn } from "@/lib/utils";

export interface BotUsageCostProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bot: AgentRow | null;
  workspace?: Workspace | null;
}

export function BotUsageCost({ open, onOpenChange, bot, workspace }: BotUsageCostProps) {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [agentUsageRow, setAgentUsageRow] = useState<Record<string, any> | null>(null);
  const [botSummary, setBotSummary] = useState<BotUsageSummary | null>(null);
  const [weeklyCost, setWeeklyCost] = useState<number | null>(null);
  const [sessions, setSessions] = useState<BotUsageSessionItem[]>([]);

  const projectId = workspace?.project_id || (workspace?.id ? `proj-${workspace.id}` : "");

  useEffect(() => {
    if (!open || !bot) {
      setAgentUsageRow(null);
      setBotSummary(null);
      setWeeklyCost(null);
      setSessions([]);
      return;
    }

    let isMounted = true;
    setLoading(true);

    const loadAll = async () => {
      try {
        const [rawRow, summary, weekCost, sessionList] = await Promise.all([
          api.getAgentUsage(projectId, bot.name).catch(() => null),
          api.botUsage(projectId, bot.name).catch(() => null),
          workspace?.id ? api.botWeeklyCost(workspace.id, bot.name).catch(() => null) : Promise.resolve(null),
          workspace?.id ? api.listBotUsageSessions(workspace.id, bot.name).catch(() => []) : Promise.resolve([]),
        ]);

        if (isMounted) {
          setAgentUsageRow(rawRow);
          setBotSummary(summary);
          setWeeklyCost(weekCost);
          setSessions(sessionList || []);
        }
      } catch (e) {
        console.error("Failed to load bot usage:", e);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadAll();

    return () => {
      isMounted = false;
    };
  }, [open, bot?.name, projectId, workspace?.id]);

  if (!bot) return null;

  // Resolve metrics prioritizing raw agent_usage row, fallback to botUsage summary
  const cost =
    agentUsageRow?.cost_lifetime_usd != null && agentUsageRow.cost_lifetime_usd > 0
      ? Number(agentUsageRow.cost_lifetime_usd)
      : botSummary?.cost_usd ?? 0;

  const promptTokens =
    agentUsageRow?.tokens_prompt_lifetime != null
      ? Number(agentUsageRow.tokens_prompt_lifetime)
      : botSummary?.tokens_prompt ?? 0;

  const cachedTokens =
    agentUsageRow?.tokens_prompt_cached_lifetime != null
      ? Number(agentUsageRow.tokens_prompt_cached_lifetime)
      : botSummary?.tokens_prompt_cached ?? 0;

  const completionTokens =
    agentUsageRow?.tokens_completion_lifetime != null
      ? Number(agentUsageRow.tokens_completion_lifetime)
      : botSummary?.tokens_completion ?? 0;

  const reasoningTokens =
    agentUsageRow?.tokens_reasoning_lifetime != null
      ? Number(agentUsageRow.tokens_reasoning_lifetime)
      : botSummary?.tokens_reasoning ?? 0;

  const totalTokens =
    promptTokens + cachedTokens + completionTokens + reasoningTokens > 0
      ? promptTokens + cachedTokens + completionTokens + reasoningTokens
      : botSummary?.tokens_total ?? 0;

  const sessionCount =
    agentUsageRow?.sessions_lifetime != null && Number(agentUsageRow.sessions_lifetime) > 0
      ? Number(agentUsageRow.sessions_lifetime)
      : agentUsageRow?.session_count != null && Number(agentUsageRow.session_count) > 0
        ? Number(agentUsageRow.session_count)
        : sessions.length;

  const copyBotName = () => {
    navigator.clipboard.writeText(bot.name);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const goToUsage = () => {
    onOpenChange(false);
    navigate({ to: "/usage" as any });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-lg p-3.5 sm:p-5 gap-3 sm:gap-4 max-h-[92vh] overflow-y-auto no-scrollbar">
        {/* Header */}
        <DialogHeader className="gap-1.5 text-left items-start sm:text-left">
          <div className="flex items-center gap-3 w-full text-left">
            <BotAvatar
              slug={bot.name}
              displayName={bot.displayName}
              avatarColor={bot.avatarColor}
              size="lg"
            />
            <div className="min-w-0 flex-1 text-left">
              <div className="flex items-center gap-2">
                <DialogTitle className="text-base font-semibold truncate leading-tight text-left">
                  {bot.displayName || bot.name}
                </DialogTitle>
                <span className="text-[10px] font-mono uppercase bg-muted/80 text-muted-foreground px-1.5 py-0.5 rounded border border-border/40 shrink-0">
                  agent_usage
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5 text-left">
                <span className="font-mono text-[11px] truncate">{bot.name}</span>
                {workspace?.name && (
                  <>
                    <span>·</span>
                    <span className="truncate">{workspace.name}</span>
                  </>
                )}
                {weeklyCost != null && weeklyCost > 0 && (
                  <>
                    <span>·</span>
                    <span className="text-primary font-medium">{fmtUsd(weeklyCost)} this week</span>
                  </>
                )}
              </div>
            </div>
            {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground shrink-0" />}
          </div>
        </DialogHeader>

        {/* Top Highlight Cards - 3 columns: Lifetime Cost, Total Tokens, Total Sessions */}
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          <div className="rounded-xl border border-border/80 bg-card p-2 sm:p-3 min-w-0">
            <div className="flex items-center justify-between text-[11px] sm:text-xs text-muted-foreground gap-1">
              <span className="truncate">Lifetime Cost</span>
              <Coins className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-primary shrink-0" strokeWidth={1.5} />
            </div>
            <p className="mt-0.5 sm:mt-1 text-sm sm:text-xl font-semibold tracking-tight text-foreground tabular-nums truncate">
              {fmtUsd(cost)}
            </p>
            <p className="text-[9px] sm:text-[11px] text-muted-foreground mt-0.5 truncate">
              {bot.budgetUsdWeekly ? `Cap: $${bot.budgetUsdWeekly}/wk` : "agent_usage"}
            </p>
          </div>

          <div className="rounded-xl border border-border/80 bg-card p-2 sm:p-3 min-w-0">
            <div className="flex items-center justify-between text-[11px] sm:text-xs text-muted-foreground gap-1">
              <span className="truncate">Total Tokens</span>
              <Layers className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-primary shrink-0" strokeWidth={1.5} />
            </div>
            <p className="mt-0.5 sm:mt-1 text-sm sm:text-xl font-semibold tracking-tight text-foreground tabular-nums truncate">
              {fmtTokens(totalTokens)}
            </p>
            <p className="text-[9px] sm:text-[11px] text-muted-foreground mt-0.5 truncate">
              {fmtTokens(promptTokens)} in · {fmtTokens(completionTokens)} out
            </p>
          </div>

          <div className="rounded-xl border border-border/80 bg-card p-2 sm:p-3 min-w-0">
            <div className="flex items-center justify-between text-[11px] sm:text-xs text-muted-foreground gap-1">
              <span className="truncate">Sessions</span>
              <BarChart3 className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-primary shrink-0" strokeWidth={1.5} />
            </div>
            <p className="mt-0.5 sm:mt-1 text-sm sm:text-xl font-semibold tracking-tight text-foreground tabular-nums truncate">
              {sessionCount}
            </p>
            <p className="text-[9px] sm:text-[11px] text-muted-foreground mt-0.5 truncate">
              {reasoningTokens > 0 ? `${fmtTokens(reasoningTokens)} reasoning` : "Lifetime activity"}
            </p>
          </div>
        </div>

        {/* Breakdown Box with Token Table */}
        <div className="rounded-xl border border-border/70 bg-card/60 p-2.5 sm:p-3.5 space-y-2.5 sm:space-y-3 min-w-0 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Token Telemetry Breakdown
            </p>
            <span className="text-[10px] font-mono text-muted-foreground bg-muted/70 px-1.5 py-0.5 rounded self-start sm:self-auto truncate max-w-full">
              Source: agent_usage table
            </span>
          </div>

          <div className="border-t border-border/60 pt-2 text-xs overflow-x-auto no-scrollbar">
            <table className="w-full text-left text-xs min-w-0">
              <thead>
                <tr className="text-[10px] sm:text-[11px] text-muted-foreground border-b border-border/40">
                  <th className="font-medium pb-1.5">Category</th>
                  <th className="font-medium pb-1.5 text-right">Tokens</th>
                  <th className="font-medium pb-1.5 text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30 text-xs">
                <tr>
                  <td className="py-1.5 font-medium text-foreground text-[11px] sm:text-xs">Prompt (In)</td>
                  <td className="py-1.5 text-right font-medium tabular-nums text-foreground text-[11px] sm:text-xs">
                    {fmtTokens(promptTokens)}
                  </td>
                  <td className="py-1.5 text-right font-mono text-[11px] text-muted-foreground">
                    {totalTokens > 0 ? `${((promptTokens / totalTokens) * 100).toFixed(1)}%` : "0%"}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 font-medium text-foreground text-[11px] sm:text-xs">Prompt (Cached)</td>
                  <td className="py-1.5 text-right font-medium tabular-nums text-foreground text-[11px] sm:text-xs">
                    {fmtTokens(cachedTokens)}
                  </td>
                  <td className="py-1.5 text-right font-mono text-[11px] text-muted-foreground">
                    {totalTokens > 0 ? `${((cachedTokens / totalTokens) * 100).toFixed(1)}%` : "0%"}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 font-medium text-foreground text-[11px] sm:text-xs">Completion (Out)</td>
                  <td className="py-1.5 text-right font-medium tabular-nums text-foreground text-[11px] sm:text-xs">
                    {fmtTokens(completionTokens)}
                  </td>
                  <td className="py-1.5 text-right font-mono text-[11px] text-muted-foreground">
                    {totalTokens > 0 ? `${((completionTokens / totalTokens) * 100).toFixed(1)}%` : "0%"}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 font-medium text-foreground flex items-center gap-1 text-[11px] sm:text-xs">
                    <Brain className="h-3 w-3 text-muted-foreground/80 shrink-0" />
                    <span>Reasoning</span>
                  </td>
                  <td className="py-1.5 text-right font-medium tabular-nums text-foreground text-[11px] sm:text-xs">
                    {fmtTokens(reasoningTokens)}
                  </td>
                  <td className="py-1.5 text-right font-mono text-[11px] text-muted-foreground">
                    {totalTokens > 0 ? `${((reasoningTokens / totalTokens) * 100).toFixed(1)}%` : "0%"}
                  </td>
                </tr>
                <tr className="font-semibold text-foreground border-t border-border/70">
                  <td className="pt-2 text-[11px] sm:text-xs">Total Tokens</td>
                  <td className="pt-2 text-right tabular-nums text-primary text-[11px] sm:text-xs">
                    {fmtTokens(totalTokens)}
                  </td>
                  <td className="pt-2 text-right font-mono text-[11px] text-primary">100%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Sessions Activity Section */}
        <div className="rounded-xl border border-border/70 bg-card/60 p-2.5 sm:p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-foreground">
            <div className="flex items-center gap-1.5">
              <BarChart3 className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Session Activity Breakdown</span>
            </div>
            <span className="text-[10px] text-muted-foreground font-mono">
              {sessions.length} session{sessions.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="flex flex-col gap-1 pt-1 border-t border-border/40 max-h-40 overflow-y-auto no-scrollbar">
            {sessions.length === 0 ? (
              <p className="py-3 text-center text-[11px] text-muted-foreground">
                No session usage records logged yet for this bot.
              </p>
            ) : (
              sessions.map((item, idx) => (
                <div
                  key={item.session_id + idx}
                  className="flex items-center justify-between py-1.5 px-2 rounded hover:bg-accent/40 text-xs transition-colors"
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1 mr-2">
                    <span
                      className={cn(
                        "truncate font-medium",
                        item.is_deleted ? "text-muted-foreground italic" : "text-foreground"
                      )}
                    >
                      {item.name || "Untitled session"}
                    </span>
                    {item.is_archived && (
                      <span className="shrink-0 rounded bg-muted px-1.5 py-0.2 text-[9px] font-mono text-muted-foreground uppercase">
                        archived
                      </span>
                    )}
                    {item.is_deleted && (
                      <span className="shrink-0 rounded bg-muted/60 px-1.5 py-0.2 text-[9px] font-mono text-muted-foreground uppercase">
                        orphaned
                      </span>
                    )}
                    {item.estimated && (
                      <span className="shrink-0 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20 px-1.5 py-0.2 text-[9px] font-mono uppercase">
                        estimated
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono text-[11px] text-muted-foreground">
                    {item.tokens > 0 && <span>{fmtTokens(item.tokens)} tok</span>}
                    <span className="font-semibold text-foreground">{fmtUsd(item.cost_usd)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Bot Slug & Metadata Bar */}
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/40 px-2.5 py-1.5 text-xs overflow-hidden">
          <span className="text-muted-foreground font-mono text-[11px] truncate min-w-0 flex-1" title={bot.name}>
            Bot Slug: {bot.name}
          </span>
          <button
            onClick={copyBotName}
            className="flex items-center gap-1 text-[11px] font-medium text-primary hover:underline shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-500" />
                <span className="text-emerald-500">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy Slug</span>
              </>
            )}
          </button>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-1 border-t border-border/50">
          <Button
            variant="ghost"
            size="sm"
            onClick={goToUsage}
            className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1.5 px-2"
          >
            <span>Open Global Usage</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-8 text-xs px-3"
          >
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
