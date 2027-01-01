import { useState, useEffect, useCallback } from "react";
import {
  Check,
  ArrowUp,
  ExternalLink,
  MessageSquare,
  GitBranch,
  GitPullRequest,
  LaptopMinimal,
  ChevronDown,
  Loader2,
  CheckCircle2,
  Folder,
  AlertCircle,
  Plus,
} from "lucide-react";
import {
  api,
  type ExtendedGitStatus,
  type Workspace,
  type WorktreeItem,
} from "@/lib/api";
import { useWorkspaces } from "@/lib/workspace-context";
import { cn, triggerHapticFeedback } from "@/lib/utils";
import { useAppleSheetDrag, SheetGrabHandle } from "./MobileBottomSheet";

export interface MobileGitSheetProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: Workspace;
  initialView?: "menu" | "commit" | "branches";
  onOpenDiffSheet?: () => void;
  onCreatePR?: () => void;
  onOpenFiles?: () => void;
  onOpenBranchesSheet?: () => void;
  onOpenWorktreeSheet?: () => void;
}

export function MobileGitSheet({
  isOpen,
  onClose,
  workspace,
  initialView = "menu",
  onOpenDiffSheet,
  onCreatePR,
  onOpenFiles,
  onOpenBranchesSheet,
  onOpenWorktreeSheet,
}: MobileGitSheetProps) {
  const { activeWorktreeByWs, switchWorktree } = useWorkspaces();
  const currentWorktree = activeWorktreeByWs[workspace.id];
  const [worktrees, setWorktrees] = useState<WorktreeItem[]>([]);
  const [showWorktreePicker, setShowWorktreePicker] = useState(false);
  const [gitStatus, setGitStatus] = useState<ExtendedGitStatus | null>(null);
  const [view, setView] = useState<"menu" | "commit">("menu");
  const [commitMessage, setCommitMessage] = useState("");
  const [isCommitting, setIsCommitting] = useState(false);
  const [commitSuccess, setCommitSuccess] = useState(false);
  const [isPushing, setIsPushing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { toggleExpanded, handleProps, sheetStyle } = useAppleSheetDrag({
    onClose,
    halfHeight: "58vh",
    fullHeight: "92vh",
  });

  const fetchGitData = useCallback(async () => {
    setLoading(true);
    try {
      const status = await api.gitGetExtendedStatus(workspace.id, currentWorktree || undefined).catch(() => null);
      setGitStatus(status);
    } catch {
      setGitStatus(null);
    } finally {
      setLoading(false);
    }
  }, [workspace.id, currentWorktree]);

  const fetchWorktrees = useCallback(async () => {
    try {
      const list = await api.gitWorktreeList(workspace.id);
      setWorktrees(list || []);
    } catch {
      setWorktrees([]);
    }
  }, [workspace.id]);

  useEffect(() => {
    if (isOpen) {
      if (initialView === "branches") {
        onClose();
        onOpenBranchesSheet?.();
        return;
      }
      fetchGitData();
      fetchWorktrees();
      setView(initialView === "commit" ? "commit" : "menu");
      setShowWorktreePicker(false);
      setCommitSuccess(false);
      setErrorMessage(null);
    }
  }, [isOpen, initialView, workspace.id]);

  // When worktree changes while sheet is open, refresh git status for that worktree without resetting picker/view
  useEffect(() => {
    if (isOpen) {
      fetchGitData();
    }
  }, [isOpen, currentWorktree]);

  const normalize = (p?: string | null) => (p || "").replace(/[/\\]+$/, "").toLowerCase();
  const isMain = !currentWorktree || normalize(currentWorktree) === normalize(workspace.path);
  const activeWt = !isMain
    ? worktrees.find((wt) => normalize(wt.path) === normalize(currentWorktree))
    : undefined;
  const activeBranchName =
    activeWt?.branch ||
    (!isMain && currentWorktree
      ? currentWorktree.split(/[/\\]/).filter(Boolean).pop() || "wt"
      : gitStatus?.branch || "main");

  if (!isOpen) return null;

  const currentBranch = activeBranchName;
  const changedFilesCount =
    (gitStatus?.staged?.length ?? 0) +
    (gitStatus?.unstaged?.length ?? 0) +
    (gitStatus?.untracked?.length ?? 0);

  const handleCommit = async () => {
    if (!commitMessage.trim()) return;
    setIsCommitting(true);
    setErrorMessage(null);
    try {
      // Stage all if none currently staged
      if ((gitStatus?.staged?.length ?? 0) === 0) {
        const allPaths = [
          ...(gitStatus?.unstaged?.map((f) => f.path) ?? []),
          ...(gitStatus?.untracked ?? []),
        ];
        if (allPaths.length > 0) {
          await api.gitStagePaths(workspace.id, allPaths, currentWorktree || undefined);
        }
      }
      await api.gitCommitChanges(workspace.id, commitMessage.trim(), currentWorktree || undefined);
      triggerHapticFeedback([15, 40, 25]);
      setCommitSuccess(true);
      setCommitMessage("");
      setTimeout(() => {
        fetchGitData();
        setView("menu");
        setCommitSuccess(false);
      }, 1000);
    } catch (e: any) {
      setErrorMessage(e?.message || "Failed to commit changes");
    } finally {
      setIsCommitting(false);
    }
  };

  const handlePush = async () => {
    if (changedFilesCount > 0 || isPushing) return;
    triggerHapticFeedback(15);
    setIsPushing(true);
    setErrorMessage(null);
    try {
      await api.execCommand("git push", currentWorktree || workspace.path);
      await fetchGitData();
    } catch (e: any) {
      setErrorMessage(e?.message || "Failed to push commits");
    } finally {
      setIsPushing(false);
    }
  };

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
        {/* Apple Grab Pill Handle line */}
        <SheetGrabHandle handleProps={handleProps} onToggleExpanded={toggleExpanded} />

        {/* Inner Content: 0.5rem inner padding (px-2) */}
        <div className="px-2 flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* ── Menu View ── */}
          {view === "menu" && (
            <div className="flex flex-col flex-1 min-h-0 overflow-y-auto pb-8">
              {/* Header: Title & Worktree Chip */}
              <div className="flex items-center justify-between pb-2 pt-0.5 px-2 shrink-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-xs font-semibold text-muted-foreground/80 uppercase tracking-wider">
                    Git & Workspace
                  </h2>
                  {loading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                </div>

                {/* Worktree Chip Button */}
                <button
                  type="button"
                  onClick={() => setShowWorktreePicker((prev) => !prev)}
                  className="flex items-center h-[2rem] overflow-hidden rounded-md border border-input bg-background shadow-xs px-2 gap-1.5 text-[11px] font-medium text-foreground hover:bg-accent active:scale-95 transition-all cursor-pointer max-w-[160px] shrink-0"
                  title="Switch Worktree"
                >
                  <span className="h-4 w-4 rounded bg-primary/20 text-primary font-bold text-[10px] flex items-center justify-center shrink-0">
                    {isMain ? (
                      <LaptopMinimal className="h-2.5 w-2.5" />
                    ) : (
                      <GitPullRequest className="h-2.5 w-2.5 text-emerald-400" />
                    )}
                  </span>

                  <span className="truncate max-w-[85px] font-mono font-semibold text-foreground">
                    {activeBranchName}
                  </span>

                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 text-muted-foreground shrink-0 transition-transform duration-200",
                      showWorktreePicker && "rotate-180"
                    )}
                  />
                </button>
              </div>

              {/* Worktree Switcher Panel (visible when chip clicked) */}
              {showWorktreePicker && (
                <div className="mb-2 mx-1 p-2 rounded-2xl border border-border/60 bg-muted/30 space-y-1.5 animate-in fade-in slide-in-from-top-1 duration-150">
                  <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-muted-foreground/80 uppercase tracking-wider">
                    <span>Switch Worktree</span>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {worktrees.length > 0 ? `${worktrees.length} total` : "main"}
                    </span>
                  </div>

                  <div className="space-y-1">
                    {worktrees.length === 0 ? (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          switchWorktree(workspace.id, undefined);
                          setShowWorktreePicker(false);
                        }}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-primary/15 text-primary font-medium text-xs cursor-pointer select-none"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <LaptopMinimal className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span className="font-mono text-xs truncate">main</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-mono text-muted-foreground/80">(main)</span>
                          <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                        </div>
                      </div>
                    ) : (
                      worktrees.map((wt, idx) => {
                        const isMainItem = idx === 0 || normalize(wt.path) === normalize(workspace.path) || wt.isBare;
                        const isSelected = isMainItem
                          ? isMain
                          : Boolean(currentWorktree && normalize(currentWorktree) === normalize(wt.path));

                        return (
                          <div
                            key={wt.path}
                            role="button"
                            tabIndex={0}
                            onClick={() => {
                              switchWorktree(workspace.id, isMainItem ? undefined : wt.path);
                              setShowWorktreePicker(false);
                            }}
                            className={cn(
                              "flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer select-none",
                              isSelected
                                ? "bg-primary/15 text-primary font-medium"
                                : "text-foreground hover:bg-accent/60 active:bg-accent/80"
                            )}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              {isMainItem ? (
                                <LaptopMinimal className={cn("h-3.5 w-3.5 shrink-0", isSelected ? "text-primary" : "text-muted-foreground")} />
                              ) : (
                                <GitPullRequest className={cn("h-3.5 w-3.5 shrink-0", isSelected ? "text-primary" : "text-emerald-400")} />
                              )}
                              <span className="font-mono text-xs truncate">
                                {wt.branch || (isMainItem ? "main" : "wt")}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isMainItem ? (
                                <span className="text-[10px] font-mono text-muted-foreground/80">(main)</span>
                              ) : (
                                <span className="text-[10px] font-mono text-emerald-400">wt</span>
                              )}
                              {isSelected && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {onOpenWorktreeSheet && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowWorktreePicker(false);
                        onClose();
                        onOpenWorktreeSheet();
                      }}
                      className="w-full mt-1 py-1.5 px-2 rounded-lg text-[11px] font-medium text-primary hover:bg-primary/10 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Create or Manage Worktrees</span>
                    </button>
                  )}
                </div>
              )}

              {errorMessage && (
                <div className="mb-2 mx-1 rounded-xl bg-destructive/15 border border-destructive/30 p-2.5 text-xs text-destructive flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span className="truncate">{errorMessage}</span>
                </div>
              )}

              {/* Items List (Matching design with clean rounded-xl interactive cards) */}
              <div className="flex flex-col space-y-0.5 p-1">
                {/* 1. Files & Folders */}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFiles?.();
                  }}
                  className="flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl hover:bg-accent/60 active:bg-accent/80 text-left cursor-pointer transition-colors group"
                >
                  <Folder className="h-4 w-4 text-muted-foreground group-hover:text-foreground shrink-0 transition-colors" />
                  <div className="flex flex-col flex-1 min-w-0">
                    <span className="font-medium text-xs text-foreground">
                      Files & Folders
                    </span>
                    <span className="text-[11px] text-muted-foreground font-normal truncate">
                      Explore files and folder routes
                    </span>
                  </div>
                </button>

                {/* 2. Branches & Worktrees */}
                <button
                  type="button"
                  onClick={() => {
                    onOpenBranchesSheet?.();
                    onClose();
                  }}
                  className="flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl hover:bg-accent/60 active:bg-accent/80 text-left cursor-pointer transition-colors group"
                >
                  <GitBranch className="h-4 w-4 text-muted-foreground group-hover:text-primary shrink-0 transition-colors" />
                  <div className="flex flex-col flex-1 min-w-0">
                    <span className="font-medium text-xs text-foreground">
                      Branches & Worktrees
                    </span>
                    <span className="text-[11px] text-muted-foreground font-mono truncate">
                      {currentBranch} · {changedFilesCount === 0 ? "clean" : `${changedFilesCount} changed`}
                    </span>
                  </div>
                </button>

                {/* 3. Commit Changes */}
                <button
                  type="button"
                  onClick={() => setView("commit")}
                  className="flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl hover:bg-accent/60 active:bg-accent/80 text-left cursor-pointer transition-colors group"
                >
                  <span className="h-4 w-4 rounded-full border border-border flex items-center justify-center text-muted-foreground group-hover:text-foreground shrink-0 transition-colors">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                  <div className="flex flex-col flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-xs text-foreground">
                        Commit Changes
                      </span>
                      {changedFilesCount > 0 && (
                        <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                      )}
                    </div>
                    <span className="text-[11px] text-muted-foreground font-normal truncate">
                      {changedFilesCount === 0
                        ? "Clean working tree"
                        : changedFilesCount === 1
                        ? "1 file modified"
                        : `${changedFilesCount} files modified`}
                    </span>
                  </div>
                </button>

                {/* 4. Review Changes */}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDiffSheet?.();
                  }}
                  className="flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl hover:bg-accent/60 active:bg-accent/80 text-left cursor-pointer transition-colors group"
                >
                  <MessageSquare className="h-4 w-4 text-muted-foreground group-hover:text-foreground shrink-0 transition-colors" />
                  <div className="flex flex-col flex-1 min-w-0">
                    <span className="font-medium text-xs text-foreground">
                      Review Changes
                    </span>
                    <span className="text-[11px] text-muted-foreground font-normal truncate">
                      Turn diffs and worktree changes
                    </span>
                  </div>
                </button>

                {/* 5. Push */}
                <button
                  type="button"
                  disabled={changedFilesCount > 0 || isPushing}
                  onClick={handlePush}
                  className={cn(
                    "flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl text-left transition-colors",
                    changedFilesCount > 0
                      ? "opacity-40 cursor-not-allowed"
                      : "hover:bg-accent/60 active:bg-accent/80 cursor-pointer group"
                  )}
                >
                  {isPushing ? (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground shrink-0" />
                  ) : (
                    <ArrowUp className="h-4 w-4 text-muted-foreground group-hover:text-foreground shrink-0 transition-colors" />
                  )}
                  <div className="flex flex-col flex-1 min-w-0">
                    <span className="font-medium text-xs text-foreground">
                      Push
                    </span>
                    <span className="text-[11px] text-muted-foreground font-normal truncate">
                      {changedFilesCount > 0
                        ? "Commit local changes before pushing."
                        : (gitStatus?.ahead ?? 0) > 0
                        ? `Push ${gitStatus?.ahead} commit(s) to remote.`
                        : "Push commits to remote."}
                    </span>
                  </div>
                </button>

                {/* 6. Create PR */}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCreatePR?.();
                  }}
                  className="flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl hover:bg-accent/60 active:bg-accent/80 text-left cursor-pointer transition-colors group"
                >
                  <ExternalLink className="h-4 w-4 text-muted-foreground group-hover:text-foreground shrink-0 transition-colors" />
                  <div className="flex flex-col flex-1 min-w-0">
                    <span className="font-medium text-xs text-foreground">
                      Create PR
                    </span>
                    <span className="text-[11px] text-muted-foreground font-normal truncate">
                      {changedFilesCount > 0
                        ? "Commit changes before opening a pull request."
                        : "Open compare on GitHub to create a pull request."}
                    </span>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* ── Commit View ── */}
          {view === "commit" && (
            <div className="flex flex-col flex-1 min-h-0 gap-3 p-1">
              {/* Header */}
              <div className="flex items-center justify-between pb-1 px-1">
                <h2 className="text-xs font-semibold text-muted-foreground/80 uppercase tracking-wider">
                  Commit Changes
                </h2>
                <span className="text-[11px] text-muted-foreground font-mono">
                  {changedFilesCount === 1 ? "1 file modified" : `${changedFilesCount} files modified`}
                </span>
              </div>

              {errorMessage && (
                <div className="rounded-xl bg-destructive/15 border border-destructive/30 p-2.5 text-xs text-destructive flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span className="truncate">{errorMessage}</span>
                </div>
              )}

              <textarea
                autoFocus
                value={commitMessage}
                onChange={(e) => setCommitMessage(e.target.value)}
                placeholder="Write a clear commit message..."
                rows={3}
                className="w-full rounded-xl bg-background border border-input p-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring resize-none font-mono"
              />

              <div className="flex gap-2 pt-1 mt-auto">
                <button
                  type="button"
                  onClick={() => setView("menu")}
                  className="flex-1 py-2.5 rounded-xl border border-border bg-muted/40 hover:bg-muted text-xs font-medium text-foreground transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!commitMessage.trim() || isCommitting}
                  onClick={handleCommit}
                  className="flex-1 py-2.5 rounded-xl bg-primary hover:bg-primary/90 active:bg-primary/95 text-primary-foreground text-xs font-medium disabled:opacity-50 flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer"
                >
                  {isCommitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary-foreground" />
                  ) : commitSuccess ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    "Commit"
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
