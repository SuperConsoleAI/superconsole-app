/**
 * TasksView Component — Builder Task Backlog & 1-Click Agent Delegation Deck
 *
 * Implements the Superset-inspired tasks interface with:
 * - List View: Pixel-perfect match of Superset screenshot 1 with `#ID`, title,
 *   assignee, priority, execution target, and `+ Add to workspace` / `▷ Delegate`.
 * - Board View: 4-column Kanban board matching Superset screenshot 2 with
 *   Idle, Working, Needs Attention, and Needs Review columns.
 * - Integration with TasksNavbar via custom event synchronization.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  CircleDot,
  ExternalLink,
  GitBranch,
  LaptopMinimal,
  ListTodo,
  Loader2,
  MoreVertical,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { Linear } from "@ridemountainpig/svgl-react";

function GithubIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}
import {
  api,
  type Task,
  type Workspace,
  type Organization,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TaskDialog } from "@/components/TaskDialog";
import { cn, getActiveWorkspaceFilter, setActiveWorkspaceFilter } from "@/lib/utils";

interface TasksViewProps {
  initialWorkspaceId?: number;
  workspaces: Workspace[];
  organizations: Organization[];
  activeOrgId: number;
  onDelegateSession?: (workspaceId: number, cli: string, prompt: string, worktreePath?: string) => void;
  onResume?: (workspaceId: number, cli: string, sessionId: string) => void;
}

type TaskSource = "all" | "local" | "github" | "linear";
type TaskStateFilter = "open" | "done" | "all";
type TaskViewMode = "list" | "board";

const PRIORITY_CONFIG = {
  urgent: { label: "Urgent", color: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30" },
  high: { label: "High", color: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30" },
  medium: { label: "Medium", color: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30" },
  low: { label: "Low", color: "bg-muted text-muted-foreground border-border" },
};

function fmtRelativeTime(dateStr?: string | null): string {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr.replace(" ", "T") + "Z");
    if (isNaN(d.getTime())) return dateStr;
    const diff = Date.now() - d.getTime();
    const min = Math.floor(diff / 60000);
    if (min < 1) return "just now";
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    const day = Math.floor(hr / 24);
    if (day < 30) return `${day}d ago`;
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
  } catch {
    return dateStr;
  }
}

export function TasksView({
  initialWorkspaceId,
  workspaces,
  organizations: _organizations,
  activeOrgId: _activeOrgId,
  onDelegateSession,
  onResume,
}: TasksViewProps) {
  const activeWsId = getActiveWorkspaceFilter(initialWorkspaceId);
  const targetWs = activeWsId ? workspaces.find((w) => w.id === activeWsId) : null;

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);
  const [delegatingId, setDelegatingId] = useState<number | null>(null);
  const [showNewTaskDialog, setShowNewTaskDialog] = useState(false);
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<number>>(new Set());

  // Filters controlled via TasksNavbar
  const [source, setSource] = useState<TaskSource>("all");
  const [wsFilter, setWsFilter] = useState<number | "all">(targetWs?.id ?? "all");
  const [stateFilter, setStateFilter] = useState<TaskStateFilter>("open");
  const [viewMode, setViewMode] = useState<TaskViewMode>("list");
  const [searchQuery, setSearchQuery] = useState("");

  const refreshTasks = useCallback(async () => {
    if (workspaces.length === 0) return;
    setLoading(true);
    try {
      const lists = await Promise.all(
        workspaces.map((w) => api.listTasks(w.id).catch(() => [] as Task[]))
      );
      setTasks(lists.flat());
    } finally {
      setLoading(false);
    }
  }, [workspaces]);

  useEffect(() => {
    refreshTasks();
  }, [refreshTasks]);

  useEffect(() => {
    if (wsFilter !== "all" && typeof wsFilter === "number") {
      setActiveWorkspaceFilter(wsFilter);
    } else if (wsFilter === "all") {
      setActiveWorkspaceFilter(null);
    }
  }, [wsFilter]);

  // Sync to TasksNavbar
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("tasks-source-sync", { detail: source }));
  }, [source]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("tasks-ws-sync", { detail: wsFilter }));
  }, [wsFilter]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("tasks-state-sync", { detail: stateFilter }));
  }, [stateFilter]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("tasks-view-sync", { detail: viewMode }));
  }, [viewMode]);

  // Listen from TasksNavbar
  useEffect(() => {
    const onSource = (e: any) => setSource(e.detail);
    const onWs = (e: any) => {
      setWsFilter(e.detail);
    };
    const onState = (e: any) => setStateFilter(e.detail);
    const onView = (e: any) => setViewMode(e.detail);
    const onNavMounted = () => {
      window.dispatchEvent(new CustomEvent("tasks-source-sync", { detail: source }));
      window.dispatchEvent(new CustomEvent("tasks-ws-sync", { detail: wsFilter }));
      window.dispatchEvent(new CustomEvent("tasks-state-sync", { detail: stateFilter }));
      window.dispatchEvent(new CustomEvent("tasks-view-sync", { detail: viewMode }));
    };

    window.addEventListener("tasks-source-change", onSource);
    window.addEventListener("tasks-ws-change", onWs);
    window.addEventListener("tasks-state-change", onState);
    window.addEventListener("tasks-view-change", onView);
    window.addEventListener("tasks-nav-mounted", onNavMounted);

    return () => {
      window.removeEventListener("tasks-source-change", onSource);
      window.removeEventListener("tasks-ws-change", onWs);
      window.removeEventListener("tasks-state-change", onState);
      window.removeEventListener("tasks-view-change", onView);
      window.removeEventListener("tasks-nav-mounted", onNavMounted);
    };
  }, [source, wsFilter, stateFilter, viewMode]);

  // Filter tasks based on all active criteria
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      // 1. Workspace filter
      if (wsFilter !== "all" && t.workspace_id !== wsFilter) return false;

      // 2. Source filter
      if (source !== "all" && t.source !== source) return false;

      // 3. State filter
      if (stateFilter === "open" && t.status === "done") return false;
      if (stateFilter === "done" && t.status !== "done") return false;

      // 4. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = t.title.toLowerCase().includes(q);
        const matchesDesc = t.description?.toLowerCase().includes(q) ?? false;
        const matchesAssignee = t.assignee?.toLowerCase().includes(q) ?? false;
        const matchesId = String(t.id).includes(q) || Boolean(t.external_id && t.external_id.toLowerCase().includes(q));
        if (!matchesTitle && !matchesDesc && !matchesAssignee && !matchesId) return false;
      }

      return true;
    });
  }, [tasks, wsFilter, source, stateFilter, searchQuery]);

  // Kanban groups
  const idleTasks = useMemo(
    () => filteredTasks.filter((t) => t.status === "backlog"),
    [filteredTasks]
  );
  const workingTasks = useMemo(
    () => filteredTasks.filter((t) => t.status === "in_progress"),
    [filteredTasks]
  );
  const attentionTasks = useMemo(
    () => filteredTasks.filter((t) => (t as any).status === "attention" || t.priority === "urgent"),
    [filteredTasks]
  );
  const doneTasks = useMemo(
    () => filteredTasks.filter((t) => t.status === "done"),
    [filteredTasks]
  );

  const handleStatusChange = async (taskId: number, newStatus: Task["status"]) => {
    try {
      await api.updateTaskStatus(taskId, newStatus);
      refreshTasks();
    } catch (e) {
      console.error("Failed to update task status", e);
    }
  };

  const handleDeleteTask = async (taskId: number) => {
    try {
      await api.deleteTask(taskId);
      refreshTasks();
    } catch (e) {
      console.error("Failed to delete task", e);
    }
  };

  const handleDelegate = async (task: Task) => {
    setDelegatingId(task.id);
    try {
      const result = await api.delegateTask(task.id);
      refreshTasks();
      if (onDelegateSession) {
        onDelegateSession(
          result.workspace_id,
          result.suggested_cli,
          result.prompt,
          result.target_mode === "worktree" ? result.target_path : undefined
        );
      } else if (task.session_id && onResume) {
        onResume(task.workspace_id, task.assignee || "claude", task.session_id);
      }
    } catch (e) {
      console.error("Failed to delegate task", e);
    } finally {
      setDelegatingId(null);
    }
  };

  const wsName = (id: number) => workspaces.find((w) => w.id === id)?.name ?? "Workspace";

  return (
    <div className="flex h-full flex-col bg-background text-foreground select-none overflow-hidden">
      {/* ── Subheader Bar: 0 of 0 tasks on left, Search + Refresh + New task on right end ── */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b px-3 sm:px-5 bg-card/10 text-xs gap-2 sm:gap-3">
        <div className="flex items-center gap-3 shrink-0">
          <input
            type="checkbox"
            className="h-3.5 w-3.5 rounded border-muted-foreground/40 bg-background accent-primary cursor-pointer"
            checked={selectedTaskIds.size > 0 && selectedTaskIds.size === filteredTasks.length}
            onChange={(e) => {
              if (e.target.checked) {
                setSelectedTaskIds(new Set(filteredTasks.map((t) => t.id)));
              } else {
                setSelectedTaskIds(new Set());
              }
            }}
          />
          <div className="flex items-center gap-2">
            {source === "github" ? (
              <GithubIcon className="h-3.5 w-3.5 text-muted-foreground" />
            ) : source === "linear" ? (
              <Linear className="h-3.5 w-3.5" width={14} height={14} />
            ) : (
              <CircleDot className="h-3.5 w-3.5 text-muted-foreground" />
            )}
            <span className="font-medium text-foreground">
              {filteredTasks.length} of {tasks.length}{" "}
              {source === "github"
                ? "GitHub issues"
                : source === "linear"
                ? "Linear issues"
                : "tasks"}
            </span>
          </div>
        </div>

        {/* Right End: Search input + Refresh + New task button */}
        <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2">
          <div className="relative flex min-w-0 flex-1 sm:flex-initial items-center max-w-[160px] sm:max-w-none">
            <Search className="absolute left-2.5 h-3.5 w-3.5 text-muted-foreground/60 pointer-events-none" />
            <Input
              placeholder={
                source === "github"
                  ? "Search GitHub issues..."
                  : source === "linear"
                  ? "Search Linear issues..."
                  : "Search tasks..."
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-7 w-full sm:w-56 rounded-md pl-8 pr-7 text-xs bg-background/60 border-border/80 placeholder:text-muted-foreground/50 focus-visible:ring-1"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <Button
            variant="outline"
            size="icon"
            className="h-7 w-7 shrink-0"
            onClick={refreshTasks}
            disabled={loading}
            title="Refresh tasks"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 text-muted-foreground", loading && "animate-spin")} />
          </Button>

          <Button
            size="sm"
            className="h-7 gap-1.5 px-2 sm:px-3 text-xs font-medium shrink-0"
            onClick={() => setShowNewTaskDialog(true)}
            title="New task"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New task</span>
          </Button>
        </div>
      </div>

      {/* ── Main View: List or Board ── */}
      <ScrollArea className="flex-1 min-h-0">
        {viewMode === "list" ? (
          /* ══════════════════════════════════════════════════════════════
             LIST VIEW (Exact match to Superset Screenshot 1)
             ══════════════════════════════════════════════════════════════ */
          <div className="divide-y divide-border/60">
            {filteredTasks.length === 0 ? (
              <div className="py-24 text-center">
                <ListTodo className="mx-auto h-8 w-8 text-muted-foreground/30" strokeWidth={1} />
                <p className="mt-3 text-sm text-muted-foreground">No tasks found matching your filters.</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4 h-7 text-xs"
                  onClick={() => setShowNewTaskDialog(true)}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Create task
                </Button>
              </div>
            ) : (
              filteredTasks.map((t) => {
                const isOpen = t.status !== "done";
                const isWorking = t.status === "in_progress";
                const pConfig =
                  PRIORITY_CONFIG[t.priority as keyof typeof PRIORITY_CONFIG] ||
                  PRIORITY_CONFIG.medium;
                const taskIdStr = t.external_id || `#${t.id}`;

                return (
                  <div
                    key={t.id}
                    className="group flex items-center justify-between gap-4 px-5 py-2.5 hover:bg-accent/40 transition-colors"
                  >
                    {/* Left: Checkbox + Status circle + ID + Title */}
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 rounded border-muted-foreground/40 bg-background accent-primary cursor-pointer shrink-0"
                        checked={selectedTaskIds.has(t.id)}
                        onChange={(e) => {
                          setSelectedTaskIds((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(t.id);
                            else next.delete(t.id);
                            return next;
                          });
                        }}
                      />

                      {/* Status indicator — green circle with green dot inside for open (matches Superset Screenshot 1) */}
                      <button
                        type="button"
                        onClick={() => handleStatusChange(t.id, isOpen ? "done" : "backlog")}
                        className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
                        title={isOpen ? "Mark as done" : "Reopen task"}
                      >
                        {isOpen ? (
                          isWorking ? (
                            <CircleDot className="h-4 w-4 text-amber-500 animate-pulse" />
                          ) : (
                            <span className="relative flex h-3.5 w-3.5 items-center justify-center rounded-full border border-emerald-500">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            </span>
                          )
                        ) : (
                          <CheckCircle2 className="h-4 w-4 text-primary stroke-[2]" />
                        )}
                      </button>

                      {/* Issue ID */}
                      <span className="font-mono text-xs text-muted-foreground font-semibold shrink-0">
                        {taskIdStr}
                      </span>

                      {/* Title & snippet */}
                      <span className="truncate text-sm font-medium text-foreground tracking-tight">
                        {t.title}
                      </span>

                      {/* Target mode pill */}
                      {t.target_mode === "worktree" ? (
                        <span className="hidden md:inline-flex items-center gap-1 font-mono text-[10px] text-primary bg-primary/10 px-1.5 py-0.5 rounded shrink-0">
                          <GitBranch className="h-2.5 w-2.5" />
                          {t.target_branch || "worktree"}
                        </span>
                      ) : (
                        <span className="hidden md:inline-flex items-center gap-1 font-mono text-[10px] text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded shrink-0">
                          <Zap className="h-2.5 w-2.5" />
                          direct
                        </span>
                      )}

                      {/* Priority pill */}
                      <span
                        className={cn(
                          "hidden sm:inline-flex text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded border shrink-0",
                          pConfig.color
                        )}
                      >
                        {pConfig.label}
                      </span>

                      {/* Workspace badge */}
                      <span className="hidden lg:inline-flex text-[10px] text-muted-foreground font-medium shrink-0">
                        {wsName(t.workspace_id)}
                      </span>
                    </div>

                    {/* Right: Author / Assignee + External link + Action button */}
                    <div className="flex shrink-0 items-center gap-3">
                      {t.assignee ? (
                        <span className="text-xs text-muted-foreground font-mono">
                          {t.assignee}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground/60 font-mono">
                          {fmtRelativeTime(t.created_at)}
                        </span>
                      )}

                      {/* External Link icon matching Superset Screenshot 1 */}
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-foreground opacity-60 hover:opacity-100 transition-opacity"
                        title="External link"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>

                      {/* Superset-style "+ Add to workspace" / "▷ Delegate" button */}
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1 px-2.5 text-xs font-medium hover:border-primary/50 hover:bg-primary/5 transition-all"
                        onClick={() => handleDelegate(t)}
                        disabled={delegatingId === t.id}
                      >
                        {delegatingId === t.id ? (
                          <Loader2 className="h-3 w-3 animate-spin text-primary" />
                        ) : (
                          <Plus className="h-3 w-3 text-muted-foreground" />
                        )}
                        <span>Add to workspace</span>
                      </Button>

                      {/* Row dropdown options */}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <MoreVertical className="h-3.5 w-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40 text-xs">
                          {t.status !== "backlog" && (
                            <DropdownMenuItem onClick={() => handleStatusChange(t.id, "backlog")}>
                              Move to Backlog
                            </DropdownMenuItem>
                          )}
                          {t.status !== "in_progress" && (
                            <DropdownMenuItem onClick={() => handleStatusChange(t.id, "in_progress")}>
                              Move to In Progress
                            </DropdownMenuItem>
                          )}
                          {t.status !== "done" && (
                            <DropdownMenuItem onClick={() => handleStatusChange(t.id, "done")}>
                              Mark as Done
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => handleDeleteTask(t.id)}
                            className="text-red-600 dark:text-red-400"
                          >
                            <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          /* ══════════════════════════════════════════════════════════════
             BOARD VIEW (Exact match to Superset Screenshot 2)
             ══════════════════════════════════════════════════════════════ */
          <div className="grid min-h-0 flex-1 grid-cols-4 gap-4 p-5">
            {/* COLUMN 1: IDLE / BACKLOG */}
            <div className="flex flex-col rounded-xl border bg-muted/15 overflow-hidden">
              <div className="flex items-center justify-between border-b bg-card/60 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-slate-400" />
                  <span className="text-xs font-semibold text-muted-foreground">Idle</span>
                  <span className="text-xs text-muted-foreground font-mono">{idleTasks.length}</span>
                </div>
              </div>
              <div className="flex flex-col gap-2.5 p-3">
                {idleTasks.map((t) => (
                  <BoardCard
                    key={t.id}
                    task={t}
                    wsName={wsName(t.workspace_id)}
                    isDelegating={delegatingId === t.id}
                    onDelegate={() => handleDelegate(t)}
                    onStatusChange={(s) => handleStatusChange(t.id, s)}
                    onDelete={() => handleDeleteTask(t.id)}
                  />
                ))}
              </div>
            </div>

            {/* COLUMN 2: WORKING / IN PROGRESS */}
            <div className="flex flex-col rounded-xl border bg-muted/15 overflow-hidden">
              <div className="flex items-center justify-between border-b bg-card/60 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                  <span className="text-xs font-semibold text-muted-foreground">Working</span>
                  <span className="text-xs text-muted-foreground font-mono">{workingTasks.length}</span>
                </div>
              </div>
              <div className="flex flex-col gap-2.5 p-3">
                {workingTasks.map((t) => (
                  <BoardCard
                    key={t.id}
                    task={t}
                    wsName={wsName(t.workspace_id)}
                    isDelegating={delegatingId === t.id}
                    onDelegate={() => handleDelegate(t)}
                    onStatusChange={(s) => handleStatusChange(t.id, s)}
                    onDelete={() => handleDeleteTask(t.id)}
                  />
                ))}
              </div>
            </div>

            {/* COLUMN 3: NEEDS ATTENTION */}
            <div className="flex flex-col rounded-xl border bg-muted/15 overflow-hidden">
              <div className="flex items-center justify-between border-b bg-card/60 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-red-500" />
                  <span className="text-xs font-semibold text-muted-foreground">Needs attention</span>
                  <span className="text-xs text-muted-foreground font-mono">{attentionTasks.length}</span>
                </div>
              </div>
              <div className="flex flex-col gap-2.5 p-3">
                {attentionTasks.map((t) => (
                  <BoardCard
                    key={t.id}
                    task={t}
                    wsName={wsName(t.workspace_id)}
                    isDelegating={delegatingId === t.id}
                    onDelegate={() => handleDelegate(t)}
                    onStatusChange={(s) => handleStatusChange(t.id, s)}
                    onDelete={() => handleDeleteTask(t.id)}
                  />
                ))}
              </div>
            </div>

            {/* COLUMN 4: NEEDS REVIEW / DONE */}
            <div className="flex flex-col rounded-xl border bg-muted/15 overflow-hidden">
              <div className="flex items-center justify-between border-b bg-card/60 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-xs font-semibold text-muted-foreground">Needs review</span>
                  <span className="text-xs text-muted-foreground font-mono">{doneTasks.length}</span>
                </div>
              </div>
              <div className="flex flex-col gap-2.5 p-3">
                {doneTasks.map((t) => (
                  <BoardCard
                    key={t.id}
                    task={t}
                    wsName={wsName(t.workspace_id)}
                    isDelegating={delegatingId === t.id}
                    onDelegate={() => handleDelegate(t)}
                    onStatusChange={(s) => handleStatusChange(t.id, s)}
                    onDelete={() => handleDeleteTask(t.id)}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </ScrollArea>

      {/* ── Extracted Task Creation Dialog ── */}
      <TaskDialog
        open={showNewTaskDialog}
        onOpenChange={setShowNewTaskDialog}
        workspaces={workspaces}
        organizations={_organizations}
        initialWorkspaceId={
          (wsFilter !== "all" && typeof wsFilter === "number" ? wsFilter : undefined) ??
          targetWs?.id ??
          initialWorkspaceId
        }
        onTaskCreated={() => {
          refreshTasks();
        }}
      />
    </div>
  );
}

// ── Board Card Component (Matches Superset Screenshot 2) ─────────────────────

function BoardCard({
  task,
  wsName,
  isDelegating,
  onDelegate,
  onStatusChange,
  onDelete,
}: {
  task: Task;
  wsName: string;
  isDelegating: boolean;
  onDelegate: () => void;
  onStatusChange: (status: Task["status"]) => void;
  onDelete: () => void;
}) {
  const pConfig = PRIORITY_CONFIG[task.priority as keyof typeof PRIORITY_CONFIG] || PRIORITY_CONFIG.medium;
  const taskIdStr = task.external_id || `#${task.id}`;

  return (
    <div className="group relative flex flex-col gap-2 rounded-lg border bg-card p-3 shadow-2xs hover:border-border/80 transition-all">
      {/* Top Header: Project / Machine / Time */}
      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <div className="flex items-center gap-1.5 truncate">
          <span className="flex h-3.5 w-3.5 items-center justify-center rounded-sm bg-muted text-[9px] font-bold uppercase text-primary">
            {wsName[0]}
          </span>
          <span className="truncate font-medium text-foreground/80">{wsName}</span>
          <LaptopMinimal className="h-3 w-3 opacity-60" />
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={cn("text-[9px] font-semibold px-1.5 py-0.5 rounded", pConfig.color)}>
            {pConfig.label}
          </span>
          <span>{fmtRelativeTime(task.created_at)}</span>
        </div>
      </div>

      {/* Middle: Title & ID */}
      <div className="flex flex-col gap-1">
        <div className="flex items-start gap-1.5">
          <span className="font-mono text-xs text-muted-foreground font-semibold shrink-0">
            {taskIdStr}
          </span>
          <span className="text-xs font-semibold leading-snug tracking-tight text-foreground line-clamp-2">
            {task.title}
          </span>
        </div>
      </div>

      {/* Bottom Info & Action */}
      <div className="mt-1 flex items-center justify-between border-t border-border/40 pt-2 text-[10px]">
        <div className="flex items-center gap-1.5">
          {task.target_mode === "worktree" ? (
            <span className="flex items-center gap-1 text-primary font-mono text-[10px]">
              <GitBranch className="h-3 w-3" />
              {task.target_branch || "worktree"}
            </span>
          ) : (
            <span className="flex items-center gap-1 text-muted-foreground font-mono text-[10px]">
              <GitBranch className="h-3 w-3" />
              main
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="outline"
            className="h-6 gap-1 px-2 text-[10px] font-medium hover:border-primary/50 hover:bg-primary/5"
            onClick={onDelegate}
            disabled={isDelegating}
          >
            {isDelegating ? (
              <Loader2 className="h-2.5 w-2.5 animate-spin text-primary" />
            ) : (
              <Plus className="h-2.5 w-2.5" />
            )}
            Add to workspace
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <MoreVertical className="h-3 w-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-36 text-xs">
              <DropdownMenuItem onClick={() => onStatusChange("backlog")}>To Idle</DropdownMenuItem>
              <DropdownMenuItem onClick={() => onStatusChange("in_progress")}>To Working</DropdownMenuItem>
              <DropdownMenuItem onClick={() => onStatusChange("done")}>To Done</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onDelete} className="text-red-600">
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}
