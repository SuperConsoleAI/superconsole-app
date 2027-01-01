import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  CalendarClock,
  Copy,
  History,
  Loader2,
  MoreVertical,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { api, type Job, type SessionFeedItem, type Workspace } from "@/lib/api";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface MobileTasksViewProps {
  workspace?: Workspace;
  onOpenCreateTask: () => void;
  onEditTask: (job: Job) => void;
  onResumeSession?: (workspaceId: number, cli: string, sessionId: string) => void;
}

function parseUtc(s: string | null): Date | null {
  if (!s) return null;
  const d = new Date(s.replace(" ", "T") + "Z");
  return isNaN(d.getTime()) ? null : d;
}

function fmtRelative(s: string | null): string {
  const d = parseUtc(s);
  if (!d) return "";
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

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function fmtCronHuman(cron: string): string {
  if (!cron || cron === "manual") return "Manual";
  const p = cron.trim().split(/\s+/);
  if (p.length !== 5) return cron;
  const [m, h, dom, , dow] = p;
  if (dom !== "*") return cron;
  const hh = parseInt(h, 10);
  const mm = parseInt(m, 10);
  const pad = (n: number) => String(n).padStart(2, "0");
  const time = isNaN(hh) ? "" : ` at ${pad(hh)}:${pad(mm)}`;
  if (h === "*") return "Every hour";
  if (dow === "*") return `Daily${time}`;
  if (dow === "1-5") return `Weekdays${time}`;
  const d = parseInt(dow, 10);
  return `${WEEKDAY_SHORT[d] ?? dow}s${time}`;
}

export function MobileTasksView({
  workspace,
  onOpenCreateTask,
  onEditTask,
  onResumeSession,
}: MobileTasksViewProps) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [runningJobId, setRunningJobId] = useState<number | null>(null);
  const [expandedJobId, setExpandedJobId] = useState<number | null>(null);
  const [jobSessions, setJobSessions] = useState<Record<number, SessionFeedItem[] | "loading">>({});
  const [activeMenuId, setActiveMenuId] = useState<number | null>(null);

  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);

  const startLongPress = (id: number) => {
    cancelLongPress();
    longPressTimerRef.current = setTimeout(() => {
      setActiveMenuId(id);
    }, 500);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const fetchJobs = useCallback(async () => {
    if (!workspace?.id) return;
    setLoading(true);
    try {
      const list = await api.listJobs(workspace.id);
      // Strictly isolate tasks to the selected workspace
      setJobs((list || []).filter((j) => !j.workspace_id || j.workspace_id === workspace.id));
    } catch (err) {
      console.warn("Failed to fetch jobs in MobileTasksView:", err);
    } finally {
      setLoading(false);
    }
  }, [workspace?.id]);

  useEffect(() => {
    setJobs([]);
    fetchJobs();
    const handleRefresh = () => fetchJobs();
    window.addEventListener("tasks-refresh", handleRefresh);
    return () => window.removeEventListener("tasks-refresh", handleRefresh);
  }, [fetchJobs]);

  const handleRunNow = async (job: Job) => {
    setRunningJobId(job.id);
    try {
      await api.runJobNow(job.id);
      await fetchJobs();
      window.dispatchEvent(new CustomEvent("tasks-refresh"));
    } catch (err) {
      console.warn("Failed to run task:", err);
    } finally {
      setRunningJobId(null);
    }
  };

  const handleDelete = async (jobId: number) => {
    try {
      await api.deleteJob(jobId);
      await fetchJobs();
      window.dispatchEvent(new CustomEvent("tasks-refresh"));
    } catch (err) {
      console.warn("Failed to delete task:", err);
    }
  };

  const toggleExpand = (jobId: number) => {
    if (expandedJobId === jobId) {
      setExpandedJobId(null);
      return;
    }
    setExpandedJobId(jobId);
    if (jobSessions[jobId] === undefined) {
      setJobSessions((prev) => ({ ...prev, [jobId]: "loading" }));
      api.listJobSessions(jobId)
        .then((list) => setJobSessions((prev) => ({ ...prev, [jobId]: list })))
        .catch(() => setJobSessions((prev) => ({ ...prev, [jobId]: [] })));
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredJobs = useMemo(() => {
    if (!q) return jobs;
    return jobs.filter(
      (j) =>
        (j.name || "").toLowerCase().includes(q) ||
        (j.command || "").toLowerCase().includes(q) ||
        (j.schedule || "").toLowerCase().includes(q)
    );
  }, [jobs, q]);

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">
      {/* Top Bar: Search + [+ Task] + Refresh in ONE horizontal row (no bottom divider) */}
      <div className="p-2.5 bg-card/50 shrink-0 flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tasks..."
            className="h-8 w-full pl-8 pr-2.5 text-xs bg-background/80 border-input rounded-md"
          />
        </div>

        {/* [+] Button (icon only) */}
        <Button
          size="sm"
          onClick={onOpenCreateTask}
          className="h-8 w-8 p-0 text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 rounded-md cursor-pointer shrink-0 flex items-center justify-center"
          title="Create Task"
        >
          <Plus className="h-4 w-4" />
        </Button>

        {/* Refresh Icon */}
        <button
          type="button"
          onClick={fetchJobs}
          disabled={loading}
          className="h-8 w-8 rounded-md border border-input bg-background flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0 cursor-pointer"
          title="Refresh Tasks"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
        </button>
      </div>

      {/* Task List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 no-scrollbar">
        {filteredJobs.length === 0 ? (
          <div className="py-12 px-4 rounded-xl border border-dashed border-border text-center flex flex-col items-center justify-center">
            <CalendarClock className="h-8 w-8 text-muted-foreground/60 mb-2" strokeWidth={1.5} />
            <h4 className="text-xs font-semibold text-foreground mb-1">
              {searchQuery ? "No matching tasks found" : "No tasks in this workspace"}
            </h4>
            <p className="text-[11px] text-muted-foreground max-w-[220px] mb-3">
              {searchQuery
                ? "Try adjusting your search query."
                : "Create automated scheduled jobs or on-demand pipelines."}
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={onOpenCreateTask}
              className="h-7 text-xs gap-1.5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Task
            </Button>
          </div>
        ) : (
          filteredJobs.map((job) => {
            const isCli = job.run_mode !== "chat";
            let runnerName = isCli ? "CLI" : "Chat";
            try {
              if (job.run_config) {
                const parsed = typeof job.run_config === "string" ? JSON.parse(job.run_config) : job.run_config;
                if (parsed.cli) runnerName = parsed.cli;
              }
            } catch {}

            const isRunning = runningJobId === job.id;
            const isExpanded = expandedJobId === job.id;
            const sessions = jobSessions[job.id];

            return (
              <div
                key={job.id}
                onTouchStart={() => startLongPress(job.id)}
                onTouchEnd={cancelLongPress}
                onTouchMove={cancelLongPress}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setActiveMenuId(job.id);
                }}
                className="rounded-xl border border-border bg-card/60 p-3 hover:border-border/80 transition-all space-y-2 shadow-xs select-none"
              >
                {/* Main Task Item Row */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="shrink-0">
                      {isCli ? (
                        <PresetIcon preset={runnerName} className="h-4 w-4" />
                      ) : (
                        <ProviderIcon provider="google" className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-foreground truncate">
                          {job.name || job.command}
                        </span>
                        <Badge variant="outline" className="text-[9px] px-1.5 py-0 font-normal">
                          {fmtCronHuman(job.schedule)}
                        </Badge>
                      </div>

                      {/* Status row: Ran X ago / Running under task title */}
                      <div className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground mt-0.5">
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full shrink-0",
                            isRunning
                              ? "bg-amber-400 animate-pulse"
                              : job.last_run
                              ? "bg-emerald-500"
                              : "bg-neutral-500"
                          )}
                        />
                        <span className="truncate">
                          {isRunning
                            ? "Running..."
                            : job.last_run
                            ? `Ran ${fmtRelative(job.last_run)}`
                            : "Never run"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions: Play button to run now + Long press dropdown */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRunNow(job)}
                      disabled={isRunning}
                      className="h-7 w-7 rounded-md bg-primary/10 text-primary hover:bg-primary/20 flex items-center justify-center transition-colors cursor-pointer"
                      title="Run Task Now"
                    >
                      {isRunning ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                    </button>

                    {/* Long press / More dropdown menu */}
                    <DropdownMenu
                      open={activeMenuId === job.id}
                      onOpenChange={(open) => setActiveMenuId(open ? job.id : null)}
                    >
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="h-7 w-7 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
                          title="Task options"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44 bg-card border-border">
                        <DropdownMenuItem
                          onClick={() => handleRunNow(job)}
                          disabled={isRunning}
                          className="text-xs gap-2 cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5 text-primary" />
                          <span>Run Task Now</span>
                        </DropdownMenuItem>

                        <DropdownMenuItem
                          onClick={() => onEditTask(job)}
                          className="text-xs gap-2 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Edit Task</span>
                        </DropdownMenuItem>

                        <DropdownMenuItem
                          onClick={() => toggleExpand(job.id)}
                          className="text-xs gap-2 cursor-pointer"
                        >
                          <History className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{isExpanded ? "Hide History" : "View History"}</span>
                        </DropdownMenuItem>

                        <DropdownMenuItem
                          onClick={() => {
                            navigator.clipboard.writeText(job.command);
                          }}
                          className="text-xs gap-2 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Copy Command</span>
                        </DropdownMenuItem>

                        <DropdownMenuSeparator />

                        <DropdownMenuItem
                          onClick={() => handleDelete(job.id)}
                          variant="destructive"
                          className="text-xs gap-2 cursor-pointer text-destructive focus:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete Task</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {/* Expanded Session Run History (shown when toggled via menu) */}
                {isExpanded && (
                  <div className="pt-2 border-t border-border/50 space-y-1.5 animate-in fade-in-50 duration-150">
                    <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block">
                      Execution History
                    </span>
                    {sessions === "loading" ? (
                      <div className="py-2 text-center text-xs text-muted-foreground flex items-center justify-center gap-1.5">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>Loading runs...</span>
                      </div>
                    ) : !sessions || sessions.length === 0 ? (
                      <p className="text-[10px] text-muted-foreground py-1">No recorded runs yet.</p>
                    ) : (
                      sessions.slice(0, 5).map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between bg-muted/30 px-2 py-1.5 rounded-md text-[11px]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                            <span className="truncate text-foreground font-mono">
                              {s.last_message_preview || s.cli}
                            </span>
                            <span className="text-muted-foreground text-[10px]">
                              {fmtRelative(s.updated_at)}
                            </span>
                          </div>
                          {onResumeSession && (
                            <button
                              type="button"
                              onClick={() => onResumeSession(s.workspace_id, s.cli, s.resume_id)}
                              className="text-primary hover:underline text-[10px] font-medium shrink-0 ml-2"
                            >
                              View →
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
