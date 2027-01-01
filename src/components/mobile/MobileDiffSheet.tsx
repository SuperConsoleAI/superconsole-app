import { useState } from "react";
import { CheckCircle2, GitPullRequest, ChevronDown, Check, CornerUpLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppleSheetDrag, SheetGrabHandle } from "./MobileBottomSheet";

export interface DiffFile {
  path: string;
  additions: number;
  deletions: number;
  diffText: string;
}

interface MobileDiffSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  branchName?: string;
  files: DiffFile[];
  testsPassedCount?: number;
  totalTestsCount?: number;
  onApproveAndMerge?: () => void;
  onRequestChanges?: (feedback: string) => void;
}

export function MobileDiffSheet({
  isOpen,
  onClose,
  title,
  branchName = "feat/agent-changes",
  files,
  testsPassedCount = 0,
  totalTestsCount = 0,
  onApproveAndMerge,
  onRequestChanges,
}: MobileDiffSheetProps) {
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [showFilePicker, setShowFilePicker] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);

  const { toggleExpanded, handleProps, sheetStyle } = useAppleSheetDrag({
    onClose,
    compactHeight: "70vh",
    expandedHeight: "92vh",
  });

  if (!isOpen) return null;

  const currentFile = files[selectedFileIndex] || files[0] || null;

  const totalAdditions = files.reduce((acc, f) => acc + f.additions, 0);
  const totalDeletions = files.reduce((acc, f) => acc + f.deletions, 0);

  const renderDiffLines = (rawDiff: string) => {
    const lines = rawDiff.split("\n");
    return lines.map((line, idx) => {
      const isAdd = line.startsWith("+") && !line.startsWith("+++");
      const isDel = line.startsWith("-") && !line.startsWith("---");
      const isHeader = line.startsWith("@@");

      return (
        <div
          key={idx}
          className={cn(
            "flex font-mono text-[11px] leading-5 px-2 select-text",
            isAdd && "bg-emerald-950/40 text-emerald-300 border-l-2 border-emerald-500",
            isDel && "bg-rose-950/40 text-rose-300 border-l-2 border-rose-500",
            isHeader && "bg-neutral-800/60 text-neutral-400 font-semibold py-0.5 my-0.5",
            !isAdd && !isDel && !isHeader && "text-neutral-300"
          )}
        >
          <span className="w-7 shrink-0 text-right pr-2 text-neutral-600 select-none text-[10px]">
            {idx + 1}
          </span>
          <span className="shrink-0 w-4 select-none text-neutral-500 font-bold">
            {isAdd ? "+" : isDel ? "-" : " "}
          </span>
          <span className="break-all whitespace-pre-wrap">{line.slice(1) || " "}</span>
        </div>
      );
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/80 backdrop-blur-md">
      <div
        style={sheetStyle}
        className="relative z-10 w-[calc(100%-0.5rem)] max-w-lg mx-auto mb-0 rounded-t-3xl rounded-b-none border-t border-x border-b-0 border-border/40 bg-card pb-6 text-card-foreground flex flex-col shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Apple Grab Pill Handle line */}
        <SheetGrabHandle handleProps={handleProps} onToggleExpanded={toggleExpanded} />
        {/* Top Header (No divider, no X icon) */}
        <div className="flex items-center justify-between px-3 py-2 bg-neutral-900/90 shrink-0">
          <div className="flex items-center gap-2 overflow-hidden">
            <div className="truncate">
              <h3 className="text-xs font-semibold text-neutral-100 truncate">{title}</h3>
              <div className="flex items-center gap-1.5 text-[10px] text-neutral-400 font-mono">
                <GitPullRequest className="h-3 w-3 text-emerald-400" />
                <span className="truncate">{branchName}</span>
                <span className="text-emerald-400 font-medium">+{totalAdditions}</span>
                <span className="text-rose-400 font-medium">-{totalDeletions}</span>
              </div>
            </div>
          </div>

          {totalTestsCount > 0 && (
            <div className="flex items-center gap-1 text-[11px] font-mono px-2 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
              <CheckCircle2 className="h-3 w-3" />
              <span>
                {testsPassedCount}/{totalTestsCount} passed
              </span>
            </div>
          )}
        </div>

        {files.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-muted-foreground text-xs space-y-2">
            <GitPullRequest className="h-8 w-8 text-neutral-600 mb-1" />
            <p className="font-medium text-foreground text-sm">No file diffs recorded</p>
            <p className="text-[11px] text-muted-foreground max-w-xs leading-relaxed">
              This task has not generated any git changes or file modifications yet.
            </p>
          </div>
        ) : (
          <>
            {/* File Picker Selector Header */}
            <div className="px-1 py-2 border-b border-neutral-800/80 bg-neutral-900/40 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setShowFilePicker(!showFilePicker)}
                className="flex items-center gap-1.5 text-xs font-mono font-medium text-neutral-200 hover:text-white max-w-[80%] truncate"
              >
                <span className="truncate">{currentFile?.path || "File"}</span>
                <ChevronDown className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
              </button>

              <span className="text-[10px] text-neutral-400 font-mono shrink-0">
                File {selectedFileIndex + 1} of {files.length}
              </span>
            </div>

            {/* File Picker Dropdown List */}
            {showFilePicker && (
              <div className="bg-neutral-900 border-b border-neutral-800 p-2 max-h-48 overflow-y-auto space-y-1 shrink-0">
                {files.map((f, idx) => (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => {
                      setSelectedFileIndex(idx);
                      setShowFilePicker(false);
                    }}
                    className={cn(
                      "w-full flex items-center justify-between p-2 rounded-lg text-left text-xs font-mono transition-colors",
                      idx === selectedFileIndex
                        ? "bg-neutral-800 text-white"
                        : "text-neutral-400 hover:bg-neutral-800/50 hover:text-neutral-200"
                    )}
                  >
                    <span className="truncate">{f.path}</span>
                    <span className="text-[10px] shrink-0 font-medium ml-2">
                      <span className="text-emerald-400">+{f.additions}</span>{" "}
                      <span className="text-rose-400">-{f.deletions}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Diff Content Viewport */}
            <div className="flex-1 overflow-y-auto overflow-x-auto p-2 bg-neutral-950 font-mono">
              <div className="rounded-xl border border-neutral-800/80 overflow-hidden bg-neutral-900/30">
                {currentFile ? renderDiffLines(currentFile.diffText) : null}
              </div>
            </div>
          </>
        )}

        {/* Bottom Review Action Sheet */}
        {files.length > 0 && (
          <div className="px-1 py-3 border-t border-neutral-800 bg-neutral-900/95 shrink-0 space-y-2">
            {isSubmittingFeedback ? (
              <div className="space-y-2">
                <textarea
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="What changes would you like the agent to make?"
                  className="w-full h-16 p-2 rounded-xl bg-neutral-800 border border-neutral-700 text-xs text-neutral-200 placeholder:text-neutral-500 focus:outline-none focus:border-primary"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIsSubmittingFeedback(false)}
                    className="flex-1 py-2 rounded-xl bg-neutral-800 text-neutral-300 text-xs font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onRequestChanges?.(feedback);
                      onClose();
                    }}
                    className="flex-1 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold"
                  >
                    Submit Changes
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsSubmittingFeedback(true)}
                  className="flex-1 py-2.5 rounded-xl border border-neutral-700 hover:bg-neutral-800 active:bg-neutral-700 text-neutral-300 text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
                >
                  <CornerUpLeft className="h-3.5 w-3.5 text-neutral-400" />
                  Request changes
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onApproveAndMerge?.();
                    onClose();
                  }}
                  className="flex-[1.5] py-2.5 rounded-xl bg-primary hover:bg-primary/90 active:bg-primary/80 text-primary-foreground text-xs font-semibold shadow-md transition-colors flex items-center justify-center gap-1.5"
                >
                  <Check className="h-4 w-4" />
                  Approve & merge
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
