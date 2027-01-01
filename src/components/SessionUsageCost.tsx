import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import { Copy, Check, BarChart3, Coins, Layers, ArrowUpRight, Brain, Pencil, X, Loader2 } from "lucide-react";
import { useState, useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { api } from "@/lib/api";
import { useWorkspaces } from "@/lib/workspace-context";

export interface SessionUsageData {
  id?: string | number;
  session_id?: string;
  resume_id?: string;
  session_type?: "cli" | "chat";
  workspace_id?: number;
  workspace_name?: string;
  wsName?: string;
  cli?: string;
  provider?: string;
  model?: string;
  label?: string | null;
  started_at?: string;
  ended_at?: string | null;
  tokens_prompt?: number;
  tokens_completion?: number;
  tokens_reasoning?: number;
  tokens_total?: number;
  cost_usd?: number;
  rate_prompt_per_1m?: number | null;
  rate_cached_per_1m?: number | null;
  rate_completion_per_1m?: number | null;
  rate_reasoning_per_1m?: number | null;
}

export interface SessionUsageCostProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: SessionUsageData | null;
  onRename?: (newName: string) => void | Promise<void>;
}

import { formatDuration, parseUtcDate, extractCleanResumeId } from "@/lib/utils";

export interface ModelRate {
  promptPer1M: number;
  completionPer1M: number;
  cachedPer1M: number;
  reasoningPer1M: number;
}

export function getModelRate(model?: string, provider?: string): ModelRate {
  const m = (model || "").toLowerCase();
  const p = (provider || "").toLowerCase();

  // Anthropic / Claude Code
  if (p === "anthropic" || m.includes("claude") || m.includes("opus") || m.includes("sonnet") || m.includes("haiku") || m.includes("fable")) {
    if (m.includes("fable-5.1") || m.includes("fable 5.1") || m.includes("fable")) return { promptPer1M: 10.0, completionPer1M: 50.0, cachedPer1M: 1.0, reasoningPer1M: 50.0 };
    if (m.includes("opus-5.5") || m.includes("opus 5.5") || m.includes("opus-5") || m.includes("opus 5")) return { promptPer1M: 4.0, completionPer1M: 20.0, cachedPer1M: 0.4, reasoningPer1M: 20.0 };
    if (m.includes("opus-4.8") || m.includes("opus 4.8")) return { promptPer1M: 6.0, completionPer1M: 30.0, cachedPer1M: 0.6, reasoningPer1M: 30.0 };
    if (m.includes("opus-4") || m.includes("opus 4.6") || m.includes("opus")) return { promptPer1M: 15.0, completionPer1M: 75.0, cachedPer1M: 1.5, reasoningPer1M: 75.0 };
    if (m.includes("sonnet-5") || m.includes("sonnet 5")) return { promptPer1M: 2.0, completionPer1M: 10.0, cachedPer1M: 0.2, reasoningPer1M: 10.0 };
    if (m.includes("haiku-5.5") || m.includes("haiku 5.5") || m.includes("haiku-4.5") || m.includes("haiku 4.5")) return { promptPer1M: 1.0, completionPer1M: 5.0, cachedPer1M: 0.1, reasoningPer1M: 5.0 };
    if (m.includes("haiku")) return { promptPer1M: 0.8, completionPer1M: 4.0, cachedPer1M: 0.08, reasoningPer1M: 4.0 };
    return { promptPer1M: 3.0, completionPer1M: 15.0, cachedPer1M: 0.3, reasoningPer1M: 15.0 };
  }

  // OpenAI / Codex
  if (m.includes("gpt-6-astra") || m.includes("astra")) return { promptPer1M: 5.0, completionPer1M: 20.0, cachedPer1M: 1.25, reasoningPer1M: 20.0 };
  if (m.includes("gpt-6-sol") || m.includes("gpt-6 sol")) return { promptPer1M: 1.50, completionPer1M: 6.0, cachedPer1M: 0.375, reasoningPer1M: 6.0 };
  if (m.includes("gpt-6-luna") || m.includes("gpt-6 luna")) return { promptPer1M: 0.20, completionPer1M: 0.80, cachedPer1M: 0.05, reasoningPer1M: 0.80 };
  if (m.includes("gpt-5.6-sol") || m.includes("5.6 sol")) return { promptPer1M: 2.0, completionPer1M: 8.0, cachedPer1M: 0.50, reasoningPer1M: 8.0 };
  if (m.includes("gpt-5.6-terra") || m.includes("5.6 terra")) return { promptPer1M: 1.0, completionPer1M: 4.0, cachedPer1M: 0.25, reasoningPer1M: 4.0 };
  if (m.includes("gpt-5.6-luna") || m.includes("5.6 luna")) return { promptPer1M: 0.30, completionPer1M: 1.20, cachedPer1M: 0.075, reasoningPer1M: 1.20 };
  if (m.includes("gpt-5.5") || m.includes("gpt-5.3")) return { promptPer1M: 1.25, completionPer1M: 10.0, cachedPer1M: 0.125, reasoningPer1M: 10.0 };
  if (m.includes("gpt-4o-mini")) return { promptPer1M: 0.15, completionPer1M: 0.60, cachedPer1M: 0.075, reasoningPer1M: 0.60 };
  if (m.includes("gpt-4o")) return { promptPer1M: 2.50, completionPer1M: 10.0, cachedPer1M: 1.25, reasoningPer1M: 10.0 };
  if (m.includes("o1-mini")) return { promptPer1M: 3.0, completionPer1M: 12.0, cachedPer1M: 1.50, reasoningPer1M: 12.0 };
  if (m.includes("o1")) return { promptPer1M: 15.0, completionPer1M: 60.0, cachedPer1M: 7.50, reasoningPer1M: 60.0 };
  if (m.includes("o3-mini")) return { promptPer1M: 1.10, completionPer1M: 4.40, cachedPer1M: 0.55, reasoningPer1M: 4.40 };

  // Google / Antigravity
  if (m.includes("3.8-flash") || m.includes("3.8 flash")) return { promptPer1M: 0.75, completionPer1M: 3.75, cachedPer1M: 0.1875, reasoningPer1M: 3.75 };
  if (m.includes("3.7-flash") || m.includes("3.7 flash")) return { promptPer1M: 0.75, completionPer1M: 3.75, cachedPer1M: 0.1875, reasoningPer1M: 3.75 };
  if (m.includes("3.6-flash") || m.includes("3.6 flash")) return { promptPer1M: 0.50, completionPer1M: 2.50, cachedPer1M: 0.125, reasoningPer1M: 2.50 };
  if (m.includes("3.1-pro") || m.includes("3-pro")) return { promptPer1M: 2.00, completionPer1M: 12.00, cachedPer1M: 0.50, reasoningPer1M: 12.00 };
  if (m.includes("3-flash") || m.includes("3 flash")) return { promptPer1M: 0.50, completionPer1M: 3.00, cachedPer1M: 0.125, reasoningPer1M: 3.00 };
  if (m.includes("2.5-pro") || m.includes("2.5 pro")) return { promptPer1M: 1.25, completionPer1M: 10.0, cachedPer1M: 0.3125, reasoningPer1M: 10.0 };
  if (m.includes("2.5-flash-lite")) return { promptPer1M: 0.10, completionPer1M: 0.40, cachedPer1M: 0.025, reasoningPer1M: 0.40 };
  if (m.includes("2.5-flash") || m.includes("2.5 flash")) return { promptPer1M: 0.30, completionPer1M: 2.50, cachedPer1M: 0.075, reasoningPer1M: 2.50 };
  if (m.includes("2.0-flash") || m.includes("2.0 flash")) return { promptPer1M: 0.10, completionPer1M: 0.40, cachedPer1M: 0.025, reasoningPer1M: 0.40 };
  if (m.includes("gpt-oss-120b") || m.includes("gpt-oss")) return { promptPer1M: 0.40, completionPer1M: 1.60, cachedPer1M: 0.04, reasoningPer1M: 1.60 };
  if (m.includes("gemini")) return { promptPer1M: 0.75, completionPer1M: 3.75, cachedPer1M: 0.1875, reasoningPer1M: 3.75 };

  // xAI / Grok
  if (m.includes("grok-4.7") || m.includes("grok-4.6") || m.includes("grok-4.5") || m.includes("grok")) return { promptPer1M: 2.0, completionPer1M: 10.0, cachedPer1M: 0.50, reasoningPer1M: 10.0 };
  if (m.includes("grok-3")) return { promptPer1M: 3.0, completionPer1M: 15.0, cachedPer1M: 0.75, reasoningPer1M: 15.0 };

  // Droid Core & Open Source
  if (m.includes("glm-5.3-flash")) return { promptPer1M: 0.10, completionPer1M: 0.40, cachedPer1M: 0.02, reasoningPer1M: 0.40 };
  if (m.includes("glm-5.3") || m.includes("glm-5.2") || m.includes("glm")) return { promptPer1M: 0.50, completionPer1M: 2.00, cachedPer1M: 0.10, reasoningPer1M: 2.00 };
  if (m.includes("kimi-k3") || m.includes("kimi")) return { promptPer1M: 0.60, completionPer1M: 2.40, cachedPer1M: 0.12, reasoningPer1M: 2.40 };
  if (m.includes("mistral-medium-3.5") || m.includes("mistral")) return { promptPer1M: 0.60, completionPer1M: 2.40, cachedPer1M: 0.12, reasoningPer1M: 2.40 };
  if (m.includes("inkling")) return { promptPer1M: 0.40, completionPer1M: 1.60, cachedPer1M: 0.08, reasoningPer1M: 1.60 };
  if (m.includes("deepseek-r1") || m.includes("reasoner")) return { promptPer1M: 0.55, completionPer1M: 2.19, cachedPer1M: 0.14, reasoningPer1M: 2.19 };
  if (m.includes("deepseek")) return { promptPer1M: 0.14, completionPer1M: 0.28, cachedPer1M: 0.014, reasoningPer1M: 0.28 };

  return { promptPer1M: 3.0, completionPer1M: 15.0, cachedPer1M: 0.30, reasoningPer1M: 15.0 };
}

export function fmtUsd(n?: number): string {
  if (!n || isNaN(n)) return "$0.00";
  return n < 0.0001 && n > 0 ? `$${n.toFixed(5)}` : n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`;
}

export function fmtTokens(n?: number): string {
  if (!n) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

export function SessionUsageCost({ open, onOpenChange, session, onRename }: SessionUsageCostProps) {
  const navigate = useNavigate();
  const { workspaces } = useWorkspaces();
  const [copied, setCopied] = useState(false);
  const [liveSession, setLiveSession] = useState<SessionUsageData | null>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [savingTitle, setSavingTitle] = useState(false);

  useEffect(() => {
    if (!open) {
      setIsEditingTitle(false);
      setSavingTitle(false);
    }
  }, [open]);

  const sessionId =
    session?.session_id || session?.resume_id || (session?.id != null ? String(session.id) : "");
  const isChat = session?.session_type === "chat" || session?.cli === "chat";

  // Automatically fetch up-to-the-second stats from SQLite whenever the modal opens
  useEffect(() => {
    if (!open || !sessionId) {
      setLiveSession(null);
      return;
    }
    if (isChat) {
      api
        .getChatSession(sessionId)
        .then((s) => {
          if (s) {
            const tot =
              (s.tokens_prompt || 0) + (s.tokens_completion || 0) + (s.tokens_reasoning || 0);
            setLiveSession({
              ...session,
              id: s.id,
              session_id: s.id,
              tokens_prompt: s.tokens_prompt,
              tokens_completion: s.tokens_completion,
              tokens_reasoning: s.tokens_reasoning,
              tokens_total: tot,
              cost_usd: s.cost_usd,
              rate_prompt_per_1m: s.rate_prompt_per_1m,
              rate_cached_per_1m: s.rate_cached_per_1m,
              rate_completion_per_1m: s.rate_completion_per_1m,
              rate_reasoning_per_1m: s.rate_reasoning_per_1m,
              model: s.model || session?.model,
              provider: s.provider || session?.provider,
              label:
                s.name?.trim() ||
                (s.first_user ? s.first_user.slice(0, 40) : "") ||
                (s.preview ? s.preview.slice(0, 40) : "") ||
                session?.label,
            });
          }
        })
        .catch(() => {});
    }
  }, [open, sessionId, isChat]);

  if (!session) return null;

  const active = liveSession || session;
  const cli = active.cli || "cli";
  const provider = active.provider || "";
  const model = active.model || "";

  let promptTokens = active.tokens_prompt ?? 0;
  let completionTokens = active.tokens_completion ?? 0;
  const reasoningTokens = active.tokens_reasoning ?? 0;
  const totalTokens =
    active.tokens_total ?? promptTokens + completionTokens + reasoningTokens;

  // If total tokens exist but individual turn breakdown is not yet split, distribute logically
  if (totalTokens > 0 && promptTokens === 0 && completionTokens === 0) {
    promptTokens = Math.round(totalTokens * 0.4);
    completionTokens = Math.max(0, totalTokens - promptTokens - reasoningTokens);
  }

  const fallbackRate = getModelRate(model, provider);
  const rate: ModelRate = {
    promptPer1M:
      active.rate_prompt_per_1m && active.rate_prompt_per_1m > 0
        ? active.rate_prompt_per_1m
        : fallbackRate.promptPer1M,
    completionPer1M:
      active.rate_completion_per_1m && active.rate_completion_per_1m > 0
        ? active.rate_completion_per_1m
        : fallbackRate.completionPer1M,
    cachedPer1M:
      active.rate_cached_per_1m && active.rate_cached_per_1m > 0
        ? active.rate_cached_per_1m
        : fallbackRate.cachedPer1M,
    reasoningPer1M:
      active.rate_reasoning_per_1m && active.rate_reasoning_per_1m > 0
        ? active.rate_reasoning_per_1m
        : fallbackRate.reasoningPer1M,
  };

  const promptCost = (promptTokens / 1_000_000) * rate.promptPer1M;
  const completionCost = (completionTokens / 1_000_000) * rate.completionPer1M;
  const reasoningCost = (reasoningTokens / 1_000_000) * rate.reasoningPer1M;
  const calculatedCost = promptCost + completionCost + reasoningCost;
  const cost = active.cost_usd && active.cost_usd > 0 ? active.cost_usd : calculatedCost;

  const title =
    active.label || (isChat ? "Chat Session" : `${cli[0].toUpperCase() + cli.slice(1)} Session`);

  const canRename = isChat || Boolean(session?.id && typeof session.id === "number");

  const startEditingTitle = () => {
    setTitleDraft(title);
    setIsEditingTitle(true);
  };

  const handleSaveTitle = async () => {
    const trimmed = titleDraft.trim();
    if (!trimmed) return;
    if (trimmed === title) {
      setIsEditingTitle(false);
      return;
    }
    setSavingTitle(true);
    try {
      if (isChat && sessionId && sessionId !== "live-session") {
        await api.renameChatSession(sessionId, trimmed);
      } else if (session?.id != null && !isNaN(Number(session.id))) {
        await api.renameCliSession(Number(session.id), trimmed);
      }
      setLiveSession((prev) => ({
        ...(prev || active),
        label: trimmed,
      }));
      await onRename?.(trimmed);
      window.dispatchEvent(new CustomEvent("sessions-refresh"));
      setIsEditingTitle(false);
    } catch (e) {
      console.error("Failed to rename session:", e);
    } finally {
      setSavingTitle(false);
    }
  };

  // Resolve true project name instead of generic "Workspace"
  const matchedWs = workspaces.find(
    (w) =>
      w.id === active.workspace_id ||
      (active.wsName && w.name.toLowerCase() === active.wsName.toLowerCase()) ||
      (active.workspace_name && w.name.toLowerCase() === active.workspace_name.toLowerCase())
  );
  const explicitWs = active.wsName || active.workspace_name;
  const wsName =
    explicitWs && explicitWs.toLowerCase() !== "workspace"
      ? explicitWs
      : matchedWs?.name || workspaces[0]?.name || "Project";

  const copySessionId = () => {
    if (!sessionId) return;
    navigator.clipboard.writeText(sessionId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const goToUsage = () => {
    onOpenChange(false);
    navigate({ to: "/usage" as any });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md p-3.5 sm:p-5 gap-3 sm:gap-4 max-h-[92vh] overflow-y-auto no-scrollbar">
        <DialogHeader className="gap-1.5 text-left items-start sm:text-left">
          <div className="flex items-center gap-2.5 w-full text-left">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-card">
              {isChat ? (
                <ProviderIcon provider={provider} model={model} size={16} />
              ) : (
                <PresetIcon preset={cli} className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0 flex-1 text-left">
              {isEditingTitle ? (
                <>
                  <DialogTitle className="sr-only">{title}</DialogTitle>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSaveTitle();
                    }}
                    className="flex items-center gap-1.5 w-full min-w-0"
                  >
                    <Input
                      autoFocus
                      value={titleDraft}
                      onChange={(e) => setTitleDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          e.stopPropagation();
                          setIsEditingTitle(false);
                        }
                      }}
                      placeholder="Chat title..."
                      className="h-7 text-sm font-medium px-2 py-1 min-w-0 flex-1"
                      disabled={savingTitle}
                    />
                    <Button
                      type="submit"
                      size="sm"
                      variant="ghost"
                      disabled={savingTitle || !titleDraft.trim()}
                      className="h-7 w-7 p-0 shrink-0 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
                      title="Save title"
                    >
                      {savingTitle ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={savingTitle}
                      onClick={() => setIsEditingTitle(false)}
                      className="h-7 w-7 p-0 shrink-0 text-muted-foreground hover:text-foreground hover:bg-accent"
                      title="Cancel"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </form>
                </>
              ) : (
                <div className="flex items-center gap-1.5 min-w-0 group/title">
                  <DialogTitle className="text-base font-semibold truncate leading-tight text-left">
                    {title}
                  </DialogTitle>
                  {canRename && (
                    <button
                      type="button"
                      onClick={startEditingTitle}
                      className="shrink-0 rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      title={isChat ? "Rename chat" : "Rename session"}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5 text-left">
                <span className="truncate">{wsName}</span>
                {session.started_at && (
                  <>
                    <span>·</span>
                    <span className="shrink-0">
                      {parseUtcDate(session.started_at)?.toLocaleDateString([], { month: "short", day: "numeric" }) ?? ""}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </DialogHeader>

        {/* Top Highlight Cards - 3 columns: Cost, Total Tokens, Reasoning Tokens */}
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          <div className="rounded-xl border border-border/80 bg-card p-2 sm:p-3 min-w-0">
            <div className="flex items-center justify-between text-[11px] sm:text-xs text-muted-foreground gap-1">
              <span className="truncate">Est. Cost</span>
              <Coins className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-primary shrink-0" strokeWidth={1.5} />
            </div>
            <p className="mt-0.5 sm:mt-1 text-sm sm:text-xl font-semibold tracking-tight text-foreground tabular-nums truncate">
              {fmtUsd(cost)}
            </p>
            <p className="text-[9px] sm:text-[11px] text-muted-foreground mt-0.5 truncate">Snapshot rates</p>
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
              {promptTokens > 0 || completionTokens > 0
                ? `${fmtTokens(promptTokens)} in · ${fmtTokens(completionTokens)} out`
                : formatDuration(session.started_at, session.ended_at) || "Cumulative"}
            </p>
          </div>

          <div className="rounded-xl border border-border/80 bg-card p-2 sm:p-3 min-w-0">
            <div className="flex items-center justify-between text-[11px] sm:text-xs text-muted-foreground gap-1">
              <span className="truncate">Reasoning</span>
              <Brain className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-primary shrink-0" strokeWidth={1.5} />
            </div>
            <p className="mt-0.5 sm:mt-1 text-sm sm:text-xl font-semibold tracking-tight text-foreground tabular-nums truncate">
              {fmtTokens(reasoningTokens)}
            </p>
            <p className="text-[9px] sm:text-[11px] text-muted-foreground mt-0.5 truncate">
              {reasoningTokens > 0 ? `${fmtUsd(reasoningCost)}` : "Thinking"}
            </p>
          </div>
        </div>

        {/* Breakdown Box with Detailed Table */}
        <div className="rounded-xl border border-border/70 bg-card/60 p-2.5 sm:p-3.5 space-y-2.5 sm:space-y-3 min-w-0 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Usage & Cost Breakdown
            </p>
            <span className="text-[10px] font-mono text-muted-foreground bg-muted/70 px-1.5 py-0.5 rounded self-start sm:self-auto truncate max-w-full">
              ${rate.promptPer1M.toFixed(2)} in / ${rate.completionPer1M.toFixed(2)} out · 1M
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="text-[10px] sm:text-[11px] text-muted-foreground">Model</span>
              <span className="font-medium text-foreground truncate">
                {model || (isChat ? "Default Model" : `${cli} Agent`)}
              </span>
            </div>
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="text-[10px] sm:text-[11px] text-muted-foreground">Provider / CLI</span>
              <span className="font-medium text-foreground capitalize truncate">
                {provider || cli}
              </span>
            </div>
          </div>

          {/* Table Breakdown */}
          <div className="border-t border-border/60 pt-2 text-xs overflow-x-auto no-scrollbar">
            <table className="w-full text-left text-xs min-w-0">
              <thead>
                <tr className="text-[10px] sm:text-[11px] text-muted-foreground border-b border-border/40">
                  <th className="font-medium pb-1.5">Type</th>
                  <th className="font-medium pb-1.5 hidden sm:table-cell">Snapshot Rate</th>
                  <th className="font-medium pb-1.5 text-right">Tokens</th>
                  <th className="font-medium pb-1.5 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30 text-xs">
                <tr>
                  <td className="py-1.5 font-medium text-foreground text-[11px] sm:text-xs">Prompt (In)</td>
                  <td className="py-1.5 font-mono text-muted-foreground text-[11px] hidden sm:table-cell">${rate.promptPer1M.toFixed(2)} / 1M</td>
                  <td className="py-1.5 text-right font-medium tabular-nums text-foreground text-[11px] sm:text-xs">{fmtTokens(promptTokens)}</td>
                  <td className="py-1.5 text-right font-medium tabular-nums text-foreground text-[11px] sm:text-xs">{fmtUsd(promptCost)}</td>
                </tr>
                <tr>
                  <td className="py-1.5 font-medium text-foreground text-[11px] sm:text-xs">Completion (Out)</td>
                  <td className="py-1.5 font-mono text-muted-foreground text-[11px] hidden sm:table-cell">${rate.completionPer1M.toFixed(2)} / 1M</td>
                  <td className="py-1.5 text-right font-medium tabular-nums text-foreground text-[11px] sm:text-xs">{fmtTokens(completionTokens)}</td>
                  <td className="py-1.5 text-right font-medium tabular-nums text-foreground text-[11px] sm:text-xs">{fmtUsd(completionCost)}</td>
                </tr>
                <tr>
                  <td className="py-1.5 font-medium text-foreground flex items-center gap-1 text-[11px] sm:text-xs">
                    <Brain className="h-3 w-3 text-muted-foreground/80 shrink-0" />
                    <span>Reasoning</span>
                  </td>
                  <td className="py-1.5 font-mono text-muted-foreground text-[11px] hidden sm:table-cell">${rate.reasoningPer1M.toFixed(2)} / 1M</td>
                  <td className="py-1.5 text-right font-medium tabular-nums text-foreground text-[11px] sm:text-xs">{fmtTokens(reasoningTokens)}</td>
                  <td className="py-1.5 text-right font-medium tabular-nums text-foreground text-[11px] sm:text-xs">{fmtUsd(reasoningCost)}</td>
                </tr>
                <tr className="font-semibold text-foreground border-t border-border/70">
                  <td className="pt-2 text-[11px] sm:text-xs">Total</td>
                  <td className="pt-2 text-[11px] text-muted-foreground font-normal hidden sm:table-cell">
                    {session.started_at
                      ? `Snapshot (${parseUtcDate(session.started_at)?.toLocaleDateString([], { month: "short", day: "numeric" }) ?? "Recorded"})`
                      : "Snapshot Rate"}
                  </td>
                  <td className="pt-2 text-right tabular-nums text-[11px] sm:text-xs">{fmtTokens(totalTokens)}</td>
                  <td className="pt-2 text-right tabular-nums text-primary text-[11px] sm:text-xs">{fmtUsd(cost)}</td>
                </tr>
              </tbody>
            </table>
            <p className="text-[9px] sm:text-[10px] text-muted-foreground/80 pt-2 border-t border-border/30 italic">
              Rates reflect the pricing snapshot locked when this session was recorded.
            </p>
          </div>
        </div>

        {/* Session ID bar */}
        {sessionId && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/40 px-2.5 py-1.5 text-xs overflow-hidden">
            <span
              className="text-muted-foreground font-mono text-[11px] truncate min-w-0 flex-1"
              title={sessionId}
            >
              ID: {extractCleanResumeId(sessionId) || sessionId}
            </span>
            <button
              onClick={copySessionId}
              className="flex items-center gap-1 text-[11px] font-medium text-primary hover:underline shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-emerald-500" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Copy
                </>
              )}
            </button>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-between pt-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={goToUsage}
            className="text-xs text-muted-foreground hover:text-foreground gap-1.5 px-2"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Full Analytics</span>
            <ArrowUpRight className="h-3 w-3" />
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs px-3"
          >
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
