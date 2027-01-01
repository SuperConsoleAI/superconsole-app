import { useCallback, useEffect, useState, useMemo } from "react";
import { api, type ExtendedGitStatus, type GitCommitItem, type GitBranchItem } from "@/lib/api";
import { useChangesStore, type SidebarTabId } from "@/lib/changes-store";
import { useWorkspaces } from "@/lib/workspace-context";
import { SidebarHeader } from "./workspace-sidebar/SidebarHeader";
import { FilesTab } from "./workspace-sidebar/tabs/FilesTab";
import { ChangesTab } from "./workspace-sidebar/tabs/ChangesTab";
import { ReviewTab } from "./workspace-sidebar/tabs/ReviewTab";

export interface FilePanelProps {
  workspaceId: number;
  worktreePath?: string;
  onOpenFile: (relPath: string) => void;
  openedFile: string | null;
  onOpenDiff?: (relPath: string, staged: boolean) => void;
  onRunCommand?: (cmd: string) => void;
  onCreatePR?: () => void;
}

export function FilePanel({
  workspaceId,
  worktreePath: worktreePathProp,
  onOpenFile,
  openedFile,
  onOpenDiff,
  onRunCommand: _onRunCommand,
  onCreatePR,
}: FilePanelProps) {
  const { activeWorktreeByWs } = useWorkspaces();
  const worktreePath = worktreePathProp ?? activeWorktreeByWs[workspaceId];

  const { activeTabByWs, setActiveTab, baseBranchByWs, setSelectedDiffFile } = useChangesStore();

  const activeTab: SidebarTabId = activeTabByWs[workspaceId] ?? "files";
  const baseBranch = baseBranchByWs[workspaceId] ?? null;

  const [width, setWidth] = useState(280);
  const [isResizing, setIsResizing] = useState(false);

  const [gitStatus, setGitStatus] = useState<ExtendedGitStatus | null>(null);
  const [commits, setCommits] = useState<GitCommitItem[]>([]);
  const [branches, setBranches] = useState<GitBranchItem[]>([]);

  // Track panel width CSS variable
  useEffect(() => {
    document.documentElement.style.setProperty("--file-panel-width", `${width}px`);
  }, [width]);

  // Resizing handler
  useEffect(() => {
    if (!isResizing) return;
    const handleMouseMove = (e: MouseEvent) => {
      const newWidth = document.body.clientWidth - e.clientX;
      setWidth(Math.max(220, Math.min(newWidth, 650)));
    };
    const handleMouseUp = () => setIsResizing(false);
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing]);

  // Git data polling
  const refreshGit = useCallback(async () => {
    try {
      const [st, br] = await Promise.all([
        api.gitGetExtendedStatus(workspaceId, worktreePath).catch(() => null),
        api.gitListBranchesDetailed(workspaceId, worktreePath).catch(() => []),
      ]);
      setGitStatus(st);
      setBranches(br);

      if (st) {
        const comm = await api
          .gitListCommitsAhead(workspaceId, baseBranch || st.defaultBranch || "main", worktreePath)
          .catch(() => []);
        setCommits(comm);
      }
    } catch {
      // Non-git directories ignore gracefully
    }
  }, [workspaceId, baseBranch, worktreePath]);

  useEffect(() => {
    refreshGit();
  }, [refreshGit]);

  useEffect(() => {
    if (activeTab !== "changes" && activeTab !== "review") return;
    const interval = setInterval(refreshGit, 12000);
    return () => clearInterval(interval);
  }, [activeTab, refreshGit]);

  // Action handlers
  const handleStagePaths = async (paths: string[]) => {
    await api.gitStagePaths(workspaceId, paths, worktreePath).catch(console.error);
    refreshGit();
  };

  const handleUnstagePaths = async (paths: string[]) => {
    await api.gitUnstagePaths(workspaceId, paths, worktreePath).catch(console.error);
    refreshGit();
  };

  const handleDiscardPaths = async (paths: string[]) => {
    await api.gitDiscardPaths(workspaceId, paths, worktreePath).catch(console.error);
    refreshGit();
  };

  const handleSelectDiff = (path: string, staged: boolean) => {
    setSelectedDiffFile({ path, staged });
    if (onOpenDiff) {
      onOpenDiff(path, staged);
    } else {
      onOpenFile(path);
    }
  };

  // Badge counts
  const changesCount = useMemo(() => {
    if (!gitStatus) return 0;
    return gitStatus.staged.length + gitStatus.unstaged.length + gitStatus.untracked.length;
  }, [gitStatus]);

  const reviewCount = useMemo(() => {
    if (!gitStatus?.hasRemote) return 0;
    return gitStatus.branch !== (gitStatus.defaultBranch || "main") ? 1 : 0;
  }, [gitStatus]);

  // Sets for highlighting modified/untracked files in tree
  const modifiedFiles = useMemo(() => {
    const set = new Set<string>();
    gitStatus?.staged.forEach((f) => set.add(f.path));
    gitStatus?.unstaged.forEach((f) => set.add(f.path));
    return set;
  }, [gitStatus]);

  const untrackedFiles = useMemo(() => {
    return new Set<string>(gitStatus?.untracked ?? []);
  }, [gitStatus]);

  return (
    <div
      className="relative flex h-full min-h-0 w-full md:w-auto shrink-0 flex-col border-l-0 md:border-l border-border bg-sidebar select-none [.is-real-phone_&]:w-full [.is-real-phone_&]:border-l-0"
      style={{ width: typeof window !== "undefined" && (window.innerWidth < 768 || document.documentElement.classList.contains("is-real-phone")) ? undefined : width }}
    >
      {/* Column Resize Handle */}
      <div
        className="hidden md:block [.is-real-phone_&]:hidden absolute bottom-0 left-0 top-0 z-10 w-1 cursor-col-resize hover:bg-primary/50"
        onMouseDown={() => setIsResizing(true)}
      />

      {/* Sidebar Header: [ Files ] [ Changes (X) ] [ Review (Y) ] */}
      <SidebarHeader
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(workspaceId, tab)}
        changesCount={changesCount}
        reviewCount={reviewCount}
        compact={width < 250}
      />

      {/* Tab Viewport */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
        {activeTab === "files" && (
          <FilesTab
            workspaceId={workspaceId}
            worktreePath={worktreePath}
            onOpenFile={onOpenFile}
            openedFile={openedFile}
            modifiedFiles={modifiedFiles}
            untrackedFiles={untrackedFiles}
          />
        )}

        {activeTab === "changes" && (
          <ChangesTab
            workspaceId={workspaceId}
            status={gitStatus}
            commits={commits}
            branches={branches}
            onSelectDiff={handleSelectDiff}
            onOpenFile={onOpenFile}
            onStagePaths={handleStagePaths}
            onUnstagePaths={handleUnstagePaths}
            onDiscardPaths={handleDiscardPaths}
            onRefresh={refreshGit}
          />
        )}

        {activeTab === "review" && (
          <ReviewTab
            workspaceId={workspaceId}
            worktreePath={worktreePath}
            status={gitStatus}
            onSelectDiff={handleSelectDiff}
            onCreatePR={onCreatePR}
          />
        )}
      </div>
    </div>
  );
}
