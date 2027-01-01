import { useEffect, useState, useCallback } from "react";
import {
  GitCompareArrows,
  Columns2,
  Rows3,
  Copy,
  Check,
  Plus,
  Minus,
  RefreshCw,
  Undo2,
  FileCode,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api, type FileDiffDetail } from "@/lib/api";
import { cn, copyToClipboard, triggerHapticFeedback } from "@/lib/utils";

interface DiffViewerProps {
  workspaceId: number;
  relPath: string;
  isStaged?: boolean;
  worktreePath?: string;
  onClose?: () => void;
  onOpenInEditor?: (path: string) => void;
}

export function DiffViewer({
  workspaceId,
  relPath,
  isStaged = false,
  worktreePath,
  onClose,
  onOpenInEditor,
}: DiffViewerProps) {
  const [diff, setDiff] = useState<FileDiffDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"unified" | "split">("unified");
  const [copied, setCopied] = useState(false);

  const fetchDiff = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.gitGetFileDiff(workspaceId, relPath, isStaged, worktreePath);
      setDiff(res);
    } catch (e) {
      console.error("Failed to load file diff", e);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, relPath, isStaged, worktreePath]);

  useEffect(() => {
    fetchDiff();
  }, [fetchDiff]);

  const handleCopyPatch = async () => {
    if (!diff) return;
    triggerHapticFeedback(12);
    const ok = await copyToClipboard(diff.patch);
    if (ok !== false) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleToggleStage = async () => {
    if (!diff) return;
    if (diff.isStaged) {
      await api.gitUnstagePaths(workspaceId, [relPath], worktreePath);
    } else {
      await api.gitStagePaths(workspaceId, [relPath], worktreePath);
    }
    fetchDiff();
  };

  const handleDiscard = async () => {
    if (!confirm(`Discard all changes in ${relPath}?`)) return;
    await api.gitDiscardPaths(workspaceId, [relPath], worktreePath);
    fetchDiff();
  };

  const lines = diff?.patch.split("\n") ?? [];

  return (
    <div className="flex h-full w-full min-h-0 flex-col bg-background font-mono text-xs select-text">
      {/* ── Top Bar ──────────────────────────────────────────────────────── */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border bg-muted/40 px-3">
        <div className="flex items-center gap-2 overflow-hidden">
          <GitCompareArrows className="h-4 w-4 text-primary shrink-0" />
          <span className="font-semibold text-foreground truncate">{relPath}</span>
          {diff && (
            <div className="flex items-center gap-1.5 text-[11px]">
              {diff.additions > 0 && (
                <span className="text-emerald-500 font-bold">+{diff.additions}</span>
              )}
              {diff.deletions > 0 && (
                <span className="text-rose-500 font-bold">-{diff.deletions}</span>
              )}
              <span
                className={cn(
                  "rounded px-1.5 py-0.2 text-[10px] font-semibold",
                  diff.isStaged
                    ? "bg-primary/15 text-primary"
                    : "bg-amber-500/15 text-amber-400"
                )}
              >
                {diff.isStaged ? "Staged" : "Unstaged"}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1">
          {onOpenInEditor && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                  onClick={() => onOpenInEditor(relPath)}
                >
                  <FileCode className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Open in editor</TooltipContent>
            </Tooltip>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                onClick={handleCopyPatch}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Copy patch</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                onClick={() => setViewMode(viewMode === "unified" ? "split" : "unified")}
              >
                {viewMode === "unified" ? (
                  <Columns2 className="h-3.5 w-3.5" />
                ) : (
                  <Rows3 className="h-3.5 w-3.5" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              {viewMode === "unified" ? "Split view" : "Unified view"}
            </TooltipContent>
          </Tooltip>

          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            onClick={handleToggleStage}
          >
            {diff?.isStaged ? (
              <>
                <Minus className="h-3 w-3 text-rose-400" />
                <span>Unstage</span>
              </>
            ) : (
              <>
                <Plus className="h-3 w-3 text-emerald-400" />
                <span>Stage</span>
              </>
            )}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
            onClick={handleDiscard}
            title="Discard changes"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            onClick={fetchDiff}
            title="Refresh"
          >
            <RefreshCw className="h-3 w-3" />
          </Button>

          {onClose && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-destructive/15 ml-1"
              onClick={onClose}
              title="Close diff"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* ── Content Viewport ─────────────────────────────────────────────── */}
      <ScrollArea className="flex-1 min-h-0 bg-neutral-950/70">
        {loading ? (
          <div className="flex h-48 items-center justify-center text-muted-foreground">
            Loading diff...
          </div>
        ) : lines.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-muted-foreground">
            No changes to display
          </div>
        ) : (
          <div className="p-2 select-text font-mono text-[12px] leading-5">
            {lines.map((line, idx) => {
              const isAdd = line.startsWith("+") && !line.startsWith("+++");
              const isDel = line.startsWith("-") && !line.startsWith("---");
              const isHeader = line.startsWith("@@");
              const isMeta =
                line.startsWith("diff --git") ||
                line.startsWith("index ") ||
                line.startsWith("--- ") ||
                line.startsWith("+++ ");

              if (isMeta) {
                return (
                  <div
                    key={idx}
                    className="text-neutral-500 py-0.5 select-none text-[11px]"
                  >
                    {line}
                  </div>
                );
              }

              return (
                <div
                  key={idx}
                  className={cn(
                    "flex px-2 py-0.2 hover:bg-neutral-800/30",
                    isAdd && "bg-emerald-950/30 text-emerald-300 border-l-2 border-emerald-500",
                    isDel && "bg-rose-950/30 text-rose-300 border-l-2 border-rose-500",
                    isHeader && "bg-neutral-800/40 text-neutral-400 font-semibold my-1 py-0.5 rounded-sm"
                  )}
                >
                  <span className="w-8 shrink-0 text-right pr-2 text-neutral-600 select-none text-[10px]">
                    {idx + 1}
                  </span>
                  <span className="shrink-0 w-4 select-none font-bold opacity-60">
                    {isAdd ? "+" : isDel ? "-" : " "}
                  </span>
                  <span className="break-all whitespace-pre-wrap flex-1">
                    {line.slice(1) || " "}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
