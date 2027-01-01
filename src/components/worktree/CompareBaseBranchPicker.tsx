import { useState, useMemo, useEffect } from "react";
import {
  GitBranch,
  GitPullRequest,
  FolderOpen,
  Globe,
  Search,
  Check,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import type { GitBranchItem } from "@/lib/api";

interface CompareBaseBranchPickerProps {
  currentBranch: string;
  defaultBranch?: string;
  branches: GitBranchItem[];
  onSelectBranch: (branchName: string) => void;
  onOpenWorkspace?: (branchName: string, isWorktree: boolean) => void;
  isWorktree?: boolean;
  disabled?: boolean;
  className?: string;
}

export function CompareBaseBranchPicker({
  currentBranch,
  defaultBranch = "main",
  branches,
  onSelectBranch,
  onOpenWorkspace,
  isWorktree = false,
  disabled = false,
  className,
}: CompareBaseBranchPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [tabFilter, setTabFilter] = useState<"all" | "worktree">("all");
  const [selectedIndex, setSelectedIndex] = useState(0);

  const filteredBranches = useMemo(() => {
    let list = branches;
    if (tabFilter === "worktree") {
      list = list.filter((b) => Boolean(b.worktreePath));
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((b) => b.name.toLowerCase().includes(q));
    }
    return list;
  }, [branches, tabFilter, search]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [filteredBranches.length]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(filteredBranches.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filteredBranches[selectedIndex];
      if (target) {
        if (e.metaKey || e.ctrlKey) {
          if (onOpenWorkspace) {
            onOpenWorkspace(target.name, Boolean(target.worktreePath));
            setOpen(false);
            return;
          }
        }
        onSelectBranch(target.name);
        setOpen(false);
      }
    }
  };

  const formatRelativeTime = (timestamp: number) => {
    if (!timestamp) return "";
    const diff = Math.floor((Date.now() / 1000) - timestamp);
    if (diff < 60) return "just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
    return `${Math.floor(diff / 86400)}d`;
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            "flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/30 px-2 py-1 font-mono text-xs font-medium text-foreground transition-colors hover:bg-accent/60 select-none",
            disabled && "opacity-50 pointer-events-none",
            className,
          )}
        >
          {isWorktree ? (
            <GitPullRequest className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          ) : (
            <GitBranch className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          )}
          <span className="truncate max-w-[120px] font-mono">{currentBranch || "main"}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-[380px] p-0 shadow-xl overflow-hidden border border-border"
        onKeyDown={handleKeyDown}
      >
        {/* Search Input */}
        <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2">
          <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          <Input
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search branches..."
            className="h-7 border-0 bg-transparent p-0 text-xs shadow-none focus-visible:ring-0 placeholder:text-muted-foreground/60"
          />
        </div>

        {/* Filter Segmented Control: All | Worktree */}
        <div className="grid grid-cols-2 p-1.5 border-b border-border/40 bg-muted/20 gap-1">
          <button
            type="button"
            onClick={() => setTabFilter("all")}
            className={cn(
              "rounded-md py-1 text-center text-xs font-medium transition-all select-none",
              tabFilter === "all"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setTabFilter("worktree")}
            className={cn(
              "rounded-md py-1 text-center text-xs font-medium transition-all select-none",
              tabFilter === "worktree"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Worktree
          </button>
        </div>

        {/* Branches List */}
        <ScrollArea className="max-h-72">
          {filteredBranches.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">
              No branches found
            </div>
          ) : (
            <div className="p-1 space-y-0.5">
              {filteredBranches.map((branch, idx) => {
                const isSelected = selectedIndex === idx;
                const isCurrent = branch.name === currentBranch;
                const isWorktree = Boolean(branch.worktreePath);
                const isDefault = branch.name === defaultBranch;
                const relativeTime = formatRelativeTime(branch.lastCommitTimestamp);

                return (
                  <div
                    key={branch.name}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      onSelectBranch(branch.name);
                      setOpen(false);
                    }}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={cn(
                      "group flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors cursor-pointer",
                      isSelected ? "bg-accent text-accent-foreground" : "hover:bg-accent/40"
                    )}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      {isWorktree ? (
                        <FolderOpen className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      ) : branch.isRemote ? (
                        <Globe className="h-4 w-4 text-muted-foreground/60 shrink-0 mt-0.5" />
                      ) : (
                        <GitBranch className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                      )}

                      <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                        <span className="font-mono font-medium truncate leading-tight">
                          {branch.name}
                        </span>
                        <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                          {relativeTime && <span>{relativeTime}</span>}
                          {isDefault && (
                            <>
                              <span>·</span>
                              <span className="text-foreground/80 font-medium">default</span>
                            </>
                          )}
                          {isWorktree && (
                            <>
                              <span>·</span>
                              <span className="text-primary font-medium">worktree</span>
                            </>
                          )}
                          {branch.isRemote && (
                            <>
                              <span>·</span>
                              <span>remote</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 ml-2">
                      {onOpenWorkspace && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenWorkspace(branch.name, isWorktree);
                            setOpen(false);
                          }}
                          className="hidden items-center gap-1 rounded bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/25 group-hover:flex"
                        >
                          <span>Open workspace</span>
                          <span className="font-mono text-[9px] opacity-70">⌘⏎</span>
                        </button>
                      )}

                      {isCurrent && (
                        <Check className="h-3.5 w-3.5 text-primary group-hover:hidden" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
