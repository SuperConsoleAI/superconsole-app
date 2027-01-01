import { useState, useEffect } from "react";
import {
  Terminal,
  Folder,
  GitFork,
  Check,
  MessageSquare,
  MoreHorizontal,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api, type Workspace, type ExtendedGitStatus } from "@/lib/api";
import { cn } from "@/lib/utils";

interface MobileTopNavPillProps {
  workspace: Workspace;
  onOpenTerminal?: () => void;
  onOpenFiles?: () => void;
  onOpenGitSheet?: () => void;
  onOpenDiffSheet?: () => void;
  onOpenCommit?: () => void;
  className?: string;
}

export function MobileTopNavPill({
  workspace,
  onOpenTerminal,
  onOpenFiles,
  onOpenGitSheet,
  onOpenDiffSheet,
  onOpenCommit,
  className,
}: MobileTopNavPillProps) {
  const [gitStatus, setGitStatus] = useState<ExtendedGitStatus | null>(null);

  useEffect(() => {
    api.gitGetExtendedStatus(workspace.id).then(setGitStatus).catch(() => {});
  }, [workspace.id]);

  const currentBranch = gitStatus?.branch || "main";
  const changedCount =
    (gitStatus?.staged.length ?? 0) +
    (gitStatus?.unstaged.length ?? 0) +
    (gitStatus?.untracked.length ?? 0);

  return (
    <div
      className={cn(
        "flex items-center rounded-full bg-neutral-900 border border-neutral-800 p-0.5 shadow-md shrink-0",
        className
      )}
    >
      {/* 1. Terminal Button (>_) */}
      {onOpenTerminal && (
        <button
          type="button"
          onClick={onOpenTerminal}
          className="h-8 w-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-white active:bg-neutral-800 transition-colors"
          title="Terminal"
        >
          <Terminal className="h-4 w-4" />
        </button>
      )}

      {/* 2. Folder Button (📁) */}
      {onOpenFiles && (
        <button
          type="button"
          onClick={onOpenFiles}
          className="h-8 w-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-white active:bg-neutral-800 transition-colors"
          title="Files"
        >
          <Folder className="h-4 w-4" />
        </button>
      )}

      {/* 3. Git Button with Dropdown (⑂) - Matches Screenshot 2 */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="relative h-8 w-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-white active:bg-neutral-800 transition-colors"
            title="Git options"
          >
            <GitFork className="h-4 w-4" />
            {changedCount > 0 && (
              <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-amber-500" />
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-56 rounded-2xl bg-neutral-900/95 border border-neutral-800 p-1.5 shadow-2xl text-white backdrop-blur-md"
        >
          <DropdownMenuLabel className="px-2.5 py-1 text-xs font-semibold text-neutral-400">
            Git
          </DropdownMenuLabel>

          {/* Branch & changed count */}
          <DropdownMenuItem
            onClick={onOpenGitSheet}
            className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-neutral-800/80 cursor-pointer"
          >
            <GitFork className="h-4 w-4 text-neutral-400 shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="font-semibold text-xs text-white truncate">{currentBranch}</span>
              <span className="text-[10px] text-neutral-400">
                {changedCount === 1 ? "1 changed" : `${changedCount} changed`}
              </span>
            </div>
          </DropdownMenuItem>

          {/* Commit */}
          <DropdownMenuItem
            onClick={onOpenCommit || onOpenGitSheet}
            className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-neutral-800/80 cursor-pointer"
          >
            <Check className="h-4 w-4 text-neutral-400 shrink-0" />
            <span className="font-medium text-xs text-white">Commit</span>
          </DropdownMenuItem>

          {/* Review changes */}
          <DropdownMenuItem
            onClick={onOpenDiffSheet}
            className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-neutral-800/80 cursor-pointer"
          >
            <MessageSquare className="h-4 w-4 text-neutral-400 shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="font-medium text-xs text-white">Review changes</span>
              <span className="text-[10px] text-neutral-400">Turn diffs and worktree changes</span>
            </div>
          </DropdownMenuItem>

          <DropdownMenuSeparator className="bg-neutral-800" />

          {/* More... */}
          <DropdownMenuItem
            onClick={onOpenGitSheet}
            className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-neutral-800/80 cursor-pointer"
          >
            <MoreHorizontal className="h-4 w-4 text-neutral-400 shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="font-medium text-xs text-white">More</span>
              <span className="text-[10px] text-neutral-400">Commit, files, branches</span>
            </div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
