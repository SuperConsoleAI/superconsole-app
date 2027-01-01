/**
 * AutomationsView Component — Background job, task runner, and execution history dashboard
 * Supports filtering automations by workspace, manual run triggers, and run logs inspection.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  History,
  Loader2,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  TerminalSquare,
  Trash2,
  X,
} from "lucide-react";

function BrainIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z" />
      <path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z" />
      <path d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4" />
      <path d="M17.599 6.5a3 3 0 0 0 .399-1.375" />
      <path d="M6.002 5.125A3 3 0 0 0 6.401 6.5" />
      <path d="M3.477 10.896a4 4 0 0 1 .585-.396" />
      <path d="M19.938 10.5a4 4 0 0 1 .585.396" />
      <path d="M6 18a4 4 0 0 1-1.967-.516" />
      <path d="M19.967 17.484A4 4 0 0 1 18 18" />
    </svg>
  );
}
import {
  api,
  type Job,
  type Organization,
  type SessionFeedItem,
  type Workspace,
} from "@/lib/api";
import { TaskFormContent } from "@/components/TaskFormContent";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import { cn, getActiveWorkspaceFilter, setActiveWorkspaceFilter } from "@/lib/utils";

// ─── helpers ────────────────────────────────────────────────────────────────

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
  if (min < 60) return `${min}min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function parseNextRun(s: string | null): Date | null {
  if (!s) return null;
  const d = new Date(s.replace(" ", "T") + "Z");
  return isNaN(d.getTime()) ? null : d;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function fmtNextRun(s: string | null): string {
  if (!s) return "";
  const d = new Date(s.replace(" ", "T") + "Z");
  if (isNaN(d.getTime())) return s;
  const now = new Date();
  const diff = d.getTime() - now.getTime();
  const min = Math.round(diff / 60000);
  if (min < 1)  return "now";
  if (min < 60) return `in ${min}m`;
  const hr = Math.round(min / 60);
  if (hr < 24)  return `in ${hr}h`;
  const day = Math.round(hr / 24);
  if (day === 1) return "tomorrow";
  if (day < 30)  return `in ${day}d`;
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

const WEEKDAY_SHORT2 = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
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
  return `${WEEKDAY_SHORT2[d] ?? dow}s${time}`;
}

// ─── Activity session row (same design as SessionsView) ───────────────────────

function ActivityRow({
  item,
  onResume,
}: {
  item: SessionFeedItem;
  onResume: (workspaceId: number, cli: string, sessionId: string) => void;
}) {
  const isCli = item.session_type === "cli";
  return (
    <div className="group flex items-center gap-1 rounded-md pr-1 transition-colors hover:bg-accent/50">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-2.5">
        {isCli ? (
          <PresetIcon preset={item.cli} className="h-4 w-4 shrink-0" />
        ) : (
          <ProviderIcon provider={item.provider} className="h-4 w-4 shrink-0 opacity-80" />
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {item.last_message_preview || item.cli}
        </span>
        {item.tokens_total > 0 && (
          <span className="hidden shrink-0 gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-flex">
            ${item.cost_usd.toFixed(2)} · {Math.round(item.tokens_total / 1000)}K tok
          </span>
        )}
        <span className="hidden max-w-[26%] shrink-0 truncate text-xs text-muted-foreground sm:inline">
          {item.workspace_name}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {fmtRelative(item.updated_at)}
        </span>
      </div>
      <button
        className="shrink-0 rounded px-2 py-1 text-xs font-medium text-primary opacity-0 transition-opacity hover:bg-accent group-hover:opacity-100"
        onClick={() => onResume(item.workspace_id, item.cli, item.resume_id)}
      >
        View →
      </button>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function AutomationsView({
  initialWorkspaceId,
  workspaces,
  organizations,
  activeOrgId,
  onResume,
}: {
  initialWorkspaceId?: number;
  workspaces: Workspace[];
  organizations: Organization[];
  activeOrgId: number;
  onResume: (workspaceId: number, cli: string, sessionId: string) => void;
}) {
  const activeWsId = getActiveWorkspaceFilter(initialWorkspaceId);
  const targetWs = activeWsId ? workspaces.find((w) => w.id === activeWsId) : null;
  const [tab, setTab] = useState<"tasks" | "activity">("tasks");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [running, setRunning] = useState<number | null>(null);
  const [editJob, setEditJob] = useState<Job | null>(null);
  const [view, setView] = useState<"list" | "calendar">("list");
  const [orgFilter, setOrgFilter] = useState<number | "all">(targetWs?.organization_id ?? "all");
  const [projFilter, setProjFilter] = useState<number | "all">(targetWs?.id ?? "all");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedJob, setExpandedJob] = useState<number | null>(null);
  const [jobSessions, setJobSessions] = useState<Record<number, SessionFeedItem[] | "loading">>({});
  const [activityItems, setActivityItems] = useState<SessionFeedItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [showAddAutomation, setShowAddAutomation] = useState(false);
  const [currentDeviceId, setCurrentDeviceId] = useState<string | null>(null);
  const [deviceNames, setDeviceNames] = useState<Record<string, string>>({});

  useEffect(() => {
    if (projFilter !== "all" && typeof projFilter === "number") {
      setActiveWorkspaceFilter(projFilter);
    } else if (projFilter === "all") {
      setActiveWorkspaceFilter(null);
    }
  }, [projFilter]);

  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const refresh = useCallback(() => {
    Promise.all(workspaces.map((w) => api.listJobs(w.id).catch(() => [] as Job[])))
      .then((lists) => setJobs(lists.flat()))
      .catch(console.error);
  }, [workspaces]);

  const loadActivity = useCallback(() => {
    setActivityLoading(true);
    // Sessions where job_id IS NOT NULL AND agent_id IS NULL (task-triggered runs)
    api.listAllJobSessions()
      .then(setActivityItems)
      .catch(console.error)
      .finally(() => setActivityLoading(false));
  }, []);

  useEffect(() => {
    refresh();
    api.listOrganizations().then(setOrgs).catch(() => { });
    api.getCurrentDeviceId().then(setCurrentDeviceId).catch(() => {});
    api.listDevices("").then((devs) => {
      const map: Record<string, string> = {};
      for (const d of devs) {
        map[d.id] = d.name || `Device · ${d.id.slice(-4)}`;
      }
      setDeviceNames(map);
    }).catch(() => {});
  }, [refresh]);

  useEffect(() => {
    if (tab === "activity") loadActivity();
  }, [tab, loadActivity]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("automations-tab-sync", { detail: tab }));
  }, [tab]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("automations-org-sync", { detail: orgFilter }));
  }, [orgFilter]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("automations-proj-sync", { detail: projFilter }));
  }, [projFilter]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("automations-view-sync", { detail: view }));
  }, [view]);

  useEffect(() => {
    const onTab = (e: any) => setTab(e.detail);
    const onOrg = (e: any) => { setOrgFilter(e.detail); if (e.detail !== "all") setProjFilter("all"); };
    const onProj = (e: any) => {
      setProjFilter(e.detail);
    };
    const onView = (e: any) => setView(e.detail);
    const onNavMounted = () => {
      window.dispatchEvent(new CustomEvent("automations-tab-sync", { detail: tab }));
      window.dispatchEvent(new CustomEvent("automations-org-sync", { detail: orgFilter }));
      window.dispatchEvent(new CustomEvent("automations-proj-sync", { detail: projFilter }));
      window.dispatchEvent(new CustomEvent("automations-view-sync", { detail: view }));
    };

    window.addEventListener("automations-tab-change", onTab);
    window.addEventListener("automations-org-change", onOrg);
    window.addEventListener("automations-proj-change", onProj);
    window.addEventListener("automations-view-change", onView);
    window.addEventListener("automations-nav-mounted", onNavMounted);

    return () => {
      window.removeEventListener("automations-tab-change", onTab);
      window.removeEventListener("automations-org-change", onOrg);
      window.removeEventListener("automations-proj-change", onProj);
      window.removeEventListener("automations-view-change", onView);
      window.removeEventListener("automations-nav-mounted", onNavMounted);
    };
  }, [tab, orgFilter, projFilter, view]);

  const wsById = useMemo(() => new Map(workspaces.map((w) => [w.id, w])), [workspaces]);
  const wsName = (id: number) => wsById.get(id)?.name ?? "unknown";

  const orgWorkspaces = useMemo(
    () => orgFilter === "all" ? workspaces : workspaces.filter((w) => w.organization_id === orgFilter),
    [workspaces, orgFilter],
  );

  const filteredJobs = useMemo(() => {
    return jobs.filter((j) => {
      if (projFilter !== "all") {
        if (j.workspace_id !== projFilter) return false;
      } else if (orgFilter !== "all") {
        const allowedWs = new Set(orgWorkspaces.map((w) => w.id));
        if (!allowedWs.has(j.workspace_id)) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = j.name.toLowerCase().includes(q);
        const matchCommand = j.command.toLowerCase().includes(q);
        const matchSchedule = j.schedule.toLowerCase().includes(q);
        if (!matchName && !matchCommand && !matchSchedule) return false;
      }
      return true;
    });
  }, [jobs, orgWorkspaces, projFilter, orgFilter, searchQuery]);

  // Activity filter by org/project and search query
  const filteredActivity = useMemo(() => {
    return activityItems.filter((s) => {
      if (projFilter !== "all") {
        if (s.workspace_id !== projFilter) return false;
      } else if (orgFilter !== "all") {
        const allowedWs = new Set(orgWorkspaces.map((w) => w.id));
        if (!allowedWs.has(s.workspace_id)) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchPreview = (s.last_message_preview || "").toLowerCase().includes(q);
        const matchWs = (s.workspace_name || "").toLowerCase().includes(q);
        const matchCli = (s.cli || "").toLowerCase().includes(q);
        if (!matchPreview && !matchWs && !matchCli) return false;
      }
      return true;
    });
  }, [activityItems, orgWorkspaces, projFilter, orgFilter, searchQuery]);

  const [jobsLimit, setJobsLimit] = useState(30);
  const [activityLimit, setActivityLimit] = useState(30);

  useEffect(() => {
    setJobsLimit(30);
    setActivityLimit(30);
  }, [searchQuery, orgFilter, projFilter]);

  const visibleJobs = useMemo(() => filteredJobs.slice(0, jobsLimit), [filteredJobs, jobsLimit]);
  const visibleActivity = useMemo(() => filteredActivity.slice(0, activityLimit), [filteredActivity, activityLimit]);

  const runNow = async (id: number) => {
    setRunning(id);
    try {
      const job = jobs.find((j) => j.id === id);
      if (job) {
        try {
          const rc = JSON.parse(job.run_config);
          if (job.run_mode === "cli" && rc.cli && rc.model) {
            await api.updateCliConfig(rc.cli, rc.model, rc.effort || rc.thinking);
          }
        } catch {}
      }
      await api.runJobNow(id);
      refresh();
    } finally {
      setRunning(null);
    }
  };

  const toggleJobExpand = (jobId: number) => {
    if (expandedJob === jobId) { setExpandedJob(null); return; }
    setExpandedJob(jobId);
    if (jobSessions[jobId] === undefined) {
      setJobSessions((p) => ({ ...p, [jobId]: "loading" }));
      api.listJobSessions(jobId)
        .then((list) => setJobSessions((p) => ({ ...p, [jobId]: list })))
        .catch(() => setJobSessions((p) => ({ ...p, [jobId]: [] })));
    }
  };

  // Calendar cells
  const cells = useMemo(() => {
    const year = month.getFullYear();
    const m = month.getMonth();
    const first = new Date(year, m, 1);
    const daysInMonth = new Date(year, m + 1, 0).getDate();
    const lead = first.getDay();
    const byDay = new Map<number, Job[]>();
    for (const j of filteredJobs) {
      const d = parseNextRun(j.next_run);
      if (d && d.getFullYear() === year && d.getMonth() === m) {
        const day = d.getDate();
        byDay.set(day, [...(byDay.get(day) ?? []), j]);
      }
    }
    const out: { day: number | null; jobs: Job[] }[] = [];
    for (let i = 0; i < lead; i++) out.push({ day: null, jobs: [] });
    for (let d = 1; d <= daysInMonth; d++) out.push({ day: d, jobs: byDay.get(d) ?? [] });
    return out;
  }, [month, filteredJobs]);

  const today = new Date();
  const isToday = (day: number) =>
    today.getFullYear() === month.getFullYear() &&
    today.getMonth() === month.getMonth() &&
    today.getDate() === day;

  // All orgs for the dropdown (use passed organizations + loaded orgs)
  const allOrgs = useMemo(() => {
    const map = new Map<number, Organization>();
    for (const o of organizations) map.set(o.id, o);
    for (const o of orgs) map.set(o.id, o);
    return [...map.values()];
  }, [organizations, orgs]);

  return (
    <div className="flex h-full flex-col bg-background text-foreground select-none overflow-hidden">
      {/* ── Page Header Action Bar: Search (full length) + Refresh + Add (3rem height, no bottom stroke) ── */}
      <div className="flex h-12 shrink-0 items-center gap-2 sm:gap-2.5 bg-card/15 px-3 sm:px-5">
        {/* Search input takes full length */}
        <div className="relative flex min-w-0 flex-1 items-center">
          <Search className="absolute left-2.5 h-3.5 w-3.5 text-muted-foreground/60 pointer-events-none" />
          <Input
            placeholder={
              tab === "tasks"
                ? "Search automations by name, command, schedule..."
                : "Search activity by preview, workspace, CLI..."
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-7 w-full rounded-md pl-8 pr-7 text-xs bg-background/60 border-border/80 placeholder:text-muted-foreground/50 focus-visible:ring-1"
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

        {/* Refresh button */}
        <Button
          variant="outline"
          size="icon"
          className="h-7 w-7 shrink-0"
          onClick={() => {
            refresh();
            if (tab === "activity") loadActivity();
          }}
          title="Refresh automations"
        >
          <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>

        {/* Add button */}
        <Button
          size="sm"
          className="h-7 gap-1.5 px-2 sm:px-3 text-xs font-medium shrink-0"
          onClick={() => setShowAddAutomation(true)}
          title="New automation"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">New automation</span>
        </Button>
      </div>

      {/* Add Automation Dialog */}
      <Dialog open={showAddAutomation && tab === "tasks"} onOpenChange={(o) => !o && setShowAddAutomation(false)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-primary" strokeWidth={1} />
              New automation
            </DialogTitle>
          </DialogHeader>
          <div className="max-h-[70vh] overflow-y-auto no-scrollbar">
            <TaskFormContent
              workspaces={workspaces}
              organizations={allOrgs}
              defaultOrgId={activeOrgId}
              onSaved={() => { refresh(); setShowAddAutomation(false); }}
              onCancel={() => setShowAddAutomation(false)}
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Automation Dialog */}
      <Dialog open={!!editJob} onOpenChange={(o) => { if (!o) { setEditJob(null); refresh(); } }}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-primary" strokeWidth={1} />
              Edit: {editJob?.name ?? "Automation"}
            </DialogTitle>
          </DialogHeader>
          <div className="max-h-[70vh] overflow-y-auto no-scrollbar">
            {editJob && (
              <TaskFormContent
                workspaces={workspaces}
                organizations={allOrgs}
                defaultWsId={editJob.workspace_id}
                initialJob={editJob}
                onSaved={() => { setEditJob(null); refresh(); }}
                onCancel={() => setEditJob(null)}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ScrollArea className="min-h-0 flex-1">
        {/* ── AUTOMATIONS LIST TAB ── */}
        {tab === "tasks" && view === "list" && (
          <div className="flex flex-col gap-2 px-5 py-4">
            {filteredJobs.length === 0 && (
              <div className="rounded-xl border border-dashed py-16 text-center">
                <CalendarClock className="mx-auto h-8 w-8 text-muted-foreground/40" strokeWidth={1} />
                <p className="mt-3 text-sm text-muted-foreground">
                  No automations yet. Click <strong>+ New automation</strong> to schedule a recurring run or webhook trigger.
                </p>
              </div>
            )}
            {visibleJobs.map((job) => {
              const rc = (() => { try { return JSON.parse(job.run_config); } catch { return {}; } })();
              const isChat = job.run_mode === "chat";
              const presetId = rc.cli || "claude";
              const providerId = rc.provider || "anthropic";
              const modelId = rc.model || "";
              const effort = rc.effort || rc.thinking || "";
              return (
              <div key={job.id} className="flex flex-col rounded-lg border bg-card">
                <div className="flex items-center gap-2 px-3.5 py-2.5">
                  {/* Toggle */}
                  <button
                    className={cn("h-4 w-7 shrink-0 rounded-full transition-colors", job.enabled ? "bg-primary" : "bg-muted")}
                    title={job.enabled ? "Disable" : "Enable"}
                    onClick={() => api.setJobEnabled(job.id, !job.enabled).then(refresh).catch(console.error)}
                  >
                    <span className={cn("block h-3 w-3 rounded-full bg-background transition-transform", job.enabled ? "translate-x-3.5" : "translate-x-0.5")} />
                  </button>

                  {/* CLI/Chat mode icon */}
                  {isChat ? (
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                  ) : (
                    <TerminalSquare className="h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                  )}

                  {/* Provider / CLI icon */}
                  {isChat ? (
                    <ProviderIcon provider={providerId} className="h-4 w-4 shrink-0" />
                  ) : (
                    <PresetIcon preset={presetId} className="h-4 w-4 shrink-0" />
                  )}

                  {/* Name + project + schedule */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-medium">{job.name}</span>
                      <Badge variant="secondary" className="shrink-0 font-normal text-[10px]">{wsName(job.workspace_id)}</Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {fmtCronHuman(job.schedule)}
                      </Badge>
                      {(() => {
                        try {
                          const rc = JSON.parse(job.run_config);
                          const wt = job.worktree_id || rc.worktree_id;
                          if (wt) {
                            const wtName = wt.split("/").pop();
                            return (
                              <Badge variant="outline" className="text-[10px] text-cyan-600 dark:text-cyan-400 border-cyan-500/30">
                                🌳 {wtName}
                              </Badge>
                            );
                          }
                          if (rc.target_mode === "worktree") {
                            return (
                              <Badge variant="outline" className="text-[10px] text-primary border-primary/30">
                                🛡️ Sandbox
                              </Badge>
                            );
                          }
                        } catch {}
                        return (
                          <Badge variant="outline" className="text-[10px] text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                            ⚡ Direct
                          </Badge>
                        );
                      })()}
                      {job.device_id && currentDeviceId && job.device_id !== currentDeviceId && (
                        <>
                          <Badge variant="outline" className="text-[10px] text-amber-600 dark:text-amber-400 border-amber-500/30">
                            Runs on {deviceNames[job.device_id] || (job.device_id.length > 4 ? `device · ${job.device_id.slice(-4)}` : job.device_id)}
                          </Badge>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="h-5 px-1.5 text-[10px] text-amber-700 dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20"
                            onClick={(e) => {
                              e.stopPropagation();
                              api.runJobHere(job.id).then(refresh).catch(console.error);
                            }}
                            title="Claim this automation to run on this device"
                          >
                            Run here
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Right chips — price chip, model chip, effort chip */}
                  <div className="ml-auto flex shrink-0 items-center gap-1.5">
                    {job.last_run_cost_usd > 0 && (
                      <span className="hidden shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-flex">
                        ${job.last_run_cost_usd.toFixed(2)}
                      </span>
                    )}
                    {modelId && (
                      <span className="hidden items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground sm:inline-flex">
                        <ProviderIcon model={modelId} className="h-2.5 w-2.5 opacity-50" />
                        <span className="font-mono">{modelId.split("/").pop()}</span>
                      </span>
                    )}
                    {effort && (
                      <span className="hidden items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground font-mono sm:inline-flex capitalize">
                        <BrainIcon className="h-2.5 w-2.5 opacity-60" />
                        <span>{effort}</span>
                      </span>
                    )}
                  </div>

                  {/* Action icons — tighter gap, schedule chip first */}
                  <div className="flex shrink-0 items-center gap-0.5">
                    {/* Schedule / next-run chip */}
                    {job.next_run && (
                      <span className="mr-1 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {fmtNextRun(job.next_run)}
                      </span>
                    )}

                    {/* Run now */}
                    <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" disabled={running === job.id} onClick={() => runNow(job.id)} title="Run now">
                      <Play className={cn("h-3.5 w-3.5", running === job.id && "animate-pulse")} strokeWidth={1} />
                    </Button>

                    {/* Pencil — edit this automation */}
                    <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" title="Edit automation" onClick={() => setEditJob(job)}>
                      <Pencil className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1} />
                    </Button>

                    {/* Delete */}
                    <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => api.deleteJob(job.id).then(refresh).catch(console.error)} title="Delete">
                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1} />
                    </Button>

                    {/* Expand sessions */}
                    <button
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent"
                      title="View sessions"
                      onClick={() => toggleJobExpand(job.id)}
                    >
                      <ChevronRight
                        className={cn("h-3.5 w-3.5 transition-transform", expandedJob === job.id && "rotate-90")}
                        strokeWidth={1.5}
                      />
                    </button>
                  </div>
                </div>

                {expandedJob === job.id && (
                  <div className="border-t px-2 py-1">
                    {jobSessions[job.id] === "loading" || jobSessions[job.id] === undefined ? (
                      <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading sessions…
                      </div>
                    ) : (jobSessions[job.id] as SessionFeedItem[]).length === 0 ? (
                      <p className="py-2 text-xs text-muted-foreground">No sessions recorded yet.</p>
                    ) : (
                      <div className="divide-y divide-border">
                        {(jobSessions[job.id] as SessionFeedItem[]).map((s) => (
                          <ActivityRow key={s.id} item={s} onResume={onResume} />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
            })}
            {filteredJobs.length > visibleJobs.length && (
              <div className="flex justify-center pt-2 pb-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs font-medium text-muted-foreground hover:text-foreground"
                  onClick={() => setJobsLimit((prev) => prev + 30)}
                >
                  Show more ({filteredJobs.length - visibleJobs.length} remaining)
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Calendar view */}
        {tab === "tasks" && view === "calendar" && (
          <div className="w-full px-5 py-4">
            <div className="mb-3 flex items-center justify-center gap-3">
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
                <ChevronLeft className="h-4 w-4" strokeWidth={1} />
              </Button>
              <span className="w-44 text-center text-sm font-medium">{MONTHS[month.getMonth()]} {month.getFullYear()}</span>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
                <ChevronRight className="h-4 w-4" strokeWidth={1} />
              </Button>
            </div>
            <div className="overflow-x-auto no-scrollbar">
              <div className="grid min-w-[560px] grid-cols-7 gap-1">
                {DOW.map((d) => (
                  <div key={d} className="pb-1 text-center text-[11px] font-medium text-muted-foreground">{d}</div>
                ))}
                {cells.map((cell, i) => (
                  <div key={i} className={cn("min-h-20 rounded-md border p-1", cell.day === null ? "border-transparent" : "bg-card")}>
                    {cell.day !== null && (
                      <>
                        <div className={cn("mb-0.5 text-right text-[11px]", isToday(cell.day) ? "font-semibold text-primary" : "text-muted-foreground")}>
                          {cell.day}
                        </div>
                        <div className="flex flex-col gap-0.5">
                          {cell.jobs.map((j) => (
                            <div
                              key={j.id}
                              className="truncate rounded bg-primary/10 px-1 py-0.5 text-[10px] text-primary"
                              title={`${j.name} — ${wsName(j.workspace_id)} (${j.next_run})`}
                            >
                              {parseNextRun(j.next_run)?.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}{" "}
                              {j.name}
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <p className="mt-3 text-center text-[11px] text-muted-foreground">Showing each automation's next scheduled run.</p>
          </div>
        )}

        {/* ── ACTIVITY TAB ── */}
        {tab === "activity" && (
          <div className="flex flex-col px-5 py-3">
            {activityLoading ? (
              <div className="flex items-center justify-center py-16 text-xs text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading activity…
              </div>
            ) : filteredActivity.length === 0 ? (
              <div className="rounded-xl border border-dashed py-16 text-center">
                <History className="mx-auto h-8 w-8 text-muted-foreground/40" strokeWidth={1} />
                <p className="mt-3 text-sm text-muted-foreground">No automation sessions recorded yet.</p>
              </div>
            ) : (
              <>
                <div className="divide-y divide-border">
                  {visibleActivity.map((item) => (
                    <ActivityRow key={item.id} item={item} onResume={onResume} />
                  ))}
                </div>
                {filteredActivity.length > visibleActivity.length && (
                  <div className="flex justify-center pt-3 pb-3">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs font-medium text-muted-foreground hover:text-foreground"
                      onClick={() => setActivityLimit((prev) => prev + 30)}
                    >
                      Show more ({filteredActivity.length - visibleActivity.length} remaining)
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
