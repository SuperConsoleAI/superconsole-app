import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  RefreshCw,
  Pause,
  Play,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  HardDrive,
  FileText,
  RotateCcw,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  api,
  type DeviceSyncStatus,
  type SyncConflict,
} from "@/lib/api";
import { cn } from "@/lib/utils";

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function formatTimestamp(ts: number | null | undefined): string {
  if (!ts || ts === 0) return "Never";
  const date = new Date(ts);
  const now = new Date();
  const diffSecs = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffSecs < 10) return "Just now";
  if (diffSecs < 60) return `${diffSecs}s ago`;
  if (diffSecs < 3600) return `${Math.floor(diffSecs / 60)}m ago`;
  if (diffSecs < 86400) return `${Math.floor(diffSecs / 3600)}h ago`;
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface DeviceSyncStatusCardProps {
  className?: string;
  onRefresh?: () => void;
}

export function DeviceSyncStatusCard({ className, onRefresh }: DeviceSyncStatusCardProps) {
  const [status, setStatus] = useState<DeviceSyncStatus | null>(null);
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [showConflicts, setShowConflicts] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset database confirmation modal state
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  // Pull-from-cloud (CentralDB) diagnostic sync
  const [cloudPulling, setCloudPulling] = useState(false);
  const [cloudPullResult, setCloudPullResult] = useState<string | null>(null);

  const fetchStatusAndConflicts = useCallback(async () => {
    try {
      const [st, confs] = await Promise.all([
        api.getDeviceSyncStatus(),
        api.listSyncConflicts(),
      ]);
      setStatus(st);
      setConflicts(confs);
      setError(null);
    } catch (err: unknown) {
      console.error("Failed to load device sync status:", err);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Defer initial fetch slightly so the page renders immediately,
    // then poll every 30 s (matching the scheduler tick cadence).
    const init = setTimeout(() => fetchStatusAndConflicts(), 150);
    const interval = setInterval(fetchStatusAndConflicts, 30000);
    return () => {
      clearTimeout(init);
      clearInterval(interval);
    };
  }, [fetchStatusAndConflicts]);

  // Refresh immediately when backend CentralDB sync completes
  useEffect(() => {
    const unlistenPromise = listen("cloud-sync-complete", () => {
      fetchStatusAndConflicts();
    });
    return () => { unlistenPromise.then((u) => u()); };
  }, [fetchStatusAndConflicts]);

  const handleTriggerSync = async () => {
    setSyncing(true);
    setError(null);
    try {
      const updated = await api.triggerDeviceSync();
      setStatus(updated);
      const confs = await api.listSyncConflicts();
      setConflicts(confs);
      if (onRefresh) onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  };

  const handleTogglePause = async () => {
    if (!status) return;
    setPausing(true);
    try {
      const nextPaused = !status.is_paused;
      await api.toggleSyncPause(nextPaused, status.target_id);
      await fetchStatusAndConflicts();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPausing(false);
    }
  };

  const handleRestoreConflict = async (conflictId: string) => {
    setRestoringId(conflictId);
    try {
      await api.restoreSyncConflict(conflictId);
      await fetchStatusAndConflicts();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRestoringId(null);
    }
  };

  const handleResetDatabase = async () => {
    if (resetConfirmText.trim() !== "RESET") return;
    setResetting(true);
    setResetError(null);
    try {
      await api.resetSyncDatabase(status?.target_id || "personal");
      setResetSuccess("Sync replica database successfully reset and re-provisioned.");
      setShowResetModal(false);
      setResetConfirmText("");
      await fetchStatusAndConflicts();
      if (onRefresh) onRefresh();
    } catch (err: unknown) {
      setResetError(err instanceof Error ? err.message : String(err));
    } finally {
      setResetting(false);
    }
  };

  const handleCloudPull = async () => {
    setCloudPulling(true);
    setCloudPullResult(null);
    try {
      const result = await invoke<string>("debug_force_sync");
      setCloudPullResult(result);
      await fetchStatusAndConflicts();
      if (onRefresh) onRefresh();
    } catch (err: unknown) {
      setCloudPullResult(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setCloudPulling(false);
    }
  };

  if (loading) {
    return (
      <div className={cn("rounded-xl border border-border/70 bg-card p-6 shadow-sm", className)}>
        <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <RefreshCw className="h-4 w-4 animate-spin text-primary" />
          <span>Loading sync engine metrics…</span>
        </div>
      </div>
    );
  }

  const isPaused = status?.is_paused ?? false;
  const isEnabled = status?.is_enabled ?? false;
  const isConfigured = status?.is_configured ?? false;

  const budgetUsed = status?.daily_write_count ?? 0;
  const budgetTotal = status?.daily_write_budget ?? 200000;
  const budgetPct = Math.min(100, (budgetUsed / Math.max(1, budgetTotal)) * 100);

  const writeMultiplier = status?.write_multiplier ?? 4;
  const estimatedWrites = status?.estimated_daily_writes ?? (budgetUsed * writeMultiplier);

  const mirrorUsed = status?.mirror_size_bytes ?? 0;
  const mirrorLimit = status?.mirror_size_limit_bytes ?? 5368709120;
  const mirrorPct = Math.min(100, (mirrorUsed / Math.max(1, mirrorLimit)) * 100);

  const mirrorStatus = status?.mirror_status ?? "Normal";
  const isMirrorWarn = mirrorStatus === "Warning" || mirrorPct >= 70;
  const isMirrorCrit = mirrorStatus === "Critical" || mirrorPct >= 90;

  return (
    <div
      className={cn(
        "rounded-xl border border-border/80 bg-gradient-to-br from-card via-card/70 to-muted/20 p-5 shadow-sm transition-all space-y-5",
        className
      )}
    >
      {status?.sync_phase_message && (
        <div className="rounded-lg bg-blue-500/10 border border-blue-500/20 px-3.5 py-2 flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400 font-medium">
          <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
          <span>{status.sync_phase_message}</span>
        </div>
      )}
      {/* ── Top Header & Global Engine Controls ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
            <RefreshCw className={cn("h-5 w-5", syncing && "animate-spin text-primary")} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-semibold text-base tracking-tight text-foreground">
                Multi-Device Sync Engine
              </h3>
              <Badge variant="outline" className="text-[11px] font-mono capitalize">
                Target: {status?.target_id || "personal"}
              </Badge>
              {isPaused ? (
                <Badge variant="outline" className="text-[11px] border-amber-500/30 text-amber-500 bg-amber-500/10 gap-1 font-medium">
                  <Pause className="h-3 w-3" />
                  Paused
                </Badge>
              ) : !isConfigured ? (
                <Badge variant="outline" className="text-[11px] border-border text-muted-foreground gap-1">
                  Local Mode
                </Badge>
              ) : isEnabled ? (
                <Badge variant="outline" className="text-[11px] border-emerald-500/30 text-emerald-500 bg-emerald-500/10 gap-1 font-medium">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Active
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[11px] border-border text-muted-foreground gap-1">
                  Standby
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Peer-to-peer cloud replica synchronization with write-budget protection and conflict logging.
            </p>
          </div>
        </div>

        {/* Action Buttons: Reset, Pause, Sync now */}
        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs font-medium cursor-pointer text-muted-foreground hover:text-destructive hover:border-destructive/40"
            onClick={() => {
              setResetConfirmText("");
              setResetError(null);
              setShowResetModal(true);
            }}
            title="Reset sync engine replica tables in Turso"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset Sync DB</span>
          </Button>

          <Button
            size="sm"
            variant={isPaused ? "default" : "outline"}
            className="h-8 gap-1.5 text-xs font-medium cursor-pointer"
            onClick={handleTogglePause}
            disabled={pausing}
          >
            {isPaused ? (
              <>
                <Play className="h-3.5 w-3.5 text-emerald-500" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 text-amber-500" />
                <span>Pause</span>
              </>
            )}
          </Button>

          <Button
            size="sm"
            variant="default"
            className="h-8 gap-1.5 text-xs font-medium cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={handleTriggerSync}
            disabled={syncing}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", syncing && "animate-spin")} />
            <span>{syncing ? "Syncing…" : "Sync Now"}</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs font-medium cursor-pointer text-sky-600 border-sky-500/40 hover:bg-sky-500/10"
            onClick={handleCloudPull}
            disabled={cloudPulling}
            title="Pull workspaces, orgs, and keys from CentralDB"
          >
            <Database className={cn("h-3.5 w-3.5", cloudPulling && "animate-pulse")} />
            <span>{cloudPulling ? "Pulling…" : "Pull from Cloud"}</span>
          </Button>
        </div>
      </div>

      {cloudPullResult && (
        <div className={cn(
          "rounded-lg border px-3.5 py-2 text-xs font-mono break-all",
          cloudPullResult.startsWith("FAIL") || cloudPullResult.startsWith("Error")
            ? "bg-destructive/10 border-destructive/20 text-destructive"
            : "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400"
        )}>
          <span className="font-semibold">Cloud Pull: </span>{cloudPullResult}
        </div>
      )}

      {(error || status?.error_message) && (
        <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-destructive">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                {(error || status?.error_message)?.includes("mismatch")
                  ? "Schema Mismatch Detected"
                  : "Sync Replication Error"}
              </div>
              <div className="text-destructive/90 mt-0.5">
                {error || status?.error_message}
              </div>
            </div>
          </div>
          <Button
            size="sm"
            variant="destructive"
            className="h-7 text-xs px-3 shrink-0 cursor-pointer self-end sm:self-center font-medium shadow-xs"
            onClick={() => {
              setResetConfirmText("");
              setResetError(null);
              setShowResetModal(true);
            }}
          >
            <RotateCcw className="h-3 w-3 mr-1.5" />
            Reset Sync Database
          </Button>
        </div>
      )}

      {resetSuccess && (
        <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-3.5 py-2 flex items-center justify-between gap-2.5 text-xs text-emerald-600 dark:text-emerald-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{resetSuccess}</span>
          </div>
          <button
            onClick={() => setResetSuccess(null)}
            className="text-[11px] underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ── Key Metrics Grid ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Metric 1: Last Sync */}
        <div className="rounded-lg border border-border/60 bg-muted/20 p-3.5 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium">
              <Clock className="h-3.5 w-3.5 text-primary" />
              Last Sync
            </span>
            <span className="font-mono text-[10px] text-muted-foreground/80">seq #{status?.last_pulled_seq ?? 0}</span>
          </div>
          <div className="text-sm font-semibold text-foreground">
            {formatTimestamp(status?.last_sync_at)}
          </div>
          <div className="text-[11px] text-muted-foreground/75 truncate">
            Last push: {formatTimestamp(status?.last_push_at)}
          </div>
        </div>

        {/* Metric 2: Pending Outbox */}
        <div className="rounded-lg border border-border/60 bg-muted/20 p-3.5 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium">
              <Layers className="h-3.5 w-3.5 text-primary" />
              Pending Changes
            </span>
            <span className="font-mono text-[10px] text-muted-foreground/80">
              {status?.total_outbox_count ?? 0} total
            </span>
          </div>
          <div className="text-sm font-semibold text-foreground flex items-center gap-2">
            <span>{status?.pending_outbox_count ?? 0}</span>
            {(status?.pending_outbox_count ?? 0) === 0 ? (
              <Badge variant="outline" className="text-[10px] border-emerald-500/30 text-emerald-500 bg-emerald-500/10 h-4 px-1.5">
                Up to date
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[10px] border-blue-500/30 text-blue-500 bg-blue-500/10 h-4 px-1.5">
                In Outbox
              </Badge>
            )}
          </div>
          <div className="text-[11px] text-muted-foreground/75 truncate">
            Coalesced edits awaiting next push
          </div>
        </div>

        {/* Metric 3: Write Budget Meter */}
        <div className="rounded-lg border border-border/60 bg-muted/20 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium">
              <Database className="h-3.5 w-3.5 text-primary" />
              Daily Write Budget
            </span>
            <span className="font-mono text-[10px] font-semibold text-foreground">
              {budgetPct.toFixed(1)}%
            </span>
          </div>
          <div className="text-xs font-medium text-foreground flex items-baseline justify-between">
            <span>{budgetUsed.toLocaleString()}</span>
            <span className="text-[11px] text-muted-foreground font-normal">/ {budgetTotal.toLocaleString()} rows</span>
          </div>
          {/* Progress bar */}
          <div className="h-1.5 w-full bg-border/60 rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-300",
                budgetPct >= 90 ? "bg-destructive" : budgetPct >= 70 ? "bg-amber-500" : "bg-primary"
              )}
              style={{ width: `${budgetPct}%` }}
            />
          </div>
          <div className="text-[11px] text-muted-foreground/85 truncate pt-0.5">
            {estimatedWrites.toLocaleString()} rows written today (estimated)
          </div>
        </div>

        {/* Metric 4: Mirror Size Meter */}
        <div className="rounded-lg border border-border/60 bg-muted/20 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium">
              <HardDrive className="h-3.5 w-3.5 text-primary" />
              Mirror Size
            </span>
            <span className="font-mono text-[10px] font-semibold text-foreground">
              {mirrorPct.toFixed(1)}%
            </span>
          </div>
          <div className="text-xs font-medium text-foreground flex items-baseline justify-between">
            <span>{formatBytes(mirrorUsed)}</span>
            <span className="text-[11px] text-muted-foreground font-normal">/ {formatBytes(mirrorLimit)}</span>
          </div>
          {/* Progress bar */}
          <div className="h-1.5 w-full bg-border/60 rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-300",
                isMirrorCrit ? "bg-destructive" : isMirrorWarn ? "bg-amber-500" : "bg-emerald-500"
              )}
              style={{ width: `${mirrorPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* ── Mirror Size Warnings (70% warn, 90% critical stop) ── */}
      {isMirrorCrit ? (
        <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-3 flex items-start gap-2.5 text-xs text-destructive">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <strong className="font-semibold">Mirror Capacity Exceeded 90% (Critical Protection Active):</strong>
            <p className="mt-0.5 text-destructive/90">
              Replication has paused automatic sync of large files (&gt;1 MB) and `usage_events` to safeguard your database from overflow.
            </p>
          </div>
        </div>
      ) : isMirrorWarn ? (
        <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 p-3 flex items-start gap-2.5 text-xs text-amber-500">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <strong className="font-semibold">Mirror Capacity Notice (&gt;70% Used):</strong>
            <p className="mt-0.5 text-amber-500/90">
              Your Turso mirror is approaching limit capacity. Consider pruning old artifacts or increasing your mirror size limit.
            </p>
          </div>
        </div>
      ) : null}

      {/* ── Conflicts Section & Resolver ── */}
      <div className="rounded-lg border border-border/60 bg-card/60 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowConflicts(!showConflicts)}
          className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-muted/10 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <span className="text-xs font-semibold text-foreground">Sync Conflicts Log</span>
            {conflicts.length === 0 ? (
              <Badge variant="outline" className="text-[10px] border-emerald-500/30 text-emerald-500 bg-emerald-500/10">
                0 Unresolved
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[10px] border-amber-500/30 text-amber-500 bg-amber-500/10">
                {conflicts.length} Unresolved
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{showConflicts ? "Hide details" : "View conflicts"}</span>
            {showConflicts ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </div>
        </button>

        {showConflicts && (
          <div className="p-4 border-t border-border/60 space-y-3">
            {conflicts.length === 0 ? (
              <div className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 mx-auto mb-1" />
                No conflicts detected. All local and remote edits have converged cleanly!
              </div>
            ) : (
              <div className="space-y-2.5">
                {conflicts.map((conflict) => (
                  <div
                    key={conflict.id}
                    className="rounded-lg border border-border/70 bg-muted/20 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 overflow-hidden">
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary" className="text-[10px] font-mono">
                          {conflict.table_name}
                        </Badge>
                        <span className="font-mono font-medium text-foreground truncate">
                          {conflict.row_key}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-muted-foreground font-mono">
                        <span>Win: {conflict.winning_hlc}</span>
                        <span>•</span>
                        <span>Loss: {conflict.losing_hlc}</span>
                        <span>•</span>
                        <span>{formatTimestamp(conflict.created_at)}</span>
                      </div>
                    </div>

                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1.5 shrink-0 self-end sm:self-center cursor-pointer border-primary/30 hover:bg-primary/10"
                      onClick={() => handleRestoreConflict(conflict.id)}
                      disabled={restoringId === conflict.id}
                    >
                      <RotateCcw className={cn("h-3 w-3", restoringId === conflict.id && "animate-spin")} />
                      <span>{restoringId === conflict.id ? "Restoring…" : "Restore Version"}</span>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Typed Confirmation Dialog for Reset Sync Database ── */}
      <Dialog
        open={showResetModal}
        onOpenChange={(open) => {
          if (!resetting) {
            setShowResetModal(open);
            if (!open) {
              setResetConfirmText("");
              setResetError(null);
            }
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-5 w-5" />
              Reset Sync Database
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground leading-relaxed pt-1">
              This action will drop <strong>only</strong> the sync engine&apos;s replicated tables and metadata (
              <code className="text-[11px] font-mono bg-muted px-1 py-0.5 rounded">sync_changes</code>,{" "}
              <code className="text-[11px] font-mono bg-muted px-1 py-0.5 rounded">sync_devices</code>,{" "}
              <code className="text-[11px] font-mono bg-muted px-1 py-0.5 rounded">sync_meta</code>) in your Turso cloud database, then re-provision them cleanly matching your current local schema.
              <br /><br />
              <strong>Your local data and any unrelated custom tables in Turso are safe and will not be touched.</strong> Local records will then push up to the new replica.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="text-xs font-medium text-foreground">
              Type <strong className="font-mono text-destructive tracking-wider">RESET</strong> to confirm:
            </div>
            <Input
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="Type RESET"
              className="font-mono text-sm"
              autoFocus
              disabled={resetting}
            />

            {resetError && (
              <div className="rounded bg-destructive/10 border border-destructive/20 p-2.5 text-xs text-destructive flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{resetError}</span>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowResetModal(false)}
              disabled={resetting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleResetDatabase}
              disabled={resetConfirmText.trim() !== "RESET" || resetting}
              className="gap-1.5"
            >
              {resetting ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  <span>Resetting Replica…</span>
                </>
              ) : (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Sync Database</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
