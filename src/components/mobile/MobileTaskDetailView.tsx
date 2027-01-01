import { useState } from "react";
import {
  ArrowLeft,
  MoreHorizontal,
  Check,
  FileCode,
  Play,
  AlertTriangle,
  X,
} from "lucide-react";
import { MobileKeyboardAccessory } from "./MobileKeyboardAccessory";
import { MobileMessageInput } from "./MobileMessageInput";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import { formatModelDisplay } from "@/components/ChatComposer";

function getTaskRunnerIcon(task: { runner?: string; modelName?: string; title?: string; provider?: string }) {
  const runner = (task.runner || "").toLowerCase();
  const model = (task.modelName || "").toLowerCase();
  const title = (task.title || "").toLowerCase();
  const isNativeChat = runner === "native-chat" || runner === "openrouter";

  // 1. Check for CLI runners (when not in native chat mode)
  const cliPresets = ["antigravity", "claude", "codex", "droid", "cursor", "opencode", "grok", "warp"];
  if (!isNativeChat) {
    const matchedCli = cliPresets.find(
      (p) => runner === p || runner.includes(p) || (!task.provider && title.includes(p))
    );
    if (matchedCli) {
      return <PresetIcon preset={matchedCli} className="h-4 w-4 shrink-0" />;
    }
  }

  // 2. Check for chat providers
  if (task.provider && task.provider !== "cli") {
    return (
      <ProviderIcon
        provider={task.provider}
        model={task.modelName}
        preferProvider={true}
        className="h-4 w-4 shrink-0 opacity-90"
      />
    );
  }

  if (model.includes("gemini") || model.includes("google")) {
    return <ProviderIcon provider="google" model={task.modelName} preferProvider={true} className="h-4 w-4 shrink-0" />;
  }
  if (model.includes("claude") || model.includes("anthropic")) {
    return <ProviderIcon provider="anthropic" model={task.modelName} preferProvider={true} className="h-4 w-4 shrink-0" />;
  }
  if (model.includes("gpt") || model.includes("openai") || model.includes("o1") || model.includes("o3")) {
    return <ProviderIcon provider="openai" model={task.modelName} preferProvider={true} className="h-4 w-4 shrink-0" />;
  }
  if (model.includes("grok") || model.includes("xai") || model.includes("x-ai")) {
    return <ProviderIcon provider="x-ai" model={task.modelName} preferProvider={true} className="h-4 w-4 shrink-0" />;
  }

  return (
    <ProviderIcon
      provider={task.provider || "anthropic"}
      model={task.modelName}
      preferProvider={true}
      className="h-4 w-4 shrink-0 opacity-90"
    />
  );
}

function sanitizePatterns(raw: string): string {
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
}

function sanitizeSummaryText(text: string): string {
  if (!text) return "";
  const withJsonMasked = text.replace(/```json\n([\s\S]*?)\n```/g, (_match, jsonStr) => {
    try {
      const parsed = JSON.parse(jsonStr);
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
      return "```json\n" + JSON.stringify(redact(parsed), null, 2) + "\n```";
    } catch {
      return sanitizePatterns(_match);
    }
  });

  return sanitizePatterns(withJsonMasked);
}

export interface TaskStep {
  id: string;
  type: "read" | "write" | "command" | "think" | "status";
  title: string;
  detail?: string;
  isSuccess?: boolean;
  duration?: string;
}

export interface MobileTaskDetail {
  id: string;
  title: string;
  branchName: string;
  modelName: string;
  status: "approval" | "working" | "done" | "input";
  elapsedTime: string;
  steps: TaskStep[];
  changedFilesCount: number;
  additions: number;
  deletions: number;
  summaryText: string;
  runner?: string;
  provider?: string;
  approvalId?: string | null;
}

interface MobileTaskDetailViewProps {
  task: MobileTaskDetail;
  onBack: () => void;
  onOpenDiff: () => void;
  onRun?: () => void;
  onApproveAndMerge?: () => void;
  onDeny?: () => void;
  onSendMessage?: (msg: string) => void;
}

export function MobileTaskDetailView({
  task,
  onBack,
  onOpenDiff,
  onRun,
  onApproveAndMerge,
  onDeny,
  onSendMessage,
}: MobileTaskDetailViewProps) {
  const [messages, setMessages] = useState<string[]>([]);
  const [inputMessage, setInputMessage] = useState("");
  const [messageHistory, setMessageHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);

  const handleSend = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setMessageHistory((prev) => [trimmed, ...prev.filter((m) => m !== trimmed)]);
    setHistoryIndex(-1);
    setInputMessage("");
    setMessages((prev) => [...prev, trimmed]);
    onSendMessage?.(trimmed);
  };

  const handleKeyAccessory = (key: string) => {
    if (key === "ArrowUp") {
      if (messageHistory.length === 0) return;
      const nextIdx = Math.min(historyIndex + 1, messageHistory.length - 1);
      setHistoryIndex(nextIdx);
      setInputMessage(messageHistory[nextIdx]);
    } else if (key === "ArrowDown") {
      if (historyIndex > 0) {
        const nextIdx = historyIndex - 1;
        setHistoryIndex(nextIdx);
        setInputMessage(messageHistory[nextIdx]);
      } else if (historyIndex === 0) {
        setHistoryIndex(-1);
        setInputMessage("");
      }
    } else if (key === "Escape" || key === "\u0003") {
      setInputMessage("");
      setHistoryIndex(-1);
    } else if (key === "\n") {
      if (inputMessage.trim()) {
        handleSend(inputMessage);
      }
    } else if (key === "\t") {
      setInputMessage((prev) => prev + "  ");
    }
  };

  const cleanModelName = (task.modelName || "")
    .replace(/^(native\s*chat|claude\s*code|antigravity|codex|droid|cursor|opencode|openrouter)\s*·\s*/i, "")
    .replace(/^.*?·\s*/, "") || task.modelName;

  return (
    <div className="flex flex-col h-full bg-background text-foreground select-none">
      {/* Top Header (Superset style: < Back  Title  Play ... Options) */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-background shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="h-7 w-7 rounded-md border border-input bg-background flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer shadow-sm"
          title="Back"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>

        <div className="flex-1 px-3 min-w-0 text-left">
          <div className="flex items-center gap-2 min-w-0">
            <div className="shrink-0 flex items-center justify-center">
              {getTaskRunnerIcon(task)}
            </div>
            <h2 className="text-xs font-semibold text-foreground truncate">{task.title}</h2>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground mt-0.5 truncate">
            <ProviderIcon model={cleanModelName} className="h-3.5 w-3.5 shrink-0 opacity-80" />
            <span className="truncate">{formatModelDisplay(cleanModelName)}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onRun && (
            <button
              type="button"
              onClick={onRun}
              className="h-7 w-7 rounded-md border border-input bg-background flex items-center justify-center text-primary hover:bg-accent transition-colors cursor-pointer shadow-xs"
              title="Run Task"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenDiff}
            className="h-7 w-7 rounded-md border border-input bg-background flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer shadow-sm"
            title="Review Changes"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Conversation & Timeline (Superset screenshot layout) */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* User Prompt Box */}
        <div className="rounded-md bg-secondary/60 border border-border p-3 text-xs font-mono text-foreground leading-relaxed">
          <span className="text-muted-foreground mr-1.5">&gt;</span>
          {task.title}
        </div>

        {/* Steps stream with Superset orange bullets */}
        <div className="space-y-3 pl-1">
          {task.steps.map((step) => {
            return (
              <div key={step.id} className="flex items-start gap-2.5 text-xs font-mono">
                <span className="h-2 w-2 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                <div className="flex-1 space-y-1">
                  <div className="text-foreground leading-snug">{step.title}</div>
                  {step.detail && (
                    <div className="text-[11px] text-emerald-400 font-mono flex items-center gap-1.5">
                      <Check className="h-3 w-3" />
                      <span>{step.detail}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Status completion line */}
        <div className="text-[11px] font-mono text-muted-foreground flex items-center gap-2 pt-1 pl-1">
          <span>❄ Worked for {task.elapsedTime}</span>
          <span>•</span>
          <span className="capitalize">{task.status}</span>
        </div>

        {/* Changes summary pill (if changes exist) */}
        {task.changedFilesCount > 0 && (
          <div
            onClick={onOpenDiff}
            className="flex items-center justify-between p-3 rounded-md bg-secondary/40 border border-border hover:bg-secondary/60 transition-colors cursor-pointer mt-3"
          >
            <div className="flex items-center gap-2 text-xs font-mono text-foreground">
              <FileCode className="h-4 w-4 text-emerald-500" />
              <span>{task.changedFilesCount} files changed</span>
              <span className="text-emerald-500">+{task.additions}</span>
              <span className="text-rose-500">-{task.deletions}</span>
            </div>
            <span className="text-xs font-semibold text-emerald-500">Review &gt;</span>
          </div>
        )}

        {/* Summary or Output details if present */}
        {task.summaryText && task.summaryText !== task.title && (
          <div className="rounded-md bg-secondary/30 border border-border p-3 text-xs font-mono text-muted-foreground whitespace-pre-wrap leading-relaxed">
            {sanitizeSummaryText(task.summaryText)}
          </div>
        )}

        {/* Bot Action Approval / Merge Card */}
        {task.status === "approval" && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 space-y-3">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/20 text-amber-500">
                <AlertTriangle className="h-3 w-3" />
              </span>
              <span className="text-xs font-semibold text-amber-500">
                Action Requires Operator Approval
              </span>
            </div>
            <div className="flex items-center gap-2 pt-1">
              {onDeny && (
                <button
                  type="button"
                  onClick={onDeny}
                  className="flex-1 py-2.5 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 active:bg-red-500/30 text-red-400 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Deny</span>
                </button>
              )}
              {onApproveAndMerge && (
                <button
                  type="button"
                  onClick={onApproveAndMerge}
                  className="flex-1 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-medium text-xs flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Approve</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Follow-up user messages */}
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className="rounded-md bg-secondary/60 border border-border p-3 text-xs font-mono text-foreground leading-relaxed"
          >
            <span className="text-muted-foreground mr-1.5">&gt;</span>
            {msg}
          </div>
        ))}
      </div>

      {/* Bottom Area: Superset Keyboard Accessory + iMessage Input */}
      <div className="shrink-0 pb-3 bg-gradient-to-t from-background via-background to-transparent pt-2 px-4 space-y-2">
        <MobileKeyboardAccessory
          onInsertKey={handleKeyAccessory}
        />

        <MobileMessageInput
          value={inputMessage}
          onChange={setInputMessage}
          placeholder="Type a message..."
          onSend={handleSend}
          selectedRunner={task.runner}
          selectedModelName={task.modelName}
          selectedProvider={task.provider}
        />
      </div>
    </div>
  );
}
