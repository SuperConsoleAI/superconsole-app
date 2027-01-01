import { useState, useEffect, useCallback } from "react";
import {
  X,
  Plus,
  Play,
  Trash2,
  CalendarClock,
  Check,
  Loader2,
  MessageSquare,
  Clock,
  RefreshCw,
} from "lucide-react";
import { api, type Job, type Workspace } from "@/lib/api";
import { PresetIcon } from "@/components/PresetIcon";
import { cn } from "@/lib/utils";
import { useAppleSheetDrag, SheetGrabHandle } from "./MobileBottomSheet";

interface MobileTasksSheetProps {
  isOpen: boolean;
  onClose: () => void;
  workspace?: Workspace;
  onTaskTriggered?: (job: Job) => void;
}

function formatRelativeTime(dateStr?: string | null): string {
  if (!dateStr) return "Never";
  try {
    const date = new Date(dateStr.replace(" ", "T") + "Z");
    if (isNaN(date.getTime())) return dateStr;
    const diffMs = Date.now() - date.getTime();
    if (diffMs < 0) return "Just now";
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return "Just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    return `${diffDay}d ago`;
  } catch {
    return dateStr;
  }
}

export function MobileTasksSheet({
  isOpen,
  onClose,
  workspace,
  onTaskTriggered,
}: MobileTasksSheetProps) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [runningJobId, setRunningJobId] = useState<number | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const { toggleExpanded, handleProps, sheetStyle } = useAppleSheetDrag({
    onClose,
    compactHeight: "65vh",
    expandedHeight: "90vh",
  });

  // New task form state
  const [taskName, setTaskName] = useState("");
  const [taskCommand, setTaskCommand] = useState("");
  const [taskSchedule, setTaskSchedule] = useState("manual");
  const [taskRunner, setTaskRunner] = useState<"chat" | "cli">("cli");
  const [taskCli, setTaskCli] = useState("antigravity");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchJobs = useCallback(async () => {
    if (!workspace?.id) return;
    setLoading(true);
    try {
      const list = await api.listJobs(workspace.id);
      setJobs(list || []);
    } catch (err) {
      console.warn("Failed to fetch jobs in MobileTasksSheet:", err);
    } finally {
      setLoading(false);
    }
  }, [workspace?.id]);

  useEffect(() => {
    if (isOpen) {
      fetchJobs();
      setShowAddForm(false);
    }
  }, [isOpen, fetchJobs]);

  const handleRunNow = async (job: Job) => {
    setRunningJobId(job.id);
    try {
      await api.runJobNow(job.id);
      onTaskTriggered?.(job);
      await fetchJobs();
    } catch (err) {
      console.warn("Failed to run job now:", err);
    } finally {
      setRunningJobId(null);
    }
  };

  const handleDelete = async (jobId: number) => {
    try {
      await api.deleteJob(jobId);
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
    } catch (err) {
      console.warn("Failed to delete job:", err);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace?.id || !taskName.trim() || !taskCommand.trim()) return;

    setIsSubmitting(true);
    try {
      await api.addJob(
        workspace.id,
        taskName.trim(),
        taskCommand.trim(),
        taskSchedule,
        {
          runMode: taskRunner,
          runConfig: JSON.stringify({ cli: taskCli }),
          triggerType: "manual",
        }
      );
      setTaskName("");
      setTaskCommand("");
      setShowAddForm(false);
      await fetchJobs();
    } catch (err) {
      console.warn("Failed to create task:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm transition-opacity"
      onClick={onClose}
    >
      <div
        style={sheetStyle}
        className="relative z-10 w-[calc(100%-0.5rem)] max-w-lg mx-auto mb-0 rounded-t-3xl rounded-b-none border-t border-x border-b-0 border-border/40 bg-card pb-6 shadow-2xl animate-in slide-in-from-bottom duration-200 text-card-foreground flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Apple Grab Pill Handle line */}
        <SheetGrabHandle handleProps={handleProps} onToggleExpanded={toggleExpanded} />

        <div className="px-2 flex-1 flex flex-col overflow-hidden">
          {/* Header (No divider, no X icon) */}
        <div className="flex items-center justify-between pb-3 px-1 shrink-0">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-primary" />
            <div>
              <h3 className="text-sm font-semibold tracking-tight text-white flex items-center gap-2">
                Workspace Tasks
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-neutral-800 text-neutral-400 font-mono">
                  {jobs.length}
                </span>
              </h3>
              <p className="text-[10px] text-neutral-500 font-mono">
                Project: {workspace?.name || "Workspace"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={fetchJobs}
              disabled={loading}
              className="p-1 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin text-primary")} />
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(!showAddForm)}
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30 transition-colors cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              <span>New Task</span>
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto no-scrollbar py-3 space-y-3">
          {/* Add Task Form Drawer */}
          {showAddForm && (
            <form
              onSubmit={handleCreateTask}
              className="p-3 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3 animate-in fade-in duration-150"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Create Background Task</span>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="text-neutral-500 hover:text-neutral-300"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div>
                <label className="text-[10px] font-mono uppercase text-neutral-500 block mb-1">
                  Task Name
                </label>
                <input
                  type="text"
                  value={taskName}
                  onChange={(e) => setTaskName(e.target.value)}
                  placeholder="e.g. Audit dependencies & build"
                  className="w-full px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-primary"
                  required
                />
              </div>

              <div>
                <label className="text-[10px] font-mono uppercase text-neutral-500 block mb-1">
                  Command / Prompt
                </label>
                <textarea
                  value={taskCommand}
                  onChange={(e) => setTaskCommand(e.target.value)}
                  placeholder="e.g. Run tests and report any failed suites..."
                  rows={2}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-primary resize-none font-mono"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-mono uppercase text-neutral-500 block mb-1">
                    Schedule
                  </label>
                  <select
                    value={taskSchedule}
                    onChange={(e) => setTaskSchedule(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-neutral-200 focus:outline-none font-mono"
                  >
                    <option value="manual">Manual (On-demand)</option>
                    <option value="0 * * * *">Every Hour</option>
                    <option value="0 9 * * *">Daily at 09:00</option>
                    <option value="0 9 * * 1">Every Monday</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-mono uppercase text-neutral-500 block mb-1">
                    Runner
                  </label>
                  <select
                    value={taskRunner === "chat" ? "chat" : taskCli}
                    onChange={(e) => {
                      if (e.target.value === "chat") {
                        setTaskRunner("chat");
                      } else {
                        setTaskRunner("cli");
                        setTaskCli(e.target.value);
                      }
                    }}
                    className="w-full px-2 py-1.5 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-neutral-200 focus:outline-none font-mono"
                  >
                    <option value="antigravity">Antigravity CLI</option>
                    <option value="claude">Claude Code</option>
                    <option value="codex">Codex CLI</option>
                    <option value="chat">Native Chat</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !taskName.trim() || !taskCommand.trim()}
                className="w-full py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                <span>Save Task</span>
              </button>
            </form>
          )}

          {/* Jobs List */}
          {loading && jobs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-neutral-500 space-y-2">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <p className="text-xs">Loading workspace tasks…</p>
            </div>
          ) : jobs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-neutral-500 space-y-2 px-4">
              <CalendarClock className="h-8 w-8 text-neutral-600 mb-1" />
              <p className="text-xs font-medium text-neutral-300">No scheduled tasks yet</p>
              <p className="text-[11px] text-neutral-500 max-w-xs">
                Create background tasks or on-demand automated scripts for this workspace.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {jobs.map((job) => {
                const isRunning = runningJobId === job.id;
                const isChat = job.run_mode === "chat";
                let cliName = "antigravity";
                try {
                  if (job.run_config) {
                    const parsed = typeof job.run_config === "string" ? JSON.parse(job.run_config) : job.run_config;
                    if (parsed.cli) cliName = parsed.cli;
                  }
                } catch {}

                return (
                  <div
                    key={job.id}
                    className="p-3 rounded-2xl bg-neutral-950/70 border border-neutral-800/80 hover:border-neutral-700/80 transition-all space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {isChat ? (
                          <MessageSquare className="h-4 w-4 text-primary shrink-0" />
                        ) : (
                          <PresetIcon preset={cliName} className="h-4 w-4 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <h4 className="text-xs font-semibold text-neutral-100 truncate">
                            {job.name || job.command}
                          </h4>
                          <div className="flex items-center gap-2 text-[10px] text-neutral-500 font-mono mt-0.5">
                            <span className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-400">
                              {job.schedule === "manual" ? "Manual" : job.schedule}
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Clock className="h-2.5 w-2.5" />
                              {formatRelativeTime(job.last_run)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRunNow(job)}
                          disabled={isRunning}
                          className={cn(
                            "flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                            isRunning
                              ? "bg-neutral-800 text-neutral-400"
                              : "bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-600/30"
                          )}
                          title="Run task now"
                        >
                          {isRunning ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Play className="h-3 w-3 fill-emerald-400 text-emerald-400" />
                          )}
                          <span>{isRunning ? "Running" : "Run"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(job.id)}
                          className="p-1.5 rounded-lg text-neutral-500 hover:text-rose-400 hover:bg-rose-950/30 transition-colors cursor-pointer"
                          title="Delete task"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Command preview */}
                    <div className="px-2 py-1.5 rounded-lg bg-neutral-900/90 border border-neutral-800 text-[11px] font-mono text-neutral-300 break-all select-text">
                      {job.command}
                    </div>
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
