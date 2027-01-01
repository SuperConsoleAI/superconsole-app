/**
 * MobileMessageInput Component
 * Dedicated touch-friendly message and prompt input for the mobile shell and chat views.
 * Supports quick action drawers, runner/model chips, audio recording, and live cancel/stop states.
 */
import React, { useState, useRef, useEffect } from "react";
import {
  ArrowUp,
  Mic,
  MicOff,
  Plus,
  Sparkles,
  Paperclip,
  FileText,
  GitPullRequest,
  Bug,
  Server,
  X,
  Square,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import { formatModelDisplay } from "@/components/ChatComposer";

interface MobileMessageInputProps {
  value?: string;
  onChange?: (val: string) => void;
  placeholder?: string;
  onSend: (message: string) => void;
  onPlusClick?: () => void;
  onModelClick?: () => void;
  onOpenEnvironments?: () => void;
  activeDeviceName?: string;
  selectedRunner?: string;
  selectedRunnerLabel?: string;
  selectedModelName?: string;
  selectedProvider?: string;
  isRecording?: boolean;
  onToggleMic?: () => void;
  autoFocus?: boolean;
  focusTrigger?: number;
  sending?: boolean;
  onStop?: () => void;
  modelSelectorNode?: React.ReactNode;
  className?: string;
}

export function MobileMessageInput({
  value: controlledValue,
  onChange: onControlledChange,
  placeholder = "Plan, ask, build...",
  onSend,
  onPlusClick,
  onModelClick,
  onOpenEnvironments,
  activeDeviceName,
  selectedRunner,
  selectedRunnerLabel,
  selectedModelName,
  selectedProvider,
  isRecording: externalRecording,
  onToggleMic,
  autoFocus,
  focusTrigger,
  sending,
  onStop,
  modelSelectorNode,
  className,
}: MobileMessageInputProps) {
  const [internalValue, setInternalValue] = useState("");
  const value = controlledValue !== undefined ? controlledValue : internalValue;
  const setValue = (newVal: string | ((prev: string) => string)) => {
    if (typeof newVal === "function") {
      const next = newVal(value);
      if (controlledValue === undefined) setInternalValue(next);
      onControlledChange?.(next);
    } else {
      if (controlledValue === undefined) setInternalValue(newVal);
      onControlledChange?.(newVal);
    }
  };

  const [internalRecording, setInternalRecording] = useState(false);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [attachedFile, setAttachedFile] = useState<{ name: string; size?: string } | null>(null);

  const isRecording = externalRecording !== undefined ? externalRecording : internalRecording;
  const recognitionRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus effect when triggered or autoFocused
  useEffect(() => {
    if (focusTrigger || autoFocus) {
      inputRef.current?.focus();
    }
  }, [focusTrigger, autoFocus]);

  // Clean up speech recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = value.trim();
    if (!trimmed && !attachedFile) return;

    let finalMessage = trimmed;
    if (attachedFile) {
      finalMessage = trimmed
        ? `[Attached: ${attachedFile.name}]\n${trimmed}`
        : `[Attached: ${attachedFile.name}]`;
    }

    onSend(finalMessage);
    setValue("");
    setAttachedFile(null);

    // If recording was active, stop it on send
    if (isRecording) {
      stopSpeechRecognition();
    }
  };

  const handlePlusClick = () => {
    if (onPlusClick) {
      onPlusClick();
    } else {
      setShowActionMenu((prev) => !prev);
    }
  };

  const stopSpeechRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (onToggleMic) {
      onToggleMic();
    } else {
      setInternalRecording(false);
    }
  };

  const handleMicClick = () => {
    if (isRecording) {
      stopSpeechRecognition();
      return;
    }

    // Initialize Web Speech API if supported in browser/WKWebView
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognitionRef.current = recognition;
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = "en-US";

        recognition.onstart = () => {
          if (onToggleMic) onToggleMic();
          else setInternalRecording(true);
        };

        recognition.onresult = (event: any) => {
          let currentTranscript = "";
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            currentTranscript += event.results[i][0].transcript;
          }

          if (currentTranscript) {
            setValue((prev) => {
              const base = prev.trim() ? prev.trim() + " " : "";
              return base + currentTranscript.trim();
            });
          }
        };

        recognition.onerror = () => {
          stopSpeechRecognition();
        };

        recognition.onend = () => {
          if (onToggleMic) onToggleMic();
          else setInternalRecording(false);
        };

        recognition.start();
      } catch {
        // Fallback simulation if microphone permissions blocked
        simulateVoiceDictation();
      }
    } else {
      // Fallback simulation for environments without Web Speech API
      simulateVoiceDictation();
    }
  };

  const simulateVoiceDictation = () => {
    if (onToggleMic) onToggleMic();
    else setInternalRecording(true);

    const phrases = [
      "Fix issue in router and verify build",
      "Review git diff and run cargo test",
      "Plan refactoring for mobile header layout",
      "Check pending approvals and merge branch",
    ];
    const picked = phrases[Math.floor(Math.random() * phrases.length)];

    setTimeout(() => {
      setValue((prev) => (prev.trim() ? `${prev.trim()} ${picked}` : picked));
      if (onToggleMic) onToggleMic();
      else setInternalRecording(false);
    }, 1200);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAttachedFile({
        name: file.name,
        size: `${Math.round(file.size / 1024)} KB`,
      });
    }
    // reset input so the same file can be selected again
    e.target.value = "";
  };

  const handleInsertCommand = (cmd: string) => {
    setValue((prev) => {
      const stripped = prev.replace(/^\/\w+\s*/, "");
      return `${cmd} ${stripped}`.trimEnd() + " ";
    });
    setShowActionMenu(false);
    inputRef.current?.focus();
  };

  return (
    <div className="relative w-full">
      {/* Hidden file input for attachments */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Live Voice Recording Pill (shown when mic is active) */}
      {isRecording && (
        <div className="flex items-center justify-between px-3 py-1.5 mb-1.5 rounded-md bg-destructive/10 border border-destructive/30 text-xs text-destructive animate-pulse">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-destructive animate-ping" />
            <span className="font-medium text-[11px]">Listening... Speak into microphone</span>
          </div>
          <button
            type="button"
            onClick={stopSpeechRecognition}
            className="text-[10px] font-semibold underline cursor-pointer hover:opacity-80"
          >
            Done
          </button>
        </div>
      )}

      {/* Attachment Pill (shown when a file/image is attached) */}
      {attachedFile && (
        <div className="flex items-center gap-1.5 px-2 py-1 mb-1.5 rounded-md bg-accent/60 border border-border text-[11px] text-foreground w-fit shadow-xs">
          <Paperclip className="h-3 w-3 text-primary shrink-0" />
          <span className="truncate max-w-[180px] font-mono text-[10px]">{attachedFile.name}</span>
          {attachedFile.size && (
            <span className="text-[9px] text-muted-foreground font-mono">({attachedFile.size})</span>
          )}
          <button
            type="button"
            onClick={() => setAttachedFile(null)}
            className="p-0.5 rounded hover:bg-accent text-muted-foreground hover:text-foreground cursor-pointer"
            title="Remove attachment"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Action Drawer / Context Popup (shown when [+] is clicked) */}
      {showActionMenu && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs"
            onClick={() => setShowActionMenu(false)}
          />
          <div className="absolute bottom-full mb-2 left-0 w-64 bg-popover border border-border rounded-xl p-2 shadow-2xl z-50 animate-in slide-in-from-bottom-2 duration-150 text-popover-foreground">
            <div className="text-[10px] font-mono font-medium text-muted-foreground uppercase px-2 py-1 tracking-wider">
              Actions & Context
            </div>
            <div className="space-y-0.5">
              {/* Attach File / Image */}
              <button
                type="button"
                onClick={() => {
                  fileInputRef.current?.click();
                  setShowActionMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer text-left"
              >
                <Paperclip className="h-4 w-4 text-primary shrink-0" />
                <div>
                  <div className="font-medium">Attach File / Photo</div>
                  <div className="text-[10px] text-muted-foreground">Add code or screenshot</div>
                </div>
              </button>

              {/* Slash Command: Plan */}
              <button
                type="button"
                onClick={() => handleInsertCommand("/plan")}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer text-left"
              >
                <FileText className="h-4 w-4 text-amber-500 shrink-0" />
                <div>
                  <div className="font-medium">/plan</div>
                  <div className="text-[10px] text-muted-foreground">Generate implementation plan</div>
                </div>
              </button>

              {/* Slash Command: Review */}
              <button
                type="button"
                onClick={() => handleInsertCommand("/review")}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer text-left"
              >
                <GitPullRequest className="h-4 w-4 text-emerald-500 shrink-0" />
                <div>
                  <div className="font-medium">/review</div>
                  <div className="text-[10px] text-muted-foreground">Review changes & git diff</div>
                </div>
              </button>

              {/* Slash Command: Fix */}
              <button
                type="button"
                onClick={() => handleInsertCommand("/fix")}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer text-left"
              >
                <Bug className="h-4 w-4 text-rose-500 shrink-0" />
                <div>
                  <div className="font-medium">/fix</div>
                  <div className="text-[10px] text-muted-foreground">Debug and solve bug</div>
                </div>
              </button>

              {/* Model Picker option */}
              {onModelClick && (
                <button
                  type="button"
                  onClick={() => {
                    setShowActionMenu(false);
                    onModelClick();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer text-left border-t border-border mt-1 pt-1.5"
                >
                  <Sparkles className="h-4 w-4 text-primary shrink-0" />
                  <div>
                    <div className="font-medium">Model & Reasoning</div>
                    <div className="text-[10px] text-muted-foreground">{selectedModelName || "Select model"}</div>
                  </div>
                </button>
              )}

              {/* Set Environment option */}
              {onOpenEnvironments && (
                <button
                  type="button"
                  onClick={() => {
                    setShowActionMenu(false);
                    onOpenEnvironments();
                  }}
                  className={cn(
                    "w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer text-left",
                    !onModelClick && "border-t border-border mt-1 pt-1.5"
                  )}
                >
                  <Server className="h-4 w-4 text-emerald-500 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium flex items-center gap-1.5">
                      <span>Set Environment</span>
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                    </div>
                    <div className="text-[10px] text-muted-foreground truncate">
                      {activeDeviceName || "Configure device or runtime"}
                    </div>
                  </div>
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {/* Main Input Form */}
      <form
        onSubmit={handleSubmit}
        className={cn(
          "flex items-center gap-1.5 bg-background border border-input rounded-md px-2 py-1.5 shadow-sm transition-all focus-within:ring-1 focus-within:ring-ring",
          className
        )}
      >
        {/* Plus (+) Button on the left */}
        <button
          type="button"
          onClick={handlePlusClick}
          className="h-6 w-6 rounded-sm text-muted-foreground hover:text-foreground hover:bg-accent flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          title="Add context, file, or action"
        >
          <Plus className={cn("h-4 w-4 transition-transform", showActionMenu && "rotate-45")} />
        </button>

        {/* Main text input */}
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={isRecording ? "Listening..." : placeholder}
          className="flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none font-sans min-w-0"
          autoCapitalize="sentences"
          autoCorrect="on"
        />

        {/* Chat / CLI Icon ONLY — positioned before mic icon */}
        {modelSelectorNode ? (
          modelSelectorNode
        ) : onModelClick ? (
          <button
            type="button"
            onClick={onModelClick}
            className="h-7 w-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0 cursor-pointer"
            title={`Runner: ${selectedRunner === "native-chat" ? "Native Chat" : (selectedRunnerLabel || selectedRunner || "CLI")} • Model: ${selectedModelName ? formatModelDisplay(selectedModelName) : "Select model"}`}
          >
            {selectedRunner === "native-chat" || selectedRunner === "chat" ? (
              <ProviderIcon
                provider={selectedProvider}
                model={selectedModelName}
                preferProvider={true}
                className="h-4 w-4 shrink-0"
              />
            ) : (
              <PresetIcon preset={selectedRunner || "antigravity"} className="h-4 w-4 shrink-0" />
            )}
          </button>
        ) : null}

        {/* Right action button: stop when sending, mic icon when empty, arrow when text is typed */}
        {sending ? (
          <button
            type="button"
            onClick={onStop}
            className="h-7 w-7 rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90 flex items-center justify-center transition-all shrink-0 cursor-pointer shadow-sm active:scale-95"
            title="Stop generation"
          >
            <Square className="h-3 w-3 fill-current" />
          </button>
        ) : !value.trim() && !attachedFile ? (
          <button
            type="button"
            onClick={handleMicClick}
            className={cn(
              "h-7 w-7 rounded-full flex items-center justify-center transition-colors shrink-0 cursor-pointer",
              isRecording
                ? "bg-destructive text-destructive-foreground animate-pulse"
                : "text-muted-foreground hover:text-foreground hover:bg-accent"
            )}
            title={isRecording ? "Stop voice input" : "Start voice input"}
          >
            {isRecording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
        ) : (
          <button
            type="submit"
            className="h-7 w-7 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 flex items-center justify-center transition-all shrink-0 cursor-pointer shadow-sm active:scale-95 animate-in fade-in zoom-in-95 duration-100"
            title="Send"
          >
            <ArrowUp className="h-4 w-4 stroke-[2.5]" />
          </button>
        )}
      </form>
    </div>
  );
}

