import { useEffect, useState, useCallback, useRef } from "react";
import { api, type SystemMetrics } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Cpu, HardDrive, RefreshCw, Activity, Terminal, Layers } from "lucide-react";
import { cn } from "@/lib/utils";

function fmtBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  }
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function getUsageColor(percent: number): string {
  if (percent >= 85) return "bg-destructive";
  if (percent >= 65) return "bg-amber-500";
  return "bg-emerald-500";
}

export function SystemResourceMonitor({ compact = false }: { compact?: boolean }) {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchMetrics = useCallback(async () => {
    try {
      const data = await api.getSystemResources();
      setMetrics(data);
    } catch (e) {
      console.error("Failed to fetch system resources:", e);
    }
  }, []);

  const handleManualRefresh = async () => {
    setLoading(true);
    await fetchMetrics();
    setLoading(false);
  };

  useEffect(() => {
    fetchMetrics();
    if (autoRefresh) {
      timerRef.current = setInterval(fetchMetrics, 5000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [fetchMetrics, autoRefresh]);

  const cpuPct = metrics ? Math.round(metrics.cpuPercent) : 0;
  const memPct = metrics ? Math.round(metrics.memoryUsedPercent) : 0;

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              Host System Resources
            </h3>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Real-time CPU, RAM, and active AI agent process telemetry
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className={cn("h-7 px-2.5 text-xs", autoRefresh && "bg-muted text-primary font-medium")}
            onClick={() => setAutoRefresh((prev) => !prev)}
          >
            {autoRefresh ? "Live (5s)" : "Paused"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 w-7 p-0"
            onClick={handleManualRefresh}
            disabled={loading}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* CPU Gauge */}
        <div className="rounded-lg border border-border/60 bg-muted/20 p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <Cpu className="h-3.5 w-3.5 text-primary" />
              <span>CPU Usage</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-semibold tabular-nums text-foreground">{cpuPct}%</span>
              {metrics && (
                <span className="text-[11px] text-muted-foreground">({metrics.cpuCount} cores)</span>
              )}
            </div>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full rounded-full transition-all duration-500", getUsageColor(cpuPct))}
              style={{ width: `${Math.min(100, Math.max(0, cpuPct))}%` }}
            />
          </div>
        </div>

        {/* RAM Gauge */}
        <div className="rounded-lg border border-border/60 bg-muted/20 p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <HardDrive className="h-3.5 w-3.5 text-primary" />
              <span>Memory (RAM)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-semibold tabular-nums text-foreground">{memPct}%</span>
              {metrics && (
                <span className="text-[11px] text-muted-foreground">
                  ({fmtBytes(metrics.memoryUsedBytes)} / {fmtBytes(metrics.memoryTotalBytes)})
                </span>
              )}
            </div>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full rounded-full transition-all duration-500", getUsageColor(memPct))}
              style={{ width: `${Math.min(100, Math.max(0, memPct))}%` }}
            />
          </div>
        </div>
      </div>

      {!compact && metrics && metrics.agentProcesses.length > 0 && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 font-medium text-muted-foreground">
              <Terminal className="h-3.5 w-3.5" />
              <span>Active Agent & Dev Processes</span>
            </div>
            <Badge variant="outline" className="text-[10px] font-mono">
              {metrics.agentProcesses.length} running
            </Badge>
          </div>

          <div className="rounded-lg border border-border/60 divide-y divide-border/40 overflow-hidden bg-muted/10 text-xs">
            <div className="grid grid-cols-12 px-3 py-1.5 font-medium text-[11px] text-muted-foreground bg-muted/30">
              <div className="col-span-6">Process Name</div>
              <div className="col-span-2 text-right">PID</div>
              <div className="col-span-2 text-right">CPU %</div>
              <div className="col-span-2 text-right">RAM</div>
            </div>
            {metrics.agentProcesses.map((p) => (
              <div key={p.pid} className="grid grid-cols-12 px-3 py-1.5 items-center hover:bg-muted/20">
                <div className="col-span-6 font-mono font-medium truncate text-foreground flex items-center gap-1.5">
                  <Layers className="h-3 w-3 text-muted-foreground shrink-0" />
                  <span>{p.name}</span>
                </div>
                <div className="col-span-2 text-right font-mono text-[11px] text-muted-foreground">
                  {p.pid}
                </div>
                <div className="col-span-2 text-right font-mono tabular-nums text-foreground">
                  {p.cpuPercent.toFixed(1)}%
                </div>
                <div className="col-span-2 text-right font-mono tabular-nums text-muted-foreground">
                  {fmtBytes(p.memoryBytes)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
