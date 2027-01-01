import { useState, useEffect, useMemo, useCallback } from "react";
import {
  Search,
  Check,
  Plus,
  GitBranch,
  Columns2,
  Loader2,
  AlertCircle,
  X,
  Trash2,
  FolderGit2,
} from "lucide-react";
import {
  api,
  type GitBranchItem,
  type ExtendedGitStatus,
  type WorktreeItem,
  type Workspace,
} from "@/lib/api";
import { useWorkspaces } from "@/lib/workspace-context";
import { cn } from "@/lib/utils";
import { useAppleSheetDrag, SheetGrabHandle } from "./MobileBottomSheet";

export interface MobileBranchesSheetProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: Workspace;
  onBranchSwitched?: (branch: string) => void;
}

export function MobileBranchesSheet({
  isOpen,
  onClose,
  workspace,
  onBranchSwitched,
}: MobileBranchesSheetProps) {
  const { activeWorktreeByWs, switchWorktree } = useWorkspaces();
  const currentWorktree = activeWorktreeByWs[workspace.id];
  const [branches, setBranches] = useState<GitBranchItem[]>([]);
  const [, setWorktrees] = useState<WorktreeItem[]>([]);
  const [gitStatus, setGitStatus] = useState<ExtendedGitStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [switchingBranch, setSwitchingBranch] = useState<string | null>(null);
  const [removingWorktreePath, setRemovingWorktreePath] = useState<string | null>(null);

  // New Branch state
  const [newBranchName, setNewBranchName] = useState("");
  const [isCreatingBranch, setIsCreatingBranch] = useState(false);

  // New Worktree state
  const [baseBranch, setBaseBranch] = useState("main");
  const [newWorktreeBranch, setNewWorktreeBranch] = useState("");
  const [isCreatingWorktree, setIsCreatingWorktree] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { toggleExpanded, handleProps, sheetStyle } = useAppleSheetDrag({
    onClose,
    halfHeight: "68vh",
    fullHeight: "92vh",
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [status, branchList, worktreeList] = await Promise.all([
        api.gitGetExtendedStatus(workspace.id).catch(() => null),
        api.gitListBranchesDetailed(workspace.id).catch(() => []),
        api.gitWorktreeList(workspace.id).catch(() => []),
      ]);
      setGitStatus(status);
      setBranches(branchList || []);
      setWorktrees(worktreeList || []);
      if (status?.branch) {
        setBaseBranch(status.branch);
      }
    } catch {
      setBranches([]);
      setWorktrees([]);
    } finally {
      setLoading(false);
    }
  }, [workspace.id]);

  useEffect(() => {
    if (isOpen) {
      fetchData();
      setSearchQuery("");
      setNewBranchName("");
      setNewWorktreeBranch("");
      setErrorMessage(null);
    }
  }, [isOpen, fetchData]);

  const currentBranch = gitStatus?.branch || "main";

  // Filter branches based on search input
  const filteredBranches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return branches;
    return branches.filter((b) => b.name.toLowerCase().includes(q));
  }, [branches, searchQuery]);

  const handleCheckoutBranch = async (branchName: string) => {
    if (branchName === currentBranch || switchingBranch) return;
    setSwitchingBranch(branchName);
    setErrorMessage(null);
    try {
      await api.gitCheckoutBranch(workspace.id, branchName);
      await fetchData();
      onBranchSwitched?.(branchName);
      setTimeout(() => {
        onClose();
      }, 250);
    } catch {
      try {
        await api.execCommand(`git checkout ${branchName}`, workspace.path);
        await fetchData();
        onBranchSwitched?.(branchName);
        setTimeout(() => {
          onClose();
        }, 250);
      } catch (e: any) {
        setErrorMessage(e?.message || `Failed to switch to branch "${branchName}"`);
      }
    } finally {
      setSwitchingBranch(null);
    }
  };

  const handleCreateAndCheckout = async () => {
    const trimmed = newBranchName.trim();
    if (!trimmed || isCreatingBranch) return;
    setIsCreatingBranch(true);
    setErrorMessage(null);
    try {
      await api.gitCreateAndCheckoutBranch(workspace.id, trimmed);
      setNewBranchName("");
      await fetchData();
      onBranchSwitched?.(trimmed);
      setTimeout(() => {
        onClose();
      }, 250);
    } catch {
      try {
        await api.execCommand(`git checkout -b ${trimmed}`, workspace.path);
        setNewBranchName("");
        await fetchData();
        onBranchSwitched?.(trimmed);
        setTimeout(() => {
          onClose();
        }, 250);
      } catch (e: any) {
        setErrorMessage(e?.message || `Failed to create branch "${trimmed}"`);
      }
    } finally {
      setIsCreatingBranch(false);
    }
  };

  const handleCreateWorktree = async () => {
    const trimmed = newWorktreeBranch.trim();
    if (!trimmed || isCreatingWorktree) return;
    setIsCreatingWorktree(true);
    setErrorMessage(null);
    try {
      await api.gitWorktreeCreate(
        workspace.id,
        trimmed,
        baseBranch.trim() || undefined
      );
      setNewWorktreeBranch("");
      await fetchData();
      onBranchSwitched?.(trimmed);
      setTimeout(() => {
        onClose();
      }, 250);
    } catch (e: any) {
      setErrorMessage(e?.message || `Failed to create worktree "${trimmed}"`);
    } finally {
      setIsCreatingWorktree(false);
    }
  };

  const handleRemoveWorktree = async (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (removingWorktreePath) return;
    setRemovingWorktreePath(path);
    setErrorMessage(null);
    try {
      await api.gitWorktreeRemove(workspace.id, path, false, true);
      await fetchData();
    } catch (err: any) {
      setErrorMessage(err?.message || `Failed to remove worktree at "${path}"`);
    } finally {
      setRemovingWorktreePath(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end items-center bg-black/60 backdrop-blur-xs select-none animate-in fade-in duration-200">
      {/* Backdrop */}
      <div className="fixed inset-0" onClick={onClose} />

      {/* Sheet Container: 0.25rem margin left/right, flush at bottom with top radius */}
      <div
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-[calc(100%-0.5rem)] max-w-lg mx-auto mb-0 rounded-t-3xl rounded-b-none border-t border-x border-b-0 border-border/40 bg-card flex flex-col text-card-foreground pb-6 shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-200"
      >
        {/* Apple Pill Grab Line */}
        <SheetGrabHandle handleProps={handleProps} onToggleExpanded={toggleExpanded} />

        {/* Inner Content: 0.5rem inner padding (px-2) */}
        <div className="px-2 flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between pb-2 pt-0.5 px-2 shrink-0">
            <h2 className="text-xs font-semibold text-muted-foreground/80 uppercase tracking-wider">
              Branches & Worktrees
            </h2>
            {loading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
          </div>

          {/* Error Notice */}
          {errorMessage && (
            <div className="mb-2 mx-1 rounded-xl bg-destructive/15 border border-destructive/30 p-2.5 text-xs text-destructive flex items-center gap-2 shrink-0">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="truncate">{errorMessage}</span>
            </div>
          )}

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 p-1 pb-8">
            {/* 1. New Branch Card */}
            <div className="rounded-xl bg-card/60 border border-border/40 p-2.5 space-y-2">
              <span className="text-[11px] font-semibold text-muted-foreground/80 uppercase tracking-wider block">
                New Branch
              </span>
              <input
                type="text"
                value={newBranchName}
                onChange={(e) => setNewBranchName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleCreateAndCheckout();
                }}
                placeholder="feature/branch-name"
                className="w-full h-8.5 px-3 rounded-lg bg-background/80 border border-border/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring font-mono text-xs transition-colors"
              />
              <button
                type="button"
                disabled={!newBranchName.trim() || isCreatingBranch}
                onClick={handleCreateAndCheckout}
                className="w-full h-8.5 rounded-lg bg-primary hover:bg-primary/90 active:bg-primary/95 disabled:opacity-40 text-primary-foreground text-xs font-medium transition-colors flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
              >
                {isCreatingBranch ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create & Checkout</span>
                  </>
                )}
              </button>
            </div>

            {/* 2. New Worktree Card */}
            <div className="rounded-xl bg-card/60 border border-border/40 p-2.5 space-y-2">
              <span className="text-[11px] font-semibold text-muted-foreground/80 uppercase tracking-wider block">
                New Worktree
              </span>
              <div className="space-y-1.5">
                <input
                  type="text"
                  value={baseBranch}
                  onChange={(e) => setBaseBranch(e.target.value)}
                  placeholder="Base branch (e.g. main)"
                  title="Base branch"
                  className="w-full h-8.5 px-3 rounded-lg bg-background/80 border border-border/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring font-mono text-xs transition-colors"
                />
                <input
                  type="text"
                  value={newWorktreeBranch}
                  onChange={(e) => setNewWorktreeBranch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreateWorktree();
                  }}
                  placeholder="feature/worktree-branch"
                  className="w-full h-8.5 px-3 rounded-lg bg-background/80 border border-border/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring font-mono text-xs transition-colors"
                />
              </div>
              <button
                type="button"
                disabled={!newWorktreeBranch.trim() || isCreatingWorktree}
                onClick={handleCreateWorktree}
                className="w-full h-8.5 rounded-lg bg-secondary hover:bg-secondary/80 active:bg-secondary/90 border border-border/40 disabled:opacity-40 text-secondary-foreground text-xs font-medium transition-colors flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
              >
                {isCreatingWorktree ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <>
                    <Columns2 className="h-3.5 w-3.5" />
                    <span>Create Worktree</span>
                  </>
                )}
              </button>
            </div>

            {/* 3. Existing Branches Section Header with Chip next to "Branches" */}
            <div className="pt-1">
              <div className="flex items-center justify-between px-1 pb-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground/80 uppercase tracking-wider">
                  Branches
                </span>

                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-muted/60 text-[11px] font-mono text-muted-foreground">
                  <GitBranch className="h-3 w-3 text-primary shrink-0" />
                  <span className="font-semibold text-foreground truncate max-w-[120px]">
                    {currentBranch}
                  </span>
                  <span className="text-[10px] text-muted-foreground font-mono">·</span>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {branches.length} {branches.length === 1 ? "branch" : "branches"}
                  </span>
                </div>
              </div>

              {/* Search Bar (Put below the chip/header, right above the branch list) */}
              <div className="relative mb-1.5">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search branches..."
                  className="w-full h-8.5 pl-8.5 pr-8 rounded-lg bg-background/80 border border-border/40 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring font-mono transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Branch Items List */}
              <div className="space-y-0.5 pt-0.5">
                {loading && branches.length === 0 ? (
                  <div className="py-6 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                    <span>Loading branches...</span>
                  </div>
                ) : filteredBranches.length === 0 ? (
                  <div className="py-6 text-center text-xs text-muted-foreground">
                    {searchQuery ? `No branches match "${searchQuery}"` : "No branches found"}
                  </div>
                ) : (
                  filteredBranches.map((b) => {
                    const normalize = (p?: string | null) => (p || "").replace(/[/\\]+$/, "").toLowerCase();
                    const isWorktreeActive = Boolean(currentWorktree && b.worktreePath && normalize(currentWorktree) === normalize(b.worktreePath));
                    const isCurrent = isWorktreeActive || (!currentWorktree && (b.isCurrent || b.name === currentBranch));
                    const isWorktreeCheckedOut = Boolean(b.worktreePath && !isWorktreeActive);
                    const isSwitching = switchingBranch === b.name;
                    const isRemoving = removingWorktreePath === b.worktreePath;

                    return (
                      <div
                        key={b.name}
                        onClick={() => {
                          if (isCurrent || isSwitching) return;
                          if (isWorktreeCheckedOut && b.worktreePath) {
                            switchWorktree(workspace.id, b.worktreePath);
                            onClose();
                          } else {
                            if (currentWorktree) {
                              switchWorktree(workspace.id, undefined);
                            }
                            handleCheckoutBranch(b.name);
                          }
                        }}
                        className={cn(
                          "w-full flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded-xl transition-colors text-left select-none group",
                          isCurrent
                            ? "bg-primary/10 border border-primary/25 text-foreground cursor-default"
                            : "hover:bg-accent/60 active:bg-accent/80 cursor-pointer"
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          {isSwitching ? (
                            <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
                          ) : isWorktreeCheckedOut || isWorktreeActive ? (
                            <FolderGit2 className={cn("h-4 w-4 shrink-0", isCurrent ? "text-primary" : "text-emerald-400")} />
                          ) : (
                            <GitBranch
                              className={cn(
                                "h-4 w-4 shrink-0 transition-colors",
                                isCurrent
                                  ? "text-primary"
                                  : "text-muted-foreground group-hover:text-primary"
                              )}
                            />
                          )}
                          <div className="flex flex-col min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono text-xs font-medium text-foreground truncate">
                                {b.name}
                              </span>
                              {b.worktreePath && (
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-muted/80 text-muted-foreground font-mono shrink-0">
                                  worktree
                                </span>
                              )}
                            </div>
                            {b.worktreePath && (
                              <span className="text-[10px] text-muted-foreground font-mono truncate">
                                {b.worktreePath}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isCurrent && (
                            <span className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-lg bg-primary/20 text-primary font-medium border border-primary/30">
                              <Check className="h-2.5 w-2.5" />
                              <span>active</span>
                            </span>
                          )}

                          {isWorktreeCheckedOut && b.worktreePath && (
                            <button
                              type="button"
                              disabled={isRemoving}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveWorktree(b.worktreePath!, e);
                              }}
                              className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 active:bg-destructive/20 transition-colors cursor-pointer"
                              title="Secure delete worktree"
                            >
                              {isRemoving ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
