/**
 * HandoffCard — shows a bot-to-bot delegation event inline in BotChatView.
 *
 * Rendered when the active session contains a `delegate_to_bot` result.
 * Parsed from chat message content by BotChatView (or injected directly
 * via the bot-handoff Tauri event in Phase 3 completion).
 */
import { ArrowRight, Bot, Clock, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface HandoffData {
  handoffId: string;
  targetBot: string;
  targetDisplayName?: string;
  task: string;
  priority?: "low" | "normal" | "high";
  status: "delegated" | "in_progress" | "done" | "failed";
  inboxId?: number;
  delegatedAt?: string;
}

interface HandoffCardProps {
  handoff: HandoffData;
  className?: string;
}

const PRIORITY_COLOR = {
  low: "text-muted-foreground",
  normal: "text-blue-400",
  high: "text-amber-400",
} as const;

const STATUS_ICON = {
  delegated: <Clock className="h-3.5 w-3.5 text-amber-400" />,
  in_progress: <Bot className="h-3.5 w-3.5 text-blue-400 animate-pulse" />,
  done: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />,
  failed: <Clock className="h-3.5 w-3.5 text-red-400" />,
} as const;

const STATUS_LABEL = {
  delegated: "Delegated",
  in_progress: "In Progress",
  done: "Done",
  failed: "Failed",
} as const;

export function HandoffCard({ handoff, className }: HandoffCardProps) {
  const priority = handoff.priority ?? "normal";

  return (
    <div
      className={cn(
        "rounded-xl border border-border/50 bg-muted/30 p-3 text-sm",
        className,
      )}
    >
      {/* Header row */}
      <div className="flex items-center gap-2 mb-2">
        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10">
          <Bot className="h-3 w-3 text-primary" />
        </div>
        <span className="text-xs font-medium text-muted-foreground">Handoff</span>
        <ArrowRight className="h-3 w-3 text-muted-foreground" />
        <span className="text-xs font-semibold text-foreground">
          {handoff.targetDisplayName || handoff.targetBot}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          {STATUS_ICON[handoff.status]}
          <span className="text-[10px] text-muted-foreground">{STATUS_LABEL[handoff.status]}</span>
        </div>
      </div>

      {/* Task preview */}
      <p className="text-xs text-foreground/80 line-clamp-2 leading-relaxed mb-1.5">
        {handoff.task}
      </p>

      {/* Footer */}
      <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
        <span>
          Priority:{" "}
          <span className={PRIORITY_COLOR[priority]}>
            {priority.charAt(0).toUpperCase() + priority.slice(1)}
          </span>
        </span>
        <span className="font-mono opacity-60">{handoff.handoffId.slice(-8)}</span>
        {handoff.delegatedAt && (
          <span className="ml-auto">
            {new Date(handoff.delegatedAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        )}
      </div>
    </div>
  );
}
