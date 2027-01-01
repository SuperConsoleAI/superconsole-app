/**
 * TaskDialog — dedicated modal dialog for creating builder tasks.
 *
 * Extracted from TasksView with:
 * - Active workspace auto-selection (topbar filter / initialWorkspaceId)
 * - Worktree selector (Direct vs Existing Worktrees dropdown vs Create New Worktree)
 * - Runner mode switcher (CLI vs Chat)
 * - CLI preset selector + CliModelPicker (with thinking effort)
 * - Chat provider selector + ScopeModelPicker (with thinking effort)
 * - Priority, source, and description fields
 */
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import {
  api,
  type Task,
  type Workspace,
  type Organization,
  type WorktreeItem,
  CLI_PRESETS,
  CHAT_PROVIDERS,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import { CliModelPicker } from "@/components/CliModelPicker";
import { ScopeModelPicker, getOrModels, type OpenrouterModel } from "@/components/settings/models";
import { getDefaultModelForCli } from "@/lib/cli-models";
import { normalizePath } from "@/lib/workspace-context";
import { cn, getActiveWorkspaceFilter } from "@/lib/utils";

export interface TaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaces: Workspace[];
  organizations?: Organization[];
  initialWorkspaceId?: number;
  onTaskCreated?: (task: Task) => void;
}

function Seg({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
        active
          ? "bg-muted text-foreground shadow-2xs font-semibold"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

export function TaskDialog({
  open,
  onOpenChange,
  workspaces,
  initialWorkspaceId,
  onTaskCreated,
}: TaskDialogProps) {
  // Pre-selected workspace: topbar filter -> initialWorkspaceId -> first workspace
  const activeWsId = getActiveWorkspaceFilter(initialWorkspaceId);
  const [formWsId, setFormWsId] = useState<number>(() => activeWsId ?? workspaces[0]?.id ?? 1);

  // Sync workspace whenever dialog opens
  useEffect(() => {
    if (open) {
      const active = getActiveWorkspaceFilter(initialWorkspaceId) ?? workspaces[0]?.id ?? 1;
      setFormWsId(active);
    }
  }, [open, initialWorkspaceId, workspaces]);

  const selectedWs = useMemo(() => workspaces.find((w) => w.id === formWsId), [workspaces, formWsId]);

  // Task Details
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [priority, setPriority] = useState<"urgent" | "high" | "medium" | "low">("medium");
  const [source, setSource] = useState<"local" | "github" | "linear">("local");
  const [submitting, setSubmitting] = useState(false);

  // Execution target & worktrees
  const [targetMode, setTargetMode] = useState<"direct" | "worktree">("direct");
  const [worktreeId, setWorktreeId] = useState<string | null>(null);
  const [branch, setBranch] = useState("");
  const [worktrees, setWorktrees] = useState<WorktreeItem[]>([]);

  // Runner & Models
  const [runMode, setRunMode] = useState<"cli" | "chat">("cli");
  const [cli, setCli] = useState("claude");
  const [provider, setFormProvider] = useState("anthropic");
  const [model, setModel] = useState("");
  const [effort, setEffort] = useState("medium");
  const [orModels, setOrModels] = useState<OpenrouterModel[]>([]);

  useEffect(() => {
    getOrModels().then(setOrModels).catch(() => {});
  }, []);

  // Fetch worktrees whenever selected workspace changes
  useEffect(() => {
    if (!formWsId) return;
    const ws = workspaces.find((w) => w.id === formWsId);
    api.gitWorktreeList(formWsId)
      .then((wts) => {
        const wsPath = normalizePath(ws?.path);
        const valid = (wts ?? []).filter((w) => !w.isBare && normalizePath(w.path) !== wsPath);
        setWorktrees(valid);
        setWorktreeId(null);
      })
      .catch(() => setWorktrees([]));
  }, [formWsId, workspaces]);

  // Create Task
  const handleCreate = async () => {
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    try {
      let finalBranch = branch.trim() || undefined;
      let finalWorktreeId: string | null = null;

      if (targetMode === "worktree") {
        if (worktreeId && worktreeId !== "__new__") {
          finalWorktreeId = worktreeId;
          const found = worktrees.find((w) => normalizePath(w.path) === normalizePath(worktreeId));
          finalBranch = found?.branch || undefined;
        } else if (finalBranch) {
          try {
            const newWt = await api.gitWorktreeCreate(formWsId, finalBranch, "main");
            if (newWt?.path) finalWorktreeId = newWt.path;
          } catch (err) {
            console.warn("Could not create worktree upfront:", err);
          }
        }
      }

      const newTask = await api.createTask(formWsId, title.trim(), {
        description: desc.trim() || undefined,
        priority,
        targetMode,
        targetBranch: finalBranch,
        assignee: runMode === "cli" ? cli : provider,
        labels: source !== "local" ? source : undefined,
        worktreeId: finalWorktreeId,
        runMode,
        defaultCli: runMode === "cli" ? cli : undefined,
        defaultProvider: runMode === "chat" ? provider : undefined,
        defaultModel: model || (runMode === "cli" ? getDefaultModelForCli(cli) : undefined) || undefined,
        effort,
      });

      // Reset
      setTitle("");
      setDesc("");
      setBranch("");
      setWorktreeId(null);
      setTargetMode("direct");
      onOpenChange(false);
      onTaskCreated?.(newTask);
    } catch (e) {
      console.error("Failed to create task", e);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">New Task</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Source & Workspace */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Source</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as any)}
                className="mt-1 flex h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs focus:ring-1 focus:ring-primary"
              >
                <option value="local">Local SuperConsole Task</option>
                <option value="github">GitHub Issue</option>
                <option value="linear">Linear Issue</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Project / Workspace</label>
              <select
                value={formWsId}
                onChange={(e) => setFormWsId(Number(e.target.value))}
                className="mt-1 flex h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs focus:ring-1 focus:ring-primary"
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="text-xs font-medium text-muted-foreground">Title</label>
            <Input
              placeholder="e.g. Add dark mode toggle or fix auth redirect bug"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 text-xs"
              autoFocus
            />
          </div>

          {/* Details */}
          <div>
            <label className="text-xs font-medium text-muted-foreground">Details & Requirements</label>
            <Textarea
              placeholder="Provide detailed instructions or edge cases for the agent..."
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              className="mt-1 min-h-[75px] text-xs"
            />
          </div>

          {/* Priority */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as any)}
              className="flex h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="urgent">🔴 Urgent</option>
              <option value="high">🟠 High</option>
              <option value="medium">🔵 Medium</option>
              <option value="low">⚪ Low</option>
            </select>
          </div>

          {/* Execution Target / Worktree */}
          <div className="space-y-2 rounded-md border bg-muted/20 p-2.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                <span>Execution Target</span>
                {worktrees.length > 0 && (
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-muted-foreground font-normal">
                    {worktrees.length} worktree{worktrees.length > 1 ? "s" : ""}
                  </Badge>
                )}
              </div>
              <span className="text-[11px] text-muted-foreground">
                {targetMode === "direct"
                  ? "Modifies files directly in workspace"
                  : worktreeId && worktreeId !== "__new__"
                    ? "Runs in isolated git worktree sandbox"
                    : "Creates a new git worktree branch"}
              </span>
            </div>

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
              <option value="main">⚡ Direct ({selectedWs?.name ?? "Main Workspace"})</option>
              {worktrees.length > 0 && (
                <optgroup label="Existing Worktrees">
                  {worktrees.map((w) => (
                    <option key={w.path} value={w.path}>
                      🌳 {w.branch} ({w.path.split(/[/\\]/).filter(Boolean).pop()})
                    </option>
                  ))}
                </optgroup>
              )}
              <option value="__new__">+ Create new worktree branch...</option>
            </select>

            {targetMode === "worktree" && (worktreeId === "__new__" || !worktreeId) && (
              <div className="space-y-1 pt-1.5 border-t border-border/40">
                <label className="text-[11px] font-medium text-muted-foreground">Branch name (new worktree)</label>
                <Input
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  placeholder="e.g. task-auth-refactor"
                  className="h-8 text-xs font-mono"
                />
              </div>
            )}
          </div>

          {/* Run via: CLI / Chat + Model & Effort */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Run via</label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1 rounded-lg border bg-background p-0.5">
                <Seg active={runMode === "cli"} onClick={() => setRunMode("cli")}>
                  CLI
                </Seg>
                <Seg active={runMode === "chat"} onClick={() => setRunMode("chat")}>
                  Chat
                </Seg>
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
                  <CliModelPicker
                    cli={cli}
                    model={model}
                    onSelectModel={setModel}
                    effort={effort}
                    onSelectEffort={setEffort}
                  />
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
                            setFormProvider(p.id);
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
                      if (p) setFormProvider(p);
                    }}
                    onSelectEffort={setEffort}
                    orModels={orModels}
                    showThinking={true}
                  />
                </>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="pt-2">
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleCreate} disabled={!title.trim() || submitting}>
            {submitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
            Create Task
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
