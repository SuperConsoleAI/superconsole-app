import { useState, useMemo } from "react";
import {
  ChevronDown,
  ChevronRight,
  FoldVertical,
  UnfoldVertical,
  FolderTree,
  List,
  Search,
  Plus,
  Minus,
  Undo2,
  Check,
  GitCommit,
  GitBranch,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn, triggerHapticFeedback } from "@/lib/utils";
import type {
  ExtendedGitStatus,
  FileStatusItem,
  GitCommitItem,
  GitBranchItem,
} from "@/lib/api";
import { useChangesStore } from "@/lib/changes-store";

interface ChangesTabProps {
  workspaceId: number;
  status: ExtendedGitStatus | null;
  commits: GitCommitItem[];
  branches: GitBranchItem[];
  onSelectDiff: (path: string, staged: boolean) => void;
  onOpenFile: (path: string) => void;
  onStagePaths: (paths: string[]) => Promise<void>;
  onUnstagePaths: (paths: string[]) => Promise<void>;
  onDiscardPaths: (paths: string[]) => Promise<void>;
  onRefresh: () => void;
}

export function ChangesTab({
  workspaceId,
  status,
  commits,
  branches,
  onSelectDiff,
  onOpenFile: _onOpenFile,
  onStagePaths,
  onUnstagePaths,
  onDiscardPaths,
  onRefresh: _onRefresh,
}: ChangesTabProps) {
  const {
    filterByWs,
    setFilter,
    baseBranchByWs,
    setBaseBranch,
    viewMode,
    setViewMode,
    searchOpen,
    setSearchOpen,
    searchQuery,
    setSearchQuery,
    selectedDiffFile,
  } = useChangesStore();

  const filter = filterByWs[workspaceId] ?? { kind: "all" };
  const baseBranch = baseBranchByWs[workspaceId] ?? status?.defaultBranch ?? "main";

  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const toggleSection = (id: string) =>
    setCollapsedSections((prev) => ({ ...prev, [id]: !prev[id] }));

  // Global fold state
  const [allCollapsed, setAllCollapsed] = useState(false);
  const handleToggleFold = () => {
    const next = !allCollapsed;
    setAllCollapsed(next);
    setCollapsedSections({
      staged: next,
      unstaged: next,
      untracked: next,
    });
  };

  // Filter files by search query
  const query = searchQuery.trim().toLowerCase();
  const filterList = (items: FileStatusItem[]) =>
    query ? items.filter((f) => f.path.toLowerCase().includes(query)) : items;
  const filterStrings = (items: string[]) =>
    query ? items.filter((p) => p.toLowerCase().includes(query)) : items;

  const stagedFiles = useMemo(() => filterList(status?.staged ?? []), [status?.staged, query]);
  const unstagedFiles = useMemo(() => filterList(status?.unstaged ?? []), [status?.unstaged, query]);
  const untrackedFiles = useMemo(() => filterStrings(status?.untracked ?? []), [status?.untracked, query]);

  const totalChanged =
    (status?.staged?.length ?? 0) +
    (status?.unstaged?.length ?? 0) +
    (status?.untracked?.length ?? 0);

  const [showAllStaged, setShowAllStaged] = useState(false);
  const [showAllUnstaged, setShowAllUnstaged] = useState(false);
  const [showAllUntracked, setShowAllUntracked] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const runBulkAction = async (actionId: string, actionFn: () => Promise<void>) => {
    triggerHapticFeedback([15, 30, 20]);
    setBusyAction(actionId);
    try {
      await actionFn();
    } finally {
      setBusyAction(null);
    }
  };
  const PAGE_LIMIT = 50;

  const filterLabel = useMemo(() => {
    if (filter.kind === "commit") {
      return `Commit ${filter.shortSha}`;
    }
    if (filter.kind === "uncommitted") {
      return "Uncommitted";
    }
    return `Commits ${commits?.length ?? 0}`;
  }, [filter, commits?.length]);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      {/* ── Toolbar: Scope (Commits X vs base) + Tools ────────────────────── */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-border/70 px-2 text-xs">
        <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
          {/* Commit Scope Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-foreground hover:bg-accent"
              >
                <span>{filterLabel}</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64 max-h-72 overflow-y-auto">
              <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
                Comparison Scope
              </DropdownMenuLabel>
              <DropdownMenuItem onClick={() => setFilter(workspaceId, { kind: "all" })}>
                <GitCommit className="mr-2 h-3.5 w-3.5 text-primary" />
                <span className="flex-1">All Changes</span>
                {filter.kind === "all" && <Check className="h-3.5 w-3.5 text-primary" />}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setFilter(workspaceId, { kind: "uncommitted" })}>
                <GitCommit className="mr-2 h-3.5 w-3.5 text-amber-400" />
                <span className="flex-1">Uncommitted Only</span>
                {filter.kind === "uncommitted" && <Check className="h-3.5 w-3.5 text-primary" />}
              </DropdownMenuItem>

              {(commits || []).length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
                    Commits ({(commits || []).length})
                  </DropdownMenuLabel>
                  {(commits || []).map((c) => (
                    <DropdownMenuItem
                      key={c.sha}
                      onClick={() =>
                        setFilter(workspaceId, {
                          kind: "commit",
                          sha: c.sha,
                          shortSha: c.shortSha,
                          message: c.message,
                        })
                      }
                      className="flex flex-col items-start gap-0.5 text-xs"
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="font-mono text-[11px] font-bold text-primary">
                          {c.shortSha}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {c.authorName}
                        </span>
                      </div>
                      <span className="truncate text-muted-foreground w-full">
                        {c.message}
                      </span>
                    </DropdownMenuItem>
                  ))}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <span className="text-muted-foreground/60">vs</span>

          {/* Base Branch Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-1 font-mono text-[11px] text-muted-foreground hover:text-foreground rounded px-1 py-0.5 hover:bg-accent"
              >
                <span className="truncate max-w-[80px]">{baseBranch}</span>
                <ChevronDown className="h-2.5 w-2.5 opacity-60" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-48 max-h-60 overflow-y-auto">
              <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
                Base Branch
              </DropdownMenuLabel>
              {(branches || [])
                .filter((b) => !b.isRemote || !(branches || []).some((l) => !l.isRemote && l.name === b.name))
                .map((b) => (
                  <DropdownMenuItem
                    key={b.name}
                    onClick={() => setBaseBranch(workspaceId, b.name)}
                    className="gap-2 font-mono text-xs"
                  >
                    <GitBranch className="h-3 w-3 text-muted-foreground" />
                    <span className="flex-1 truncate">{b.name}</span>
                    {b.name === baseBranch && <Check className="h-3 w-3 text-primary" />}
                  </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Right Tools: Search, ViewMode, Fold */}
        <div className="flex items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={cn(
                  "h-6 w-6 p-0 text-muted-foreground hover:text-foreground",
                  searchOpen && "bg-accent text-foreground"
                )}
                onClick={() => setSearchOpen(!searchOpen)}
              >
                <Search className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Search changed files</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                onClick={() => setViewMode(viewMode === "tree" ? "list" : "tree")}
              >
                {viewMode === "tree" ? (
                  <FolderTree className="h-3.5 w-3.5" />
                ) : (
                  <List className="h-3.5 w-3.5" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              {viewMode === "tree" ? "Switch to list view" : "Switch to tree view"}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                onClick={handleToggleFold}
              >
                {allCollapsed ? (
                  <UnfoldVertical className="h-3.5 w-3.5" />
                ) : (
                  <FoldVertical className="h-3.5 w-3.5" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              {allCollapsed ? "Expand all" : "Collapse all"}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Inline Search Bar */}
      {searchOpen && (
        <div className="border-b border-border/70 p-1.5 bg-muted/20">
          <Input
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter changed files..."
            className="h-6 text-xs bg-background"
          />
        </div>
      )}

      {/* ── Changed Files Lists ───────────────────────────────────────────── */}
      <ScrollArea className="flex-1 min-h-0">
        {totalChanged === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
            <Check className="h-6 w-6 text-emerald-500/80" />
            <span className="font-medium">No changes</span>
          </div>
        ) : (
          <div className="p-1 space-y-2">
            {/* Staged Changes Section */}
            {stagedFiles.length > 0 && (
              <div className="rounded-md border border-border/50 bg-card/40 overflow-hidden">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleSection("staged")}
                  className="flex h-7 cursor-pointer items-center justify-between px-2 text-xs font-semibold hover:bg-accent/40"
                >
                  <div className="flex items-center gap-1.5">
                    {collapsedSections.staged ? (
                      <ChevronRight className="h-3 w-3 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-3 w-3 text-muted-foreground" />
                    )}
                    <span>Staged Changes</span>
                    <span className="rounded bg-muted px-1.5 py-0.2 text-[10px] text-muted-foreground font-mono">
                      {stagedFiles.length}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busyAction === "unstage-all"}
                    className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground active:scale-95 transition-all cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      runBulkAction("unstage-all", () => onUnstagePaths(stagedFiles.map((f) => f.path)));
                    }}
                  >
                    {busyAction === "unstage-all" ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin text-primary" />
                    ) : null}
                    Unstage all
                  </Button>
                </div>

                {!collapsedSections.staged && (
                  <div className="border-t border-border/40 divide-y divide-border/30">
                    {(showAllStaged ? stagedFiles : stagedFiles.slice(0, PAGE_LIMIT)).map((file) => (
                      <FileRow
                        key={file.path}
                        file={file}
                        isStaged={true}
                        isSelected={selectedDiffFile?.path === file.path && selectedDiffFile.staged === true}
                        onSelect={() => onSelectDiff(file.path, true)}
                        onStage={() => {}}
                        onUnstage={() => onUnstagePaths([file.path])}
                        onDiscard={() => onDiscardPaths([file.path])}
                      />
                    ))}
                    {!showAllStaged && stagedFiles.length > PAGE_LIMIT && (
                      <button
                        type="button"
                        onClick={() => setShowAllStaged(true)}
                        className="w-full py-1 text-center text-[11px] text-primary hover:underline bg-muted/20 font-medium"
                      >
                        Show all {stagedFiles.length} staged changes (+{stagedFiles.length - PAGE_LIMIT} more)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Unstaged Changes Section */}
            {unstagedFiles.length > 0 && (
              <div className="rounded-md border border-border/50 bg-card/40 overflow-hidden">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleSection("unstaged")}
                  className="flex h-7 cursor-pointer items-center justify-between px-2 text-xs font-semibold hover:bg-accent/40"
                >
                  <div className="flex items-center gap-1.5">
                    {collapsedSections.unstaged ? (
                      <ChevronRight className="h-3 w-3 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-3 w-3 text-muted-foreground" />
                    )}
                    <span>Changes</span>
                    <span className="rounded bg-muted px-1.5 py-0.2 text-[10px] text-muted-foreground font-mono">
                      {unstagedFiles.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyAction === "discard-all"}
                      className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-destructive active:scale-95 transition-all cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Discard all ${unstagedFiles.length} changes?`)) {
                          runBulkAction("discard-all", () => onDiscardPaths(unstagedFiles.map((f) => f.path)));
                        }
                      }}
                    >
                      {busyAction === "discard-all" ? (
                        <Loader2 className="mr-1 h-3 w-3 animate-spin text-destructive" />
                      ) : null}
                      Discard all
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyAction === "stage-all-unstaged"}
                      className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground active:scale-95 transition-all cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        runBulkAction("stage-all-unstaged", () => onStagePaths(unstagedFiles.map((f) => f.path)));
                      }}
                    >
                      {busyAction === "stage-all-unstaged" ? (
                        <Loader2 className="mr-1 h-3 w-3 animate-spin text-primary" />
                      ) : null}
                      Stage all
                    </Button>
                  </div>
                </div>

                {!collapsedSections.unstaged && (
                  <div className="border-t border-border/40 divide-y divide-border/30">
                    {(showAllUnstaged ? unstagedFiles : unstagedFiles.slice(0, PAGE_LIMIT)).map((file) => (
                      <FileRow
                        key={file.path}
                        file={file}
                        isStaged={false}
                        isSelected={selectedDiffFile?.path === file.path && selectedDiffFile.staged === false}
                        onSelect={() => onSelectDiff(file.path, false)}
                        onStage={() => onStagePaths([file.path])}
                        onUnstage={() => {}}
                        onDiscard={() => onDiscardPaths([file.path])}
                      />
                    ))}
                    {!showAllUnstaged && unstagedFiles.length > PAGE_LIMIT && (
                      <button
                        type="button"
                        onClick={() => setShowAllUnstaged(true)}
                        className="w-full py-1 text-center text-[11px] text-primary hover:underline bg-muted/20 font-medium"
                      >
                        Show all {unstagedFiles.length} changes (+{unstagedFiles.length - PAGE_LIMIT} more)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Untracked Files Section */}
            {untrackedFiles.length > 0 && (
              <div className="rounded-md border border-border/50 bg-card/40 overflow-hidden">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleSection("untracked")}
                  className="flex h-7 cursor-pointer items-center justify-between px-2 text-xs font-semibold hover:bg-accent/40"
                >
                  <div className="flex items-center gap-1.5">
                    {collapsedSections.untracked ? (
                      <ChevronRight className="h-3 w-3 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-3 w-3 text-muted-foreground" />
                    )}
                    <span>Untracked</span>
                    <span className="rounded bg-muted px-1.5 py-0.2 text-[10px] text-muted-foreground font-mono">
                      {untrackedFiles.length}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busyAction === "stage-all-untracked"}
                    className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground active:scale-95 transition-all cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      runBulkAction("stage-all-untracked", () => onStagePaths(untrackedFiles));
                    }}
                  >
                    {busyAction === "stage-all-untracked" ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin text-primary" />
                    ) : null}
                    Stage all
                  </Button>
                </div>

                {!collapsedSections.untracked && (
                  <div className="border-t border-border/40 divide-y divide-border/30">
                    {(showAllUntracked ? untrackedFiles : untrackedFiles.slice(0, PAGE_LIMIT)).map((path) => (
                      <FileRow
                        key={path}
                        file={{ path, status: "A", additions: 0, deletions: 0 }}
                        isStaged={false}
                        isSelected={selectedDiffFile?.path === path}
                        onSelect={() => onSelectDiff(path, false)}
                        onStage={() => onStagePaths([path])}
                        onUnstage={() => {}}
                        onDiscard={() => onDiscardPaths([path])}
                      />
                    ))}
                    {!showAllUntracked && untrackedFiles.length > PAGE_LIMIT && (
                      <button
                        type="button"
                        onClick={() => setShowAllUntracked(true)}
                        className="w-full py-1 text-center text-[11px] text-primary hover:underline bg-muted/20 font-medium"
                      >
                        Show all {untrackedFiles.length} untracked files (+{untrackedFiles.length - PAGE_LIMIT} more)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

interface FileRowProps {
  file: FileStatusItem;
  isStaged: boolean;
  isSelected: boolean;
  onSelect: () => void;
  onStage: () => void;
  onUnstage: () => void;
  onDiscard: () => void;
}

function FileRow({
  file,
  isStaged,
  isSelected,
  onSelect,
  onStage,
  onUnstage,
  onDiscard,
}: FileRowProps) {
  const parts = file.path.split("/");
  const fileName = parts.pop() ?? file.path;
  const dirPath = parts.join("/");

  const statusColor =
    file.status === "A"
      ? "text-emerald-400"
      : file.status === "D"
      ? "text-rose-400"
      : file.status === "R"
      ? "text-sky-400"
      : "text-amber-400";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      className={cn(
        "group flex items-center justify-between px-2 py-1 text-xs transition-colors cursor-pointer",
        isSelected ? "bg-accent text-accent-foreground" : "hover:bg-accent/40"
      )}
    >
      <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
        <span className={cn("w-3.5 text-center font-bold font-mono text-[11px]", statusColor)}>
          {file.status}
        </span>
        <span className="truncate font-medium">{fileName}</span>
        {dirPath && (
          <span className="truncate text-[10px] text-muted-foreground/60">
            {dirPath}
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {(file.additions > 0 || file.deletions > 0) && (
          <div className="flex items-center gap-1 font-mono text-[10px]">
            {file.additions > 0 && (
              <span className="text-emerald-500">+{file.additions}</span>
            )}
            {file.deletions > 0 && (
              <span className="text-rose-500">-{file.deletions}</span>
            )}
          </div>
        )}

        <div className="hidden items-center gap-0.5 group-hover:flex">
          {isStaged ? (
            <button
              title="Unstage"
              onClick={(e) => {
                e.stopPropagation();
                triggerHapticFeedback(12);
                onUnstage();
              }}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground active:scale-90 transition-all cursor-pointer"
            >
              <Minus className="h-3 w-3" />
            </button>
          ) : (
            <button
              title="Stage"
              onClick={(e) => {
                e.stopPropagation();
                triggerHapticFeedback(12);
                onStage();
              }}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground active:scale-90 transition-all cursor-pointer"
            >
              <Plus className="h-3 w-3" />
            </button>
          )}

          <button
            title="Discard changes"
            onClick={(e) => {
              e.stopPropagation();
              if (confirm(`Discard changes in ${fileName}?`)) {
                triggerHapticFeedback(15);
                onDiscard();
              }
            }}
            className="rounded p-0.5 text-muted-foreground hover:bg-destructive/20 hover:text-destructive active:scale-90 transition-all cursor-pointer"
          >
            <Undo2 className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
}
