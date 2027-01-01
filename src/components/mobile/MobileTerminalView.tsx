import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  Terminal as TerminalIcon,
  ExternalLink,
  RotateCw,
  Copy,
  Check,
  ChevronDown,
  Trash2,
  Plus,
  MessageSquare,
  SquareTerminal,
} from "lucide-react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { listen } from "@tauri-apps/api/event";
import { MobileKeyboardAccessory } from "./MobileKeyboardAccessory";
import { MobileMessageInput } from "./MobileMessageInput";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTheme } from "@/components/theme-provider";
import { api, CLI_PRESETS, getActiveRemoteHost, isMobileClient, type Device } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface TerminalSession {
  id: string;
  name: string;
  type: "bash" | "node" | "agent" | "server";
  cli?: string;
  model?: string;
  isActive: boolean;
}

interface MobileTerminalViewProps {
  sessionId?: string;
  sessionName?: string;
  sessionCli?: string;
  sessionModel?: string;
  workspaceDefaultModel?: string;
  workspaceId?: number;
  activePort?: number;
  portUrl?: string;
  portLabel?: string;
  outputLines: string[];
  sessions?: TerminalSession[];
  onSelectSession?: (id: string) => void;
  onCloseSession?: (id: string) => void;
  onNewSession?: () => void;
  onNewChatSession?: () => void;
  onNewCliSession?: (cli: string) => void;
  onNewTerminal?: () => void;
  onSendCommand: (command: string) => void;
  onClearOutput?: () => void;
  onRestartProcess?: () => void;
  onKillProcess?: () => void;
  onModelChange?: (model: string, effort?: string) => void;
  onOpenFiles?: () => void;
  currentDevice?: Device;
  className?: string;
}

export function resolveRunnerCli(cli?: string, name?: string): string | undefined {
  if (cli === "shell" || cli === "bash" || cli === "zsh") return undefined;
  if (cli) return cli;
  const n = (name || "").toLowerCase().trim();
  if (n.startsWith("zsh") || n.startsWith("bash") || n.startsWith("sh") || n.includes("terminal")) return undefined;
  if (n.includes("claude")) return "claude";
  if (n.includes("antigravity") || n.includes("agy")) return "antigravity";
  if (n.includes("codex")) return "codex";
  if (n.includes("droid")) return "droid";
  if (n.includes("cursor")) return "cursor";
  if (n.includes("grok")) return "grok";
  if (n.includes("opencode")) return "opencode";
  if (n.includes("warp")) return "warp";
  return undefined;
}

import {
  isModelValidForCli,
  getDefaultModelForCli,
  CLI_MODELS,
  getCliModelDisplayName,
  getCliRunnerLabel,
  getSupportedEffortsForCliModel,
} from "@/lib/cli-models";
export { isModelValidForCli, getDefaultModelForCli };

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

interface PtyOutputPayload {
  session_id: string;
  data: string;
}

interface CachedTerminalRecord {
  id: string;
  term: Terminal;
  fit: FitAddon;
  element: HTMLDivElement;
  dispose: () => void;
}

const globalTerminalsRegistry = new Map<string, CachedTerminalRecord>();

export function MobileTerminalView({
  sessionId,
  sessionName = "zsh",
  sessionCli,
  sessionModel,
  workspaceDefaultModel,
  workspaceId: _workspaceId,
  activePort,
  portUrl = "",
  portLabel = "",
  outputLines,
  sessions = [],
  onSelectSession,
  onCloseSession,
  onNewSession,
  onNewChatSession,
  onNewCliSession,
  onNewTerminal,
  onSendCommand,
  onClearOutput: _onClearOutput,
  onRestartProcess,
  onKillProcess,
  onModelChange,
  onOpenFiles: _onOpenFiles,
  currentDevice,
  className,
}: MobileTerminalViewProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const [copiedPort, setCopiedPort] = useState(false);
  const [showSessionPicker, setShowSessionPicker] = useState(false);
  const [inputCommand, setInputCommand] = useState("");
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [hasLivePty, setHasLivePty] = useState(false);
  const [isProcessStopped, setIsProcessStopped] = useState(false);
  const [isAgentExecuting, setIsAgentExecuting] = useState(false);
  const [focusTrigger, setFocusTrigger] = useState<number>(0);

  // Plain-text state for mobile/remote sessions (replaces xterm for SSE path)
  const [isRemoteSession, setIsRemoteSession] = useState(() => {
    if (typeof window === "undefined") return false;
    const isTauri = Boolean((window as any).__TAURI_INTERNALS__);
    return !isTauri || window.location.pathname.startsWith("/mobile");
  });
  const [mobileLines, setMobileLines] = useState<string[]>([]);
  const mobileCurrentLineRef = useRef<string>("");
  const mobileLinesRef = useRef<string[]>([]);
  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const mobileEscapeCarryRef = useRef<string>(""); // carry-buffer for split ESC sequences

  const termContainerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastUserActionRef = useRef<number>(0);

  // Plain-text processor for remote/mobile SSE output
  // Handles \r (in-place overwrite), cursor-up (remove last line), clear-screen (reset)

  // Helper: returns true for AGY TUI status/noise  // Helper: returns true for AGY TUI status/noise lines that should be hidden
  const isNoiseLine = (line: string): boolean => {
    return (
      // Spinner/status words (partial or full, with 0-3 trailing dots)
      /^\s*(Generating|Working|Thinking|Loading|Processing|Running)\.{0,3}\s*$/.test(line) ||
      // Partial spinner words (animation frames that slipped through before backspace handling)
      /^\s*(Ge|Gen|Lo|Loa|Load|Wo|Wor|Work|Th|Thi|Pr|Pro|Proc|Ru|Run|Er|er)\s*$/.test(line) ||
      /^\?\s*(for shortcuts)?\s*$/.test(line) ||
      /^(auto|Auto)\s*[·•·]\s*(Gemini|gemini|Claude|GPT)/i.test(line) ||
      /^esc\s+to\s+(cancel|dismiss)/i.test(line) ||
      /^(shift\+tab|press shift)/i.test(line) ||
      /^Auto\s+(mode|is now)/i.test(line) ||
      /^Press\s+Shift/i.test(line) ||
      /^or\s+change\s+Agent/i.test(line) ||
      /^(Auto|Chat)\s+mode:/i.test(line) ||
      /^\(Google\s+AI/i.test(line) ||
      /^\(shift\+tab\s+to\s+cycle\)/i.test(line) ||
      /^\d+\s+tokens/i.test(line) ||
      /^Tip:\s+You\s+can\s+switch/i.test(line) ||
      /^auto-approved/i.test(line) ||
      /^Tip:/i.test(line) ||
      // Footer line with model info
      /auto\s*·\s*(Gemini|gemini|Claude|GPT)/i.test(line) ||
      // Box-drawing / separator lines
      /^[\u2500-\u257f\u2550\u2554\u2557\u255a\u255d\-=_|·\s]{3,}$/.test(line)
    );
  };

  const appendMobileText = useCallback((rawChunk: string, _isBacklog = false) => {
    // Merge with any incomplete escape sequence from previous chunk
    const raw = mobileEscapeCarryRef.current + rawChunk;
    mobileEscapeCarryRef.current = "";

    // We'll process char by char, tracking an "escape state machine"
    let currentLine = mobileCurrentLineRef.current;
    let lines = [...mobileLinesRef.current];

    let i = 0;
    while (i < raw.length) {
      const ch = raw[i];

      if (ch === '\x1b') {
        // ESC — start of escape sequence
        const remaining = raw.slice(i);

        // CSI: ESC [ params final_byte
        const csiMatch = remaining.match(/^\x1b\[([\x20-\x3f]*)([\x40-\x7e])/);
        if (csiMatch) {
          const params = csiMatch[1];
          const finalByte = csiMatch[2];
          const advance = csiMatch[0].length;

          if (finalByte === 'A') {
            // Cursor Up N — remove N last committed lines
            // In backlog mode: still erase, the backlog has all the animation frames committed;
            // we need to erase them just like a live terminal would.
            const n = parseInt(params || '1', 10) || 1;
            lines = lines.slice(0, Math.max(0, lines.length - n));
          } else if (finalByte === 'K') {
            // Erase Line (EL) — clear current line in buffer
            if (params === '' || params === '0') {
              currentLine = ''; // erase from cursor to end (effectively whole line for us)
            } else if (params === '2') {
              currentLine = ''; // erase whole line
            }
          } else if (finalByte === 'J') {
            // Erase Display — clear everything
            if (params === '2' || params === '' || params === '3') {
              lines = [];
              currentLine = '';
            }
          } else if (finalByte === 'H' || finalByte === 'f') {
            // Cursor Position — often used before clear; treat as no-op for text
          }
          // All other CSI (SGR colors, etc.) — ignore
          i += advance;
          continue;
        }

        // OSC: ESC ] ... BEL or ESC \ 
        const oscMatch = remaining.match(/^\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/);
        if (oscMatch) { i += oscMatch[0].length; continue; }

        // Simple 2-byte ESC sequence (ESC followed by a printable)
        if (remaining.length >= 2 && remaining[1] !== '[' && remaining[1] !== ']') {
          i += 2; continue;
        }

        // Incomplete escape at end of chunk — save for next call
        mobileEscapeCarryRef.current = remaining;
        break;
      }

      // Backspace: remove last char from current line (spinner animation uses \b to reposition)
      if (ch === '\x08') {
        if (currentLine.length > 0) currentLine = currentLine.slice(0, -1);
        i++; continue;
      }

      // Regular characters
      if (ch === '\r') {
        if (raw[i + 1] !== '\n') {
          currentLine = ''; // CR-only: overwrite in-place
        }
        // CR+LF: skip CR, let \n handle it
        i++; continue;
      }

      if (ch === '\n') {
        const trimmed = currentLine.trimEnd();
        // Strip any residual braille/block chars (unicode range 0x2800-0x28FF)
        const clean = trimmed.replace(/[\u2800-\u28ff\u2580-\u259f]/g, '').trim();
        if (clean && !isNoiseLine(clean)) {
          lines.push(clean);
        }
        currentLine = '';
        i++; continue;
      }

      // Skip other non-printable control chars
      if (ch < ' ' && ch !== '\t') { i++; continue; }

      currentLine += ch;
      i++;
    }

    mobileCurrentLineRef.current = currentLine;
    mobileLinesRef.current = lines;

    // Build display: committed lines + in-progress (if not noise)
    const inProgress = currentLine.replace(/[\u2800-\u28ff\u2580-\u259f]/g, '').trimEnd();
    const display = (inProgress && !isNoiseLine(inProgress))
      ? [...lines, inProgress]
      : lines;
    setMobileLines([...display]);

    // Clear executing state when ">" prompt reappears
    const lastLine = lines[lines.length - 1] ?? '';
    if (lastLine === '>' || currentLine.trim() === '>') {
      setIsAgentExecuting(false);
    }

    requestAnimationFrame(() => {
      if (mobileScrollRef.current) {
        mobileScrollRef.current.scrollTop = mobileScrollRef.current.scrollHeight;
      }
    });
  }, [setIsAgentExecuting]);

  const currentCli = resolveRunnerCli(sessionCli, sessionName);
  const activeSessId = sessionId || sessions.find((s) => s.isActive)?.id || "term-default";

  const isAiCli = Boolean(
    currentCli &&
    currentCli !== "shell" &&
    currentCli !== "bash" &&
    currentCli !== "zsh" &&
    currentCli !== "file" &&
    currentCli !== "browser" &&
    currentCli !== "chat"
  );

  const [cliConfigs, setCliConfigs] = useState<
    Record<
      string,
      {
        model: string | null;
        effort: string | null;
        models?: any[] | null;
        supported_efforts?: string[] | null;
      }
    >
  >({});

  const [liveModel, setLiveModel] = useState<string>(() => {
    return (
      sessionModel ||
      (currentCli ? getDefaultModelForCli(currentCli, workspaceDefaultModel) : "") ||
      ""
    );
  });
  const [liveEffort, setLiveEffort] = useState<string>("Low");

  useEffect(() => {
    if (currentCli && cliConfigs[currentCli]?.model) {
      setLiveModel(cliConfigs[currentCli].model);
    } else if (sessionModel) {
      setLiveModel(sessionModel);
    } else if (currentCli) {
      setLiveModel(getDefaultModelForCli(currentCli, workspaceDefaultModel) || "");
    }
  }, [activeSessId, sessionModel, currentCli, cliConfigs, workspaceDefaultModel]);

  const loadCliConfigs = useCallback(async () => {
    const clisToLoad = new Set<string>();
    if (currentCli && isAiCli) clisToLoad.add(currentCli);
    for (const s of sessions) {
      const c = resolveRunnerCli(s.cli, s.name);
      if (c && c !== "shell" && c !== "bash" && c !== "zsh") clisToLoad.add(c);
    }
    if (clisToLoad.size === 0) return;

    const updates: Record<string, any> = {};
    await Promise.all(
      Array.from(clisToLoad).map(async (c) => {
        try {
          const cfg = await api.getCliConfig(c);
          if (cfg) updates[c] = cfg;
        } catch {
          /* ignore */
        }
      })
    );
    setCliConfigs((prev) => ({ ...prev, ...updates }));

    if (currentCli && updates[currentCli]) {
      const cfg = updates[currentCli];
      if (Date.now() - lastUserActionRef.current > 3500) {
        if (cfg.model) {
          setLiveModel(cfg.model);
        }
        if (cfg.effort) {
          setLiveEffort(cfg.effort);
        }
      }
    }
  }, [currentCli, isAiCli, sessions]);

  useEffect(() => {
    loadCliConfigs();
    const interval = setInterval(loadCliConfigs, 2000);
    const onFocus = () => loadCliConfigs();
    window.addEventListener("focus", onFocus);
    const onConfigChange = (e?: any) => {
      const detail = e?.detail;
      if (detail?.cli && currentCli && detail.cli.toLowerCase() === currentCli.toLowerCase()) {
        if (detail.model) setLiveModel(detail.model);
        if (detail.effort) setLiveEffort(detail.effort);
      }
      loadCliConfigs();
    };
    window.addEventListener("cli-config-changed", onConfigChange);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("cli-config-changed", onConfigChange);
    };
  }, [loadCliConfigs, currentCli]);

  useEffect(() => {
    if (showSessionPicker) {
      loadCliConfigs();
    }
  }, [showSessionPicker, loadCliConfigs]);

  const modelsForCli = useMemo(() => {
    if (!currentCli) return [];
    const live = cliConfigs[currentCli]?.models;
    if (live && live.length > 0) {
      return live.map((m: any) => ({
        id: m.id,
        name: m.name,
        contextWindow: m.context_window,
        supports_reasoning: m.supports_reasoning,
      }));
    }
    const c = currentCli.toLowerCase();
    return CLI_MODELS[c] || (c === "agy" ? CLI_MODELS.antigravity : []) || [];
  }, [currentCli, cliConfigs]);

  const cliLabel = useMemo(() => getCliRunnerLabel(currentCli), [currentCli]);

  const supportedEfforts = useMemo(() => {
    if (!currentCli) return [];
    const live = cliConfigs[currentCli]?.supported_efforts;
    if (live && live.length > 0) return live;
    return getSupportedEffortsForCliModel(currentCli, liveModel);
  }, [currentCli, liveModel, cliConfigs]);

  const handleSelectModel = async (modelId: string) => {
    lastUserActionRef.current = Date.now();
    setLiveModel(modelId);
    const effs = getSupportedEffortsForCliModel(currentCli, modelId);
    let targetEffort = liveEffort;
    if (effs.length > 0 && !effs.some((e) => e.toLowerCase() === liveEffort.toLowerCase())) {
      targetEffort = effs.includes("High") ? "High" : effs[0];
      setLiveEffort(targetEffort);
    }
    onModelChange?.(modelId, targetEffort);
    if (activeSessId && currentCli === "claude") {
      const alias = modelId.includes("haiku")
        ? (modelId.includes("4.5") ? "haiku-4.5" : "haiku")
        : modelId.includes("opus")
          ? "opus"
          : modelId.includes("sonnet")
            ? "sonnet"
            : modelId;
      api.writeSession(activeSessId, `/model ${alias}\r`).catch(() => { });
    } else if (activeSessId && currentCli === "codex") {
      api.writeSession(activeSessId, `/model ${modelId}\r`).catch(() => { });
    }
    if (currentCli) {
      setCliConfigs((prev) => ({
        ...prev,
        [currentCli]: {
          ...prev[currentCli],
          model: modelId,
          effort: targetEffort,
        },
      }));
      try {
        await api.updateCliConfig(currentCli, modelId, targetEffort);
      } catch (err) {
        console.error("Failed to update CLI config:", err);
      }
      window.dispatchEvent(
        new CustomEvent("cli-config-changed", {
          detail: { cli: currentCli, model: modelId, effort: targetEffort },
        })
      );
    }
  };

  const handleSelectEffort = async (eff: string) => {
    lastUserActionRef.current = Date.now();
    setLiveEffort(eff);
    onModelChange?.(liveModel, eff);
    if (activeSessId && currentCli === "claude") {
      api.writeSession(activeSessId, `/effort ${eff.toLowerCase()}\r`).catch(() => { });
    }
    if (currentCli) {
      setCliConfigs((prev) => ({
        ...prev,
        [currentCli]: {
          ...prev[currentCli],
          model: prev[currentCli]?.model ?? liveModel,
          effort: eff,
        },
      }));
      try {
        await api.updateCliConfig(currentCli, liveModel, eff);
      } catch (err) {
        console.error("Failed to update CLI config:", err);
      }
      window.dispatchEvent(
        new CustomEvent("cli-config-changed", {
          detail: { cli: currentCli, model: liveModel, effort: eff },
        })
      );
    }
  };

  // Automatically focus bottom message input whenever active session changes
  useEffect(() => {
    setFocusTrigger(Date.now());
    setIsAgentExecuting(false);
  }, [activeSessId]);

  // Check if live PTY is active in Tauri or server
  useEffect(() => {
    let unmounted = false;
    api.sessionActive(activeSessId)
      .then((active) => {
        if (!unmounted) {
          setHasLivePty(active);
          setIsProcessStopped(!active && (activeSessId.startsWith("cli-") || activeSessId.startsWith("term-")));
        }
      })
      .catch(() => {
        if (!unmounted) {
          setHasLivePty(false);
        }
      });
    return () => {
      unmounted = true;
    };
  }, [activeSessId]);

  // SSE streaming for remote/mobile sessions — plain-text renderer, runs independently of xterm
  useEffect(() => {
    if (!activeSessId) return;

    const remoteHost = getActiveRemoteHost();
    const isMobile = isMobileClient();
    const isTauri = typeof window !== "undefined" && Boolean((window as any).__TAURI_INTERNALS__);
    const isRemote = (currentDevice && !currentDevice.isCurrentMachine) || Boolean(remoteHost?.url) || !isTauri || isMobile;

    if (!isRemote) return; // Local Tauri PTY handled in xterm effect below

    const hostUrl = (
      (typeof window !== "undefined" && window.location.origin.includes("1420") ? window.location.origin : null) ||
      (remoteHost?.url && !remoteHost.url.includes("localhost") && !remoteHost.url.includes("127.0.0.1") ? remoteHost.url : null) ||
      (currentDevice?.ipAddress && currentDevice.ipAddress !== "127.0.0.1" && currentDevice.ipAddress !== "localhost"
        ? (currentDevice.ipAddress.startsWith("http") ? currentDevice.ipAddress : `http://${currentDevice.ipAddress}:1420`)
        : null) ||
      "http://192.168.29.159:1420"
    ).replace(/\/$/, "");

    setIsRemoteSession(true);
    // Reset plain-text accumulator for this session (including carry-buffer)
    mobileCurrentLineRef.current = "";
    mobileLinesRef.current = [];
    mobileEscapeCarryRef.current = "";
    setMobileLines([]);
    setHasLivePty(true);
    setIsProcessStopped(false);

    let closed = false;
    let currentEs: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    // First SSE message is the backlog replay — disable cursor-up for it
    // since historical cursor movements are relative and meaningless on fresh render
    let isBacklogPhase = true;

    const connectEs = async () => {
      if (closed) return;
      let token = remoteHost?.token || "";
      if (!token && isTauri) {
        token = await api.getApiToken().catch(() => "");
      }
      let streamUrl = `${hostUrl}/api/terminal/stream?sessionId=${encodeURIComponent(activeSessId)}`;
      try {
        const ticketRes = await fetch(`${hostUrl}/api/terminal/ticket`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { "x-superconsole-token": token, Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ sessionId: activeSessId }),
        });
        if (closed) return;
        if (!ticketRes.ok) {
          reconnectTimer = setTimeout(() => void connectEs(), 2000);
          return;
        }
        const ticketData = await ticketRes.json().catch(() => null);
        if (!ticketData?.ticket) {
          if (!closed) reconnectTimer = setTimeout(() => void connectEs(), 2000);
          return;
        }
        streamUrl += `&ticket=${encodeURIComponent(ticketData.ticket)}`;
      } catch {
        if (!closed) reconnectTimer = setTimeout(() => void connectEs(), 2000);
        return;
      }
      if (closed) return;

      const es = new EventSource(streamUrl);
      currentEs = es;
      isBacklogPhase = true; // Reset on reconnect

      es.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload && typeof payload.text === "string") {
            appendMobileText(payload.text, isBacklogPhase);
            isBacklogPhase = false; // subsequent messages are live
          }
        } catch {
          if (event.data) {
            appendMobileText(event.data, isBacklogPhase);
            isBacklogPhase = false;
          }
        }
      };

      es.onerror = () => {
        if (closed) return;
        es.close();
        currentEs = null;
        reconnectTimer = setTimeout(() => void connectEs(), 2000);
      };
    };

    void connectEs();

    return () => {
      closed = true;
      clearTimeout(reconnectTimer);
      currentEs?.close();
    };
  }, [activeSessId, currentDevice]);

  // Persistent Terminal Registry: keeps each session's xterm instance and DOM intact across tab switches
  // Only runs for local Tauri desktop sessions (not remote/mobile SSE)
  useEffect(() => {
    const remoteHost = getActiveRemoteHost();
    const isMobile = isMobileClient();
    const isTauri = typeof window !== "undefined" && Boolean((window as any).__TAURI_INTERNALS__);
    const isRemote = (currentDevice && !currentDevice.isCurrentMachine) || Boolean(remoteHost?.url) || !isTauri || isMobile;

    // Skip xterm setup on remote/mobile — SSE plain-text effect above handles it
    if (isRemote || !termContainerRef.current || !activeSessId) return;

    // 1. Hide all inactive session DOM containers
    globalTerminalsRegistry.forEach((rec, id) => {
      if (id !== activeSessId) {
        rec.element.style.display = "none";
      }
    });

    const existing = globalTerminalsRegistry.get(activeSessId);
    if (existing) {
      // 2. Session is already running: re-attach if detached, reveal it instantly and refit
      if (!termContainerRef.current.contains(existing.element)) {
        termContainerRef.current.appendChild(existing.element);
      }
      existing.element.style.display = "block";
      termRef.current = existing.term;
      fitRef.current = existing.fit;
      try {
        existing.fit.fit();
      } catch { }
      setHasLivePty(true);
      setIsProcessStopped(false);
      return;
    }

    // 3. New session: create dedicated DOM container and xterm instance
    const sessContainer = document.createElement("div");
    sessContainer.className = "w-full h-full";
    sessContainer.style.display = "block";
    termContainerRef.current.appendChild(sessContainer);

    const term = new Terminal({
      fontFamily: '"JetBrains Mono Variable", "JetBrainsMono Nerd Font", Menlo, Monaco, monospace',
      fontSize: 12,
      lineHeight: 1.15,
      cursorBlink: false,
      cursorStyle: "underline",
      cursorInactiveStyle: "none",
      scrollback: 10000,
      theme: getTerminalTheme(isDark),
      allowProposedApi: true,
    });

    const fit = new FitAddon();
    term.loadAddon(fit);
    const unicode11 = new Unicode11Addon();
    term.loadAddon(unicode11);
    term.unicode.activeVersion = "11";

    term.open(sessContainer);
    termRef.current = term;
    fitRef.current = fit;

    setTimeout(() => {
      try { fit.fit(); } catch { }
      if (term.cols && term.rows) {
        api.resizeSession(activeSessId, term.rows, term.cols).catch(() => { });
      }
    }, 50);

    const dataDisposable = term.onData((data) => {
      api.writeSession(activeSessId, data).catch(() => { });
    });

    let unlistenOutput: (() => void) | undefined;
    let unlistenExit: (() => void) | undefined;

    listen<PtyOutputPayload>("pty-output", (event) => {
      if (event.payload.session_id === activeSessId) {
        term.write(event.payload.data);
        setHasLivePty(true);
        setIsProcessStopped(false);
      }
    }).then((un) => {
      unlistenOutput = un;
    }).catch(() => { });

    listen<{ session_id: string }>("pty-exit", (event) => {
      if (event.payload.session_id === activeSessId) {
        setHasLivePty(false);
        setIsProcessStopped(true);
      }
    }).then((un) => {
      unlistenExit = un;
    }).catch(() => { });

    const record: CachedTerminalRecord = {
      id: activeSessId,
      term,
      fit,
      element: sessContainer,
      dispose: () => {
        dataDisposable.dispose();
        unlistenOutput?.();
        unlistenExit?.();
        try {
          term.dispose();
        } catch { }
        sessContainer.remove();
      },
    };

    globalTerminalsRegistry.set(activeSessId, record);
  }, [activeSessId]);

  // Sync theme changes to all running session terminals
  useEffect(() => {
    globalTerminalsRegistry.forEach((rec) => {
      rec.term.options.theme = getTerminalTheme(isDark);
    });
  }, [isDark]);

  // Handle window resizing for active terminal
  useEffect(() => {
    const handleResize = () => {
      const activeRecord = globalTerminalsRegistry.get(activeSessId);
      if (activeRecord) {
        try {
          activeRecord.fit.fit();
          if (activeRecord.term) {
            api.resizeSession(activeSessId, activeRecord.term.rows, activeRecord.term.cols).catch(() => { });
          }
        } catch { }
      }
    };
    window.addEventListener("resize", handleResize);
    let resizeObs: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined" && termContainerRef.current) {
      resizeObs = new ResizeObserver(() => handleResize());
      resizeObs.observe(termContainerRef.current);
    }
    return () => {
      window.removeEventListener("resize", handleResize);
      resizeObs?.disconnect();
    };
  }, [activeSessId]);

  const handleCloseSessionTab = (sessId: string) => {
    const rec = globalTerminalsRegistry.get(sessId);
    if (rec) {
      rec.dispose();
      globalTerminalsRegistry.delete(sessId);
    }
    api.stopSession(sessId).catch(() => { });
    onCloseSession?.(sessId);
  };

  const handleExecute = async (cmd: string) => {
    const trimmed = cmd.trim();
    if (!trimmed) return;
    setCommandHistory((prev) => [trimmed, ...prev.filter((c) => c !== trimmed)]);
    setHistoryIndex(-1);
    setInputCommand("");
    setIsAgentExecuting(true);

    // Echo command into terminal immediately
    if (isRemoteSession) {
      // For remote/mobile: echo to plain-text state
      appendMobileText(`❯ ${trimmed}\n`);
    } else if (termRef.current) {
      termRef.current.writeln(`❯ ${trimmed}`);
    }

    // If session is active in Tauri PTY, write directly to stdin
    if (activeSessId) {
      try {
        // On remote/mobile, always try to write — session runs on Mac
        const isMobile = typeof window !== "undefined" && (
          window.location.pathname.startsWith("/mobile") ||
          !((window as any).__TAURI_INTERNALS__)
        );
        if (isMobile) {
          await api.writeSession(activeSessId, trimmed + "\r");
          // Keep isAgentExecuting=true so stop button stays visible.
          // It auto-clears when the prompt ">" reappears in SSE output (detected below).
          return;
        }
        const isLive = await api.sessionActive(activeSessId).catch(() => false);
        if (isLive) {
          await api.writeSession(activeSessId, trimmed + "\r");
          return;
        }
      } catch { }
    }

    onSendCommand(trimmed);
  };

  const handleKeyAccessory = (key: string) => {
    if (key === "Escape") {
      setInputCommand("");
      setHistoryIndex(-1);
      if (activeSessId) {
        api.writeSession(activeSessId, "\x1b").catch(() => { });
      }
      termRef.current?.focus();
    } else if (key === "\u0003") {
      // ^C cancel/interrupt
      setIsAgentExecuting(false);
      setInputCommand("");
      setHistoryIndex(-1);
      if (activeSessId) {
        api.writeSession(activeSessId, "\x03").catch(() => { });
      }
      if (onKillProcess) {
        onKillProcess();
      }
    } else if (key === "ArrowUp") {
      if (hasLivePty && activeSessId) {
        api.writeSession(activeSessId, "\x1b[A").catch(() => { });
      } else if (commandHistory.length > 0) {
        const nextIdx = Math.min(historyIndex + 1, commandHistory.length - 1);
        setHistoryIndex(nextIdx);
        setInputCommand(commandHistory[nextIdx]);
      }
    } else if (key === "ArrowDown") {
      if (hasLivePty && activeSessId) {
        api.writeSession(activeSessId, "\x1b[B").catch(() => { });
      } else if (historyIndex > 0) {
        const nextIdx = historyIndex - 1;
        setHistoryIndex(nextIdx);
        setInputCommand(commandHistory[nextIdx]);
      } else if (historyIndex === 0) {
        setHistoryIndex(-1);
        setInputCommand("");
      }
    } else if (key === "\t") {
      if (hasLivePty && activeSessId) {
        api.writeSession(activeSessId, "\t").catch(() => { });
      } else {
        setInputCommand((prev) => prev + "  ");
      }
    } else if (key === "\n") {
      if (inputCommand.trim()) {
        handleExecute(inputCommand);
      } else if (hasLivePty && activeSessId) {
        api.writeSession(activeSessId, "\r").catch(() => { });
      }
    }
  };

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [outputLines]);

  const handleCopyPort = () => {
    navigator.clipboard.writeText(portUrl);
    setCopiedPort(true);
    setTimeout(() => setCopiedPort(false), 2000);
  };

  const handleStopAgent = () => {
    setIsProcessStopped(true);
    setIsAgentExecuting(false);
    setHasLivePty(false);
    if (activeSessId) {
      api.writeSession(activeSessId, "\x03").catch(() => { });
    }
    onKillProcess?.();
  };

  const handleStartProcess = () => {
    setIsProcessStopped(false);
    onRestartProcess?.();
  };

  const isRunning = !isProcessStopped && (hasLivePty || currentCli !== undefined);

  const cliModelSelectorNode = isAiCli && currentCli ? (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="h-7 w-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0 cursor-pointer"
          title={`Runner: ${cliLabel} • Model: ${getCliModelDisplayName(currentCli, liveModel)} (click to change)`}
        >
          <PresetIcon preset={currentCli} className="h-4 w-4 shrink-0" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="end"
        className="w-64 max-h-[75vh] overflow-hidden rounded-xl border border-border bg-popover/95 backdrop-blur-md p-1.5 text-popover-foreground shadow-2xl z-50 animate-in fade-in zoom-in-95"
      >
        <div className="flex items-center justify-between border-b border-border/50 px-2 py-1.5 mb-1">
          <div className="flex items-center gap-1.5">
            <PresetIcon preset={currentCli} className="h-4 w-4 shrink-0" />
            <span className="text-xs font-semibold text-foreground">{cliLabel} Models</span>
          </div>
          {liveEffort && supportedEfforts.length > 0 && (
            <span className="text-[10px] font-mono text-muted-foreground px-1.5 py-0.5 rounded bg-muted/60">
              {liveEffort}
            </span>
          )}
        </div>

        <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
          {modelsForCli.map((m) => {
            const isSelected =
              m.id.toLowerCase() === liveModel.toLowerCase() ||
              m.id.toLowerCase() === liveModel.replace(/^(google|anthropic|openai|xai)\//i, "").toLowerCase();
            return (
              <DropdownMenuItem
                key={m.id}
                onClick={() => handleSelectModel(m.id)}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-xs font-mono cursor-pointer transition-colors",
                  isSelected
                    ? "bg-accent text-accent-foreground font-semibold"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ProviderIcon provider={currentCli} model={m.id} size={14} className="h-3.5 w-3.5 shrink-0 opacity-80" />
                  <div className="min-w-0">
                    <div className="truncate text-xs">{m.name}</div>
                    {m.contextWindow && (
                      <div className="text-[9px] text-muted-foreground/70 font-sans">
                        {m.contextWindow >= 1000000
                          ? `${(m.contextWindow / 1000000).toFixed(0)}M`
                          : `${Math.round(m.contextWindow / 1000)}k`}{" "}
                        ctx
                      </div>
                    )}
                  </div>
                </div>
                {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
              </DropdownMenuItem>
            );
          })}
        </div>

        {supportedEfforts.length > 0 && (
          <div className="border-t border-border/50 pt-1.5 mt-1">
            <div className="px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
              Reasoning Effort
            </div>
            <div className="flex items-center gap-1 px-1 py-1 flex-wrap">
              {supportedEfforts.map((eff) => {
                const isSelected = eff.toLowerCase() === liveEffort.toLowerCase();
                return (
                  <button
                    key={eff}
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      handleSelectEffort(eff);
                    }}
                    className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer",
                      isSelected
                        ? "bg-primary text-primary-foreground font-medium"
                        : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    {eff}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  ) : undefined;

  return (
    <div className={cn("flex flex-col h-full bg-background text-foreground select-none relative", className)}>
      {/* Top Banner: Active Forwarded Port */}
      {activePort && (
        <div className="shrink-0 px-3.5 py-1.5 bg-background border-b border-border flex items-center justify-between text-xs font-mono">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <div className="flex items-center gap-1.5 truncate">
              <span className="font-semibold text-foreground text-[11px]">Port {activePort} is live</span>
              <span className="text-muted-foreground/60">•</span>
              <span className="text-muted-foreground truncate text-[11px]">{portLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleCopyPort}
              className="h-6 w-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors flex items-center justify-center cursor-pointer"
              title="Copy URL"
            >
              {copiedPort ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <a
              href={portUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-6 px-2 text-[11px] font-medium rounded-md border border-input bg-background hover:bg-accent text-foreground shadow-xs flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>Open</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          </div>
        </div>
      )}

      {/* Terminal Header & Session Selector */}
      <div className="shrink-0 px-3 py-1.5 bg-background border-b border-border flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5">
          {/* Top Session Chip */}
          <div className="relative">
            <div className="flex items-center h-7 overflow-hidden rounded-md border border-input bg-background shadow-xs">
              <button
                type="button"
                onClick={() => setShowSessionPicker(!showSessionPicker)}
                className="flex items-center gap-1.5 px-2 h-full text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer font-mono"
              >
                {currentCli ? (
                  <PresetIcon preset={currentCli} className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <TerminalIcon className="h-3 w-3 text-muted-foreground shrink-0" />
                )}
                <span className="truncate max-w-[110px] sm:max-w-[140px]">{sessionName}</span>
                {isRunning && (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" title="Active session" />
                )}
              </button>
              <div className="w-px h-full bg-border shrink-0" />
              <button
                type="button"
                onClick={() => setShowSessionPicker(!showSessionPicker)}
                className="px-1.5 h-full flex items-center hover:bg-accent text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                title="Select session"
              >
                <ChevronDown className="h-3 w-3 shrink-0" />
              </button>
            </div>

            {/* Session Dropdown Modal */}
            {showSessionPicker && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setShowSessionPicker(false)}
                  onTouchStart={() => setShowSessionPicker(false)}
                />
                <div className="absolute top-full left-0 mt-1 min-w-[230px] max-w-[300px] max-h-[60vh] overflow-y-auto rounded-md bg-popover border border-border p-1 shadow-lg z-30 space-y-0.5">
                  {sessions.map((sess) => {
                    const itemCli = resolveRunnerCli(sess.cli, sess.name);
                    const isSelected = sess.id === activeSessId;
                    const liveCfg = itemCli ? cliConfigs[itemCli] : undefined;
                    const itemModel =
                      (isSelected && currentCli === itemCli && liveModel ? liveModel : undefined) ||
                      liveCfg?.model ||
                      sess.model ||
                      (itemCli ? getDefaultModelForCli(itemCli, workspaceDefaultModel) : undefined);
                    const displayName = itemCli && itemModel
                      ? getCliModelDisplayName(itemCli, itemModel)
                      : itemModel
                        ? (itemModel.includes("/") ? itemModel.split("/").slice(1).join("/") : itemModel)
                        : "";
                    return (
                      <div
                        key={sess.id}
                        className={cn(
                          "flex items-center justify-between px-2 py-1.5 rounded-sm text-xs font-mono transition-colors group",
                          isSelected
                            ? "bg-accent text-accent-foreground font-semibold"
                            : "text-muted-foreground hover:bg-accent hover:text-foreground"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectSession?.(sess.id);
                            setShowSessionPicker(false);
                          }}
                          className="flex items-center gap-2 min-w-0 flex-1 mr-2 text-left cursor-pointer"
                        >
                          {itemCli ? (
                            <PresetIcon preset={itemCli} className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <TerminalIcon className="h-3 w-3 text-muted-foreground shrink-0" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[11px]">{sess.name}</div>
                            {displayName && (
                              <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-sans mt-0.5">
                                <ProviderIcon provider={itemCli} model={itemModel} size={11} className="h-2.5 w-2.5 shrink-0 opacity-80" />
                                <span className="truncate">{displayName}</span>
                                {isSelected && currentCli === itemCli && liveEffort && supportedEfforts.length > 0 && (
                                  <span className="text-[9px] font-mono text-muted-foreground/70 shrink-0">({liveEffort})</span>
                                )}
                              </div>
                            )}
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {isSelected && <Check className="h-3 w-3 shrink-0 text-emerald-400" />}
                          {onCloseSession && sessions.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCloseSessionTab(sess.id);
                              }}
                              className="h-5 w-5 rounded text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 transition-colors flex items-center justify-center cursor-pointer"
                              title="Delete session"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Normal new terminal action inside dropdown */}
                  <div className="pt-1 border-t border-border mt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (onNewTerminal) {
                          onNewTerminal();
                        } else if (onNewSession) {
                          onNewSession();
                        }
                        setShowSessionPicker(false);
                      }}
                      className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-sm text-[11px] font-medium text-foreground hover:bg-accent transition-colors cursor-pointer font-sans"
                    >
                      <Plus className="h-3.5 w-3.5 shrink-0" />
                      <span>New Terminal</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* [+] New Session Menu (Chat + CLI presets + Terminal, same as MobileSessionsView) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="h-7 w-7 rounded-md border border-input bg-background flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0 cursor-pointer shadow-xs"
                title="New session"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-48 bg-card border-border">
              <DropdownMenuItem
                onClick={() => {
                  if (onNewChatSession) {
                    onNewChatSession();
                  } else if (onNewSession) {
                    onNewSession();
                  }
                }}
                className="text-xs gap-2 cursor-pointer font-medium"
              >
                <MessageSquare className="h-3.5 w-3.5 text-primary" />
                <span>New Chat Session</span>
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              {CLI_PRESETS.map((preset) => (
                <DropdownMenuItem
                  key={preset.id}
                  onClick={() => {
                    if (onNewCliSession) {
                      onNewCliSession(preset.id);
                    }
                  }}
                  className="text-xs gap-2 cursor-pointer"
                >
                  <PresetIcon preset={preset.id} className="h-3.5 w-3.5" />
                  <span>{preset.label}</span>
                </DropdownMenuItem>
              ))}

              <DropdownMenuSeparator />

              <DropdownMenuItem
                onClick={() => {
                  if (onNewTerminal) {
                    onNewTerminal();
                  } else if (onNewSession) {
                    onNewSession();
                  }
                }}
                className="text-xs gap-2 cursor-pointer"
              >
                <SquareTerminal className="h-3.5 w-3.5" />
                <span>New Terminal</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Action icons */}
        <div className="flex items-center gap-1 text-muted-foreground">
          {/* Restart process */}
          {onRestartProcess && (
            <button
              type="button"
              onClick={handleStartProcess}
              className="h-6 w-6 rounded-md hover:bg-accent hover:text-foreground transition-colors flex items-center justify-center cursor-pointer text-muted-foreground"
              title="Restart session"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Del icon: Closes / Deletes active session tab */}
          {onCloseSession && (
            <button
              type="button"
              onClick={() => handleCloseSessionTab(activeSessId)}
              className="h-6 w-6 rounded-md hover:bg-destructive/10 hover:text-destructive transition-colors flex items-center justify-center cursor-pointer text-muted-foreground"
              title="Delete session"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Terminal Viewport */}
      <div
        className="flex-1 flex flex-col relative overflow-hidden bg-background cursor-text"
        onClick={() => setFocusTrigger(Date.now())}
      >
        {isRemoteSession ? (
          /* Plain-text renderer for mobile/remote — clean scrollable text, no ANSI garbling */
          <div
            ref={mobileScrollRef}
            className="flex-1 overflow-y-auto overflow-x-hidden font-mono text-[13px] leading-6 p-3 select-text"
            style={{ minHeight: 0 }}
          >
            {mobileLines.length === 0 && (
              <span className="text-muted-foreground/50 text-xs italic">Waiting for session output...</span>
            )}
            {mobileLines.map((line, i) => {
              const isInput = line.startsWith("❯ ") || line === ">" || line.startsWith("> ");
              const isError = /\b(error|failed|ERR!|ENOENT|EACCES)/i.test(line);
              const isSuccess = /\b(done|success|passed|ready|✓)/i.test(line);
              return (
                <div
                  key={i}
                  className={cn(
                    "break-all whitespace-pre-wrap leading-6 max-w-full",
                    isInput
                      ? "text-sky-400 font-semibold"
                      : isError
                        ? "text-red-400"
                        : isSuccess
                          ? "text-emerald-400"
                          : "text-foreground"
                  )}
                >
                  {line}
                </div>
              );
            })}
          </div>
        ) : (
          /* xterm.js for local Tauri PTY sessions */
          <div
            ref={termContainerRef}
            className="flex-1"
            style={{ minHeight: 0, height: '100%', overflow: 'hidden', position: 'relative' }}
          />
        )}
      </div>

      {/* Bottom Area: Virtual Keyboard Accessories & Mobile Quick Input */}
      <div className="shrink-0 pb-3 pt-2 bg-gradient-to-t from-background via-background to-transparent px-4 space-y-2">
        <MobileKeyboardAccessory
          onInsertKey={(key) => {
            handleKeyAccessory(key);
            setFocusTrigger(Date.now());
          }}
        />

        <MobileMessageInput
          value={inputCommand}
          onChange={setInputCommand}
          placeholder={currentCli ? `Ask ${sessionName.split(" ")[0]} or run command...` : "Run terminal command..."}
          onSend={handleExecute}
          selectedRunner={currentCli}
          selectedRunnerLabel={currentCli}
          selectedModelName={liveModel}
          modelSelectorNode={cliModelSelectorNode}
          autoFocus={true}
          focusTrigger={focusTrigger}
          sending={isAgentExecuting}
          onStop={handleStopAgent}
        />
      </div>
    </div>
  );
}
