/**
 * MobileBotsView — Lightweight bot list for mobile / narrow viewports.
 *
 * Phase 3: Shows bots with status dots, last activity, and quick-tap
 * to open the bot chat. Designed for the mobile shell (MobileShell.tsx).
 */
import { useState, useEffect } from "react";
import { Bot, Plus, Loader2, Pause, Zap } from "lucide-react";
import { api, type AgentRow, type Workspace } from "@/lib/api";
import { BotAvatar } from "./BotAvatar";
import { cn } from "@/lib/utils";

interface MobileBotsViewProps {
  workspace: Workspace;
  onSelectBot: (bot: AgentRow) => void;
}

function StatusBadge({ bot }: { bot: AgentRow }) {
  if (bot.paused) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
        <Pause className="h-2.5 w-2.5" /> Paused
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-500">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
      Active
    </span>
  );
}

function ApprovalBadge({ mode }: { mode?: string }) {
  if (!mode || mode === "auto") return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-500">
      <Zap className="h-2.5 w-2.5" />
      {mode === "manual" ? "Manual approval" : "Sensitive approval"}
    </span>
  );
}

export function MobileBotsView({ workspace, onSelectBot }: MobileBotsViewProps) {
  const [bots, setBots] = useState<AgentRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.listBots(workspace.id)
      .then((res) => setBots(Array.isArray(res) ? res : []))
      .catch(() => setBots([]))
      .finally(() => setLoading(false));
  }, [workspace.id]);

  const botList = Array.isArray(bots) ? bots : [];

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (botList.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 px-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
          <Bot className="h-7 w-7 text-muted-foreground" />
        </div>
        <div>
          <h3 className="font-semibold text-foreground text-sm">No bots yet</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Create your first bot on the desktop to get started.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/40">
        <div>
          <h1 className="text-base font-bold text-foreground">SuperBots</h1>
          <p className="text-xs text-muted-foreground">
            {botList.length} bot{botList.length !== 1 ? "s" : ""} · {workspace.name}
          </p>
        </div>
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
          <Plus className="h-4 w-4 text-primary" />
        </div>
      </div>

      {/* Bot list */}
      <div className="flex-1 overflow-y-auto">
        {botList.map((bot) => (
          <button
            key={bot.name}
            id={`mobile-bot-${bot.name}`}
            onClick={() => onSelectBot(bot)}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3.5 border-b border-border/20",
              "hover:bg-muted/50 active:bg-muted transition-colors text-left",
            )}
          >
            {/* Avatar */}
            <BotAvatar
              slug={bot.name}
              displayName={bot.displayName}
              avatarColor={bot.avatarColor}
              size="md"
            />

            {/* Info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-foreground truncate">
                  {bot.displayName || bot.name}
                </span>
                <StatusBadge bot={bot} />
              </div>
              {bot.label && (
                <p className="text-xs text-muted-foreground truncate mt-0.5">{bot.label}</p>
              )}
              {bot.description && !bot.label && (
                <p className="text-xs text-muted-foreground truncate mt-0.5 line-clamp-1">
                  {bot.description}
                </p>
              )}
              {bot.approvalMode && bot.approvalMode !== "auto" && (
                <div className="mt-1">
                  <ApprovalBadge mode={bot.approvalMode} />
                </div>
              )}
            </div>

            {/* Budget indicator */}
            {bot.budgetUsdWeekly != null && (
              <div className="flex-shrink-0 text-right">
                <p className="text-[10px] text-muted-foreground">Budget</p>
                <p className="text-xs font-medium text-foreground">
                  ${bot.budgetUsdWeekly}/wk
                </p>
              </div>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
