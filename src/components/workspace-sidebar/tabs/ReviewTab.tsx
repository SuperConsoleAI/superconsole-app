import { useState, useEffect, useCallback } from "react";
import {
  GitPullRequest,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  GitBranch,
  XCircle,
  Clock,
  RefreshCw,
  AlertTriangle,
  FolderGit2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { api, type ExtendedGitStatus, type GitPrDetails } from "@/lib/api";
import { useChangesStore } from "@/lib/changes-store";

interface ReviewTabProps {
  workspaceId: number;
  worktreePath?: string;
  status: ExtendedGitStatus | null;
  onSelectDiff?: (path: string, staged: boolean) => void;
  onCreatePR?: () => void;
}

const openExternal = (url?: string | null) => {
  if (!url) return;
  try {
    if (typeof window !== "undefined" && (window as any).__TAURI_INTERNALS__) {
      import("@tauri-apps/plugin-opener")
        .then(({ openUrl }) => openUrl(url))
        .catch(() => window.open(url, "_blank"));
    } else {
      window.open(url, "_blank");
    }
  } catch {
    window.open(url, "_blank");
  }
};

export function ReviewTab({
  workspaceId,
  worktreePath,
  status,
  onSelectDiff: _onSelectDiff,
  onCreatePR,
}: ReviewTabProps) {
  const { setActiveTab } = useChangesStore();
  const [prDetails, setPrDetails] = useState<GitPrDetails | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchPrDetails = useCallback(async () => {
    setLoading(true);
    try {
      const details = await api.gitGetPrDetails(workspaceId, worktreePath).catch(() => null);
      setPrDetails(details);
    } catch {
      setPrDetails(null);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, worktreePath]);

  useEffect(() => {
    fetchPrDetails();
  }, [fetchPrDetails, status?.branch]);

  if (!status) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col items-center justify-center p-6 text-center text-muted-foreground">
        <FolderGit2 className="h-8 w-8 mb-2 opacity-50" />
        <p className="text-xs font-semibold text-foreground">Not a Git Repository</p>
        <p className="text-[11px] mt-1">This workspace is not a Git repository or has no active git tracking.</p>
      </div>
    );
  }

  const defaultBranch = status.defaultBranch || "main";
  const isDefaultBranch = status.branch === defaultBranch;
  const hasRealPR = Boolean(prDetails?.hasPr && prDetails.prNumber);

  const handleCreateOrOpenPR = () => {
    if (onCreatePR) {
      onCreatePR();
    } else if (prDetails?.compareUrl) {
      openExternal(prDetails.compareUrl);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <ScrollArea className="flex-1 min-h-0">
        <div className="p-3 space-y-3.5">
          {/* Header Row: Branch sync info & Refresh button */}
          <div className="flex items-center justify-between text-xs px-0.5">
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <GitBranch className="h-3.5 w-3.5 text-primary" />
              <span className="font-mono text-[11px] font-semibold">{status.branch}</span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-muted-foreground hover:text-foreground"
              onClick={fetchPrDetails}
              disabled={loading}
              title="Refresh PR and review status"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>

          {/* If on Default Branch (main/master) */}
          {isDefaultBranch && (
            <div className="rounded-lg border border-border/60 bg-card p-3.5 shadow-xs space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="p-1.5 rounded-md bg-muted text-muted-foreground shrink-0 mt-0.5">
                  <GitBranch className="h-4 w-4" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-foreground">
                    Primary Branch ({status.branch})
                  </p>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    You are currently on the default branch. Pull requests and reviews are conducted on feature branches before merging.
                  </p>
                </div>
              </div>

              {/* Branch State Breakdown */}
              <div className="rounded-md border border-border/40 bg-muted/20 p-2.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">Remote Sync:</span>
                  <span className="font-medium text-foreground">
                    {status.ahead > 0
                      ? `${status.ahead} commit(s) ahead`
                      : status.behind > 0
                      ? `${status.behind} commit(s) behind`
                      : "Up to date with origin"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">Working Copy:</span>
                  <span className="font-medium text-foreground">
                    {status.isDirty ? (
                      <span className="text-amber-400">Uncommitted changes</span>
                    ) : (
                      <span className="text-emerald-400">Clean</span>
                    )}
                  </span>
                </div>
              </div>

              {status.isDirty && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full h-7 text-xs"
                  onClick={() => setActiveTab(workspaceId, "changes")}
                >
                  View Uncommitted Changes
                </Button>
              )}

              {prDetails?.repo && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full h-7 text-[11px] gap-1.5 text-muted-foreground hover:text-foreground"
                  onClick={() => openExternal(`https://github.com/${prDetails.repo}`)}
                >
                  <span>View Repository on GitHub</span>
                  <ExternalLink className="h-3 w-3" />
                </Button>
              )}
            </div>
          )}

          {/* If on Feature Branch with Real PR */}
          {!isDefaultBranch && hasRealPR && (
            <div className="rounded-lg border border-border/60 bg-card p-3.5 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-xs text-foreground">
                  <GitPullRequest className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span className="truncate">PR #{prDetails?.prNumber}: {prDetails?.title}</span>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    prDetails?.state === "OPEN"
                      ? "bg-emerald-500/15 text-emerald-400"
                      : prDetails?.state === "MERGED"
                      ? "bg-purple-500/15 text-purple-400"
                      : "bg-red-500/15 text-red-400"
                  }`}
                >
                  {prDetails?.isDraft ? "Draft" : prDetails?.state || "Open"}
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-muted-foreground font-mono">
                <span>{status.branch}</span>
                <span>→</span>
                <span>{defaultBranch}</span>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-border/40">
                <div className="flex items-center gap-1.5 text-[11px]">
                  {prDetails?.reviewDecision === "APPROVED" ? (
                    <span className="flex items-center gap-1 text-emerald-400 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approved
                    </span>
                  ) : prDetails?.reviewDecision === "CHANGES_REQUESTED" ? (
                    <span className="flex items-center gap-1 text-amber-400 font-medium">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Changes requested
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Review in progress</span>
                  )}
                </div>

                {prDetails?.url && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                    onClick={() => openExternal(prDetails.url)}
                  >
                    <span>View on GitHub</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* If on Feature Branch without Real PR */}
          {!isDefaultBranch && !hasRealPR && (
            <div className="rounded-lg border border-dashed border-border p-4 text-center space-y-3 bg-muted/20">
              <GitPullRequest className="mx-auto h-7 w-7 text-muted-foreground/70" />
              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">No active pull request</p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Branch <span className="font-mono text-foreground font-medium">{status.branch}</span> is ready to compare with <span className="font-mono text-foreground font-medium">{defaultBranch}</span>.
                </p>
              </div>

              <div className="rounded-md border border-border/40 bg-card/60 p-2 text-xs flex items-center justify-around font-mono text-[11px]">
                <div>
                  <span className="text-muted-foreground block text-[10px]">Ahead</span>
                  <span className="font-semibold text-emerald-400">+{status.ahead}</span>
                </div>
                <div className="h-6 w-px bg-border/40" />
                <div>
                  <span className="text-muted-foreground block text-[10px]">Behind</span>
                  <span className="font-semibold text-muted-foreground">-{status.behind}</span>
                </div>
              </div>

              {status.isDirty && (
                <div className="text-[11px] text-amber-400/90 flex items-center justify-center gap-1.5">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span>Uncommitted changes in workspace</span>
                </div>
              )}

              {(prDetails?.compareUrl || onCreatePR) && (
                <Button
                  size="sm"
                  className="w-full h-8 text-xs gap-1.5 font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
                  onClick={handleCreateOrOpenPR}
                >
                  <GitPullRequest className="h-3.5 w-3.5" />
                  <span>Create Pull Request</span>
                  <ExternalLink className="h-3 w-3 opacity-75" />
                </Button>
              )}
            </div>
          )}

          {/* CI Status Checks (Shown if real PR or if checks exist) */}
          {hasRealPR && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold px-0.5">
                <div className="flex items-center gap-1.5 text-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>
                    CI Checks ({prDetails?.checks?.filter((c) => c.status === "SUCCESS" || c.conclusion === "SUCCESS").length || 0}/
                    {prDetails?.checks?.length || 0})
                  </span>
                </div>
              </div>

              {(prDetails?.checks || []).length > 0 ? (
                <div className="rounded-md border border-border/50 bg-card/40 divide-y divide-border/30 overflow-hidden text-xs">
                  {prDetails!.checks!.map((check, idx) => {
                    const isSuccess = check.conclusion === "SUCCESS" || check.status === "SUCCESS";
                    const isFailure = check.conclusion === "FAILURE" || check.status === "FAILURE";
                    return (
                      <div
                        key={`${check.name}-${idx}`}
                        className="flex items-center justify-between px-2.5 py-1.5"
                      >
                        <div className="flex items-center gap-2 truncate">
                          {isSuccess ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                          ) : isFailure ? (
                            <XCircle className="h-3.5 w-3.5 text-red-400 shrink-0" />
                          ) : (
                            <Clock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                          )}
                          <span className="truncate font-mono text-[11px]">{check.name}</span>
                        </div>
                        {check.detailsUrl && (
                          <button
                            type="button"
                            onClick={() => openExternal(check.detailsUrl)}
                            className="text-[10px] text-muted-foreground hover:text-foreground shrink-0 underline"
                          >
                            Details
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-md border border-border/40 p-2.5 text-center text-[11px] text-muted-foreground bg-muted/10">
                  No automated CI status checks configured
                </div>
              )}
            </div>
          )}

          {/* Real PR Comments / Reviews */}
          {hasRealPR && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold px-0.5">
                <div className="flex items-center gap-1.5 text-foreground">
                  <MessageSquare className="h-3.5 w-3.5 text-primary" />
                  <span>Comments & Reviews ({prDetails?.comments?.length || 0})</span>
                </div>
              </div>

              {(prDetails?.comments || []).length > 0 ? (
                <div className="space-y-2">
                  {prDetails!.comments!.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-md border border-border/60 bg-card p-2.5 space-y-1.5 text-xs shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground text-[11px]">{c.author}</span>
                        <span className="text-[10px] text-muted-foreground">
                          {c.createdAt ? new Date(c.createdAt).toLocaleDateString() : ""}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-muted-foreground select-text whitespace-pre-wrap">
                        {c.body}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-md border border-border/40 p-2.5 text-center text-[11px] text-muted-foreground bg-muted/10">
                  No review comments yet on this pull request
                </div>
              )}
            </div>
          )}

          {/* Merge on GitHub button when PR is open */}
          {hasRealPR && prDetails?.state === "OPEN" && prDetails?.url && (
            <div className="pt-2 border-t border-border/50">
              <Button
                className="w-full h-8 gap-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
                onClick={() => openExternal(prDetails.url)}
              >
                <GitPullRequest className="h-3.5 w-3.5" />
                <span>Open GitHub to Merge</span>
                <ExternalLink className="h-3 w-3 opacity-75" />
              </Button>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
