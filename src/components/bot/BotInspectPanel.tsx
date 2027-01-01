/**
 * BotInspectPanel — Right-side slide-in panel for bot identity + files.
 *
 * Phase 1: Identity tab only (agent.md, SOUL.md, MEMORY.md editors).
 * Phase 2+ stubs: Approvals, Schedule, Access, Activity, Usage.
 */
import { useEffect, useState } from "react";
import {
  Brain,
  CalendarClock,
  CheckCircle,
  FileText,
  LayoutDashboard,
  Loader2,
  BarChart3,
  Shield,
  ShieldAlert,
  X,
  Plus,
  Trash2,
  DollarSign,
  Info,
} from "lucide-react";
import { api, CLI_PRESETS, type AgentRow, type Workspace, type BotApprovalRow, type BotUsageSessionItem, type BotUsageSummary, type WorktreeItem } from "@/lib/api";
import { CliModelPicker } from "@/components/CliModelPicker";
import { ScopeModelPicker, getOrModels, type OpenrouterModel } from "@/components/settings/models";
import { fmtTokens, fmtUsd } from "@/components/SessionUsageCost";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { BotAvatar } from "./BotAvatar";
import { ApprovalCard } from "./ApprovalCard";

type Tab = "identity" | "approvals" | "schedule" | "access" | "activity" | "usage";

const TABS: { id: Tab; label: string; icon: React.ReactNode; phase?: number }[] = [
  { id: "identity", label: "Identity", icon: <Brain className="h-3.5 w-3.5" /> },
  { id: "approvals", label: "Approvals", icon: <CheckCircle className="h-3.5 w-3.5" /> },
  { id: "access", label: "Access", icon: <Shield className="h-3.5 w-3.5" /> },
  { id: "usage", label: "Usage", icon: <BarChart3 className="h-3.5 w-3.5" /> },
  { id: "schedule", label: "Schedule", icon: <CalendarClock className="h-3.5 w-3.5" />, phase: 2 },
  { id: "activity", label: "Activity", icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
];

interface FileCardProps {
  label: string;
  filename: string;
  content: string;
  onChange: (v: string) => void;
  onSave: () => void;
  saving?: boolean;
  rows?: number;
}

function FileCard({ label, filename, content, onChange, onSave, saving, rows = 10 }: FileCardProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <FileText className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs font-medium text-foreground/80">{label}</span>
          <span className="text-[10px] text-muted-foreground font-mono">({filename})</span>
        </div>
        <Button
          id={`bot-inspect-save-${filename}`}
          size="sm"
          variant="ghost"
          className="h-5 px-2 text-[10px] text-muted-foreground hover:text-foreground"
          onClick={onSave}
          disabled={saving}
        >
          {saving ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : "Save"}
        </Button>
      </div>
      <textarea
        className="w-full font-mono text-xs rounded-md border border-border/60 bg-muted/20 px-3 py-2 resize-y focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring min-h-[80px]"
        rows={rows}
        value={content}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

interface BotInspectPanelProps {
  workspace: Workspace;
  bot: AgentRow;
  onClose: () => void;
}

export function BotInspectPanel({ workspace, bot, onClose }: BotInspectPanelProps) {
  const [tab, setTab] = useState<Tab>("identity");
  const [agentMd, setAgentMd] = useState("");
  const [soulMd, setSoulMd] = useState("");
  const [memoryMd, setMemoryMd] = useState("");
  const [savingAgent, setSavingAgent] = useState(false);
  const [savingSoul, setSavingSoul] = useState(false);
  const [savingMemory, setSavingMemory] = useState(false);

  // Worktrees state
  const [worktrees, setWorktrees] = useState<WorktreeItem[]>([]);
  const [selectedWorktree, setSelectedWorktree] = useState<string | null>(bot.worktreeId ?? null);
  const [updatingWorktree, setUpdatingWorktree] = useState(false);

  // Runner state
  const [defaultRunMode, setDefaultRunMode] = useState<string>(bot.defaultRunMode || "native");
  const [defaultCli, setDefaultCli] = useState<string>(bot.defaultCli || "claude");
  const [defaultModel, setDefaultModel] = useState<string>(bot.defaultModel || "");
  const [defaultEffort, setDefaultEffort] = useState<string>(bot.effort || "off");
  const [defaultProvider, setDefaultProvider] = useState<string>(bot.defaultProvider || "anthropic");
  const [orModels, setOrModels] = useState<OpenrouterModel[]>([]);
  const [updatingRunner, setUpdatingRunner] = useState(false);

  // Access tab state
  const [approvalMode, setApprovalMode] = useState<string>(bot.approvalMode || "sensitive");
  const [updatingMode, setUpdatingMode] = useState(false);
  const [allowlist, setAllowlist] = useState<string[]>([]);
  const [newRule, setNewRule] = useState("");
  const [loadingAllowlist, setLoadingAllowlist] = useState(false);

  // Approvals tab state
  const [approvals, setApprovals] = useState<BotApprovalRow[]>([]);
  const [loadingApprovals, setLoadingApprovals] = useState(false);

  const pendingCount = approvals.filter((a) => a.status === "pending").length;
  const decisionApprovals = approvals.filter(
    (a) => a.status === "pending" || a.status === "approved" || a.status === "denied",
  );

  // Usage tab state
  const [weeklyCost, setWeeklyCost] = useState<number | null>(null);
  const [botSummary, setBotSummary] = useState<BotUsageSummary | null>(null);
  const [usageSessions, setUsageSessions] = useState<BotUsageSessionItem[]>([]);
  const [loadingUsageSessions, setLoadingUsageSessions] = useState(false);

  useEffect(() => {
    setSelectedWorktree(bot.worktreeId ?? null);
  }, [bot.worktreeId]);

  useEffect(() => {
    setDefaultRunMode(bot.defaultRunMode || "native");
    setDefaultCli(bot.defaultCli || "claude");
    setDefaultModel(bot.defaultModel || "");
    setDefaultEffort(bot.effort || "off");
    setDefaultProvider(bot.defaultProvider || "anthropic");
  }, [bot.defaultRunMode, bot.defaultCli, bot.defaultModel, bot.effort, bot.defaultProvider]);

  useEffect(() => {
    getOrModels().then(setOrModels).catch(() => {});
    api.gitWorktreeList(workspace.id)
      .then((wts) => setWorktrees(wts ?? []))
      .catch(() => setWorktrees([]));
  }, [workspace.id]);

  useEffect(() => {
    // Load the agent definition
    api.readAgent(workspace.id, bot.name)
      .then((a) => {
        setAgentMd(a.instructions || "");
      })
      .catch(() => {});

    // Load SOUL.md and MEMORY.md via file read (read_attachment path)
    const base = `${workspace.path}/.superconsole/agents/${bot.name}`;
    api.readAttachment(`${base}/SOUL.md`).then(setSoulMd).catch(() => setSoulMd(""));
    api.readAttachment(`${base}/MEMORY.md`).then(setMemoryMd).catch(() => setMemoryMd(""));
  }, [bot.name, workspace.id, workspace.path]);

  // Load tab-specific data on tab switch
  useEffect(() => {
    if (tab === "access") {
      setLoadingAllowlist(true);
      api.getBotAllowlist(workspace.id, bot.name)
        .then(setAllowlist)
        .catch(() => setAllowlist([]))
        .finally(() => setLoadingAllowlist(false));
    } else if (tab === "approvals" || tab === "activity") {
      setLoadingApprovals(true);
      api.listBotApprovals(workspace.id, bot.name)
        .then(setApprovals)
        .catch(() => setApprovals([]))
        .finally(() => setLoadingApprovals(false));
    } else if (tab === "usage") {
      api.botWeeklyCost(workspace.id, bot.name)
        .then(setWeeklyCost)
        .catch(() => setWeeklyCost(null));
      api.botUsage(workspace.project_id ?? "", bot.name)
        .then(setBotSummary)
        .catch(() => setBotSummary(null));
      setLoadingUsageSessions(true);
      api.listBotUsageSessions(workspace.id, bot.name)
        .then(setUsageSessions)
        .catch(() => setUsageSessions([]))
        .finally(() => setLoadingUsageSessions(false));
    }
  }, [tab, workspace.id, workspace.project_id, bot.name]);

  const handleModeChange = async (newMode: string) => {
    setUpdatingMode(true);
    try {
      await api.setBotApprovalMode(workspace.id, bot.name, newMode);
      setApprovalMode(newMode);
    } catch (e) {
      console.error("Failed to update approval mode:", e);
    } finally {
      setUpdatingMode(false);
    }
  };

  const handleWorktreeChange = async (newWt: string | null) => {
    setUpdatingWorktree(true);
    try {
      await api.setBotWorktree(workspace.id, bot.name, newWt);
      setSelectedWorktree(newWt);
      bot.worktreeId = newWt;
      window.dispatchEvent(new CustomEvent("superbots-refresh"));
    } catch (e) {
      console.error("Failed to update bot worktree:", e);
    } finally {
      setUpdatingWorktree(false);
    }
  };

  const handleRunnerChange = async (
    mode: string,
    cli: string,
    model: string,
    effort: string = defaultEffort,
    provider: string = defaultProvider,
  ) => {
    setUpdatingRunner(true);
    try {
      await api.setBotRunner(workspace.id, bot.name, mode, cli, provider || bot.defaultProvider || "", model, effort);
      setDefaultRunMode(mode);
      setDefaultCli(cli);
      setDefaultModel(model);
      setDefaultEffort(effort);
      setDefaultProvider(provider);
      bot.defaultRunMode = mode;
      bot.defaultCli = cli;
      bot.defaultModel = model;
      bot.effort = effort;
      bot.defaultProvider = provider;
      window.dispatchEvent(new CustomEvent("superbots-refresh"));
    } catch (e) {
      console.error("Failed to update bot runner:", e);
    } finally {
      setUpdatingRunner(false);
    }
  };

  const handleAddRule = async () => {
    const trimmed = newRule.trim();
    if (!trimmed) return;
    try {
      await api.addBotAllowlistRule(workspace.id, bot.name, trimmed);
      setAllowlist((prev) => [...prev, trimmed]);
      setNewRule("");
    } catch (e) {
      console.error("Failed to add allowlist rule:", e);
    }
  };

  const handleRemoveRule = async (index: number) => {
    const updated = allowlist.filter((_, i) => i !== index);
    try {
      await api.setBotAllowlist(workspace.id, bot.name, updated);
      setAllowlist(updated);
    } catch (e) {
      console.error("Failed to remove allowlist rule:", e);
    }
  };

  const saveAgent = async () => {
    setSavingAgent(true);
    try {
      const current = await api.readAgent(workspace.id, bot.name);
      await api.saveAgent(workspace.id, { ...current, instructions: agentMd });
    } finally {
      setSavingAgent(false);
    }
  };

  const saveFile = async (
    filename: string,
    content: string,
    setSaving: (v: boolean) => void,
  ) => {
    setSaving(true);
    try {
      const base = `${workspace.path}/.superconsole/agents/${bot.name}`;
      await api.execCommand(
        `cat > '${base}/${filename}' << 'SUPERBOTS_EOF'\n${content}\nSUPERBOTS_EOF`,
        workspace.path,
      );
    } catch (e) {
      console.error("[BotInspectPanel] save file failed:", e);
    } finally {
      setSaving(false);
    }
  };

  const displayName = bot.displayName || bot.name;

  return (
    <div
      id={`bot-inspect-panel-${bot.name}`}
      className="flex flex-col h-full w-full md:w-[340px] shrink-0 bg-sidebar border-l border-sidebar-border"
    >
      {/* Header — 53px height */}
      <div className="flex items-center gap-2.5 px-3 border-b border-sidebar-border flex-shrink-0 h-[53px]">
        <BotAvatar slug={bot.name} displayName={bot.displayName} avatarColor={bot.avatarColor} size="sm" />
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold truncate">{displayName}</p>
          <p className="text-[10px] text-muted-foreground font-mono">{bot.name}</p>
        </div>
        <Button
          id="bot-inspect-close"
          variant="ghost"
          size="icon"
          className="h-6 w-6 flex-shrink-0"
          onClick={onClose}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* Tab bar */}
      <div className="flex items-center gap-0.5 px-2 pt-1.5 pb-0 border-b border-border/40 flex-shrink-0 overflow-x-auto no-scrollbar">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`bot-inspect-tab-${t.id}`}
            onClick={() => setTab(t.id)}
            className={cn(
              "flex items-center gap-1 px-2 py-1.5 text-[11px] rounded-t-md border-b-2 transition-colors whitespace-nowrap",
              tab === t.id
                ? "border-foreground text-foreground font-medium"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.icon}
            {t.label}
            {t.id === "approvals" && pendingCount > 0 && (
              <span className="text-[9px] px-1 py-0.2 rounded-full bg-amber-500/20 text-amber-400 font-semibold">
                {pendingCount}
              </span>
            )}
            {t.phase && t.phase > 1 && (
              <span className="text-[8px] px-1 py-0.5 rounded bg-muted text-muted-foreground font-medium">
                P{t.phase}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <ScrollArea className="flex-1 min-h-0">
        <div className="p-3 flex flex-col gap-4">
          {tab === "identity" && (
            <>
              {/* Bot meta */}
              <div className="rounded-lg border border-border/50 bg-muted/20 p-3 flex flex-col gap-1.5 text-[11px]">
                <MetaRow label="Approval mode" value={approvalMode} />
                <MetaRow label="Memory scope" value={bot.memoryScope || "all"} />
                <MetaRow
                  label="Budget"
                  value={bot.budgetUsdWeekly != null ? `$${bot.budgetUsdWeekly}/wk` : "Unlimited"}
                />
                <MetaRow label="Status" value={bot.paused ? "Paused" : "Active"} />
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/30">
                  <span className="text-muted-foreground flex items-center gap-1">
                    Worktree
                    {updatingWorktree && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                  </span>
                  <select
                    className="h-6 rounded border border-input bg-background/80 px-1 text-[11px] max-w-[170px] truncate focus:outline-none focus:ring-1 focus:ring-ring"
                    value={selectedWorktree ?? ""}
                    disabled={updatingWorktree}
                    onChange={(e) => handleWorktreeChange(e.target.value || null)}
                  >
                    <option value="">Main workspace</option>
                    {worktrees
                      .filter((w) => !w.isBare && w.path !== workspace.path)
                      .map((w) => (
                        <option key={w.path} value={w.path}>
                          {w.branch} ({w.path.split("/").pop()})
                        </option>
                      ))}
                  </select>
                </div>
                {/* Default Runner */}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/30">
                  <span className="text-muted-foreground flex items-center gap-1">
                    Runner
                    {updatingRunner && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                  </span>
                  <select
                    className="h-6 rounded border border-input bg-background/80 px-1 text-[11px] max-w-[170px] truncate focus:outline-none focus:ring-1 focus:ring-ring"
                    value={defaultRunMode === "cli" ? defaultCli : "native"}
                    disabled={updatingRunner}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "native") {
                        handleRunnerChange("native", defaultCli, defaultModel);
                      } else {
                        handleRunnerChange("cli", val, defaultModel);
                      }
                    }}
                  >
                    <option value="native">Chat (Native)</option>
                    <optgroup label="CLI Tools">
                      {CLI_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                {/* Default Model */}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/30">
                  <span className="text-muted-foreground">Model</span>
                  {defaultRunMode === "cli" ? (
                    <div className="max-w-[200px]">
                      <CliModelPicker
                        cli={defaultCli}
                        model={defaultModel}
                        onSelectModel={(m) => handleRunnerChange(defaultRunMode, defaultCli, m, defaultEffort)}
                        effort={defaultEffort}
                        onSelectEffort={(eff) => handleRunnerChange(defaultRunMode, defaultCli, defaultModel, eff)}
                        size="xs"
                      />
                    </div>
                  ) : (
                    <div className="max-w-[240px]">
                      <ScopeModelPicker
                        provider={defaultProvider || bot.defaultProvider || "anthropic"}
                        model={defaultModel}
                        effort={defaultEffort}
                        onSelectModel={(m, p) => {
                          const resolvedProv = p || defaultProvider;
                          handleRunnerChange(defaultRunMode, defaultCli, m, defaultEffort, resolvedProv);
                        }}
                        onSelectEffort={(eff) => handleRunnerChange(defaultRunMode, defaultCli, defaultModel, eff, defaultProvider)}
                        orModels={orModels}
                        showThinking={true}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* File editors */}
              <FileCard
                label="System instructions"
                filename="agent.md"
                content={agentMd}
                onChange={setAgentMd}
                onSave={saveAgent}
                saving={savingAgent}
                rows={8}
              />
              <FileCard
                label="Soul"
                filename="SOUL.md"
                content={soulMd}
                onChange={setSoulMd}
                onSave={() => saveFile("SOUL.md", soulMd, setSavingSoul)}
                saving={savingSoul}
                rows={6}
              />
              <FileCard
                label="Memory"
                filename="MEMORY.md"
                content={memoryMd}
                onChange={setMemoryMd}
                onSave={() => saveFile("MEMORY.md", memoryMd, setSavingMemory)}
                saving={savingMemory}
                rows={8}
              />
            </>
          )}

          {tab === "access" && (
            <div className="flex flex-col gap-4">
              {/* CLI Permission Boundary Notice */}
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 flex items-start gap-2.5 text-xs text-amber-200/90 leading-relaxed">
                <ShieldAlert className="h-4 w-4 text-amber-400 flex-shrink-0 mt-0.5" />
                <div className="flex flex-col gap-0.5">
                  <span className="font-semibold text-foreground text-[11px]">Permission Boundary</span>
                  <span className="text-[11px] text-muted-foreground">
                    SuperConsole tools are gated. This CLI&apos;s own shell and file tools follow its own permission mode.
                  </span>
                </div>
              </div>

              {/* Approval Mode */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">Approval Mode</span>
                  {updatingMode && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                </div>
                <div className="flex flex-col gap-1.5">
                  {[
                    {
                      id: "sensitive",
                      label: "Sensitive (Default)",
                      desc: "Requires human approval for writes, exec, external connectors & skills",
                    },
                    {
                      id: "always",
                      label: "Always",
                      desc: "Requires human approval before executing any tool",
                    },
                    {
                      id: "never",
                      label: "Never",
                      desc: "Allows all tools without gating (use with caution)",
                    },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => handleModeChange(opt.id)}
                      disabled={updatingMode}
                      className={cn(
                        "flex flex-col items-start p-2.5 rounded-lg border text-left transition-colors",
                        approvalMode === opt.id
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border/60 bg-muted/10 text-muted-foreground hover:bg-muted/30 hover:text-foreground",
                      )}
                    >
                      <div className="flex items-center gap-1.5 font-medium text-xs">
                        <span
                          className={cn(
                            "h-2 w-2 rounded-full",
                            approvalMode === opt.id ? "bg-primary" : "bg-muted-foreground/40",
                          )}
                        />
                        {opt.label}
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5 leading-tight">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Allowlist (Always Allow Rules) */}
              <div className="flex flex-col gap-2 pt-2 border-t border-border/40">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-foreground">Always Allow Rules</span>
                    <p className="text-[10px] text-muted-foreground">Tools exempt from approval gates</p>
                  </div>
                  {loadingAllowlist && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                </div>

                {/* Add rule input */}
                <div className="flex items-center gap-1.5">
                  <input
                    value={newRule}
                    onChange={(e) => setNewRule(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleAddRule();
                    }}
                    placeholder="e.g. connector_request:github"
                    className="flex-1 rounded-md border border-border/60 bg-muted/20 px-2.5 py-1 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/40 font-mono"
                  />
                  <Button
                    size="sm"
                    className="h-7 px-2.5 gap-1 text-xs"
                    onClick={handleAddRule}
                    disabled={!newRule.trim()}
                  >
                    <Plus className="h-3 w-3" />
                    Add
                  </Button>
                </div>

                {/* Rules list */}
                <div className="flex flex-col gap-1 mt-1">
                  {allowlist.length === 0 ? (
                    <div className="p-3 text-center rounded-md border border-dashed border-border/50 text-[11px] text-muted-foreground">
                      No rules configured yet. Approving a tool with &ldquo;Always allow&rdquo; will add it here.
                    </div>
                  ) : (
                    allowlist.map((rule, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-md border border-border/50 bg-muted/20 text-xs font-mono"
                      >
                        <span className="truncate text-foreground/90">{rule}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-5 w-5 text-muted-foreground hover:text-destructive"
                          onClick={() => handleRemoveRule(idx)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === "approvals" && (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-foreground">Decision Queue & History</span>
                  {pendingCount > 0 && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-medium">
                      {pendingCount} waiting
                    </span>
                  )}
                </div>
                {loadingApprovals && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
              </div>

              {decisionApprovals.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-8 text-center border border-dashed border-border/50 rounded-lg">
                  <CheckCircle className="h-6 w-6 text-emerald-500/60" />
                  <p className="text-xs font-medium text-foreground/80">No pending or past approvals</p>
                  <p className="text-[10px] text-muted-foreground max-w-[200px]">
                    When this bot calls gated tools, approvals will appear here and in your Inbox.
                  </p>
                </div>
              ) : (
                decisionApprovals.map((appr) => (
                  <ApprovalCard
                    key={appr.id}
                    approval={appr}
                    onResolved={(id, approved) => {
                      setApprovals((prev) =>
                        prev.map((a) =>
                          a.id === id
                            ? {
                                ...a,
                                status: approved ? "approved" : "denied",
                                decidedVia: "desktop",
                              }
                            : a,
                        ),
                      );
                    }}
                  />
                ))
              )}
            </div>
          )}

          {tab === "usage" && (
            <div className="flex flex-col gap-3">
              <div className="rounded-lg border border-border/50 bg-muted/20 p-3 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <DollarSign className="h-3.5 w-3.5 text-emerald-400" />
                  Cost & Budget
                </div>
                <div className="flex justify-between items-center text-xs pt-1 border-t border-border/40">
                  <span className="text-muted-foreground">This Week:</span>
                  <span className="font-semibold text-foreground font-mono">
                    {weeklyCost != null ? `$${weeklyCost.toFixed(3)}` : "—"}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-muted-foreground">Weekly Cap:</span>
                  <span className="font-semibold text-foreground font-mono">
                    {bot.budgetUsdWeekly != null ? `$${bot.budgetUsdWeekly.toFixed(2)}` : "Unlimited"}
                  </span>
                </div>
                <p className="text-[10px] text-muted-foreground pt-1.5 border-t border-border/40 leading-relaxed">
                  Weekly cap is checked at turn start; a running CLI session is not stopped mid-run and its cost lands when it finishes.
                </p>
              </div>

              {botSummary && (
                <div className="rounded-lg border border-border/50 bg-muted/20 p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                    <div className="flex items-center gap-1.5">
                      <BarChart3 className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Lifetime Usage</span>
                    </div>
                    {botSummary.estimated && (
                      <span className="shrink-0 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20 px-1.5 py-0.5 text-[9px] font-mono uppercase">
                        estimated
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-border/40 text-xs">
                    <div>
                      <span className="text-muted-foreground block text-[10px]">Total Cost</span>
                      <span className="font-semibold text-foreground font-mono">{fmtUsd(botSummary.cost_usd)}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[10px]">Total Tokens</span>
                      <span className="font-semibold text-foreground font-mono">{fmtTokens(botSummary.tokens_total)}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] pt-1 border-t border-border/40 text-muted-foreground">
                    <div className="flex justify-between">
                      <span>Prompt:</span>
                      <span className="font-mono text-foreground">{fmtTokens(botSummary.tokens_prompt)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Cached:</span>
                      <span className="font-mono text-foreground">{fmtTokens(botSummary.tokens_prompt_cached)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Completion:</span>
                      <span className="font-mono text-foreground">{fmtTokens(botSummary.tokens_completion)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Reasoning:</span>
                      <span className="font-mono text-foreground">{fmtTokens(botSummary.tokens_reasoning)}</span>
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-border/50 bg-muted/20 p-3 flex flex-col gap-1.5 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Info className="h-3.5 w-3.5 text-muted-foreground" />
                  Memory Configuration
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-border/40">
                  <span className="text-muted-foreground">Scope:</span>
                  <span className="capitalize font-medium text-foreground">{bot.memoryScope || "all"}</span>
                </div>
              </div>

              {/* Sessions & Cost Breakdown List */}
              <div className="rounded-lg border border-border/50 bg-muted/20 p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                  <div className="flex items-center gap-1.5">
                    <BarChart3 className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Session Activity & Cost</span>
                  </div>
                  {loadingUsageSessions && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                </div>

                <div className="flex flex-col gap-1 pt-1 border-t border-border/40">
                  {usageSessions.length === 0 ? (
                    <p className="py-2 text-center text-[11px] text-muted-foreground">No session activity recorded yet.</p>
                  ) : (
                    usageSessions.map((item, idx) => (
                      <div
                        key={item.session_id + idx}
                        className="flex items-center justify-between py-1 px-1.5 rounded hover:bg-accent/40 text-xs"
                      >
                        <div className="flex items-center gap-1.5 min-w-0 flex-1 mr-2">
                          <span className={cn(
                            "truncate font-medium",
                            item.is_deleted ? "text-muted-foreground italic" : "text-foreground"
                          )}>
                            {item.name}
                          </span>
                          {item.is_archived && (
                            <span className="shrink-0 rounded bg-muted px-1.5 py-0.2 text-[9px] font-mono text-muted-foreground uppercase">
                              archived
                            </span>
                          )}
                          {item.is_deleted && (
                            <span className="shrink-0 rounded bg-muted/60 px-1.5 py-0.2 text-[9px] font-mono text-muted-foreground uppercase">
                              orphaned
                            </span>
                          )}
                          {item.estimated && (
                            <span className="shrink-0 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20 px-1.5 py-0.2 text-[9px] font-mono uppercase">
                              estimated
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-mono text-[11px] text-muted-foreground">
                          {item.tokens > 0 && <span>{fmtTokens(item.tokens)} tok</span>}
                          <span className="font-semibold text-foreground">{fmtUsd(item.cost_usd)}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === "schedule" && (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <CalendarClock className="h-8 w-8 text-muted-foreground/60" />
              <div>
                <p className="text-xs font-semibold text-foreground/90">Routine & Heartbeat Schedule</p>
                <p className="text-[11px] text-muted-foreground mt-1 max-w-[220px]">
                  Routines create dedicated background sessions with <code className="font-mono text-[10px]">channel=&apos;routine&apos;</code>.
                </p>
              </div>
            </div>
          )}

          {tab === "activity" && (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-foreground">Activity & Audit Feed</span>
                {loadingApprovals && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
              </div>

              {approvals.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-8 text-center border border-dashed border-border/50 rounded-lg">
                  <LayoutDashboard className="h-6 w-6 text-muted-foreground/60" />
                  <p className="text-xs font-medium text-foreground/80">No activity recorded yet</p>
                  <p className="text-[10px] text-muted-foreground max-w-[220px]">
                    When this bot modifies soul, writes memory, or executes tools, audit records will appear here.
                  </p>
                </div>
              ) : (
                approvals.map((act) => (
                  <div
                    key={act.id}
                    className="flex flex-col gap-1.5 p-2.5 rounded-lg border border-border/60 bg-muted/20 text-xs"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium truncate">
                          {act.toolName || "action"}
                        </span>
                        {act.decidedVia && (
                          <span className="text-[9px] px-1 py-0.2 rounded bg-muted text-muted-foreground uppercase">
                            via {act.decidedVia}
                          </span>
                        )}
                      </div>
                      <span
                        className={cn(
                          "text-[10px] font-medium capitalize px-1.5 py-0.5 rounded-full border",
                          act.status === "executed" && "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
                          act.status === "approved" && "border-blue-500/30 bg-blue-500/10 text-blue-400",
                          act.status === "denied" && "border-red-500/30 bg-red-500/10 text-red-400",
                          act.status === "pending" && "border-amber-500/30 bg-amber-500/10 text-amber-400",
                          act.status === "expired" && "border-slate-500/30 bg-slate-500/10 text-muted-foreground",
                        )}
                      >
                        {act.status}
                      </span>
                    </div>

                    <p className="text-[11px] text-foreground/90 font-medium leading-tight">
                      {act.summary || "Bot action executed"}
                    </p>

                    {act.resolvedReason && (
                      <p className="text-[10px] text-muted-foreground italic">
                        Reason: {act.resolvedReason}
                      </p>
                    )}

                    <div className="flex items-center justify-between pt-1 border-t border-border/30 text-[10px] text-muted-foreground">
                      <span>{act.resolvedAt || act.createdAt}</span>
                      {act.sessionId && (
                        <span className="font-mono truncate max-w-[120px]">
                          sess: {act.sessionId.slice(0, 10)}...
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground/90 capitalize">{value}</span>
    </div>
  );
}
