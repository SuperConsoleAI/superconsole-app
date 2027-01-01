import { useEffect, useState, useCallback } from "react";
import { api, type SubscriptionQuotas, type AgentQuotaAccount, type QuotaWindow } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProviderIcon } from "@/components/ProviderIcon";
import { RefreshCw, AlertCircle, CheckCircle2, Clock, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

function getProgressGradient(percent: number): string {
  if (percent >= 90) return "bg-gradient-to-r from-destructive to-rose-600";
  if (percent >= 70) return "bg-gradient-to-r from-amber-500 to-orange-500";
  return "bg-gradient-to-r from-primary to-indigo-500";
}

function formatResetTime(iso?: string | null): string {
  if (!iso) return "Unknown";
  const date = new Date(iso);
  const now = new Date();
  const diffMs = date.getTime() - now.getTime();
  if (diffMs <= 0) return "Resetting now";

  const diffMins = Math.floor(diffMs / (1000 * 60));
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;

  if (hours > 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return `${days}d ${remHours}h`;
  }
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function QuotaMeter({ window }: { window: QuotaWindow }) {
  const pct = Math.min(100, Math.max(0, Math.round(window.usedPercent)));
  const progressBg = getProgressGradient(pct);

  return (
    <div className="space-y-1.5 rounded-xl border border-border/50 bg-background/50 backdrop-blur-xs p-3 min-w-0">
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1 text-xs">
        <div className="flex items-center gap-1.5 font-medium text-foreground min-w-0">
          <Clock className="h-3.5 w-3.5 text-muted-foreground/80 shrink-0" />
          <span className="truncate">{window.label}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
            {pct}%
          </span>
          {window.resetsAt && (
            <span className="text-[11px] text-muted-foreground font-mono">
              (Resets in {formatResetTime(window.resetsAt)})
            </span>
          )}
        </div>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted/60">
        <div
          className={cn("h-full rounded-full transition-all duration-500 shadow-xs", progressBg)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function AccountCard({ account, fallbackAgent }: { account?: AgentQuotaAccount | null; fallbackAgent: string }) {
  const meta: Record<string, { title: string }> = {
    claude: { title: "Claude Code CLI" },
    codex: { title: "OpenAI Codex CLI" },
    grok: { title: "Grok Build CLI" },
    antigravity: { title: "Google Antigravity" },
  };

  const agentMeta = meta[fallbackAgent] ?? {
    title: fallbackAgent.toUpperCase() + " CLI",
  };

  if (!account) {
    return (
      <div className="flex items-center justify-between rounded-2xl border border-dashed border-border/70 bg-card/30 p-4 transition-colors hover:border-border/90">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-background/80 shadow-xs">
            <ProviderIcon provider={fallbackAgent} className="h-5 w-5 opacity-50" />
          </div>
          <div>
            <h4 className="text-sm font-medium text-foreground">{agentMeta.title}</h4>
            <p className="text-xs text-muted-foreground">No session or login credentials detected on machine.</p>
          </div>
        </div>
      </div>
    );
  }

  const isOk = account.status === "ok";
  const isExpired = account.status === "token_expired";
  const isNotLoggedIn = account.status === "not_logged_in";

  return (
    <div className="rounded-2xl border border-border/70 bg-gradient-to-b from-card/90 to-card/40 backdrop-blur-md p-4 sm:p-4.5 shadow-xs space-y-3.5 transition-all hover:border-border/90 min-w-0">
      {/* Header — seamless without divider line */}
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-background/80 shadow-xs">
            <ProviderIcon provider={fallbackAgent} className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-semibold leading-tight text-foreground tracking-tight truncate">
              {agentMeta.title}
            </h4>
            {account.email && (
              <p className="mt-0.5 text-xs text-muted-foreground truncate max-w-[200px] sm:max-w-xs font-mono">
                {account.email}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {account.plan && (
            <Badge variant="outline" className="text-[10px] uppercase font-mono tracking-wider border-border/60 bg-background/60">
              {account.plan}
            </Badge>
          )}
          <Badge
            variant={isOk ? "secondary" : "destructive"}
            className={cn(
              "text-[10px] capitalize font-medium flex items-center gap-1.5 py-0.5 px-2",
              isOk && "bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/20 border-emerald-500/20"
            )}
          >
            {isOk ? (
              <>
                <span className="relative flex h-1.5 w-1.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                </span>
                Active
              </>
            ) : (
              account.status.replace("_", " ")
            )}
          </Badge>
        </div>
      </div>

      {/* Meter telemetry content */}
      <div className="space-y-2.5">
        {isOk && account.windows.length > 0 ? (
          account.windows.map((win) => <QuotaMeter key={win.id} window={win} />)
        ) : isOk && account.windows.length === 0 ? (
          <div className="rounded-xl border border-border/50 bg-background/40 p-3 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            <span>Active subscription tier with unlimited continuous rate window</span>
          </div>
        ) : (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs">
            <div className="flex items-start gap-2.5 text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium">
                  {isExpired
                    ? "Session Token Expired"
                    : isNotLoggedIn
                    ? "CLI Not Authenticated"
                    : "Quota Telemetry Unavailable"}
                </p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {account.statusDetail ??
                    (fallbackAgent === "claude"
                      ? "Run 'claude' or 'claude login' in terminal to refresh."
                      : fallbackAgent === "codex"
                      ? "Run 'codex' in terminal to log in."
                      : fallbackAgent === "grok"
                      ? "Run 'grok login' in terminal to authenticate."
                      : "Sign in with Google Antigravity via Settings or 'gcloud auth login'.")}
                </p>
              </div>
            </div>
          </div>
        )}

        {account.extraUsage && (
          <div className="flex items-center justify-between rounded-xl border border-border/50 bg-background/40 px-3.5 py-2 text-xs">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Zap className="h-3 w-3 text-amber-500" />
              <span>Extra Usage Spend</span>
            </div>
            <span className="font-mono font-medium text-foreground">
              ${(account.extraUsage.usedCents / 100).toFixed(2)} / ${(account.extraUsage.limitCents / 100).toFixed(2)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function SubscriptionQuotasCard({ className }: { className?: string } = {}) {
  const [quotas, setQuotas] = useState<SubscriptionQuotas | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

  const fetchQuotas = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getSubscriptionQuotas();
      setQuotas(res);
      setLastRefreshed(new Date());
    } catch (e) {
      console.error("Failed to fetch subscription quotas:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchQuotas();
  }, [fetchQuotas]);

  return (
    <div className={cn("space-y-3 w-full min-w-0", className)}>
      {/* Controls toolbar */}
      <div className="flex items-center justify-between gap-2 pb-0.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Subscription Quotas & Rate Limits
        </p>
        <div className="flex items-center gap-2">
          {lastRefreshed && (
            <span className="text-[11px] text-muted-foreground font-mono hidden sm:inline">
              Synced {lastRefreshed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </span>
          )}
          <Button
            size="icon"
            variant="outline"
            className="h-7 w-7 border-border/70 cursor-pointer"
            onClick={fetchQuotas}
            disabled={loading}
            title="Refresh quotas"
          >
            <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* 2x2 column responsive grid (1 column on mobile/tablet, 2 columns on desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <AccountCard account={quotas?.claude} fallbackAgent="claude" />
        <AccountCard account={quotas?.codex} fallbackAgent="codex" />
        <AccountCard account={quotas?.grok} fallbackAgent="grok" />
        <AccountCard account={quotas?.antigravity} fallbackAgent="antigravity" />
      </div>
    </div>
  );
}
