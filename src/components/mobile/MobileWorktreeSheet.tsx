import { useState, useEffect, useCallback } from "react";
import {
  Columns2,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  FolderGit2,
  Check,
} from "lucide-react";
import {
  api,
  type WorktreeItem,
  type ExtendedGitStatus,
  type Workspace,
} from "@/lib/api";
import { useWorkspaces } from "@/lib/workspace-context";
import { cn } from "@/lib/utils";
import { useAppleSheetDrag, SheetGrabHandle } from "./MobileBottomSheet";

export interface MobileWorktreeSheetProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: Workspace;
  onWorktreeCreated?: (worktree: WorktreeItem) => void;
}

export function MobileWorktreeSheet({
  isOpen,
  onClose,
  workspace,
  onWorktreeCreated,
}: MobileWorktreeSheetProps) {
  const { activeWorktreeByWs, switchWorktree } = useWorkspaces();
  const currentWorktree = activeWorktreeByWs[workspace.id];
  const [worktrees, setWorktrees] = useState<WorktreeItem[]>([]);
  const [, setGitStatus] = useState<ExtendedGitStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [removingPath, setRemovingPath] = useState<string | null>(null);

  // New Worktree Form
  const [baseBranch, setBaseBranch] = useState("main");
  const [newWorktreeBranch, setNewWorktreeBranch] = useState("");
  const [isCreatingWorktree, setIsCreatingWorktree] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { toggleExpanded, handleProps, sheetStyle } = useAppleSheetDrag({
    onClose,
    halfHeight: "56vh",
    fullHeight: "90vh",
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [status, wtList] = await Promise.all([
        api.gitGetExtendedStatus(workspace.id).catch(() => null),
        api.gitWorktreeList(workspace.id).catch(() => []),
      ]);
      setGitStatus(status);
      setWorktrees(wtList || []);
      if (status?.branch) {
        setBaseBranch(status.branch);
      }
    } catch {
      setWorktrees([]);
    } finally {
      setLoading(false);
    }
  }, [workspace.id]);

  useEffect(() => {
    if (isOpen) {
      fetchData();
      setNewWorktreeBranch("");
      setErrorMessage(null);
    }
  }, [isOpen, fetchData]);


  const normalize = (p?: string | null) => (p || "").replace(/[/\\]+$/, "").toLowerCase();
  const isMain = !currentWorktree || normalize(currentWorktree) === normalize(workspace.path);

  const handleCreateWorktree = async () => {
    const trimmed = newWorktreeBranch.trim();
    if (!trimmed || isCreatingWorktree) return;
    setIsCreatingWorktree(true);
    setErrorMessage(null);
    try {
      const created = await api.gitWorktreeCreate(
        workspace.id,
        trimmed,
        baseBranch.trim() || undefined
      );
      setNewWorktreeBranch("");
      await fetchData();
      switchWorktree(workspace.id, created.path);
      onWorktreeCreated?.(created);
      setTimeout(() => {
        onClose();
      }, 300);
    } catch (err: any) {
      setErrorMessage(err?.message || `Failed to create worktree "${trimmed}"`);
    } finally {
      setIsCreatingWorktree(false);
    }
  };

  const handleRemoveWorktree = async (wt: WorktreeItem) => {
    if (removingPath) return;
    setRemovingPath(wt.path);
    setErrorMessage(null);
    try {
      await api.gitWorktreeRemove(workspace.id, wt.path, false);
      await fetchData();
    } catch (err: any) {
      setErrorMessage(err?.message || `Failed to remove worktree at "${wt.path}"`);
    } finally {
      setRemovingPath(null);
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
          <div className="flex items-center justify-between pb-2.5 pt-0.5 px-2">
            <div className="flex items-center gap-2">
              <Columns2 className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold tracking-tight text-foreground">
                Worktrees
              </h2>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-mono">
                {worktrees.length}
              </span>
            </div>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
          </div>

          {/* Error Notice */}
          {errorMessage && (
            <div className="mb-2.5 rounded-xl bg-destructive/15 border border-destructive/30 p-2.5 text-xs text-destructive flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="truncate">{errorMessage}</span>
            </div>
          )}

          {/* Existing Worktrees List */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
            {worktrees.length === 0 && !loading && (
              <div className="py-8 text-center text-xs text-muted-foreground">
                No active worktrees found
              </div>
            )}

            {worktrees.map((wt) => {
              const isMainItem = normalize(wt.path) === normalize(workspace.path) || wt.isBare;
              const isCurrent = isMainItem
                ? isMain
                : Boolean(currentWorktree && normalize(currentWorktree) === normalize(wt.path));
              const isRemoving = removingPath === wt.path;

              // Format clean relative display path
              const displayPath = wt.path.split("/").slice(-2).join("/");

              return (
                <div
                  key={wt.path}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (!isCurrent) {
                      switchWorktree(workspace.id, isMainItem ? undefined : wt.path);
                      onClose();
                    }
                  }}
                  className={cn(
                    "rounded-[0.5rem] border p-2.5 transition-colors flex items-center justify-between gap-2.5 select-none",
                    isCurrent
                      ? "bg-primary/10 border-primary/30 text-foreground cursor-default"
                      : "bg-muted/20 border-border/60 hover:bg-muted/40 cursor-pointer active:scale-[0.99]"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span
                      className={cn(
                        "h-6 w-6 rounded-[0.5rem] flex items-center justify-center shrink-0 text-xs",
                        isCurrent
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      <FolderGit2 className="h-3 w-3" />
                    </span>
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="font-mono text-xs text-foreground truncate">
                        {wt.branch || (isMainItem ? "main" : "detached HEAD")}
                      </span>
                      <span className="text-[10px] text-muted-foreground font-mono truncate">
                        {displayPath}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isCurrent ? (
                      <span className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-[0.5rem] bg-primary/20 text-primary font-medium border border-primary/30">
                        <Check className="h-2.5 w-2.5" />
                        <span>active</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isRemoving}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveWorktree(wt);
                        }}
                        className="p-1.5 rounded-[0.5rem] text-muted-foreground hover:text-destructive hover:bg-destructive/10 active:bg-destructive/20 transition-colors cursor-pointer"
                        title="Remove worktree"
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
            })}
          </div>

          {/* New Worktree Creation (No divider, 0.5rem radius) */}
          <div className="pt-2 mb-2">
            <div className="rounded-[0.5rem] bg-muted/25 border border-border/70 p-2.5 space-y-2">
              <span className="text-xs font-medium text-foreground block">
                New worktree
              </span>

              <div className="space-y-2">
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">
                    Base branch
                  </span>
                  <input
                    type="text"
                    value={baseBranch}
                    onChange={(e) => setBaseBranch(e.target.value)}
                    placeholder="main"
                    className="w-full h-8 px-3 rounded-[0.5rem] bg-background border border-input text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring font-mono text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">
                    Worktree branch name
                  </span>
                  <input
                    type="text"
                    value={newWorktreeBranch}
                    onChange={(e) => setNewWorktreeBranch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCreateWorktree();
                    }}
                    placeholder="feature/parallel-work"
                    className="w-full h-8 px-3 rounded-[0.5rem] bg-background border border-input text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring font-mono text-xs"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={!newWorktreeBranch.trim() || isCreatingWorktree}
                onClick={handleCreateWorktree}
                className="w-full h-9 rounded-[0.5rem] bg-primary hover:bg-primary/90 active:bg-primary/95 disabled:opacity-50 text-primary-foreground text-xs font-medium transition-colors flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
              >
                {isCreatingWorktree ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary-foreground" />
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create worktree</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
