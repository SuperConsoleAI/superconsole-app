/**
 * SuperBotsSidebar — Left-panel list of bots, matching the screenshot design.
 * Lists bots with avatar, display name, status dot, last message preview, time.
 * "New bot" button opens a creation dialog.
 */
import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Loader2, Pause, Play, MoreHorizontal, Trash2, Settings2, Sparkles, Coins } from "lucide-react";
import {
  api,
  CLI_PRESETS,
  type AgentRow,
  type CreateBotInput,
  type Workspace,
  type WorktreeItem,
} from "@/lib/api";
import { CliModelPicker } from "@/components/CliModelPicker";
import { ScopeModelPicker, getOrModels, type OpenrouterModel } from "@/components/settings/models";
import { BotUsageCost } from "./BotUsageCost";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { BotAvatar } from "./BotAvatar";

function fmtTime(s: string | null | undefined): string {
  if (!s) return "";
  const d = new Date(s.replace(" ", "T") + "Z");
  if (isNaN(d.getTime())) return "";
  const diff = Date.now() - d.getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}:${String(Math.floor((diff / 1000) % 60)).padStart(2, "0")}`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

interface SuperBotsSidebarProps {
  workspace: Workspace;
  selectedBotSlug: string | null;
  onSelectBot: (slug: string) => void;
  onOpenInspect?: (slug: string) => void;
}

const APPROVAL_MODES = [
  { value: "auto", label: "Auto — approve everything" },
  { value: "sensitive", label: "Sensitive — ask on risky actions" },
  { value: "manual", label: "Manual — ask before every action" },
] as const;

const MEMORY_SCOPES = [
  { value: "all", label: "All — full project memory" },
  { value: "session", label: "Session — this session only" },
  { value: "none", label: "None — stateless" },
] as const;

export function SuperBotsSidebar({
  workspace,
  selectedBotSlug,
  onSelectBot,
  onOpenInspect,
}: SuperBotsSidebarProps) {
  const [bots, setBots] = useState<AgentRow[]>([]);
  const [worktrees, setWorktrees] = useState<WorktreeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [usageBot, setUsageBot] = useState<AgentRow | null>(null);
  const [orModels, setOrModels] = useState<OpenrouterModel[]>([]);

  // Creation form state
  const [form, setForm] = useState<CreateBotInput>({
    name: "",
    displayName: "",
    jobDescription: "",
    approvalMode: "sensitive",
    memoryScope: "all",
    budgetUsdWeekly: null,
    worktreeId: null,
    defaultRunMode: "native",
    defaultCli: "claude",
    defaultProvider: "anthropic",
    defaultModel: "",
    effort: "off",
  });
  const [showAdvanced, setShowAdvanced] = useState(false);

  const loadBots = useCallback(() => {
    setLoading(true);
    api.listBots(workspace.id)
      .then((result) => setBots(result ?? []))
      .catch(() => setBots([]))
      .finally(() => setLoading(false));
  }, [workspace.id]);

  useEffect(() => {
    getOrModels().then(setOrModels).catch(() => {});
    loadBots();
    api.gitWorktreeList(workspace.id)
      .then((wts) => setWorktrees(wts ?? []))
      .catch(() => setWorktrees([]));
    // Refresh on bot-status events
    const refreshHandler = () => {
      loadBots();
      api.gitWorktreeList(workspace.id)
        .then((wts) => setWorktrees(wts ?? []))
        .catch(() => setWorktrees([]));
    };
    const openCreateHandler = () => setCreateOpen(true);
    window.addEventListener("superbots-refresh", refreshHandler);
    window.addEventListener("superbots-open-create", openCreateHandler);
    return () => {
      window.removeEventListener("superbots-refresh", refreshHandler);
      window.removeEventListener("superbots-open-create", openCreateHandler);
    };
  }, [loadBots, workspace.id]);

  const filtered = (bots ?? []).filter(
    (b) =>
      (b.displayName || b.name).toLowerCase().includes(query.toLowerCase()) ||
      (b.description ?? "").toLowerCase().includes(query.toLowerCase()),
  );

  const handleCreate = async () => {
    if (!form.name.trim() || !form.displayName.trim()) return;
    setCreating(true);
    setCreateError(null);
    try {
      const created = await api.createBot(workspace.id, {
        ...form,
        name: form.name.trim(),
        displayName: form.displayName.trim(),
        jobDescription: form.jobDescription.trim(),
      });
      setBots((prev) => [...prev, created]);
      setCreateOpen(false);
      setForm({
        name: "",
        displayName: "",
        jobDescription: "",
        approvalMode: "sensitive",
        memoryScope: "all",
        budgetUsdWeekly: null,
        worktreeId: null,
        defaultRunMode: "native",
        defaultCli: "claude",
        defaultProvider: "anthropic",
        defaultModel: "",
        effort: "off",
      });
      setShowAdvanced(false);
      onSelectBot(created.name);
    } catch (e) {
      setCreateError(String(e));
    } finally {
      setCreating(false);
    }
  };

  const handlePauseToggle = async (bot: AgentRow, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (bot.paused) await api.resumeBot(workspace.id, bot.name);
      else await api.pauseBot(workspace.id, bot.name);
      loadBots();
    } catch { /* ignore */ }
  };

  return (
    <div className="flex flex-col h-full w-full md:w-[300px] shrink-0 bg-sidebar border-r border-sidebar-border">
      {/* Search & New Bot action */}
      <div className="p-2 pb-1.5 flex items-center gap-1.5 shrink-0">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
          <Input
            id="superbots-search"
            className="h-7 pl-8 text-xs bg-muted/40 border-0 focus-visible:ring-0 rounded-md"
            placeholder="Search bots..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Button
          id="superbots-new-btn"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-md text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent shrink-0 cursor-pointer"
          onClick={() => setCreateOpen(true)}
          title={`New bot in ${workspace.name}`}
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* Bot list */}
      <ScrollArea className="flex-1 min-h-0">
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12 px-4 text-center">
            <div className="h-10 w-10 rounded-full bg-muted/60 flex items-center justify-center">
              <Plus className="h-5 w-5 text-muted-foreground" />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground/80">
                {query ? "No bots match" : "Create your first bot"}
              </p>
              {!query && (
                <p className="text-xs text-muted-foreground mt-1">
                  Bots are always-on AI team members that work autonomously.
                </p>
              )}
            </div>
            {!query && (
              <Button
                id="superbots-create-first-btn"
                size="sm"
                className="mt-1 h-7 text-xs"
                onClick={() => setCreateOpen(true)}
              >
                <Plus className="h-3 w-3 mr-1" /> New bot
              </Button>
            )}
          </div>
        ) : (
          <div className="pb-2">
            {filtered.map((bot) => {
              const isSelected = bot.name === selectedBotSlug;
              const status = bot.paused
                ? "paused"
                : "idle"; // Phase 2 will wire "working" / "approval"
              return (
                <BotRow
                  key={bot.id || bot.name}
                  bot={bot}
                  status={status}
                  selected={isSelected}
                  onSelect={() => onSelectBot(bot.name)}
                  onPauseToggle={(e) => handlePauseToggle(bot, e)}
                  onInspect={onOpenInspect ? () => onOpenInspect(bot.name) : undefined}
                  onShowUsage={() => setUsageBot(bot)}
                  onRefresh={loadBots}
                  workspaceId={workspace.id}
                />
              );
            })}
          </div>
        )}
      </ScrollArea>

      {/* Create bot dialog */}
      <Dialog open={createOpen} onOpenChange={(v) => { setCreateOpen(v); if (!v) setCreateError(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center justify-between gap-2 pr-6">
              <DialogTitle>New bot</DialogTitle>
              <span className="text-xs font-normal text-muted-foreground px-2 py-0.5 rounded-full bg-muted border border-border/40">
                in <strong className="text-foreground">{workspace.name}</strong>
              </span>
            </div>
            <DialogDescription className="text-xs text-muted-foreground mt-1">
              Configure an autonomous bot for <span className="font-medium text-foreground">{workspace.name}</span>. Identity files will be saved in <code className="text-[11px] bg-muted px-1 py-0.5 rounded text-foreground">.superconsole/agents/</code>.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3 py-1">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">Name (slug)</label>
              <Input
                id="bot-create-slug"
                className="h-8 text-sm"
                placeholder="sales-outbound"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">Display name</label>
              <Input
                id="bot-create-display"
                className="h-8 text-sm"
                placeholder="Sales Outbound"
                value={form.displayName}
                onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">Job description</label>
              <textarea
                id="bot-create-job"
                className="min-h-[72px] rounded-md border border-input bg-transparent px-3 py-2 text-sm resize-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                placeholder="What does this bot do? e.g. Manage outbound sales pipeline: pull leads, draft emails, report weekly."
                value={form.jobDescription}
                onChange={(e) => setForm((f) => ({ ...f, jobDescription: e.target.value }))}
              />
            </div>

            {/* Default Runner & Model */}
            <div className="flex flex-col gap-2 rounded-lg border border-border/60 bg-muted/10 p-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-foreground">Default runner & model</label>
                <div className="flex gap-1 rounded-md border bg-background p-0.5">
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, defaultRunMode: "native" }))}
                    className={cn(
                      "rounded px-2.5 py-0.5 text-xs font-medium transition-colors",
                      (form.defaultRunMode || "native") === "native"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, defaultRunMode: "cli" }))}
                    className={cn(
                      "rounded px-2.5 py-0.5 text-xs font-medium transition-colors",
                      form.defaultRunMode === "cli"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    CLI
                  </button>
                </div>
              </div>

              {form.defaultRunMode === "cli" ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-muted-foreground w-16 shrink-0">CLI Tool</label>
                    <select
                      className="h-8 rounded-md border border-input bg-background px-2 text-xs flex-1 focus:outline-none focus:ring-1 focus:ring-ring"
                      value={form.defaultCli || "claude"}
                      onChange={(e) => setForm((f) => ({ ...f, defaultCli: e.target.value }))}
                    >
                      {CLI_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-muted-foreground w-16 shrink-0">Model</label>
                    <div className="flex-1 min-w-0">
                      <CliModelPicker
                        cli={form.defaultCli || "claude"}
                        model={form.defaultModel || ""}
                        onSelectModel={(m) => setForm((f) => ({ ...f, defaultModel: m }))}
                        effort={form.effort || ""}
                        onSelectEffort={(eff) => setForm((f) => ({ ...f, effort: eff }))}
                        className="w-full justify-between"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <label className="text-xs text-muted-foreground w-16 shrink-0">Model</label>
                  <div className="flex-1 min-w-0">
                    <ScopeModelPicker
                      provider={form.defaultProvider || "anthropic"}
                      model={form.defaultModel || ""}
                      effort={form.effort || "off"}
                      onSelectModel={(selectedModel, selectedProvider) => {
                        setForm((f) => ({
                          ...f,
                          defaultModel: selectedModel,
                          ...(selectedProvider ? { defaultProvider: selectedProvider } : {}),
                        }));
                      }}
                      onSelectEffort={(eff) => setForm((f) => ({ ...f, effort: eff }))}
                      orModels={orModels}
                      showThinking={true}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Advanced toggle */}
            <button
              className="text-xs text-muted-foreground hover:text-foreground text-left"
              onClick={() => setShowAdvanced((v) => !v)}
            >
              {showAdvanced ? "▾ Hide" : "▸ Show"} advanced options
            </button>
            {showAdvanced && (
              <div className="flex flex-col gap-3 border border-border/50 rounded-lg p-3 bg-muted/20">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-muted-foreground">Approval mode</label>
                  <select
                    className="h-8 rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                    value={form.approvalMode}
                    onChange={(e) => setForm((f) => ({ ...f, approvalMode: e.target.value as any }))}
                  >
                    {APPROVAL_MODES.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-muted-foreground">Memory scope</label>
                  <select
                    className="h-8 rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                    value={form.memoryScope}
                    onChange={(e) => setForm((f) => ({ ...f, memoryScope: e.target.value as any }))}
                  >
                    {MEMORY_SCOPES.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-muted-foreground">Execution worktree</label>
                  <select
                    className="h-8 rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                    value={form.worktreeId ?? ""}
                    onChange={(e) => setForm((f) => ({ ...f, worktreeId: e.target.value || null }))}
                  >
                    <option value="">Main workspace (default)</option>
                    {worktrees
                      .filter((w) => !w.isBare && w.path !== workspace.path)
                      .map((w) => (
                        <option key={w.path} value={w.path}>
                          {w.branch} ({w.path.split("/").pop()})
                        </option>
                      ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-muted-foreground">Weekly budget (USD)</label>
                  <Input
                    className="h-8 text-sm"
                    type="number"
                    min={0}
                    step={1}
                    placeholder="Unlimited"
                    value={form.budgetUsdWeekly ?? ""}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        budgetUsdWeekly: e.target.value === "" ? null : Number(e.target.value),
                      }))
                    }
                  />
                </div>
              </div>
            )}

            {createError && (
              <p className="text-xs text-destructive">{createError}</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              id="bot-create-submit"
              size="sm"
              disabled={creating || !form.name.trim() || !form.displayName.trim()}
              onClick={handleCreate}
            >
              {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : null}
              Create bot
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bot usage popup from agent_usage table */}
      <BotUsageCost
        open={Boolean(usageBot)}
        onOpenChange={(v) => !v && setUsageBot(null)}
        bot={usageBot}
        workspace={workspace}
      />
    </div>
  );
}

// ── BotRow ──────────────────────────────────────────────────────────────────

interface BotRowProps {
  bot: AgentRow;
  status: "working" | "approval" | "paused" | "idle";
  selected: boolean;
  onSelect: () => void;
  onPauseToggle: (e: React.MouseEvent) => void;
  onInspect?: () => void;
  onShowUsage?: () => void;
  onRefresh: () => void;
  workspaceId: number;
}

function BotRow({
  bot,
  status,
  selected,
  onSelect,
  onPauseToggle,
  onInspect,
  onShowUsage,
  onRefresh,
  workspaceId,
}: BotRowProps) {
  const displayName = bot.displayName || bot.name;
  const preview = bot.description?.slice(0, 60) || "";

  return (
    <button
      id={`bot-row-${bot.name}`}
      onClick={onSelect}
      className={cn(
        "w-full flex items-center gap-2.5 px-3 py-2.5 transition-all text-left group relative cursor-pointer",
        selected
          ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium border-l-2 border-primary pl-[10px]"
          : "hover:bg-sidebar-accent/60 text-sidebar-foreground",
      )}
    >
      <BotAvatar
        slug={bot.name}
        displayName={bot.displayName}
        avatarColor={bot.avatarColor}
        status={status}
        size="md"
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1">
          <span className={cn("text-[13px] truncate", selected ? "font-semibold text-foreground" : "font-medium text-foreground/90")}>
            {displayName}
          </span>
          <span className="text-[10px] text-muted-foreground flex-shrink-0">
            {bot.updatedAt ? fmtTime(bot.updatedAt) : ""}
          </span>
        </div>
        <p className={cn(
          "text-xs truncate mt-0.5",
          status === "paused" ? "text-muted-foreground/50 italic" : "text-muted-foreground",
        )}>
          {status === "paused" ? "Paused" : preview || "No activity yet"}
        </p>
      </div>

      {/* Context menu — only visible on hover */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <div
            className="flex-shrink-0 h-6 w-6 rounded flex items-center justify-center transition-opacity opacity-0 group-hover:opacity-100 hover:bg-muted/60 text-muted-foreground hover:text-foreground cursor-pointer"
            onClick={(e) => e.stopPropagation()}
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </div>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          {onInspect && (
            <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onInspect(); }}>
              <Settings2 className="h-3.5 w-3.5 mr-2" /> Inspect
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onShowUsage?.(); }}>
            <Coins className="h-3.5 w-3.5 mr-2 text-primary" /> View Usage & Cost
          </DropdownMenuItem>
          <DropdownMenuItem onClick={(e) => { onPauseToggle(e); }}>
            {bot.paused
              ? <><Play className="h-3.5 w-3.5 mr-2" /> Resume</>
              : <><Pause className="h-3.5 w-3.5 mr-2" /> Pause</>}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              api.runBotHeadless(workspaceId, bot.name, "manual")
                .then(() => onRefresh?.())
                .catch(console.error);
            }}
          >
            <Sparkles className="h-3.5 w-3.5 mr-2 text-primary" /> Run in background
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onClick={(e) => {
              e.stopPropagation();
              api.deleteAgent(workspaceId, bot.name)
                .then(onRefresh)
                .catch(() => {});
            }}
          >
            <Trash2 className="h-3.5 w-3.5 mr-2" /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </button>
  );
}
