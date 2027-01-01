import { useState, useMemo, useEffect } from "react";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  MessageSquare,
  SquareTerminal,
  FolderGit2,
} from "lucide-react";
import { MobileMessageInput } from "./MobileMessageInput";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CLI_PRESETS, api, type ExtendedGitStatus } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface MobileTaskSummary {
  id: string;
  title: string;
  projectName?: string;
  branchName: string;
  modelName: string;
  status: "approval" | "working" | "done" | "input";
  elapsedTime: string;
  changedFilesCount: number;
  additions: number;
  deletions: number;
  currentStepMessage?: string;
  testsPassedCount?: number;
  totalTestsCount?: number;
  runner?: string;
  provider?: string;
}

function getTaskRunnerIcon(task: MobileTaskSummary) {
  const runner = (task.runner || "").toLowerCase();
  const model = (task.modelName || "").toLowerCase();
  const title = (task.title || "").toLowerCase();
  const isNativeChat = runner === "native-chat" || runner === "openrouter";

  // 1. Check for CLI runners (when not in native chat mode)
  const cliPresets = ["antigravity", "claude", "codex", "droid", "cursor", "opencode", "grok", "warp"];
  if (!isNativeChat) {
    const matchedCli = cliPresets.find(
      (p) => runner === p || runner.includes(p) || (!task.provider && title.includes(p))
    );
    if (matchedCli) {
      return <PresetIcon preset={matchedCli} className="h-4 w-4 shrink-0" />;
    }
  }

  // 2. Check for chat providers
  if (task.provider && task.provider !== "cli") {
    return (
      <ProviderIcon
        provider={task.provider}
        model={task.modelName}
        preferProvider={true}
        className="h-4 w-4 shrink-0 opacity-90"
      />
    );
  }

  if (model.includes("gemini") || model.includes("google")) {
    return <ProviderIcon provider="google" model={task.modelName} preferProvider={true} className="h-4 w-4 shrink-0" />;
  }
  if (model.includes("claude") || model.includes("anthropic")) {
    return <ProviderIcon provider="anthropic" model={task.modelName} preferProvider={true} className="h-4 w-4 shrink-0" />;
  }
  if (model.includes("gpt") || model.includes("openai") || model.includes("o1") || model.includes("o3")) {
    return <ProviderIcon provider="openai" model={task.modelName} preferProvider={true} className="h-4 w-4 shrink-0" />;
  }
  if (model.includes("grok") || model.includes("xai") || model.includes("x-ai")) {
    return <ProviderIcon provider="x-ai" model={task.modelName} preferProvider={true} className="h-4 w-4 shrink-0" />;
  }

  // 3. Fallback to MessageSquare for chat sessions
  return <MessageSquare className="h-4 w-4 shrink-0 text-primary" />;
}

function formatTaskBranchOrJob(task: MobileTaskSummary) {
  const runner = (task.runner || "").toLowerCase();
  const isChat = runner === "native-chat" || runner === "openrouter" || (task.provider && task.provider !== "cli");
  const b = (task.branchName || "").trim();
  if (b) {
    if (b.startsWith("chat/") || b.startsWith("cli/")) return b;
    if (b.startsWith("job-")) return isChat ? `chat/${b}` : `cli/${b}`;
    if (b.startsWith("task-")) return isChat ? `chat/job-${b.slice(5)}` : `cli/job-${b.slice(5)}`;
    if (b.startsWith("feat/job-")) return `cli/${b.slice(5)}`;
    if (b.startsWith("feat/")) return `cli/${b}`;
    return isChat ? `chat/${b}` : `cli/${b}`;
  }
  const id = (task.id || "").trim();
  if (id.startsWith("job-")) return isChat ? `chat/${id}` : `cli/${id}`;
  if (id.startsWith("inbox-")) return isChat ? `chat/job-${id.slice(6)}` : `cli/job-${id.slice(6)}`;
  if (id.startsWith("task-")) return isChat ? `chat/job-${id.slice(5)}` : `cli/job-${id.slice(5)}`;
  if (id) return isChat ? `chat/job-${id.slice(-4)}` : `cli/job-${id.slice(-4)}`;
  return isChat ? "chat/job-1" : "cli/job-1";
}

let hasShownModeToggleOnLoad = false;

interface MobileInboxViewProps {
  tasks: MobileTaskSummary[];
  onSelectTask: (taskId: string) => void;
  onQuickApprove?: (taskId: string) => void;
  onQuickReviewDiff?: (task: MobileTaskSummary) => void;
  selectedRunner?: string;
  selectedRunnerLabel?: string;
  selectedModelName?: string;
  selectedProvider?: string;
  onOpenModelPicker?: () => void;
  onSubmitPrompt?: (prompt: string, model: string) => void;
  onNewSession?: () => void;
  onNewChatSession?: () => void;
  onNewCliSession?: (cli: string) => void;
  onNewTerminal?: () => void;
  activeDeviceName?: string;
  onOpenEnvironments?: () => void;
  activeTab?: "inbox" | "terminal" | "environments" | "approvals";
  focusInputTrigger?: number;
  onOpenFiles?: () => void;
  onToggleDesktopView?: () => void;
  workspaceId?: number;
  onOpenGitSheet?: (initialView?: "menu" | "branches" | "commit") => void;
  onOpenBranchesSheet?: () => void;
  onOpenWorktreeSheet?: () => void;
  onOpenCommit?: () => void;
  onOpenDiffSheet?: () => void;
  currentBranch?: string;
  changedFilesCount?: number;
  className?: string;
}

export function MobileInboxView({
  tasks,
  onSelectTask,
  selectedRunner,
  selectedRunnerLabel,
  selectedModelName = "Claude 3.7 Sonnet",
  selectedProvider,
  onOpenModelPicker,
  onSubmitPrompt,
  onNewSession,
  onNewChatSession,
  onNewCliSession,
  onNewTerminal,
  activeDeviceName = "Local Device",
  onOpenEnvironments,
  activeTab = "inbox",
  focusInputTrigger,
  onOpenFiles: _onOpenFiles,
  onToggleDesktopView,
  workspaceId,
  onOpenGitSheet,
  onOpenBranchesSheet: _onOpenBranchesSheet,
  onOpenWorktreeSheet: _onOpenWorktreeSheet,
  onOpenCommit: _onOpenCommit,
  onOpenDiffSheet: _onOpenDiffSheet,
  currentBranch: propCurrentBranch,
  changedFilesCount: propChangedFilesCount,
  className,
}: MobileInboxViewProps) {
  const isApprovalsMode = activeTab === "approvals";
  const [filter, setFilter] = useState<"all" | "active" | "done">("all");
  const [collapsedProjects, setCollapsedProjects] = useState<Record<string, boolean>>({});

  const [gitStatus, setGitStatus] = useState<ExtendedGitStatus | null>(null);

  useEffect(() => {
    if (!workspaceId) return;
    let mounted = true;
    const fetchStatus = () => {
      api.gitGetExtendedStatus(workspaceId)
        .then((st) => {
          if (mounted) setGitStatus(st);
        })
        .catch(() => {});
    };
    fetchStatus();
    const interval = setInterval(fetchStatus, 10000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [workspaceId]);

  const effectiveBranch = propCurrentBranch || gitStatus?.branch || "main";
  const effectiveChangedCount =
    propChangedFilesCount ??
    ((gitStatus?.staged?.length ?? 0) +
      (gitStatus?.unstaged?.length ?? 0) +
      (gitStatus?.untracked?.length ?? 0));

  // Group tasks by project (ensuring all projects exist so header controls are always visible)
  const groupedTasks = useMemo(() => {
    const projectNames = new Set<string>();
    for (const t of tasks) {
      projectNames.add(t.projectName || "Default Workspace");
    }
    if (projectNames.size === 0) {
      projectNames.add("Default Workspace");
    }

    const groups: Record<string, MobileTaskSummary[]> = {};
    for (const name of projectNames) {
      groups[name] = [];
    }

    for (const task of tasks) {
      if (isApprovalsMode && task.status !== "approval") continue;
      if (!isApprovalsMode && filter === "active" && task.status === "done") continue;
      if (!isApprovalsMode && filter === "done" && task.status !== "done") continue;
      const key = task.projectName || "Default Workspace";
      if (!groups[key]) groups[key] = [];
      groups[key].push(task);
    }
    return groups;
  }, [tasks, filter, isApprovalsMode]);

  const toggleProject = (projectName: string) => {
    setCollapsedProjects((prev) => ({
      ...prev,
      [projectName]: !prev[projectName],
    }));
  };

  const renderNewSessionDropdown = () => (
    <DropdownMenuContent
      align="end"
      className="w-48 p-1.5 rounded-2xl bg-card/75 dark:bg-card/75 backdrop-blur-2xl backdrop-saturate-150 border border-border/40 text-foreground shadow-2xl space-y-0.5 z-40"
    >
      <DropdownMenuItem
        onClick={() => {
          if (onNewChatSession) {
            onNewChatSession();
          } else if (onNewSession) {
            onNewSession();
          }
        }}
        className="text-xs px-2.5 py-2 rounded-xl hover:bg-accent/60 focus:bg-accent/60 active:bg-accent/80 gap-2 cursor-pointer font-normal text-foreground transition-colors"
      >
        <MessageSquare className="h-3.5 w-3.5 text-primary" />
        <span>New Chat Session</span>
      </DropdownMenuItem>

      <DropdownMenuSeparator className="my-1 bg-border/40" />

      {CLI_PRESETS.map((preset) => (
        <DropdownMenuItem
          key={preset.id}
          onClick={() => {
            if (onNewCliSession) {
              onNewCliSession(preset.id);
            }
          }}
          className="text-xs px-2.5 py-2 rounded-xl hover:bg-accent/60 focus:bg-accent/60 active:bg-accent/80 gap-2 cursor-pointer font-normal text-foreground transition-colors"
        >
          <PresetIcon preset={preset.id} className="h-3.5 w-3.5" />
          <span>{preset.label}</span>
        </DropdownMenuItem>
      ))}

      <DropdownMenuSeparator className="my-1 bg-border/40" />

      <DropdownMenuItem
        onClick={() => {
          if (onNewTerminal) {
            onNewTerminal();
          }
        }}
        className="text-xs px-2.5 py-2 rounded-xl hover:bg-accent/60 focus:bg-accent/60 active:bg-accent/80 gap-2 cursor-pointer font-normal text-foreground transition-colors"
      >
        <SquareTerminal className="h-3.5 w-3.5 text-muted-foreground" />
        <span>New Terminal</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  const [showModeToggle, setShowModeToggle] = useState(() => !hasShownModeToggleOnLoad);

  useEffect(() => {
    if (!showModeToggle) return;
    hasShownModeToggleOnLoad = true;
    const timer = setTimeout(() => setShowModeToggle(false), 4500);
    return () => clearTimeout(timer);
  }, [showModeToggle]);

  return (
    <div className={cn("flex flex-col h-full bg-background text-foreground select-none", className)}>
      {/* Main Task List (Clean minimalist hierarchy) */}
      <div className={cn("flex-1 overflow-y-auto px-4 py-3 space-y-4", isApprovalsMode ? "pb-6" : "pb-28")}>
        {Object.entries(groupedTasks).map(([projectName, projectTasks]) => {
          const isCollapsed = collapsedProjects[projectName];
          return (
            <div key={projectName} className="space-y-1">
              {/* Accordion Top Bar: ⌵ project-name {count}    [All Task | Active | Done] [+] */}
              <div className="flex items-center justify-between py-1 text-xs text-muted-foreground group gap-2">
                <button
                  type="button"
                  onClick={() => toggleProject(projectName)}
                  className="flex items-center gap-1.5 font-medium hover:text-foreground transition-colors cursor-pointer min-w-0 shrink"
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  )}
                  <span className="text-secondary-foreground font-semibold truncate max-w-[120px] sm:max-w-[180px]">
                    {projectName}
                  </span>
                  <span className="text-muted-foreground font-mono text-[11px] shrink-0">
                    {projectTasks.length}
                  </span>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {/* Tap-tap-tap Filter toggle: All Tasks -> Active -> Done -> All Tasks (no stroke) */}
                  {!isApprovalsMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilter((prev) => (prev === "all" ? "active" : prev === "active" ? "done" : "all"));
                      }}
                      className="flex items-center gap-1 h-6 px-1.5 rounded-md text-[11px] text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors cursor-pointer shrink-0 font-medium select-none"
                    >
                      <span className="capitalize whitespace-nowrap">
                        {filter === "all" ? "All Tasks" : filter === "active" ? "Active" : "Done"}
                      </span>
                      <ChevronDown className="h-3 w-3 text-muted-foreground/70 shrink-0" />
                    </button>
                  )}

                  {/* [Git] Button with folder-git-2: directly opens Git & Workspace card */}
                  <button
                    type="button"
                    onClick={() => onOpenGitSheet?.("menu")}
                    className="relative h-6 w-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors shrink-0 cursor-pointer"
                    title={effectiveChangedCount > 0 ? `Git: ${effectiveBranch} (${effectiveChangedCount} changed)` : `Git: ${effectiveBranch} (clean)`}
                  >
                    <FolderGit2 className="h-3.5 w-3.5" />
                    {effectiveChangedCount > 0 && (
                      <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-primary" />
                    )}
                  </button>

                  {/* [+] New Session Dropdown button (no stroke) */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="h-6 w-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors shrink-0 cursor-pointer"
                        title="New session"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                    {renderNewSessionDropdown()}
                  </DropdownMenu>
                </div>
              </div>

              {/* Tasks under this project */}
              {!isCollapsed && (
                projectTasks.length === 0 ? (
                  <div className="py-8 text-center text-muted-foreground text-xs space-y-1">
                    <p className="font-medium text-foreground">
                      {isApprovalsMode
                        ? "No Pending Approvals"
                        : filter === "active"
                          ? "No active tasks"
                          : filter === "done"
                            ? "No completed tasks"
                            : "No tasks in this workspace"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {tasks.length === 0
                        ? "Start by entering a prompt below or tap + to start a session."
                        : "Switch filter above to view other tasks."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1 pl-1">
                    {projectTasks.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => onSelectTask(task.id)}
                        className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-muted/60 active:bg-muted transition-colors text-left group cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-2 text-left">
                          <div className="shrink-0 flex items-center justify-center">
                            {getTaskRunnerIcon(task)}
                          </div>

                          <div className="min-w-0 flex-1 text-left">
                            <div className="text-xs font-semibold text-foreground group-hover:text-foreground truncate text-left leading-tight">
                              {task.title}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5 text-left truncate text-[11px] font-mono text-muted-foreground">
                              <ProviderIcon model={task.modelName} className="h-3 w-3 inline shrink-0 opacity-80" />
                              <span className="truncate text-muted-foreground font-mono">
                                {formatTaskBranchOrJob(task)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Right: Elapsed time and subtle status indicator dot */}
                        <div className="shrink-0 flex items-center gap-2">
                          {task.elapsedTime && (
                            <span className="text-[10px] text-muted-foreground font-mono">
                              {task.elapsedTime}
                            </span>
                          )}
                          {task.status === "approval" ? (
                            <span className="h-2 w-2 rounded-full bg-amber-400 shadow-sm shadow-amber-400/50" />
                          ) : task.status === "working" ? (
                            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/50" />
                          ) : (
                            <span className="h-2 w-2 rounded-full bg-muted-foreground/40" />
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>

      {/* Floating Input bar at bottom (Only shown on Inbox, hidden on notification/approvals page) */}
      {!isApprovalsMode && (
        <div className="fixed bottom-4 left-0 right-0 px-4 pointer-events-none z-30 max-w-md mx-auto">
          {showModeToggle && onToggleDesktopView && (
            <div className="mb-2 pointer-events-auto">
              <div className="flex items-center justify-between rounded-xl bg-background/90 backdrop-blur-md border border-border/50 px-3 py-1.5 shadow-sm">
                <span className="text-[12px] font-medium text-muted-foreground">
                  Interface Mode
                </span>
                <div className="flex items-center rounded-lg bg-card p-0.5 border border-border/40 text-xs shrink-0">
                  <button
                    type="button"
                    onClick={onToggleDesktopView}
                    className="px-2.5 py-0.5 rounded-md text-[12px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    title="Switch to App / Desktop Mode"
                  >
                    App
                  </button>
                  <div className="px-2.5 py-0.5 rounded-md text-[12px] font-semibold bg-primary text-primary-foreground shadow-xs">
                    Remote
                  </div>
                </div>
              </div>
            </div>
          )}
          <div className="pointer-events-auto">
            <MobileMessageInput
              placeholder="Plan, ask, build..."
              onSend={(text) => onSubmitPrompt?.(text, selectedModelName)}
              onModelClick={onOpenModelPicker}
              onOpenEnvironments={onOpenEnvironments}
              activeDeviceName={activeDeviceName}
              selectedRunner={selectedRunner}
              selectedRunnerLabel={selectedRunnerLabel}
              selectedModelName={selectedModelName}
              selectedProvider={selectedProvider}
              focusTrigger={focusInputTrigger}
            />
          </div>
        </div>
      )}
    </div>
  );
}
