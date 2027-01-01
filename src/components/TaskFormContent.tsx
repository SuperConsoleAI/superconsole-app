/**
 * TaskFormContent — unified task creation / editing form.
 *
 * Used by:
 *   - TasksView  (Add task dialog + pencil-edit dialog)
 *   - JobsDialog (project-page scheduled jobs dialog)
 *
 * Props
 * ─────
 *   workspaces       – all workspaces the user can see
 *   organizations    – all orgs (for the org/project picker)
 *   defaultOrgId     – which org is pre-selected on mount
 *   defaultWsId      – if set, locks workspace (used when editing)
 *   initialJob       – pre-fills every field for edit mode
 *   onSaved          – called after a successful add or update
 *   onCancel         – called when the user hits "Cancel"
 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  filterSlashItems,
  groupSlashItems,
  loadSlashItems,
  type SlashItem,
} from "@/lib/slash-items";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Maximize2,
  Minimize2,
  Plus,
  X,
} from "lucide-react";
import {
  api,
  CHAT_PROVIDERS,
  CLI_PRESETS,
  type Agent,
  type Job,
  type Organization,
  type Workspace,
  type WorkspaceConnector,
  type WorktreeItem,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import { CliModelPicker } from "@/components/CliModelPicker";
import { ScopeModelPicker, getOrModels, type OpenrouterModel } from "@/components/settings/models";
import { getDefaultModelForCli } from "@/lib/cli-models";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ComposerPlusMenu } from "@/components/ComposerPlusMenu";
import { cn, getActiveWorkspaceFilter } from "@/lib/utils";
import { useWorkspaces, normalizePath } from "@/lib/workspace-context";

// ─── Types ────────────────────────────────────────────────────────────────────

type Freq = "hourly" | "daily" | "weekdays" | "weekly" | "custom" | "manual";

const FREQUENCIES: { id: Freq; label: string }[] = [
  { id: "hourly",   label: "Hourly" },
  { id: "daily",    label: "Daily" },
  { id: "weekdays", label: "Weekdays" },
  { id: "weekly",   label: "Weekly" },
  { id: "custom",   label: "Custom cron" },
];

const WEEKDAYS = [
  { v: 1, label: "Monday" },
  { v: 2, label: "Tuesday" },
  { v: 3, label: "Wednesday" },
  { v: 4, label: "Thursday" },
  { v: 5, label: "Friday" },
  { v: 6, label: "Saturday" },
  { v: 0, label: "Sunday" },
];

const GH_EVENTS = ["push", "pull_request", "release", "workflow_run"];

// ─── Helpers ──────────────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, "0");

function buildCron(freq: Freq, time: string, weekday: number, custom: string): string {
  if (freq === "manual") return "manual";
  const [h, m] = time.split(":").map((x) => parseInt(x, 10) || 0);
  switch (freq) {
    case "hourly":   return "0 * * * *";
    case "daily":    return `${m} ${h} * * *`;
    case "weekdays": return `${m} ${h} * * 1-5`;
    case "weekly":   return `${m} ${h} * * ${weekday}`;
    default:         return custom.trim();
  }
}

function parseCron(cron: string): { freq: Freq; time: string; weekday: number } {
  if (!cron || cron === "manual") return { freq: "manual", time: "09:00", weekday: 1 };
  const fallback = { freq: "custom" as Freq, time: "09:00", weekday: 1 };
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) return fallback;
  const [m, h, dom, mon, dow] = parts;
  if (dom !== "*" || mon !== "*") return fallback;
  const numeric = (s: string) => /^\d+$/.test(s);
  if (m === "0" && h === "*" && dow === "*") return { freq: "hourly", time: "09:00", weekday: 1 };
  if (numeric(m) && numeric(h)) {
    const time = `${pad(parseInt(h, 10))}:${pad(parseInt(m, 10))}`;
    if (dow === "*")   return { freq: "daily",    time, weekday: 1 };
    if (dow === "1-5") return { freq: "weekdays", time, weekday: 1 };
    if (/^[0-6]$/.test(dow)) return { freq: "weekly", time, weekday: parseInt(dow, 10) };
  }
  return fallback;
}

function scheduleSummary(freq: Freq, time: string, weekday: number, cron: string): string {
  const wd = WEEKDAYS.find((w) => w.v === weekday)?.label ?? "Monday";
  switch (freq) {
    case "manual":   return "Run manually (play button)";
    case "hourly":   return "Every hour";
    case "daily":    return `Every day at ${time}`;
    case "weekdays": return `Weekdays (Mon–Fri) at ${time}`;
    case "weekly":   return `Every ${wd} at ${time}`;
    default:         return `cron: ${cron || "—"}`;
  }
}

function parseJson<T>(s: string | undefined | null, fallback: T): T {
  if (!s) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
}

// ─── Segment pill ─────────────────────────────────────────────────────────────

function Seg({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
        active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}


// ─── TaskFormContent ──────────────────────────────────────────────────────────

export interface AutomationFormContentProps {
  workspaces?: Workspace[];
  organizations?: Organization[];
  defaultOrgId?: number;
  /** When set the workspace picker is hidden and the form always saves to this ws */
  defaultWsId?: number;
  /** Pre-populate all fields for edit mode */
  initialJob?: Job | null;
  onSaved: () => void;
  onCancel: () => void;
}

export type TaskFormContentProps = AutomationFormContentProps;

export function AutomationFormContent({
  workspaces = [],
  organizations = [],
  defaultOrgId,
  defaultWsId,
  initialJob,
  onSaved,
  onCancel,
}: AutomationFormContentProps) {
  const { workspaces: ctxWorkspaces, organizations: ctxOrganizations } = useWorkspaces();
  const allWorkspaces = useMemo(
    () => (workspaces && workspaces.length > 0 ? workspaces : ctxWorkspaces),
    [workspaces, ctxWorkspaces]
  );
  const allOrgs = useMemo(
    () => (organizations && organizations.length > 0 ? organizations : ctxOrganizations),
    [organizations, ctxOrganizations]
  );

  // ── Pre-selected workspace from topbar / filter / defaultWsId ──────────────
  const activeWsFilterId = getActiveWorkspaceFilter();
  const targetWsId = defaultWsId ?? initialJob?.workspace_id ?? activeWsFilterId;
  const topbarWs = useMemo(() => {
    if (targetWsId) {
      return allWorkspaces.find((w) => w.id === targetWsId) ?? null;
    }
    return null;
  }, [allWorkspaces, targetWsId]);

  const initialOrgId = topbarWs?.organization_id ?? defaultOrgId ?? allOrgs[0]?.id ?? 0;
  const [selectedOrgId, setSelectedOrgId] = useState<number>(initialOrgId);
  const orgWorkspaces = useMemo(
    () => allWorkspaces.filter((w) => w.organization_id === selectedOrgId),
    [allWorkspaces, selectedOrgId],
  );
  const [selectedWsId, setSelectedWsId] = useState<number | null>(topbarWs?.id ?? null);
  const selectedWs = useMemo(
    () => {
      if (defaultWsId) return allWorkspaces.find((w) => w.id === defaultWsId) ?? null;
      if (selectedWsId) return allWorkspaces.find((w) => w.id === selectedWsId) ?? null;
      if (topbarWs && (topbarWs.organization_id === selectedOrgId || !selectedOrgId)) return topbarWs;
      return orgWorkspaces[0] ?? allWorkspaces[0] ?? null;
    },
    [allWorkspaces, defaultWsId, selectedWsId, topbarWs, selectedOrgId, orgWorkspaces],
  );

  useEffect(() => {
    if (topbarWs && !selectedWsId) {
      setSelectedWsId(topbarWs.id);
      if (topbarWs.organization_id) setSelectedOrgId(topbarWs.organization_id);
    }
  }, [topbarWs, selectedWsId]);

  // OpenRouter catalog for ScopeModelPicker
  const [orModels, setOrModels] = useState<OpenrouterModel[]>([]);
  useEffect(() => {
    getOrModels().then(setOrModels).catch(() => {});
  }, []);

  // ── Lazy-loaded workspace data ───────────────────────────────────────────────
  const [agents, setAgents]             = useState<Agent[]>([]);
  const [connectors, setConnectors]     = useState<WorkspaceConnector[]>([]);
  const [settings, setSettings]         = useState<Record<string, string>>({});

  useEffect(() => {
    if (!selectedWs) return;
    // Reset slash cache when workspace changes so items reload for the new ws.
    slashLoadedRef.current = false;
    setSlashItems([]);
    // Load agents from ALL workspaces in the org so agent picker is always full
    Promise.all(orgWorkspaces.map((w) => api.listAgents(w.id).catch(() => [] as Agent[])))
      .then((lists) => setAgents(lists.flat()))
      .catch(() => {});
    api.listWorkspaceConnectors(selectedWs.id).then(setConnectors).catch(() => {});
    api.gitWorktreeList(selectedWs.id)
      .then((wts) => {
        const wsPath = normalizePath(selectedWs.path);
        const valid = (wts ?? []).filter((w) => !w.isBare && normalizePath(w.path) !== wsPath);
        setWorktrees(valid);
        setWorktreeId((prev) => {
          if (prev && prev !== "__new__" && valid.some((w) => normalizePath(w.path) === normalizePath(prev))) return prev;
          if (prev === "__new__") return "__new__";
          return null;
        });
      })
      .catch(() => setWorktrees([]));
    api.getSettings().then((s) => setSettings(s || {})).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWs, orgWorkspaces]);

  // ── Core form state ──────────────────────────────────────────────────────────
  const [name, setName]       = useState("");
  const [command, setCommand] = useState("");

  // Worktree selection
  const [worktrees, setWorktrees]   = useState<WorktreeItem[]>([]);
  const [worktreeId, setWorktreeId] = useState<string | null>(null);

  // Run via
  const [runMode, setRunMode]     = useState<"cli" | "chat" | "agent" | "auto">("cli");
  const [cli, setCli]             = useState("claude");
  const [provider, setProvider]   = useState("anthropic");
  const [model, setModel]         = useState("");
  const [effort, setEffort]       = useState("medium");
  const [agentName, setAgentName] = useState("auto");
  const [agentMode, setAgentMode] = useState<"cli" | "chat" | "auto">("cli");
  const [agentCli, setAgentCli]   = useState("claude");

  // Schedule / trigger
  const [triggerType, setTriggerType] = useState<"cron" | "manual" | "api" | "github">("cron");
  const [freq, setFreq]               = useState<Freq>("weekly");
  const [timeOfDay, setTimeOfDay]     = useState("09:00");
  const [weekday, setWeekday]         = useState(1);
  const [customCron, setCustomCron]   = useState("0 9 * * 1");
  const [ghRepo, setGhRepo]           = useState("");
  const [ghEvent, setGhEvent]         = useState("push");
  const [ghBranch, setGhBranch]       = useState("main");

  // Execution target mode (Builder-first)
  const [targetMode, setTargetMode]   = useState<"direct" | "worktree">("direct");
  const [targetBranch, setTargetBranch] = useState("");

  // UI state
  const [promptExpanded, setPromptExpanded] = useState(false);
  const [connectorsOpen, setConnectorsOpen] = useState(false);
  const [checked, setChecked]               = useState<Record<string, boolean>>({});
  const [error, setError]                   = useState<string | null>(null);
  const [saving, setSaving]                 = useState(false);

  // Loop system
  const [loopType, setLoopType]       = useState<"none" | "command" | "inbox_approved" | "llm_score" | "contains" | "file_exists">("none");
  const [loopCommand, setLoopCommand] = useState("npm test");
  const [loopText, setLoopText]       = useState("");
  const [loopPath, setLoopPath]       = useState("");
  const [loopThreshold, setLoopThreshold] = useState(4);
  const [loopPrompt, setLoopPrompt]   = useState("Rate this output 1-5 for quality and correctness.");
  const [maxAttempts, setMaxAttempts] = useState(3);

  // Slash autocomplete
  const [slashItems, setSlashItems]   = useState<SlashItem[]>([]);
  const [slashOpen, setSlashOpen]     = useState(false);
  const [slashSelected, setSlashSelected] = useState(0);
  const [slashToken, setSlashToken]   = useState("");
  const slashLoadedRef                = useRef(false);
  const promptRef                     = useRef<HTMLTextAreaElement>(null);

  const ensureSlashItems = () => {
    if (slashLoadedRef.current || !selectedWs) return;
    slashLoadedRef.current = true;
    loadSlashItems(selectedWs.id)
      .then(setSlashItems)
      .catch(() => setSlashItems([]));
  };

  const schedule = useMemo(
    () => (triggerType === "manual" ? "manual" : buildCron(freq, timeOfDay, weekday, customCron)),
    [triggerType, freq, timeOfDay, weekday, customCron],
  );

  const allowedConnectors = useMemo(() => {
    const ids = Array.from(new Set(connectors.map((c) => c.service)));
    const on = ids.filter((id) => checked[id] !== false);
    return on.length === ids.length ? [] : on;
  }, [connectors, checked]);

  const validWorktrees = useMemo(
    () => worktrees.filter((w) => !w.isBare && normalizePath(w.path) !== normalizePath(selectedWs?.path)),
    [worktrees, selectedWs?.path]
  );
  // ── Pre-populate for edit mode ───────────────────────────────────────────────
  useEffect(() => {
    if (!initialJob) {
      if (runMode === "cli" && !model) {
        const def = getDefaultModelForCli(cli);
        if (def) setModel(def);
      }
      return;
    }
    const rc = parseJson<{
      cli?: string;
      provider?: string;
      model?: string;
      agent?: string;
      mode?: "cli" | "chat";
      effort?: string;
      thinking?: string;
      target_mode?: "direct" | "worktree";
      target_branch?: string;
      worktree_id?: string | null;
    }>(
      initialJob.run_config, {},
    );
    const tc = parseJson<{ cron?: string; repo?: string; event?: string; branch?: string }>(
      initialJob.trigger_config, {},
    );
    const allow = parseJson<string[]>(initialJob.allowed_connectors, []);
    const cron = tc.cron ?? initialJob.schedule;
    const parsed = parseCron(cron);

    setName(initialJob.name);
    setCommand(initialJob.command);
    const initialWt = initialJob.worktree_id ?? rc.worktree_id ?? null;
    const initialTm = (rc.target_mode || (initialWt ? "worktree" : "direct")) as "direct" | "worktree";
    setTargetMode(initialTm);
    setWorktreeId(initialWt ?? (initialTm === "worktree" ? "__new__" : null));
    if (rc.target_branch) setTargetBranch(rc.target_branch);
    setRunMode(initialJob.run_mode as "cli" | "chat" | "agent" | "auto");
    setAgentName(rc.agent ?? "auto");
    setAgentMode((rc.mode as "cli" | "chat" | "auto") ?? "cli");
    setAgentCli(rc.cli ?? "claude");
    setCli((initialJob as any).default_cli || rc.cli || "claude");
    setProvider((initialJob as any).default_provider || rc.provider || "anthropic");
    setModel((initialJob as any).default_model || rc.model || "");
    setEffort(initialJob.effort || rc.effort || rc.thinking || "medium");
    setTriggerType(
      (initialJob.trigger_type as string) === "manual" ? "manual" :
      (initialJob.trigger_type as string) === "github" ? "github" :
      (initialJob.trigger_type as string) === "api"    ? "api"    : "cron"
    );
    setFreq(parsed.freq);
    setTimeOfDay(parsed.time);
    setWeekday(parsed.weekday);
    setCustomCron(cron);
    setGhRepo(tc.repo ?? "");
    setGhEvent(tc.event ?? "push");
    setGhBranch(tc.branch ?? "main");

    if (allow.length > 0) {
      api.listWorkspaceConnectors(initialJob.workspace_id).then((cons) => {
        const map: Record<string, boolean> = {};
        for (const c of cons) map[c.service] = allow.includes(c.service);
        setChecked(map);
        setConnectorsOpen(true);
      }).catch(() => {});
    } else {
      setChecked({});
    }

    // Loop system
    if (initialJob.exit_condition) {
      try {
        const ec = JSON.parse(initialJob.exit_condition) as { type: string; command?: string; text?: string; path?: string; threshold?: number; prompt?: string };
        setLoopType(ec.type as typeof loopType);
        if (ec.command) setLoopCommand(ec.command);
        if (ec.text)    setLoopText(ec.text);
        if (ec.path)    setLoopPath(ec.path);
        if (ec.threshold !== undefined) setLoopThreshold(ec.threshold);
        if (ec.prompt)  setLoopPrompt(ec.prompt);
      } catch { /* ignore */ }
    } else {
      setLoopType("none");
    }
    setMaxAttempts(initialJob.max_attempts ?? 1);
  }, [initialJob]);

  // ── Submit ───────────────────────────────────────────────────────────────────
  const submit = async () => {
    if (!name.trim()) { setError("Name is required."); return; }
    if (runMode === "agent" && !agentName) { setError("Pick an agent."); return; }
    if (runMode !== "auto" && runMode !== "agent" && !command.trim()) { setError("A command / prompt is required."); return; }
    if (!selectedWs && !defaultWsId) { setError("Pick a project first."); return; }

    const wsId = selectedWs!.id;

    const eff = effort !== "off" ? effort : undefined;
    const baseRunConfig =
      runMode === "agent"
        ? agentMode === "auto"
          ? { agent: agentName, mode: "auto" }
          : agentMode === "cli"
            ? { agent: agentName, mode: "cli", cli: agentCli, model: model || undefined, effort: eff }
            : { agent: agentName, mode: "chat", provider, model: model || undefined, effort: eff }
        : runMode === "auto"
          ? {}
          : runMode === "cli"
            ? { cli, model: model || undefined, effort: eff }
            : { provider, model: model || undefined, effort: eff };

    let resolvedWorktreeId: string | null = null;
    if (targetMode === "worktree") {
      if (worktreeId && worktreeId !== "__new__") {
        resolvedWorktreeId = worktreeId;
      } else {
        const bName = targetBranch.trim() || `automation-${Date.now()}`;
        try {
          const wt = await api.gitWorktreeCreate(wsId, bName);
          resolvedWorktreeId = wt.path;
        } catch (err: any) {
          setError(`Failed to create worktree "${bName}": ${err?.message || err}`);
          setSaving(false);
          return;
        }
      }
    }

    const runConfig = {
      ...baseRunConfig,
      worktree_id: resolvedWorktreeId || undefined,
      target_mode: targetMode,
      target_branch: targetMode === "worktree" && targetBranch.trim() ? targetBranch.trim() : undefined,
    };

    const triggerConfig =
      triggerType === "cron"   ? { cron: schedule.trim() } :
      triggerType === "github" ? { repo: ghRepo.trim(), event: ghEvent, branch: ghBranch.trim() } :
      {};

    const finalSchedule = triggerType === "manual" ? "manual" : schedule.trim();

    // Build exit condition JSON or null
    const exitCondition: string | null = loopType === "none" ? null : (() => {
      const base: Record<string, unknown> = { type: loopType };
      if (loopType === "command") base.command = loopCommand.trim();
      if (loopType === "contains") base.text = loopText.trim();
      if (loopType === "file_exists") base.path = loopPath.trim();
      if (loopType === "llm_score") { base.threshold = loopThreshold; base.max = 5; base.prompt = loopPrompt.trim(); }
      return JSON.stringify(base);
    })();
    const finalMaxAttempts = loopType === "none" ? 1 : Math.max(1, maxAttempts);

    setError(null);
    setSaving(true);
    try {
      if (initialJob) {
        await api.updateJob(
          initialJob.id,
          name.trim(),
          command.trim(),
          finalSchedule,
          runMode,
          JSON.stringify(runConfig),
          triggerType,
          JSON.stringify(triggerConfig),
          JSON.stringify(allowedConnectors),
          exitCondition,
          finalMaxAttempts,
          resolvedWorktreeId,
          eff || null,
        );
      } else {
        await api.addJob(wsId, name.trim(), command.trim(), finalSchedule, {
          runMode,
          runConfig: JSON.stringify(runConfig),
          triggerType,
          triggerConfig: JSON.stringify(triggerConfig),
          allowedConnectors: JSON.stringify(allowedConnectors),
          exitCondition,
          maxAttempts: finalMaxAttempts,
          worktreeId: resolvedWorktreeId,
          effort: eff || null,
        });
      }
      onSaved();
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  const insert = (snippet: string) =>
    setCommand((c) => (c.trim() ? `${c.replace(/\s+$/, "")} ${snippet} ` : `${snippet} `));

  const httpPort = settings?.http_port || "8765";
  const apiToken = settings?.api_token || "<token>";
  const triggerCurl = `curl -X POST http://127.0.0.1:${httpPort}/trigger \\\n  -H "x-superconsole-token: ${apiToken}" \\\n  -d '{"workspace":"<name>","command":"${command || "<cmd>"}"}'`;

  const wsName = (id: number) => workspaces.find((w) => w.id === id)?.name ?? "—";
  const orgName = (id: number) => organizations.find((o) => o.id === id)?.name ?? "—";

  const groups: { scope: "project" | "org" | "account"; label: string }[] = [
    { scope: "project", label: "Project" },
    { scope: "org",     label: "Org" },
    { scope: "account", label: "Account" },
  ];

  // ── Render ───────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      {/* Org + Project picker (hidden in edit mode or when workspace is locked) */}
      {!defaultWsId && (
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">In</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-7 font-normal">
                {orgName(selectedOrgId)}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {organizations.map((o) => (
                <DropdownMenuItem key={o.id} onClick={() => { setSelectedOrgId(o.id); setSelectedWsId(null); }}>
                  {o.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <span className="text-xs text-muted-foreground">/</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-7 font-normal">
                {selectedWs?.name ?? "Pick project"}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {orgWorkspaces.length === 0 ? (
                <DropdownMenuItem disabled>No projects in this org</DropdownMenuItem>
              ) : (
                orgWorkspaces.map((w) => (
                  <DropdownMenuItem key={w.id} onClick={() => setSelectedWsId(w.id)}>
                    {w.name}
                  </DropdownMenuItem>
                ))
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {selectedWs && (
            <Badge variant="secondary" className="font-normal">{wsName(selectedWs.id)}</Badge>
          )}
        </div>
      )}

      {/* Name */}
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Task name (e.g. Daily CEO brief)"
        className="h-8 text-sm"
        autoFocus
      />

      {/* Run via */}
      <div className="space-y-2">
        <div className="text-xs font-medium text-muted-foreground">Run via</div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-lg border bg-background p-0.5">
            <Seg active={runMode === "cli"}   onClick={() => setRunMode("cli")}>CLI</Seg>
            <Seg active={runMode === "chat"}  onClick={() => setRunMode("chat")}>Chat</Seg>
            <Seg active={runMode === "agent"} onClick={() => setRunMode("agent")}>Agent</Seg>
            <Seg active={runMode === "auto"}  onClick={() => setRunMode("auto")}>Auto</Seg>
          </div>

          {runMode === "cli" && (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 gap-1.5 font-normal">
                    <PresetIcon preset={cli} className="h-3.5 w-3.5" />
                    {CLI_PRESETS.find((c) => c.id === cli)?.label ?? cli}
                    <ChevronDown className="h-3 w-3 opacity-40 ml-0.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {CLI_PRESETS.map((c) => (
                    <DropdownMenuItem
                      key={c.id}
                      onClick={() => {
                        setCli(c.id);
                        const def = getDefaultModelForCli(c.id);
                        if (def) setModel(def);
                      }}
                    >
                      <PresetIcon preset={c.id} className="h-3.5 w-3.5" />
                      {c.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <CliModelPicker cli={cli} model={model} onSelectModel={setModel} effort={effort} onSelectEffort={setEffort} />
            </>
          )}

          {runMode === "chat" && (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 gap-1.5 font-normal">
                    <ProviderIcon provider={provider} className="h-3.5 w-3.5" />
                    {CHAT_PROVIDERS.find((p) => p.id === provider)?.label ?? provider}
                    <ChevronDown className="h-3 w-3 opacity-40 ml-0.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {CHAT_PROVIDERS.map((p) => (
                    <DropdownMenuItem
                      key={p.id}
                      onClick={() => {
                        setProvider(p.id);
                        if (p.id === "anthropic") setModel("claude-3-7-sonnet");
                        else if (p.id === "openai") setModel("gpt-4o");
                        else if (p.id === "gemini") setModel("gemini-2.5-flash");
                        else if (p.id === "x-ai") setModel("grok-3");
                      }}
                    >
                      <ProviderIcon provider={p.id} className="h-3.5 w-3.5" />
                      {p.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <ScopeModelPicker
                provider={provider}
                model={model}
                effort={effort}
                onSelectModel={(m, p) => {
                  setModel(m);
                  if (p) setProvider(p);
                }}
                onSelectEffort={setEffort}
                orModels={orModels}
                showThinking={true}
              />
            </>
          )}

          {runMode === "agent" && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 flex-1 justify-start font-normal">
                  {agentName === "auto"
                    ? "Auto (router)"
                    : agentName || (agents.length ? "Select agent…" : "No agents")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuItem onClick={() => setAgentName("auto")}>
                  <span className="italic text-muted-foreground">Auto (router)</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {agents.length === 0 ? (
                  <DropdownMenuItem disabled>No named agents yet</DropdownMenuItem>
                ) : (
                  agents.map((a) => (
                    <DropdownMenuItem key={a.name} onClick={() => setAgentName(a.name)}>
                      {a.name}
                    </DropdownMenuItem>
                  ))
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {/* Agent harness: run via CLI / Chat / Auto when Agent is selected */}
        {runMode === "agent" && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 px-3 py-2">
            <span className="text-[11px] text-muted-foreground">Run via:</span>
            <div className="flex gap-1 rounded-lg border bg-background p-0.5">
              <Seg active={agentMode === "cli"}  onClick={() => setAgentMode("cli")}>CLI</Seg>
              <Seg active={agentMode === "chat"} onClick={() => setAgentMode("chat")}>Chat</Seg>
              <Seg active={agentMode === "auto"} onClick={() => setAgentMode("auto")}>Auto</Seg>
            </div>
            {agentMode === "cli" && (
              <>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-7 gap-1.5 font-normal">
                      <PresetIcon preset={agentCli} className="h-3 w-3" />
                      {CLI_PRESETS.find((c) => c.id === agentCli)?.label ?? agentCli}
                      <ChevronDown className="h-3 w-3 opacity-40 ml-0.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {CLI_PRESETS.map((c) => (
                      <DropdownMenuItem
                        key={c.id}
                        onClick={() => {
                          setAgentCli(c.id);
                          const def = getDefaultModelForCli(c.id);
                          if (def) setModel(def);
                        }}
                      >
                        <PresetIcon preset={c.id} className="h-3.5 w-3.5" />
                        {c.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <CliModelPicker cli={agentCli} model={model} onSelectModel={setModel} effort={effort} onSelectEffort={setEffort} size="xs" />
              </>
            )}
            {agentMode === "chat" && (
              <>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-7 gap-1.5 font-normal">
                      <ProviderIcon provider={provider} className="h-3 w-3" />
                      {CHAT_PROVIDERS.find((p) => p.id === provider)?.label ?? provider}
                      <ChevronDown className="h-3 w-3 opacity-40 ml-0.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {CHAT_PROVIDERS.map((p) => (
                      <DropdownMenuItem
                        key={p.id}
                        onClick={() => {
                          setProvider(p.id);
                          if (p.id === "anthropic") setModel("claude-3-7-sonnet");
                          else if (p.id === "openai") setModel("gpt-4o");
                          else if (p.id === "gemini") setModel("gemini-2.5-flash");
                          else if (p.id === "x-ai") setModel("grok-3");
                        }}
                      >
                        <ProviderIcon provider={p.id} className="h-3.5 w-3.5" />
                        {p.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <ScopeModelPicker
                  provider={provider}
                  model={model}
                  effort={effort}
                  onSelectModel={(m, p) => {
                    setModel(m);
                    if (p) setProvider(p);
                  }}
                  onSelectEffort={setEffort}
                  orModels={orModels}
                  showThinking={true}
                />
              </>
            )}
            {agentMode === "auto" && (
              <span className="text-[11px] text-muted-foreground">
                Router picks the best approach from project memory.
              </span>
            )}
          </div>
        )}

        {runMode === "auto" && (
          <p className="text-[11px] text-muted-foreground rounded-md border bg-muted/30 px-3 py-2 leading-relaxed">
            Router reads project memory and available agents to pick the best approach each run.
            Requires <span className="font-mono">.superconsole/agents/router/agent.md</span>
            {" "}(created automatically when you add a workspace).
          </p>
        )}

      </div>
      <div className="space-y-2">
        <div className="text-xs font-medium text-muted-foreground">Trigger</div>
        <div className="flex gap-1 rounded-lg border bg-background p-0.5 w-fit">
          <Seg active={triggerType === "cron"}   onClick={() => setTriggerType("cron")}>Schedule</Seg>
          <Seg active={triggerType === "manual"} onClick={() => setTriggerType("manual")}>Manual</Seg>
          <Seg active={triggerType === "api"}    onClick={() => setTriggerType("api")}>API</Seg>
          <Seg active={triggerType === "github"} onClick={() => setTriggerType("github")}>GitHub</Seg>
        </div>

        {triggerType === "manual" && (
          <p className="text-[11px] text-muted-foreground">
            Runs only when you click the play button — no automatic schedule.
          </p>
        )}

        {triggerType === "cron" && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1 rounded-lg border bg-background p-0.5">
                {FREQUENCIES.filter((f) => f.id !== "manual").map((fr) => (
                  <Seg key={fr.id} active={freq === fr.id} onClick={() => setFreq(fr.id)}>
                    {fr.label}
                  </Seg>
                ))}
              </div>
              {(freq === "daily" || freq === "weekdays" || freq === "weekly") && (
                <Input
                  type="time"
                  value={timeOfDay}
                  onChange={(e) => setTimeOfDay(e.target.value)}
                  className="h-8 w-28 text-sm"
                />
              )}
              {freq === "weekly" && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-8 font-normal">
                      {WEEKDAYS.find((w) => w.v === weekday)?.label ?? "Monday"}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {WEEKDAYS.map((w) => (
                      <DropdownMenuItem key={w.v} onClick={() => setWeekday(w.v)}>{w.label}</DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
            {freq === "custom" ? (
              <Input
                value={customCron}
                onChange={(e) => setCustomCron(e.target.value)}
                placeholder="min hour dom month dow  (e.g. 0 6 * * 1)"
                className="h-8 font-mono text-sm"
              />
            ) : (
              <p className="text-[11px] text-muted-foreground">
                {scheduleSummary(freq, timeOfDay, weekday, schedule)}
                <span className="ml-1.5 font-mono opacity-60">({schedule})</span>
              </p>
            )}
          </div>
        )}

        {triggerType === "api" && (
          <div className="space-y-1.5 rounded-md border bg-background p-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Trigger via Local HTTP Gateway (Zero Cost):</p>
              <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-600 dark:text-emerald-400">
                100% Local · No Cloud Relay
              </Badge>
            </div>
            <div className="flex items-start gap-2">
              <pre className="flex-1 overflow-x-auto rounded bg-muted px-2 py-1.5 font-mono text-[11px] leading-relaxed">
                {triggerCurl}
              </pre>
              <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" title="Copy"
                onClick={() => navigator.clipboard.writeText(triggerCurl)}>
                <Copy className="h-3.5 w-3.5" strokeWidth={1} />
              </Button>
            </div>
            {initialJob && (
              <p className="text-[11px] text-muted-foreground font-mono">
                Direct Webhook: <span className="text-foreground">http://127.0.0.1:{httpPort}/api/webhooks/{initialJob.id}</span>
              </p>
            )}
          </div>
        )}

        {triggerType === "github" && (
          <div className="space-y-2 rounded-md border bg-background p-2.5">
            <div className="grid grid-cols-2 gap-2">
              <Input value={ghRepo}   onChange={(e) => setGhRepo(e.target.value)}   placeholder="owner/repo" className="h-8 font-mono text-sm" />
              <Input value={ghBranch} onChange={(e) => setGhBranch(e.target.value)} placeholder="main"       className="h-8 font-mono text-sm" />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 font-normal">{ghEvent}</Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {GH_EVENTS.map((ev) => (
                    <DropdownMenuItem key={ev} onClick={() => setGhEvent(ev)}>{ev}</DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <Badge variant="outline" className="border-amber-500/40 text-[10px] text-amber-600 dark:text-amber-400">
              Webhook not yet active — config saved for future use
            </Badge>
          </div>
        )}
      </div>

      {/* Connector restrictions */}
      <div className="space-y-1.5">
        <button
          type="button"
          className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          onClick={() => setConnectorsOpen((v) => !v)}
        >
          {connectorsOpen
            ? <ChevronDown className="h-3.5 w-3.5" strokeWidth={1} />
            : <ChevronRight className="h-3.5 w-3.5" strokeWidth={1} />}
          Restrict connectors
        </button>
        {connectorsOpen && (
          <div className="space-y-2 rounded-md border bg-background p-2.5">
            {connectors.length === 0 ? (
              <p className="text-xs text-muted-foreground">No connectors in this project.</p>
            ) : (
              <>
                {groups.map((g) => {
                  const rows = connectors.filter((c) => c.scope === g.scope);
                  if (rows.length === 0) return null;
                  return (
                    <div key={g.scope} className="space-y-1">
                      <div className="text-[10px] font-semibold uppercase text-muted-foreground">{g.label}</div>
                      {rows.map((c) => {
                        const on = checked[c.service] !== false;
                        return (
                          <button
                            key={`${g.scope}:${c.service}`}
                            type="button"
                            className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-muted"
                            onClick={() => setChecked((m) => ({ ...m, [c.service]: !on }))}
                          >
                            <span className={cn(
                              "flex h-4 w-4 items-center justify-center rounded border",
                              on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40",
                            )}>
                              {on && <Check className="h-3 w-3" strokeWidth={2} />}
                            </span>
                            {c.label}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
                <p className="text-[11px] text-muted-foreground">
                  Leave all checked to allow access to all services.
                </p>
              </>
            )}
          </div>
        )}
      </div>

      {/* ── Execution Target / Worktree ──────────────────────────────────── */}
      <div className="space-y-2 rounded-md border bg-background p-2.5">
        <div className="flex items-center justify-between">
          <div className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
            <span>Execution Target</span>
            {validWorktrees.length > 0 && (
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-muted-foreground font-normal">
                {validWorktrees.length} worktree{validWorktrees.length > 1 ? "s" : ""}
              </Badge>
            )}
          </div>
          <span className="text-[11px] text-muted-foreground">
            {targetMode === "direct"
              ? "Modifies files directly in main project folder"
              : worktreeId && worktreeId !== "__new__"
                ? "Runs in isolated git worktree sandbox"
                : "Creates a new git worktree branch"}
          </span>
        </div>

        {/* Worktree / Target selector */}
        <div className="space-y-2">
          <select
            className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
            value={targetMode === "direct" ? "main" : (worktreeId || "__new__")}
            onChange={(e) => {
              const val = e.target.value;
              if (val === "main") {
                setTargetMode("direct");
                setWorktreeId(null);
              } else if (val === "__new__") {
                setTargetMode("worktree");
                setWorktreeId("__new__");
              } else {
                setTargetMode("worktree");
                setWorktreeId(val);
              }
            }}
          >
            <option value="main">⚡ Direct (Main Workspace)</option>
            {validWorktrees.length > 0 && (
              <optgroup label="Existing Worktrees">
                {validWorktrees.map((w) => (
                  <option key={w.path} value={w.path}>
                    🌳 {w.branch} ({w.path.split(/[/\\]/).filter(Boolean).pop()})
                  </option>
                ))}
              </optgroup>
            )}
            <option value="__new__">+ Create new worktree branch...</option>
          </select>

          {/* If new worktree is selected, branch name field immediately appears */}
          {targetMode === "worktree" && (worktreeId === "__new__" || !worktreeId) && (
            <div className="space-y-1 pt-1.5 border-t border-border/40">
              <label className="text-[11px] font-medium text-muted-foreground">Branch name (new worktree)</label>
              <Input
                value={targetBranch}
                onChange={(e) => setTargetBranch(e.target.value)}
                placeholder="e.g. automation-nightly-audit"
                className="h-7 text-xs font-mono"
                autoFocus
              />
              <p className="text-[10px] text-muted-foreground">
                A fresh git worktree sandbox will be created on save and linked to this task.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ── Loop system ───────────────────────────────────────────────────── */}
      <div className="space-y-2 rounded-md border bg-background p-2.5">
        <div className="text-xs font-semibold text-muted-foreground">Loop (optional)</div>

        {/* Exit condition selector */}
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {([
            ["none",            "None — run once"],
            ["command",         "Command exits 0"],
            ["inbox_approved",  "Inbox approved"],
            ["contains",        "Output contains"],
            ["file_exists",     "File exists"],
            ["llm_score",       "LLM score ≥"],
          ] as const).map(([val, label]) => (
            <label key={val} className="flex cursor-pointer items-center gap-1.5 text-xs">
              <input
                type="radio"
                name="loop_type"
                value={val}
                checked={loopType === val}
                onChange={() => setLoopType(val)}
                className="h-3 w-3 accent-primary"
              />
              {label}
              {val === "llm_score" && loopType === "llm_score" && (
                <input
                  type="number"
                  min={1} max={5} step={0.5}
                  value={loopThreshold}
                  onChange={(e) => setLoopThreshold(Number(e.target.value))}
                  className="ml-1 w-12 rounded border bg-muted px-1.5 py-0.5 text-xs"
                />
              )}
            </label>
          ))}
        </div>

        {/* Condition-specific input */}
        {loopType === "command" && (
          <Input
            value={loopCommand}
            onChange={(e) => setLoopCommand(e.target.value)}
            placeholder="npm test"
            className="h-7 font-mono text-xs"
          />
        )}
        {loopType === "contains" && (
          <Input
            value={loopText}
            onChange={(e) => setLoopText(e.target.value)}
            placeholder="DONE"
            className="h-7 font-mono text-xs"
          />
        )}
        {loopType === "file_exists" && (
          <Input
            value={loopPath}
            onChange={(e) => setLoopPath(e.target.value)}
            placeholder="output/report.md"
            className="h-7 font-mono text-xs"
          />
        )}
        {loopType === "llm_score" && (
          <textarea
            value={loopPrompt}
            onChange={(e) => setLoopPrompt(e.target.value)}
            rows={2}
            placeholder="Rate this output 1-5 for quality..."
            className="w-full resize-none rounded-md border bg-muted px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
          />
        )}

        {/* Max attempts + warning */}
        {loopType !== "none" && (
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              Max attempts
              <select
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(Number(e.target.value))}
                className="rounded border bg-muted px-1.5 py-0.5 text-xs"
              >
                {[2, 3, 5, 7, 10].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </label>
            <Badge variant="outline" className="border-amber-500/40 text-[10px] text-amber-600 dark:text-amber-400">
              ⚠️ Retries up to {maxAttempts}× — max ~{maxAttempts * 30}s
            </Badge>
          </div>
        )}
      </div>

      {runMode !== "agent" && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <div className="text-xs font-medium text-muted-foreground">Prompt</div>
              <ComposerPlusMenu
                workspaceId={selectedWs?.id ?? 0}
                projectId={selectedWs?.id.toString() ?? null}
                orgId={selectedWs?.organization_id.toString() ?? null}
                userId={null}
                onInsert={(snippet) => insert(snippet)}
                onPickFiles={() => {}}
                onGoSettings={() => {}}
                onGoSettingsTo={() => {}}
                onGoAgents={() => {}}
                triggerClassName="h-5 w-5"
                iconClassName="h-3.5 w-3.5"
              />
            </div>
            <button
              type="button"
              className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
              onClick={() => setPromptExpanded((v) => !v)}
            >
              {promptExpanded
                ? <Minimize2 className="h-3 w-3" strokeWidth={1} />
                : <Maximize2 className="h-3 w-3" strokeWidth={1} />}
              {promptExpanded ? "Collapse" : "Expand"}
            </button>
          </div>
          {/* Slash autocomplete dropdown — floats above the textarea */}
          {slashOpen && (() => {
            const filtered = filterSlashItems(slashItems, slashToken).slice(0, 32);
            const grouped = groupSlashItems(filtered);
            if (filtered.length === 0) return null;

            const applyToken = (item: SlashItem) => {
              const pos = promptRef.current?.selectionStart ?? command.length;
              const before = command.slice(0, pos);
              const tokenStart = before.lastIndexOf(slashToken);
              const after = command.slice(pos);
              const next =
                tokenStart >= 0
                  ? command.slice(0, tokenStart) + item.value + " " + after.trimStart()
                  : command + item.value + " ";
              setCommand(next);
              setSlashOpen(false);
              setSlashToken("");
              setSlashSelected(0);
              setTimeout(() => promptRef.current?.focus(), 0);
            };

            return (
              <div className="relative">
                <div className="absolute bottom-0 left-0 right-0 z-50 max-h-60 overflow-y-auto no-scrollbar rounded-md border bg-popover shadow-lg">
                  {grouped.map(([group, items]) => {
                    const groupStartIdx = filtered.indexOf(items[0]);
                    return (
                      <div key={group}>
                        <div className="border-b border-border/50 bg-muted/30 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {group}
                        </div>
                        {items.map((item, li) => {
                          const gi = groupStartIdx + li;
                          return (
                            <button
                              key={item.value}
                              className={cn(
                                "flex w-full items-baseline gap-2 px-3 py-1.5 text-left",
                                gi === slashSelected
                                  ? "bg-accent text-accent-foreground"
                                  : "text-popover-foreground hover:bg-accent/50",
                              )}
                              onMouseEnter={() => setSlashSelected(gi)}
                              onMouseDown={(e) => { e.preventDefault(); applyToken(item); }}
                            >
                              <span className="shrink-0 font-mono text-sm">{item.label}</span>
                              {item.description && (
                                <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                                  {item.description}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          <textarea
            ref={promptRef}
            value={command}
            onChange={(e) => {
              const next = e.target.value;
              setCommand(next);
              const pos = e.target.selectionStart ?? next.length;
              const before = next.slice(0, pos);
              const match = before.match(/(?:^|\s)(\/.*)$/);
              if (match) {
                setSlashToken(match[1]);
                setSlashOpen(true);
                setSlashSelected(0);
                ensureSlashItems();
              } else {
                setSlashOpen(false);
                setSlashToken("");
              }
            }}
            onKeyDown={(e) => {
              if (slashOpen) {
                const filtered = filterSlashItems(slashItems, slashToken).slice(0, 32);
                if (filtered.length > 0) {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSlashSelected((s) => (s + 1) % filtered.length);
                    return;
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSlashSelected((s) => (s - 1 + filtered.length) % filtered.length);
                    return;
                  }
                  if (e.key === "Tab" || e.key === "Enter") {
                    e.preventDefault();
                    const item = filtered[slashSelected];
                    const pos = promptRef.current?.selectionStart ?? command.length;
                    const before = command.slice(0, pos);
                    const tokenStart = before.lastIndexOf(slashToken);
                    const after = command.slice(pos);
                    const next =
                      tokenStart >= 0
                        ? command.slice(0, tokenStart) + item.value + " " + after.trimStart()
                        : command + item.value + " ";
                    setCommand(next);
                    setSlashOpen(false);
                    setSlashToken("");
                    setSlashSelected(0);
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setSlashOpen(false);
                    setSlashToken("");
                    return;
                  }
                }
              }
            }}
            placeholder="Prompt or shell command… (type / for skills, context, wiki, agents)"
            spellCheck={false}
            className={cn(
              "w-full resize-none rounded-md border border-input bg-transparent px-3 py-2 font-mono text-sm shadow-xs outline-none transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
              promptExpanded ? "min-h-64" : "min-h-20",
            )}
          />
        </div>
      )}

      {/* Error */}
      {error && <p className="text-xs text-destructive">{error}</p>}

      {/* Actions */}
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm" className="h-8" onClick={onCancel}>
          <X className="h-3.5 w-3.5" strokeWidth={1} />
          Cancel
        </Button>
        <Button size="sm" className="h-8" onClick={submit} disabled={saving}>
          <Plus className="h-3.5 w-3.5" strokeWidth={1} />
          {saving ? "Saving…" : initialJob ? "Save automation" : "Create Automation"}
        </Button>
      </div>
    </div>
  );
}

export const TaskFormContent = AutomationFormContent;
