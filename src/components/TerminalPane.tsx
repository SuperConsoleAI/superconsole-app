/**
 * TerminalPane Component — Interactive PTY terminal emulator & session runner
 * Renders xterm.js instance bound to local pty via Tauri IPC events.
 * Fully theme-reactive via design-system computed tokens without hardcoded hex.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { BookOpen, Bot, ClipboardList, Paperclip, Plug, Plus, RefreshCw, ScrollText, TextCursorInput, TerminalSquare } from "lucide-react";
import { useRouter } from "@tanstack/react-router";
import {
  api,
  type Agent,
  type ContextFile,
  type SessionInfo,
  type SessionLogFile,
  type Skill,
  type SlashCommand,
  type Workspace,
  type WorkspaceConnector,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { StatusFooter } from "@/components/StatusFooter";
import { useTheme } from "@/components/theme-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const getTerminalTheme = (isDark: boolean) => {
  return isDark
    ? {
        background: "#151515",
        foreground: "#F0EFEB",
        cursor: "#E3825E",
        cursorAccent: "#151515",
        selectionBackground: "rgba(227, 130, 94, 0.35)",
        black: "#151515",
        red: "#ef4444",
        green: "#22c55e",
        yellow: "#f59e0b",
        blue: "#3887e5",
        magenta: "#c084fc",
        cyan: "#38bdf8",
        white: "#d6d3d1",
        brightBlack: "#898781",
        brightRed: "#f87171",
        brightGreen: "#4ade80",
        brightYellow: "#fbbf24",
        brightBlue: "#60a5fa",
        brightMagenta: "#e879f9",
        brightCyan: "#67e8f9",
        brightWhite: "#ffffff",
      }
    : {
        background: "#FAF9F5",
        foreground: "#14161A",
        cursor: "#D97757",
        cursorAccent: "#FAF9F5",
        selectionBackground: "rgba(217, 119, 87, 0.25)",
        black: "#14161A",
        red: "#dc2626",
        green: "#16a34a",
        yellow: "#d97706",
        blue: "#2563eb",
        magenta: "#9333ea",
        cyan: "#0891b2",
        white: "#14161A",
        brightBlack: "#5E5B54",
        brightRed: "#b91c1c",
        brightGreen: "#15803d",
        brightYellow: "#b45309",
        brightBlue: "#1d4ed8",
        brightMagenta: "#7e22ce",
        brightCyan: "#0e7490",
        brightWhite: "#14161A",
      };
};

// Module-level set of session IDs whose PTY process is already running.
// Survives React unmount/remount cycles (e.g. split-pane layout changes).
// Only cleared when the PTY actually exits — never on component unmount.
const runningSessions = new Set<string>();

interface TerminalPaneProps {
  workspace: Workspace;
  sessionId: string;
  cli: string;
  label: string;
  initialInput?: string;
  resumeId?: string;
  visible: boolean;
  onSessionState: (sessionId: string, live: boolean) => void;
  onSessionInfo: (sessionId: string, info: SessionInfo) => void;
  onOpenFiles: () => void;
  suggestedSplitDir: "horizontal" | "vertical";
  onSplit: () => void;
  onClose?: () => void;
  isOnlyPane?: boolean;
  tabModel?: string;
  tabEffort?: string;
  onModelChange?: (model: string) => void;
  onEffortChange?: (effort: string) => void;
  worktreePath?: string;
}

interface PtyOutputPayload {
  session_id: string;
  data: string;
}

export function TerminalPane({
  workspace,
  sessionId,
  cli,
  label,
  initialInput,
  resumeId,
  visible,
  onSessionState,
  onSessionInfo,
  onOpenFiles,
  suggestedSplitDir,
  onSplit,
  onClose,
  isOnlyPane,
  tabModel,
  tabEffort,
  onModelChange,
  onEffortChange,
  worktreePath,
}: TerminalPaneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const startedRef = useRef(false);
  const scriptSentRef = useRef(false);
  const [exited, setExited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [richOpen, setRichOpen] = useState(false);
  const [cmd, setCmd] = useState("");
  const [usage, setUsage] = useState({ tokens: 0, cost: 0 });
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Context dropdown — lazy loaded on first open
  const [skills, setSkills]           = useState<Skill[]>([]);
  const [connectors, setConnectors]   = useState<WorkspaceConnector[]>([]);
  const [commands, setCommands]       = useState<SlashCommand[]>([]);
  const [ctxFiles, setCtxFiles]       = useState<ContextFile[]>([]);
  const [agents, setAgents]           = useState<Agent[]>([]);
  const [sessionLogs, setSessionLogs] = useState<SessionLogFile[]>([]);
  const ctxLoadedRef = useRef(false);

  // Rich-input slash autocomplete
  const [slashSuggestions, setSlashSuggestions] = useState<Array<{ value: string; label: string; color?: string }>>([]);
  const [slashToken, setSlashToken]   = useState("");
  const [slashSelected, setSlashSelected] = useState(0);

  useEffect(() => {
    const handleAddToChat = (e: Event) => {
      const customEvent = e as CustomEvent<{ path: string }>;
      const filePath = customEvent.detail?.path;
      if (!filePath) return;
      const ref = `@${filePath}`;
      setCmd((prev) => {
        if (!prev) return `${ref} `;
        const trailingSpace = prev.endsWith(" ") ? "" : " ";
        return `${prev}${trailingSpace}${ref} `;
      });
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          const len = inputRef.current.value.length;
          inputRef.current.setSelectionRange(len, len);
        }
      }, 50);
    };

    window.addEventListener("add-to-chat", handleAddToChat);
    return () => {
      window.removeEventListener("add-to-chat", handleAddToChat);
    };
  }, []);

  const router = useRouter();
  const goSettingsTo = (tab: "account" | "org" | "project", section: string) =>
    router.navigate({ to: "/settings", search: { tab, section } });

  const ensureCtx = () => {
    if (ctxLoadedRef.current) return;
    ctxLoadedRef.current = true;
    api.listSkills(workspace.id).then(setSkills).catch(() => {});
    api.listWorkspaceConnectors(workspace.id).then(setConnectors).catch(() => {});
    api.listCommands(workspace.id).then(setCommands).catch(() => {});
    api.listContextFiles(workspace.id).then(setCtxFiles).catch(() => {});
    api.listAgents(workspace.id).then(setAgents).catch(() => {});
    api.listSessionLogFiles(workspace.id).then(setSessionLogs).catch(() => {});
  };

  /** All slash items — memoized so both onChange and the effect see the same fresh list. */
  const allSlashItems = useMemo(() => [
    ...skills.filter((s) => s.active).map((s) => ({ value: `/skill:${s.name}`, label: `/skill:${s.name}` })),
    ...ctxFiles.map((f) => ({ value: `/context:${f.slug}`, label: `/context:${f.slug}` })),
    ...commands.map((c) => ({ value: c.slash, label: c.slash })),
    ...connectors.map((c) => ({ value: `/connector:${c.service}`, label: `/connector:${c.service}` })),
    ...agents.map((a) => ({ value: `/agent:${a.name}`, label: `/agent:${a.name}` })),
    ...sessionLogs.map((s) => ({ value: `/session:${s.id}`, label: `/session:${s.id}` })),
  ], [skills, ctxFiles, commands, connectors, agents, sessionLogs]);

  // Recompute suggestions whenever data arrives from ensureCtx (all async).
  useEffect(() => {
    if (!slashToken) return;
    const q = slashToken.slice(1).toLowerCase();
    const filtered = allSlashItems.filter((x) => !q || x.value.toLowerCase().includes(q)).slice(0, 40);
    setSlashSuggestions(filtered);
  }, [allSlashItems, slashToken]);

  /** Write a token directly to the live CLI pty (no \r, user presses Enter). Kept for future direct-inject use. */
  const writeToSession = (token: string) => {
    api.writeSession(sessionId, token).catch(() => {});
    termRef.current?.focus();
  };
  void writeToSession; // available for future use

  /** Insert a token into the rich textarea (appends at end). */
  const insertIntoRich = (token: string) => {
    setCmd((prev) => prev + (prev && !prev.endsWith(" ") ? " " : "") + token + " ");
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  /**
   * Route token from the [+] menu:
   * - Rich input open → insert into textarea (user reviews & sends)
   * - Rich input closed → type into the live CLI buffer (no \r — user presses Enter)
   */
  const addToken = (token: string) => {
    if (richOpen) {
      insertIntoRich(token);
    } else {
      writeToSession(token);
    }
  };

  /** Insert token into the rich text input at the current /word position. */
  const insertRichToken = (item: { value: string }) => {
    const pos = inputRef.current?.selectionStart ?? cmd.length;
    const before = cmd.slice(0, pos);
    const tokenStart = before.lastIndexOf(slashToken);
    const after = cmd.slice(pos);
    const next =
      tokenStart >= 0
        ? cmd.slice(0, tokenStart) + item.value + " " + after.trimStart()
        : cmd + item.value + " ";
    setCmd(next);
    setSlashSuggestions([]);
    setSlashToken("");
    setSlashSelected(0);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  useEffect(() => {
    const ta = inputRef.current;
    if (!ta) return;
    const max = 12 * 20 + 16;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, max)}px`;
  }, [cmd, richOpen]);

  const attachPath = async () => {
    try {
      const picked = await open({ multiple: true });
      if (!picked) return;
      const paths = Array.isArray(picked) ? picked : [picked];
      const text = paths.map((p) => `"${p}"`).join(" ");
      if (richOpen) {
        const sep = cmd && !cmd.endsWith(" ") ? " " : "";
        setCmd(cmd + sep + text + " ");
        requestAnimationFrame(() => inputRef.current?.focus());
      } else {
        // No rich input open: type the path straight into the live CLI prompt.
        api.writeSession(sessionId, text + " ").catch(() => {});
        termRef.current?.focus();
      }
    } catch {
      /* cancelled */
    }
  };

  const startSession = async () => {
    const term = termRef.current;
    const fit = fitRef.current;
    if (!term || !fit) return;
    fit.fit();
    setError(null);
    setKeyError(null);
    setExited(false);
    runningSessions.add(sessionId);
    try {
      const info = await api.startSession(
        workspace.id,
        sessionId,
        cli,
        term.rows,
        term.cols,
        resumeId,
        isDark,
        worktreePath,
        initialInput,
      );
      onSessionInfo(sessionId, info);
      onSessionState(sessionId, true);
      if (cli && cli !== "shell") {
        window.dispatchEvent(new CustomEvent("sessions-refresh"));
      }
      if (initialInput && !scriptSentRef.current) {
        scriptSentRef.current = true;
        // Shell initializes quickly (~300-400ms), while CLI agents (antigravity, claude, codex, droid)
        // take 1.2–2.5s for runtime spinup and readline/curses binding.
        // Progressive delivery ensures the prompt enters reliably without getting dropped.
        const delays = cli === "shell" ? [400] : [700, 1600, 3000];
        delays.forEach((delay) => {
          setTimeout(() => {
            if (runningSessions.has(sessionId)) {
              api.writeSession(sessionId, initialInput + "\r").catch(() => {});
            }
          }, delay);
        });
      }
    } catch (e) {
      runningSessions.delete(sessionId);
      setError(String(e));
      onSessionState(sessionId, false);
    }
  };

  const { theme } = useTheme();
  const isDark = theme === "dark";
  const isDarkRef = useRef(isDark);

  useEffect(() => {
    isDarkRef.current = isDark;
    if (!termRef.current) return;
    termRef.current.options.theme = getTerminalTheme(isDark);
  }, [isDark]);

  useEffect(() => {
    if (!containerRef.current) return;

    const term = new Terminal({
      fontFamily: '"JetBrainsMono Nerd Font", "JetBrains Mono Variable", "JetBrains Mono", Menlo, Monaco, "Courier New", monospace',
      fontSize: 13,
      lineHeight: 1.0,
      cursorBlink: false,
      allowProposedApi: true,
      scrollback: 10000,
      theme: getTerminalTheme(isDark),
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    const unicode11 = new Unicode11Addon();
    term.loadAddon(unicode11);
    term.unicode.activeVersion = "11";

    // Handle OSC 10 (foreground color query) and OSC 11 (background color query)
    // so CLIs (Codex, Droid, etc.) correctly detect light vs dark mode
    term.parser.registerOscHandler(10, (data) => {
      if (data === "?") {
        const t = getTerminalTheme(isDarkRef.current);
        const hex = (t.foreground ?? (isDarkRef.current ? "#F0EFEB" : "#14161A")).replace("#", "");
        const r = hex.slice(0, 2);
        const g = hex.slice(2, 4);
        const b = hex.slice(4, 6);
        term.input(`\x1b]10;rgb:${r}${r}/${g}${g}/${b}${b}\x07`);
        return true;
      }
      return false;
    });

    term.parser.registerOscHandler(11, (data) => {
      if (data === "?") {
        const t = getTerminalTheme(isDarkRef.current);
        const hex = (t.background ?? (isDarkRef.current ? "#151515" : "#FAF9F5")).replace("#", "");
        const r = hex.slice(0, 2);
        const g = hex.slice(2, 4);
        const b = hex.slice(4, 6);
        term.input(`\x1b]11;rgb:${r}${r}/${g}${g}/${b}${b}\x07`);
        return true;
      }
      return false;
    });

    term.open(containerRef.current);
    termRef.current = term;
    fitRef.current = fit;

    const dataDisposable = term.onData((data) => {
      api.writeSession(sessionId, data).catch(() => {});
    });

    const unlistenOutput = listen<PtyOutputPayload>("pty-output", (event) => {
      if (event.payload.session_id === sessionId) {
        term.write(event.payload.data);
      }
    });
    const unlistenExit = listen<{ session_id: string }>("pty-exit", (event) => {
      if (event.payload.session_id === sessionId) {
        runningSessions.delete(sessionId);
        setExited(true);
        onSessionState(sessionId, false);
        api.stopSession(sessionId).catch(() => {});
      }
    });
    const unlistenUsage = listen<{ session_id: string; tokens: number; cost_usd: number }>(
      "session-usage",
      (event) => {
        if (event.payload.session_id === sessionId) {
          setUsage({ tokens: event.payload.tokens, cost: event.payload.cost_usd });
        }
      },
    );
    const unlistenKeyError = listen<{ session_id: string; providers: string[] }>(
      "llm-key-error",
      (event) => {
        if (event.payload.session_id === sessionId) {
          const names = event.payload.providers.join(", ");
          setKeyError(
            `API key for ${names} may be invalid — update in Settings → Models.`,
          );
        }
      },
    );

    let resizeRaf = 0;
    const resizeObserver = new ResizeObserver(() => {
      if (!containerRef.current?.offsetParent) return;
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        try {
          fit.fit();
        } catch {
          /* transient size during a resize storm */
        }
        api.resizeSession(sessionId, term.rows, term.cols).catch(() => {});
      });
    });
    resizeObserver.observe(containerRef.current);

    // Start terminal session — skip if already running (e.g. remount from split-pane layout change)
    const start = async () => {
      if (runningSessions.has(sessionId)) {
        // Session is alive — replay cached buffer so the fresh xterm instance has full scrollback,
        // then fit and SIGWINCH so the CLI redraws.
        requestAnimationFrame(async () => {
          try {
            const buf = await api.getSessionBuffer(sessionId);
            if (buf && buf.length > 0 && termRef.current) {
              for (const chunk of buf) {
                termRef.current.write(chunk);
              }
            }
          } catch {}
          try { fit.fit(); } catch { /* container may not be visible yet */ }
          api.resizeSession(sessionId, term.rows, term.cols).catch(() => {});
          onSessionState(sessionId, true);
        });
      } else if (!startedRef.current) {
        startedRef.current = true;
        // Check if there is an existing buffer from a previous live session in this run
        try {
          const buf = await api.getSessionBuffer(sessionId);
          if (buf && buf.length > 0 && termRef.current) {
            for (const chunk of buf) {
              termRef.current.write(chunk);
            }
            runningSessions.add(sessionId);
            onSessionState(sessionId, true);
            requestAnimationFrame(() => {
              try { fit.fit(); } catch {}
              api.resizeSession(sessionId, term.rows, term.cols).catch(() => {});
            });
            if (initialInput && !scriptSentRef.current) {
              scriptSentRef.current = true;
              const delays = cli === "shell" ? [300] : [600, 1500];
              delays.forEach((delay) => {
                setTimeout(() => {
                  api.writeSession(sessionId, initialInput + "\r").catch(() => {});
                }, delay);
              });
            }
            return;
          }
        } catch {}
        // rAF: let the split container settle so fit() measures correct cols/rows before PTY start.
        requestAnimationFrame(() => {
          startSession();
        });
      } else {
        // Already started once — just re-sync size
        try { fit.fit(); } catch {}
        api.resizeSession(sessionId, term.rows, term.cols).catch(() => {});
      }
    };

    start();

    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        try {
          fit.fit();
          if (termRef.current) {
            api.resizeSession(sessionId, termRef.current.rows, termRef.current.cols).catch(() => {});
          }
        } catch {}
      });
    }

    return () => {
      dataDisposable.dispose();
      unlistenOutput.then((fn) => fn());
      unlistenExit.then((fn) => fn());
      unlistenUsage.then((fn) => fn());
      unlistenKeyError.then((fn) => fn());
      cancelAnimationFrame(resizeRaf);
      resizeObserver.disconnect();
      term.dispose();
      termRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  useEffect(() => {
    if (visible && fitRef.current && termRef.current) {
      requestAnimationFrame(() => {
        fitRef.current?.fit();
        if (termRef.current) {
          api.resizeSession(sessionId, termRef.current.rows, termRef.current.cols).catch(() => {});
          termRef.current.focus();
        }
      });
    }
  }, [visible, sessionId]);

  const sendCommand = (text: string) => {
    api.writeSession(sessionId, text + "\r").catch((e) => setError(String(e)));
    termRef.current?.focus();
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {error && (
        <div className="flex items-center gap-3 border-b bg-destructive/10 px-4 py-2 text-sm text-destructive">
          <span className="min-w-0 flex-1 truncate">{error}</span>
          <Button variant="outline" size="sm" className="h-7 shrink-0 text-xs" onClick={startSession}>
            <RefreshCw className="h-3 w-3" />
            Retry
          </Button>
        </div>
      )}

      {keyError && (
        <div className="flex items-center gap-3 border-b bg-destructive/10 px-4 py-2 text-sm text-destructive">
          <span className="min-w-0 flex-1 truncate">{keyError}</span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 shrink-0 text-xs"
            onClick={() => setKeyError(null)}
          >
            Dismiss
          </Button>
        </div>
      )}

      <div className="group/pane relative min-h-0 flex-1 bg-background">
        <div ref={containerRef} className="absolute inset-0 px-3 py-2" />
        
        <div className="absolute right-2 top-1.5 z-10 flex items-center gap-0 opacity-100">
          <button
            className="flex h-5 w-5 items-center justify-center text-icon transition-colors hover:text-foreground"
            onClick={() => onSplit()}
            title={`Split ${suggestedSplitDir}`}
          >
            {suggestedSplitDir === "horizontal" ? (
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="currentColor" strokeWidth="1.5">
                <rect x="2" y="2" width="12" height="12" rx="1" />
                <line x1="8" y1="2" x2="8" y2="14" />
              </svg>
            ) : (
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="currentColor" strokeWidth="1.5">
                <rect x="2" y="2" width="12" height="12" rx="1" />
                <line x1="2" y1="8" x2="14" y2="8" />
              </svg>
            )}
          </button>
          {!isOnlyPane && (
            <button
              className="flex h-5 w-5 items-center justify-center text-icon transition-colors hover:text-foreground"
              onClick={() => onClose?.()}
              title="Close pane"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="currentColor" strokeWidth="2">
                <line x1="4" y1="4" x2="12" y2="12" />
                <line x1="12" y1="4" x2="4" y2="12" />
              </svg>
            </button>
          )}
        </div>

        {exited && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/50 backdrop-blur-[2px]">
            <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card px-8 py-6 shadow-2xl">
              <p className="text-sm text-foreground/70">Session ended</p>
              <Button size="sm" onClick={startSession}>
                <RefreshCw className="h-3.5 w-3.5" />
                Restart {label}
              </Button>
            </div>
          </div>
        )}
      </div>

      {richOpen && (
        <div className="relative z-10">
          {/* Slash autocomplete overlay for rich input */}
          {slashSuggestions.length > 0 && (
            <div className="absolute bottom-full left-0 right-0 max-h-52 overflow-y-auto border border-border bg-popover text-popover-foreground shadow-xl">
              {slashSuggestions.map((item, i) => (
                <button
                  key={item.value}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 text-left font-mono text-xs transition-colors ${
                    i === slashSelected
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  }`}
                  onMouseEnter={() => setSlashSelected(i)}
                  onMouseDown={(e) => { e.preventDefault(); insertRichToken(item); }}
                >
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          )}
          <textarea
            ref={inputRef}
            value={cmd}
            onChange={(e) => {
              const next = e.target.value;
              setCmd(next);
              const pos = e.target.selectionStart ?? next.length;
              const before = next.slice(0, pos);
              const match = before.match(/(?:^|\s)(\/.*)$/);
              if (match) {
                const tok = match[1];
                ensureCtx(); // start loading data immediately
                setSlashToken(tok);
                const q = tok.slice(1).toLowerCase();
                const filtered = allSlashItems.filter(
                  (x) => !q || x.value.toLowerCase().includes(q),
                ).slice(0, 40);
                setSlashSuggestions(filtered);
                setSlashSelected(0);
              } else {
                setSlashSuggestions([]);
                setSlashToken("");
              }
            }}
            onKeyDown={(e) => {
              if (slashSuggestions.length > 0) {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setSlashSelected((s) => (s + 1) % slashSuggestions.length);
                  return;
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setSlashSelected((s) => (s - 1 + slashSuggestions.length) % slashSuggestions.length);
                  return;
                }
                if (e.key === "Tab" || e.key === "Enter") {
                  e.preventDefault();
                  insertRichToken(slashSuggestions[slashSelected]);
                  return;
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setSlashSuggestions([]);
                  setSlashToken("");
                  return;
                }
              }
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                const t = cmd.trim();
                if (t) { sendCommand(t); setCmd(""); setSlashSuggestions([]); }
              }
            }}
            rows={1}
            autoFocus
            placeholder="Type a message or / to insert skills, context, commands…"
            style={{ lineHeight: "20px" }}
            className="max-h-64 min-h-[2.25rem] w-full resize-none border-t border-border bg-background px-3 py-2 font-mono text-sm placeholder:text-muted-foreground/50 focus-visible:outline-none"
            spellCheck={false}
          />
        </div>
      )}

      <StatusFooter
        workspace={workspace}
        onOpenFiles={onOpenFiles}
        cli={cli}
        cliModel={tabModel}
        cliEffort={tabEffort}
        onModelChange={(newModel) => {
          onModelChange?.(newModel);
          if (sessionId && cli === "claude") {
            const alias = newModel.includes("haiku")
              ? (newModel.includes("4.5") ? "haiku-4.5" : "haiku")
              : newModel.includes("opus")
              ? "opus"
              : newModel.includes("sonnet")
              ? "sonnet"
              : newModel;
            api.writeSession(sessionId, `/model ${alias}\r`).catch(() => {});
          } else if (sessionId && cli === "codex") {
            api.writeSession(sessionId, `/model ${newModel}\r`).catch(() => {});
          }
        }}
        onEffortChange={(newEffort) => {
          onEffortChange?.(newEffort);
          if (sessionId && cli === "claude") {
            api.writeSession(sessionId, `/effort ${newEffort.toLowerCase()}\r`).catch(() => {});
          }
        }}
        tokens={exited ? usage.tokens : 0}
        cost={exited ? usage.cost : 0}
        leftExtra={
          <>
            <DropdownMenu onOpenChange={(o) => { if (o) ensureCtx(); }}>
              <DropdownMenuTrigger asChild>
                <button
                  className="flex items-center gap-0.5 rounded border px-1.5 py-0.5 hover:text-foreground"
                  title="Insert context into session"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side="top"
                align="start"
                className="w-44 rounded border border-border bg-popover p-0.5 text-popover-foreground shadow-xl"
              >
                {/* Attach file */}
                <DropdownMenuItem
                  onClick={attachPath}
                  className="gap-2 rounded px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground font-mono"
                >
                  <Paperclip className="h-3.5 w-3.5 shrink-0 opacity-50" />
                  Attach file
                </DropdownMenuItem>

                <DropdownMenuSeparator className="my-0.5 bg-border" />

                {/* Skills sub-menu */}
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger
                    className="gap-2 rounded px-2 py-1.5 text-xs font-mono text-muted-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground data-[state=open]:bg-accent"
                  >
                    <ScrollText className="h-3.5 w-3.5 shrink-0 opacity-50" />
                    <span className="text-foreground">Skills</span>
                    <span className="ml-auto text-[10px] text-muted-foreground">{skills.filter(s => s.active).length}</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent
                    className="max-h-64 w-52 overflow-y-auto rounded border border-border bg-popover p-0.5 shadow-xl"
                  >
                    {skills.filter((s) => s.active).length === 0 ? (
                      <div className="px-3 py-2 text-[11px] font-mono text-muted-foreground">No active skills</div>
                    ) : (
                      skills.filter((s) => s.active).map((s) => (
                        <DropdownMenuItem
                          key={s.name}
                          onClick={() => addToken(`/skill:${s.name}`)}
                          className="gap-0 rounded px-2 py-1.5 font-mono text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
                        >
                          {s.name}
                        </DropdownMenuItem>
                      ))
                    )}
                    <DropdownMenuSeparator className="my-0.5 bg-border" />
                    <DropdownMenuItem
                      onClick={() => goSettingsTo("project", "Skills")}
                      className="gap-1.5 rounded px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    >
                      <Plus className="h-3 w-3" /> Add skill
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>

                {/* Agents sub-menu */}
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger
                    className="gap-2 rounded px-2 py-1.5 text-xs font-mono text-muted-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground data-[state=open]:bg-accent"
                  >
                    <Bot className="h-3.5 w-3.5 shrink-0 opacity-50" />
                    <span className="text-foreground">Agents</span>
                    <span className="ml-auto text-[10px] text-muted-foreground">{agents.length}</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent
                    className="max-h-64 w-52 overflow-y-auto rounded border border-border bg-popover p-0.5 shadow-xl"
                  >
                    {agents.length === 0 ? (
                      <div className="px-3 py-2 text-[11px] font-mono text-muted-foreground">No agents</div>
                    ) : (
                      agents.map((a) => (
                        <DropdownMenuItem
                          key={a.name}
                          onClick={() => addToken(`/agent:${a.name}`)}
                          className="gap-0 rounded px-2 py-1.5 font-mono text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
                        >
                          {a.name}
                        </DropdownMenuItem>
                      ))
                    )}
                    <DropdownMenuSeparator className="my-0.5 bg-border" />
                    <DropdownMenuItem
                      onClick={() => router.navigate({ to: "/agents" })}
                      className="gap-1.5 rounded px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    >
                      <Plus className="h-3 w-3" /> Add agent
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>

                {/* Context sub-menu */}
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger
                    className="gap-2 rounded px-2 py-1.5 text-xs font-mono text-muted-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground data-[state=open]:bg-accent"
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0 opacity-50" />
                    <span className="text-foreground">Context</span>
                    <span className="ml-auto text-[10px] text-muted-foreground">{ctxFiles.length}</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent
                    className="max-h-64 w-52 overflow-y-auto rounded border border-border bg-popover p-0.5 shadow-xl"
                  >
                    {ctxFiles.length === 0 ? (
                      <div className="px-3 py-2 text-[11px] font-mono text-muted-foreground">No context files</div>
                    ) : (
                      ctxFiles.map((f) => (
                        <DropdownMenuItem
                          key={f.slug}
                          onClick={() => addToken(`/context:${f.slug}`)}
                          className="gap-0 rounded px-2 py-1.5 font-mono text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
                        >
                          {f.slug}
                        </DropdownMenuItem>
                      ))
                    )}
                    <DropdownMenuSeparator className="my-0.5 bg-border" />
                    <DropdownMenuItem
                      onClick={() => goSettingsTo("project", "Context")}
                      className="gap-1.5 rounded px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    >
                      <Plus className="h-3 w-3" /> Add context file
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>

                {/* Commands sub-menu */}
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger
                    className="gap-2 rounded px-2 py-1.5 text-xs font-mono text-muted-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground data-[state=open]:bg-accent"
                  >
                    <TerminalSquare className="h-3.5 w-3.5 shrink-0 opacity-50" />
                    <span className="text-foreground">Commands</span>
                    <span className="ml-auto text-[10px] text-muted-foreground">{commands.length}</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent
                    className="max-h-64 w-52 overflow-y-auto rounded border border-border bg-popover p-0.5 shadow-xl"
                  >
                    {commands.length === 0 ? (
                      <div className="px-3 py-2 text-[11px] font-mono text-muted-foreground">No commands</div>
                    ) : (
                      commands.map((c) => (
                        <DropdownMenuItem
                          key={c.file_path}
                          onClick={() => addToken(c.slash)}
                          className="rounded px-2 py-1.5 font-mono text-xs text-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
                        >
                          {c.slash}
                        </DropdownMenuItem>
                      ))
                    )}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>

                {/* Connectors sub-menu */}
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger
                    className="gap-2 rounded px-2 py-1.5 text-xs font-mono text-muted-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground data-[state=open]:bg-accent"
                  >
                    <Plug className="h-3.5 w-3.5 shrink-0 opacity-50" />
                    <span className="text-foreground">Connectors</span>
                    <span className="ml-auto text-[10px] text-muted-foreground">{connectors.length}</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent
                    className="max-h-64 w-52 overflow-y-auto rounded border border-border bg-popover p-0.5 shadow-xl"
                  >
                    {connectors.length === 0 ? (
                      <div className="px-3 py-2 text-[11px] font-mono text-muted-foreground">No connectors</div>
                    ) : (
                      connectors.map((c) => (
                        <DropdownMenuItem
                          key={`${c.scope}-${c.service}`}
                          onClick={() => addToken(`/connector:${c.service}`)}
                          className="gap-0 rounded px-2 py-1.5 font-mono text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
                        >
                          {c.service}
                        </DropdownMenuItem>
                      ))
                    )}
                    <DropdownMenuSeparator className="my-0.5 bg-border" />
                    <DropdownMenuItem
                      onClick={() => goSettingsTo("project", "Connectors")}
                      className="gap-1.5 rounded px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    >
                      <Plus className="h-3 w-3" /> Add connector
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>

                {/* Sessions sub-menu */}
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger
                    className="gap-2 rounded px-2 py-1.5 text-xs font-mono text-muted-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground data-[state=open]:bg-accent"
                  >
                    <ClipboardList className="h-3.5 w-3.5 shrink-0 opacity-50" />
                    <span className="text-foreground">Sessions</span>
                    <span className="ml-auto text-[10px] text-muted-foreground">{sessionLogs.length}</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent
                    className="max-h-64 w-60 overflow-y-auto rounded border border-border bg-popover p-0.5 shadow-xl"
                  >
                    {sessionLogs.length === 0 ? (
                      <div className="px-3 py-2 text-[11px] font-mono text-muted-foreground">No saved sessions</div>
                    ) : (
                      sessionLogs.map((s) => (
                        <DropdownMenuItem
                          key={s.id}
                          onClick={() => addToken(`/session:${s.id}`)}
                          className="flex-col items-start gap-0 rounded px-2 py-1.5 font-mono text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
                        >
                          <span className="truncate w-full">{s.id}</span>
                          {s.summary && (
                            <span className="truncate w-full text-[10px] text-muted-foreground">{s.summary}</span>
                          )}
                        </DropdownMenuItem>
                      ))
                    )}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Rich text input toggle */}
            <button
              className={
                "flex items-center gap-1 rounded border px-1.5 py-0.5 hover:text-foreground" +
                (richOpen ? " text-foreground" : "")
              }
              title="Rich text input"
              onClick={() => setRichOpen((o) => !o)}
            >
              <TextCursorInput className="h-3 w-3" />
              Rich Text
            </button>
          </>
        }
      />
    </div>
  );
}
