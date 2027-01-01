/**
 * ApprovalCard — displays a pending bot approval gate inside BotChatView.
 *
 * When a bot calls `request_approval`, the backend inserts a bot_approvals row
 * and the frontend polls `api.listBotApprovals`. This card renders each pending
 * row and lets the user approve or deny it with an optional reason.
 */
import { useState } from "react";
import { AlertTriangle, Check, X, Loader2, ShieldCheck, Clock } from "lucide-react";
import { api, type BotApprovalRow } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ApprovalCardProps {
  approval: BotApprovalRow;
  onResolved: (id: string, approved: boolean) => void;
}

export function ApprovalCard({ approval, onResolved }: ApprovalCardProps) {
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [showReason, setShowReason] = useState(false);

  const handle = async (approved: boolean, always = false) => {
    setBusy(true);
    try {
      if (approved) {
        await api.approveBotAction(approval.id, reason || undefined, always);
      } else {
        await api.denyBotAction(approval.id, reason || undefined);
      }
      onResolved(approval.id, approved);
    } catch (e) {
      console.error("approval action failed", e);
    } finally {
      setBusy(false);
    }
  };

  const isPending = approval.status === "pending";
  const isApproved = approval.status === "approved";

  const resolvedLabel = () => {
    if (isApproved) {
      return approval.decidedVia ? `Approved from ${approval.decidedVia}` : "Approved";
    }
    return approval.decidedVia ? `Denied from ${approval.decidedVia}` : "Denied";
  };

  const fmtArgs = () => {
    const sanitizePatterns = (raw: string): string => {
      if (!raw) return "";
      let out = raw;
      // 1. Bearer <token>
      out = out.replace(/(Bearer\s+)[A-Za-z0-9_\-.~+/]+=*/gi, "$1••••••••");
      // 2. sk-... tokens (OpenAI, Anthropic)
      out = out.replace(/\bsk-[A-Za-z0-9_\-]{8,}\b/g, "sk-••••••••");
      // 3. gh... tokens (GitHub)
      out = out.replace(/\bgh[pousr]_[A-Za-z0-9_]{10,}\b/g, "gh••••••••");
      // 4. key=value or key: value parameters
      out = out.replace(
        /\b(api[_-]?key|token|secret|password|passwd|auth[_-]?token)\s*([:=])\s*([^\s"';&]+)/gi,
        "$1$2••••••••"
      );
      // 5. Basic auth in URLs: http://user:pass@host
      out = out.replace(/(https?:\/\/[^:\s"'/]+):([^@\s"']+)@/gi, "$1:••••••••@");
      return out;
    };

    try {
      const parsed = JSON.parse(approval.toolArgs);
      const redact = (obj: any): any => {
        if (!obj || typeof obj !== "object") {
          return typeof obj === "string" ? sanitizePatterns(obj) : obj;
        }
        if (Array.isArray(obj)) return obj.map(redact);
        const out: Record<string, any> = {};
        for (const [k, v] of Object.entries(obj)) {
          const lk = k.toLowerCase();
          if (
            lk.includes("token") ||
            lk.includes("secret") ||
            lk.includes("password") ||
            lk.includes("authorization") ||
            lk.includes("api_key") ||
            lk.includes("apikey") ||
            lk.includes("bearer") ||
            lk.includes("credentials") ||
            lk === "key"
          ) {
            out[k] = "••••••••";
          } else {
            out[k] = redact(v);
          }
        }
        return out;
      };
      return JSON.stringify(redact(parsed), null, 2);
    } catch {
      return sanitizePatterns(approval.toolArgs);
    }
  };

  return (
    <div
      className={cn(
        "rounded-xl border p-3.5 text-sm transition-colors",
        isPending
          ? "border-amber-500/30 bg-amber-500/5"
          : isApproved
          ? "border-emerald-500/30 bg-emerald-500/5"
          : "border-red-500/30 bg-red-500/5",
      )}
    >
      {/* Header */}
      <div className="flex items-start gap-2.5 mb-2.5">
        <div
          className={cn(
            "mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full",
            isPending
              ? "bg-amber-500/20 text-amber-500"
              : isApproved
              ? "bg-emerald-500/20 text-emerald-500"
              : "bg-red-500/20 text-red-500",
          )}
        >
          {isPending ? (
            <AlertTriangle className="h-3.5 w-3.5" />
          ) : isApproved ? (
            <ShieldCheck className="h-3.5 w-3.5" />
          ) : (
            <X className="h-3.5 w-3.5" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-medium text-foreground leading-snug">
            {isPending ? "Approval Required" : resolvedLabel()}
          </div>
          <p className="text-muted-foreground text-xs mt-0.5 leading-relaxed">
            {approval.summary}
          </p>
        </div>
        {isPending && (
          <div className="flex items-center gap-1 text-[10px] text-amber-500/80 flex-shrink-0">
            <Clock className="h-3 w-3" />
            <span>Waiting</span>
          </div>
        )}
      </div>

      {/* Tool info */}
      {approval.toolName && (
        <div className="mb-2.5 rounded-md bg-background/60 border border-border/40 px-2.5 py-2">
          <div className="text-[10px] text-muted-foreground mb-1 font-medium uppercase tracking-wide">
            Tool Call
          </div>
          <code className="text-xs text-foreground font-mono">{approval.toolName}</code>
          {approval.toolArgs && approval.toolArgs !== "{}" && (
            <pre className="mt-1 text-[10px] text-muted-foreground font-mono overflow-x-auto whitespace-pre-wrap">
              {fmtArgs()}
            </pre>
          )}
        </div>
      )}

      {/* Resolution note for resolved approvals */}
      {!isPending && approval.resolvedReason && (
        <p className="text-xs text-muted-foreground italic mb-2">
          "{approval.resolvedReason}"
        </p>
      )}

      {/* Action buttons — only for pending */}
      {isPending && (
        <div className="space-y-2">
          {showReason && (
            <input
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Optional note (e.g. 'send to test list only')"
              className="w-full rounded-md border border-border/60 bg-background/80 px-2.5 py-1.5 text-xs
                         text-foreground placeholder:text-muted-foreground/60 focus:outline-none
                         focus:ring-1 focus:ring-primary/40"
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.metaKey) handle(true);
                if (e.key === "Escape") setShowReason(false);
              }}
            />
          )}
          <div className="flex items-center gap-2">
            <Button
              id={`approve-${approval.id}`}
              size="sm"
              className="h-7 gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs"
              disabled={busy}
              onClick={() => handle(true)}
            >
              {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
              Approve
            </Button>
            {approval.toolName && (
              <Button
                id={`always-allow-${approval.id}`}
                size="sm"
                variant="outline"
                className="h-7 gap-1.5 border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 text-xs"
                disabled={busy}
                onClick={() => handle(true, true)}
                title={`Always allow ${approval.toolName} for this bot`}
              >
                Always allow
              </Button>
            )}
            <Button
              id={`deny-${approval.id}`}
              size="sm"
              variant="destructive"
              className="h-7 gap-1.5 text-xs"
              disabled={busy}
              onClick={() => handle(false)}
            >
              {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <X className="h-3 w-3" />}
              Deny
            </Button>
            <button
              className="ml-auto text-xs text-muted-foreground hover:text-foreground transition-colors"
              onClick={() => setShowReason((p) => !p)}
            >
              {showReason ? "Hide note" : "+ Add note"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
