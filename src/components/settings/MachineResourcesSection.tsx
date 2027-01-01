import { useEffect, useState, useCallback, useMemo } from "react";
import { api, type SystemMetrics } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  RefreshCw,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Terminal,
} from "lucide-react";
import { cn } from "@/lib/utils";

function fmtBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function fmtCpu(cpu: number): string {
  if (cpu < 0.1) return "0.0%";
  return `${cpu.toFixed(1)}%`;
}

interface Sample {
  time: number;
  cpu: number;
  memBytes: number;
}

/** Smooth SVG sparkline matching Superset's resource curve */
function SparklineCard({
  title,
  currentValue,
  samples,
  dataKey,
  strokeColor,
  fillColor,
}: {
  title: string;
  currentValue: string;
  samples: Sample[];
  dataKey: "cpu" | "memBytes";
  strokeColor: string;
  fillColor: string;
}) {
  const points = useMemo(() => {
    if (samples.length < 2) return "";
    const values = samples.map((s) => s[dataKey]);
    const max = Math.max(...values, 1);
    const min = 0;
    const range = max - min;
    const width = 450;
    const height = 90;

    const coords = values.map((v, i) => {
      const x = (i / (samples.length - 1)) * width;
      const y = height - ((v - min) / range) * (height - 15) - 8;
      return [x, y];
    });

    // Create smoothed SVG path with cubic bezier approximation
    let d = `M ${coords[0][0]},${coords[0][1]}`;
    for (let i = 1; i < coords.length; i++) {
      const [x0, y0] = coords[i - 1];
      const [x1, y1] = coords[i];
      const mx = (x0 + x1) / 2;
      d += ` C ${mx},${y0} ${mx},${y1} ${x1},${y1}`;
    }
    return d;
  }, [samples, dataKey]);

  const areaPath = useMemo(() => {
    if (!points) return "";
    const width = 450;
    const height = 90;
    return `${points} L ${width},${height} L 0,${height} Z`;
  }, [points]);

  return (
    <div className="rounded-xl border border-border/80 bg-card p-4 shadow-xs flex flex-col justify-between overflow-hidden relative">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-muted-foreground font-medium">{title}</span>
        <span className="text-base font-semibold font-mono tracking-tight text-foreground">
          {currentValue}
        </span>
      </div>

      <div className="h-24 w-full relative mt-2">
        <svg
          viewBox="0 0 450 90"
          className="w-full h-full overflow-visible"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={`grad-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={fillColor} stopOpacity="0.45" />
              <stop offset="100%" stopColor={fillColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {areaPath && (
            <path
              d={areaPath}
              fill={`url(#grad-${dataKey})`}
              className="transition-all duration-300"
            />
          )}
          {points && (
            <path
              d={points}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="transition-all duration-300"
            />
          )}
        </svg>
      </div>
    </div>
  );
}

function MemoryShareBar({ value, max }: { value: number; max: number }) {
  const percent = max > 0 ? Math.min(100, Math.max(1, (value / max) * 100)) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted/60">
      <div
        className="h-full rounded-full bg-foreground/45 transition-all duration-300"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

export function MachineResourcesSection() {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [loading, setLoading] = useState(false);
  const [sortOption, setSortOption] = useState<"memory" | "cpu" | "name">("memory");
  const [collapsedWorkspaces, setCollapsedWorkspaces] = useState<Record<string, boolean>>({});
  const [samples, setSamples] = useState<Sample[]>([]);

  const fetchMetrics = useCallback(async () => {
    try {
      const data = await api.getSystemResources();
      setMetrics(data);

      setSamples((prev) => {
        const next = [
          ...prev,
          {
            time: Date.now(),
            cpu: data.app.totalCpu,
            memBytes: data.app.totalMemoryBytes,
          },
        ];
        // Keep last 30 samples (representing last 5 minutes at ~2-5s intervals)
        return next.slice(-30);
      });
    } catch (e) {
      console.error("Failed to fetch machine resources:", e);
    }
  }, []);

  const handleManualRefresh = async () => {
    setLoading(true);
    await fetchMetrics();
    setLoading(false);
  };

  useEffect(() => {
    fetchMetrics();
    const interval = setInterval(fetchMetrics, 2000);
    return () => clearInterval(interval);
  }, [fetchMetrics]);

  const toggleWorkspace = (id: string) => {
    setCollapsedWorkspaces((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const sortedWorkspaces = useMemo(() => {
    if (!metrics) return [];
    const list = [...metrics.workspaces];
    if (sortOption === "memory") {
      list.sort((a, b) => b.memoryBytes - a.memoryBytes);
    } else if (sortOption === "cpu") {
      list.sort((a, b) => b.cpuPercent - a.cpuPercent);
    } else {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [metrics, sortOption]);

  if (!metrics) {
    return (
      <div className="flex h-64 items-center justify-center text-xs text-muted-foreground">
        <RefreshCw className="h-4 w-4 animate-spin mr-2" />
        Measuring machine resources...
      </div>
    );
  }

  const hostTotal = metrics.memoryTotalBytes;
  const appTotalMem = metrics.app.totalMemoryBytes;
  const hostUsed = metrics.memoryUsedBytes;
  const otherAppsMem = Math.max(0, hostUsed - appTotalMem);
  const freeMem = metrics.memoryAvailableBytes;

  const appPct = hostTotal > 0 ? (appTotalMem / hostTotal) * 100 : 0;
  const otherPct = hostTotal > 0 ? (otherAppsMem / hostTotal) * 100 : 0;
  const freePct = hostTotal > 0 ? (freeMem / hostTotal) * 100 : 0;

  return (
    <div className="flex flex-col gap-4 max-w-5xl">
      {/* Top Bar with Live Indicator & Sorting */}
      <div className="flex items-center justify-end gap-3 pb-1">
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <span>Live</span>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5 font-normal">
              <SlidersHorizontal className="h-3 w-3" />
              <span className="capitalize">{sortOption}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup
              value={sortOption}
              onValueChange={(v) => setSortOption(v as any)}
            >
              <DropdownMenuRadioItem value="memory">Memory</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="cpu">CPU</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="name">Name</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          variant="outline"
          size="sm"
          className="h-7 w-7 p-0"
          onClick={handleManualRefresh}
          disabled={loading}
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
        </Button>
      </div>

      {/* Overview Stats Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-x-4 gap-y-2 border-y border-border/80 py-3 text-xs">
        <div className="flex flex-col">
          <span className="text-[11px] text-muted-foreground truncate">SuperConsole CPU</span>
          <span className="text-sm font-semibold font-mono tabular-nums text-foreground mt-0.5">
            {fmtCpu(metrics.app.totalCpu)}
          </span>
        </div>
        <div className="flex flex-col">
          <span className="text-[11px] text-muted-foreground truncate">SuperConsole memory</span>
          <span className="text-sm font-semibold font-mono tabular-nums text-foreground mt-0.5">
            {fmtBytes(appTotalMem)}
          </span>
        </div>
        <div className="flex flex-col">
          <span className="text-[11px] text-muted-foreground truncate">System RAM share</span>
          <span className="text-sm font-semibold font-mono tabular-nums text-foreground mt-0.5">
            {metrics.systemRamSharePercent.toFixed(1)}%
          </span>
        </div>
        <div className="flex flex-col">
          <span className="text-[11px] text-muted-foreground truncate">System memory</span>
          <span className="text-sm font-semibold font-mono tabular-nums text-foreground mt-0.5">
            {fmtBytes(hostUsed)} · {metrics.memoryUsedPercent.toFixed(0)}%
          </span>
        </div>
        <div className="flex flex-col">
          <span className="text-[11px] text-muted-foreground truncate">CPU cores</span>
          <span className="text-sm font-semibold font-mono tabular-nums text-foreground mt-0.5">
            {metrics.cpuCount}
          </span>
        </div>
        <div className="flex flex-col">
          <span className="text-[11px] text-muted-foreground truncate">Load (1 m)</span>
          <span className="text-sm font-semibold font-mono tabular-nums text-foreground mt-0.5">
            {metrics.loadAverage1m.toFixed(2)}
          </span>
        </div>
      </div>

      {/* System RAM Composition Bar */}
      <div className="space-y-1.5">
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted/60">
          <div
            className="h-full bg-rose-500/85 transition-all duration-300"
            style={{ width: `${Math.max(appPct, 1.5)}%` }}
            title={`SuperConsole: ${fmtBytes(appTotalMem)}`}
          />
          <div
            className="h-full bg-muted-foreground/45 transition-all duration-300"
            style={{ width: `${otherPct}%` }}
            title={`Other apps: ${fmtBytes(otherAppsMem)}`}
          />
          <div
            className="h-full bg-muted transition-all duration-300"
            style={{ width: `${freePct}%` }}
            title={`Free: ${fmtBytes(freeMem)}`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500/85" />
            <span>SuperConsole</span>
            <span className="font-mono text-foreground font-medium">{fmtBytes(appTotalMem)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-muted-foreground/45" />
            <span>Other apps</span>
            <span className="font-mono text-foreground font-medium">{fmtBytes(otherAppsMem)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-muted" />
            <span>Free</span>
            <span className="font-mono text-foreground font-medium">{fmtBytes(freeMem)}</span>
          </div>
        </div>
      </div>

      {/* Sparkline Cards (last 5 min) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-1">
        <SparklineCard
          title="SuperConsole CPU · last 5 min"
          currentValue={fmtCpu(metrics.app.totalCpu)}
          samples={samples}
          dataKey="cpu"
          strokeColor="#f43f5e"
          fillColor="#f43f5e"
        />
        <SparklineCard
          title="SuperConsole memory · last 5 min"
          currentValue={fmtBytes(appTotalMem)}
          samples={samples}
          dataKey="memBytes"
          strokeColor="#84cc16"
          fillColor="#84cc16"
        />
      </div>

      {/* Process Table matching Superset */}
      <div className="rounded-xl border border-border/80 overflow-hidden bg-card shadow-xs mt-1">
        <div className="grid grid-cols-12 px-4 py-2 border-b border-border/60 bg-muted/30 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <div className="col-span-6">Process</div>
          <div className="col-span-2 text-right">CPU</div>
          <div className="col-span-2 text-right">Memory</div>
          <div className="col-span-2 text-right">Memory share</div>
        </div>

        {/* SuperConsole app main row */}
        <div className="divide-y divide-border/40 text-xs">
          <div className="grid grid-cols-12 px-4 py-2.5 items-center font-medium bg-muted/15">
            <div className="col-span-6 flex items-center gap-2 text-foreground font-semibold">
              <CircleDot className="h-3.5 w-3.5 text-rose-500" />
              <span>SuperConsole app</span>
            </div>
            <div className="col-span-2 text-right font-mono tabular-nums text-foreground">
              {fmtCpu(metrics.app.totalCpu)}
            </div>
            <div className="col-span-2 text-right font-mono tabular-nums text-foreground">
              {fmtBytes(metrics.app.totalMemoryBytes)}
            </div>
            <div className="col-span-2 flex items-center justify-end pl-3">
              <MemoryShareBar value={metrics.app.totalMemoryBytes} max={appTotalMem} />
            </div>
          </div>

          {/* Subprocesses: Main, Renderer, Other */}
          <div className="grid grid-cols-12 px-4 py-2 items-center text-muted-foreground hover:bg-muted/10">
            <div className="col-span-6 pl-6 flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-border" />
              <span>Main</span>
            </div>
            <div className="col-span-2 text-right font-mono tabular-nums">
              {fmtCpu(metrics.app.main.cpuPercent)}
            </div>
            <div className="col-span-2 text-right font-mono tabular-nums">
              {fmtBytes(metrics.app.main.memoryBytes)}
            </div>
            <div className="col-span-2 flex items-center justify-end pl-3">
              <MemoryShareBar value={metrics.app.main.memoryBytes} max={appTotalMem} />
            </div>
          </div>

          <div className="grid grid-cols-12 px-4 py-2 items-center text-muted-foreground hover:bg-muted/10">
            <div className="col-span-6 pl-6 flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-border" />
              <span>Renderer</span>
            </div>
            <div className="col-span-2 text-right font-mono tabular-nums">
              {fmtCpu(metrics.app.renderer.cpuPercent)}
            </div>
            <div className="col-span-2 text-right font-mono tabular-nums">
              {fmtBytes(metrics.app.renderer.memoryBytes)}
            </div>
            <div className="col-span-2 flex items-center justify-end pl-3">
              <MemoryShareBar value={metrics.app.renderer.memoryBytes} max={appTotalMem} />
            </div>
          </div>

          <div className="grid grid-cols-12 px-4 py-2 items-center text-muted-foreground hover:bg-muted/10">
            <div className="col-span-6 pl-6 flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-border" />
              <span>Other (PTY & Helpers)</span>
            </div>
            <div className="col-span-2 text-right font-mono tabular-nums">
              {fmtCpu(metrics.app.other.cpuPercent)}
            </div>
            <div className="col-span-2 text-right font-mono tabular-nums">
              {fmtBytes(metrics.app.other.memoryBytes)}
            </div>
            <div className="col-span-2 flex items-center justify-end pl-3">
              <MemoryShareBar value={metrics.app.other.memoryBytes} max={appTotalMem} />
            </div>
          </div>

          {/* Collapsible Workspaces / Active Agent Sessions */}
          {sortedWorkspaces.length > 0 && (
            <div className="pt-2">
              <div className="grid grid-cols-12 px-4 py-2 items-center font-medium bg-muted/20 border-t border-border/40">
                <div className="col-span-6 flex items-center gap-2 text-foreground font-semibold">
                  <Terminal className="h-3.5 w-3.5 text-primary" />
                  <span>Workspaces & Active Sessions</span>
                </div>
                <div className="col-span-2 text-right font-mono tabular-nums text-foreground">
                  {fmtCpu(sortedWorkspaces.reduce((acc, w) => acc + w.cpuPercent, 0))}
                </div>
                <div className="col-span-2 text-right font-mono tabular-nums text-foreground">
                  {fmtBytes(sortedWorkspaces.reduce((acc, w) => acc + w.memoryBytes, 0))}
                </div>
                <div className="col-span-2 flex items-center justify-end pl-3">
                  <MemoryShareBar
                    value={sortedWorkspaces.reduce((acc, w) => acc + w.memoryBytes, 0)}
                    max={hostUsed}
                  />
                </div>
              </div>

              {sortedWorkspaces.map((ws) => {
                const isCollapsed = collapsedWorkspaces[ws.id];
                return (
                  <div key={ws.id} className="border-t border-border/30">
                    <button
                      type="button"
                      onClick={() => toggleWorkspace(ws.id)}
                      className="w-full grid grid-cols-12 px-4 py-2 items-center text-left hover:bg-muted/15 transition-colors"
                    >
                      <div className="col-span-6 flex items-center gap-1.5 pl-2 text-foreground font-medium truncate">
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        )}
                        <span className="truncate">{ws.title}</span>
                      </div>
                      <div className="col-span-2 text-right font-mono tabular-nums text-muted-foreground">
                        {fmtCpu(ws.cpuPercent)}
                      </div>
                      <div className="col-span-2 text-right font-mono tabular-nums text-muted-foreground">
                        {fmtBytes(ws.memoryBytes)}
                      </div>
                      <div className="col-span-2 flex items-center justify-end pl-3">
                        <MemoryShareBar value={ws.memoryBytes} max={hostUsed} />
                      </div>
                    </button>

                    {!isCollapsed && ws.subtasks.map((task) => (
                      <div
                        key={task.pid}
                        className="grid grid-cols-12 px-4 py-1.5 items-center text-[11px] text-muted-foreground/80 pl-8 bg-muted/5 hover:bg-muted/10"
                      >
                        <div className="col-span-6 flex items-center gap-2 font-mono truncate">
                          <span className="h-1 w-1 rounded-full bg-muted-foreground" />
                          <span className="truncate">{task.name} (PID {task.pid})</span>
                        </div>
                        <div className="col-span-2 text-right font-mono tabular-nums">
                          {fmtCpu(task.cpuPercent)}
                        </div>
                        <div className="col-span-2 text-right font-mono tabular-nums">
                          {fmtBytes(task.memoryBytes)}
                        </div>
                        <div className="col-span-2 flex items-center justify-end pl-3">
                          <MemoryShareBar value={task.memoryBytes} max={hostUsed} />
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
