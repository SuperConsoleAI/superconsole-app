import { useCallback, useEffect, useState, useMemo } from "react";
import {
  api,
  type Workspace,
  type ExtendedGitStatus,
  type GitCommitItem,
  type GitBranchItem,
} from "@/lib/api";
import { useChangesStore, type SidebarTabId } from "@/lib/changes-store";
import { useWorkspaces } from "@/lib/workspace-context";
import { MobileHeader } from "./MobileHeader";
import { SidebarHeader } from "../workspace-sidebar/SidebarHeader";
import { FilesTab } from "../workspace-sidebar/tabs/FilesTab";
import { ChangesTab } from "../workspace-sidebar/tabs/ChangesTab";
import { ReviewTab } from "../workspace-sidebar/tabs/ReviewTab";
import { FileEditor } from "@/components/FileEditor";
import { DiffViewer } from "@/components/DiffViewer";

interface MobileFilesViewProps {
  workspace: Workspace;
  onBack: () => void;
  onOpenFile?: (path: string) => void;
  onAddToChat?: (path: string) => void;
  initialFile?: string | null;
}

export function MobileFilesView({
  workspace,
  onBack,
  onOpenFile,
  onAddToChat: _onAddToChat,
  initialFile,
}: MobileFilesViewProps) {
  const { activeWorktreeByWs } = useWorkspaces();
  const worktreePath = activeWorktreeByWs[workspace.id];

  const [openedFile, setOpenedFile] = useState<string | null>(initialFile ?? null);
  const [openedDiff, setOpenedDiff] = useState<{ path: string; staged: boolean } | null>(null);

  const { activeTabByWs, setActiveTab, baseBranchByWs, setSelectedDiffFile } = useChangesStore();
  const activeTab: SidebarTabId = activeTabByWs[workspace.id] ?? "files";
  const baseBranch = baseBranchByWs[workspace.id] ?? null;

  const [gitStatus, setGitStatus] = useState<ExtendedGitStatus | null>(null);
  const [commits, setCommits] = useState<GitCommitItem[]>([]);
  const [branches, setBranches] = useState<GitBranchItem[]>([]);

  // Poll git status safely
  const refreshGit = useCallback(async () => {
    try {
      const [st, br] = await Promise.all([
        api.gitGetExtendedStatus(workspace.id, worktreePath).catch(() => null),
        api.gitListBranchesDetailed(workspace.id, worktreePath).catch(() => []),
      ]);
      setGitStatus(st);
      setBranches(br || []);

      if (st) {
        const comm = await api
          .gitListCommitsAhead(workspace.id, baseBranch || st.defaultBranch || "main", worktreePath)
          .catch(() => []);
        setCommits(comm || []);
      }
    } catch {
      // Non-git directory
    }
  }, [workspace.id, baseBranch, worktreePath]);

  useEffect(() => {
    refreshGit();
  }, [refreshGit]);

  useEffect(() => {
    if (activeTab !== "changes" && activeTab !== "review") return;
    const interval = setInterval(refreshGit, 10000);
    return () => clearInterval(interval);
  }, [activeTab, refreshGit]);

  const handleStagePaths = async (paths: string[]) => {
    await api.gitStagePaths(workspace.id, paths, worktreePath).catch(console.error);
    refreshGit();
  };

  const handleUnstagePaths = async (paths: string[]) => {
    await api.gitUnstagePaths(workspace.id, paths, worktreePath).catch(console.error);
    refreshGit();
  };

  const handleDiscardPaths = async (paths: string[]) => {
    await api.gitDiscardPaths(workspace.id, paths, worktreePath).catch(console.error);
    refreshGit();
  };

  // Badge counts with safe optional chaining on array properties
  const changesCount = useMemo(() => {
    if (!gitStatus) return 0;
    return (
      (gitStatus.staged?.length ?? 0) +
      (gitStatus.unstaged?.length ?? 0) +
      (gitStatus.untracked?.length ?? 0)
    );
  }, [gitStatus]);

  const reviewCount = useMemo(() => {
    if (!gitStatus?.hasRemote) return 0;
    return gitStatus.branch !== (gitStatus.defaultBranch || "main") ? 1 : 0;
  }, [gitStatus]);

  const modifiedFiles = useMemo(() => {
    const set = new Set<string>();
    gitStatus?.staged?.forEach((f) => set.add(f.path));
    gitStatus?.unstaged?.forEach((f) => set.add(f.path));
    return set;
  }, [gitStatus]);

  const untrackedFiles = useMemo(() => {
    return new Set<string>(gitStatus?.untracked ?? []);
  }, [gitStatus]);

  // 1. If a file is opened, show full page content in FileEditor with MobileHeader
  if (openedFile) {
    return (
      <div className="flex flex-col h-full w-full bg-background text-foreground select-none">
        <MobileHeader
          onBack={() => setOpenedFile(null)}
          title="Files"
          rightName={openedFile}
          hideProjectChip={true}
          hideMenuButton={true}
          workspaces={workspace ? [workspace] : []}
          activeWorkspaceId={workspace?.id}
        />
        <div className="flex-1 min-h-0 overflow-hidden">
          <FileEditor
            workspaceId={workspace.id}
            relPath={openedFile}
            worktreePath={worktreePath}
            tabId={`mobile:${workspace.id}:${openedFile}`}
            onClose={() => setOpenedFile(null)}
          />
        </div>
      </div>
    );
  }

  // 2. If a diff is opened, show full diff content in DiffViewer with MobileHeader
  if (openedDiff) {
    return (
      <div className="flex flex-col h-full w-full bg-background text-foreground select-none">
        <MobileHeader
          onBack={() => setOpenedDiff(null)}
          title="Changes"
          rightName={openedDiff.path}
          hideProjectChip={true}
          hideMenuButton={true}
          workspaces={workspace ? [workspace] : []}
          activeWorkspaceId={workspace?.id}
        />
        <div className="flex-1 min-h-0 overflow-hidden">
          <DiffViewer
            workspaceId={workspace.id}
            relPath={openedDiff.path}
            isStaged={openedDiff.staged}
            worktreePath={worktreePath}
            onClose={() => setOpenedDiff(null)}
            onOpenInEditor={(path) => {
              setOpenedDiff(null);
              setOpenedFile(path);
              onOpenFile?.(path);
            }}
          />
        </div>
      </div>
    );
  }

  // Active worktree branch label if switched to a worktree
  const worktreeBranch = worktreePath
    ? worktreePath.split(/[/\\]/).filter(Boolean).pop()
    : undefined;
  const headerRightName = worktreeBranch
    ? `${workspace?.name} (${worktreeBranch})`
    : workspace?.name;

  // 3. Main Workspace / FilePanel View
  return (
    <div className="flex flex-col h-full w-full bg-background text-foreground select-none">
      {/* Top Mobile Bar using MobileHeader: Back button on left, Workspace name (or worktree branch) on right */}
      <MobileHeader
        onBack={onBack}
        title="Files"
        rightName={headerRightName}
        hideProjectChip={true}
        hideMenuButton={true}
        workspaces={workspace ? [workspace] : []}
        activeWorkspaceId={workspace?.id}
      />

      {/* Tabs Header - Same as FilePanel: [ Files ] [ Changes (X) ] [ Review (Y) ] */}
      <SidebarHeader
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(workspace.id, tab)}
        changesCount={changesCount}
        reviewCount={reviewCount}
        compact={false}
      />

      {/* Tab Viewport - Same as FilePanel */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
        {activeTab === "files" && (
          <FilesTab
            key={`${workspace.id}:${worktreePath || "main"}`}
            workspaceId={workspace.id}
            worktreePath={worktreePath}
            onOpenFile={(path) => {
              setOpenedFile(path);
              onOpenFile?.(path);
            }}
            openedFile={openedFile}
            modifiedFiles={modifiedFiles}
            untrackedFiles={untrackedFiles}
          />
        )}

        {activeTab === "changes" && (
          <ChangesTab
            workspaceId={workspace.id}
            status={gitStatus}
            commits={commits || []}
            branches={branches || []}
            onSelectDiff={(path, staged) => {
              setSelectedDiffFile({ path, staged });
              setOpenedDiff({ path, staged });
            }}
            onOpenFile={(path) => {
              setOpenedFile(path);
              onOpenFile?.(path);
            }}
            onStagePaths={handleStagePaths}
            onUnstagePaths={handleUnstagePaths}
            onDiscardPaths={handleDiscardPaths}
            onRefresh={refreshGit}
          />
        )}

        {activeTab === "review" && (
          <ReviewTab
            workspaceId={workspace.id}
            worktreePath={worktreePath}
            status={gitStatus}
            onSelectDiff={(path, staged) => {
              setSelectedDiffFile({ path, staged });
              setOpenedDiff({ path, staged });
            }}
            onCreatePR={() => {}}
          />
        )}
      </div>
    </div>
  );
}
