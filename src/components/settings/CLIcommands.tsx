/**
 * CliAgentsSection — Multi-tier CLI Agents & Runners configuration (Project, Org, Account).
 * Allows users to predefine launch command, prompt args, resume args, default model,
 * reasoning effort, prompt transport, hooks, order_index, and environment per CLI agent.
 * Cascades with 3-level fallback: Project -> Org -> Account -> Bundled Defaults.
 */
import { useEffect, useMemo, useState } from "react";
import {
  RotateCcw,
  Search,
  Check,
  AlertCircle,
  HelpCircle,
  Sparkles,
  GripVertical,
  ChevronDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProviderIcon } from "@/components/ProviderIcon";
import { PresetIcon } from "@/components/PresetIcon";
import { Toggle } from "@/components/settings/profile";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  api,
  type CliRunnerConfig,
  type CliConfigInfo,
} from "@/lib/api";
import {
  CLI_MODELS,
  getCliRunnerLabel,
  getCliModelDisplayName,
  getSupportedEffortsForCliModel,
} from "@/lib/cli-models";
import { cn } from "@/lib/utils";

export interface BundledCliSpec {
  id: string;
  label: string;
  description: string;
  command: string;
  promptArgs?: string;
  resumeArgs?: string;
  forkArgs?: string;
  promptTransport: "argv" | "stdin";
  hooksEnabled: boolean;
  defaultModel?: string;
  defaultEffort?: string;
}

export const BUNDLED_CLI_AGENTS: BundledCliSpec[] = [
  {
    id: "claude",
    label: "Claude",
    description: "Anthropic's coding agent for reading code, editing files, and running terminal workflows.",
    command: "claude --dangerously-skip-permissions",
    promptArgs: "--prompt",
    resumeArgs: "--resume",
    forkArgs: "--resume '{sessionId}' --fork-session",
    promptTransport: "argv",
    hooksEnabled: true,
    defaultModel: "sonnet-5.5",
    defaultEffort: "high",
  },
  {
    id: "amp",
    label: "Amp",
    description: "High-throughput streaming codebase editor and iterative development engine.",
    command: "amp",
    promptArgs: "--prompt",
    resumeArgs: "--resume",
    promptTransport: "argv",
    hooksEnabled: true,
  },
  {
    id: "codex",
    label: "Codex",
    description: "Lightweight coding agent by OpenAI for fast edits and code search.",
    command: "codex",
    promptArgs: "--prompt",
    resumeArgs: "resume",
    forkArgs: "resume '{sessionId}' --fork",
    promptTransport: "argv",
    hooksEnabled: true,
    defaultModel: "o3-mini",
    defaultEffort: "medium",
  },
  {
    id: "mastracode",
    label: "Mastracode",
    description: "Mastra AI terminal development harness and workflow builder.",
    command: "mastra",
    promptTransport: "argv",
    hooksEnabled: true,
  },
  {
    id: "opencode",
    label: "OpenCode",
    description: "Open source terminal coding agent with multi-provider fallback.",
    command: "opencode",
    promptArgs: "--prompt",
    resumeArgs: "--resume",
    promptTransport: "argv",
    hooksEnabled: true,
  },
  {
    id: "oh-my-pi",
    label: "Oh My Pi",
    description: "Extensible Pi agent terminal shell harness with custom tool hooks.",
    command: "oh-my-pi",
    promptTransport: "argv",
    hooksEnabled: true,
  },
  {
    id: "pi",
    label: "Pi",
    description: "Inflection Pi conversational and coding assistant.",
    command: "pi",
    promptTransport: "argv",
    hooksEnabled: true,
  },
  {
    id: "copilot",
    label: "Copilot",
    description: "GitHub Copilot CLI for repository workflows and suggestions.",
    command: "github-copilot-cli",
    promptArgs: "-p",
    promptTransport: "argv",
    hooksEnabled: true,
  },
  {
    id: "vibe",
    label: "Mistral Vibe",
    description: "Mistral AI coding agent with code synthesis and lint fixing.",
    command: "vibe",
    promptTransport: "argv",
    hooksEnabled: true,
    defaultModel: "codestral-latest",
  },
  {
    id: "kimi",
    label: "Kimi Code",
    description: "Moonshot Kimi AI coding agent with long-context memory.",
    command: "kimi",
    promptTransport: "argv",
    hooksEnabled: true,
    defaultModel: "moonshot-v1-128k",
  },
  {
    id: "grok",
    label: "Grok",
    description: "xAI Grok Build terminal agent for deep reasoning and code generation.",
    command: "grok",
    promptArgs: "--prompt",
    resumeArgs: "--resume",
    promptTransport: "argv",
    hooksEnabled: true,
    defaultModel: "grok-2",
  },
  {
    id: "cursor",
    label: "Cursor Agent",
    description: "Fast terminal-based background agent for multi-file workspace changes.",
    command: "cursor",
    promptArgs: "--prompt",
    resumeArgs: "--resume",
    promptTransport: "argv",
    hooksEnabled: true,
  },
  {
    id: "droid",
    label: "Droid",
    description: "Factory's Droid software engineering agent.",
    command: "droid",
    promptArgs: "--prompt",
    resumeArgs: "--resume",
    forkArgs: "--resume '{sessionId}' --fork",
    promptTransport: "argv",
    hooksEnabled: true,
    defaultModel: "claude-3-7-sonnet",
  },
  {
    id: "polygraph",
    label: "Polygraph",
    description: "Polygraph code analysis, security auditing, and test generation.",
    command: "polygraph",
    promptTransport: "argv",
    hooksEnabled: true,
  },
  {
    id: "kiro",
    label: "Kiro",
    description: "Kiro automated testing, debugging, and terminal runner.",
    command: "kiro",
    promptTransport: "argv",
    hooksEnabled: true,
  },
  {
    id: "antigravity",
    label: "Antigravity",
    description: "Google DeepMind's advanced agentic coding system.",
    command: "agy",
    promptArgs: "-p",
    resumeArgs: "--conversation={sessionId}",
    forkArgs: "--conversation={sessionId} --fork",
    promptTransport: "argv",
    hooksEnabled: true,
    defaultModel: "gemini-3.8-flash",
    defaultEffort: "high",
  },
  {
    id: "fx",
    label: "fx",
    description: "Terminal function caller, data pipeline transformer, and workflow agent.",
    command: "fx",
    promptTransport: "argv",
    hooksEnabled: true,
  },
  {
    id: "hermes",
    label: "Hermes",
    description: "Hermes terminal assistant and autonomous coding runner.",
    command: "hermes",
    promptTransport: "argv",
    hooksEnabled: true,
  },
  {
    id: "muse",
    label: "Muse Code",
    description: "Muse coding companion for architecture planning and software design.",
    command: "muse",
    promptTransport: "argv",
    hooksEnabled: true,
  },
  {
    id: "devin",
    label: "Devin",
    description: "Cognition Devin terminal harness for autonomous engineering tasks.",
    command: "devin",
    promptTransport: "argv",
    hooksEnabled: true,
  },
  {
    id: "ufo",
    label: "UFO",
    description: "Microsoft UFO UI and terminal workflow automation harness.",
    command: "ufo",
    promptTransport: "argv",
    hooksEnabled: true,
  },
];

interface CliAgentsSectionProps {
  scope: "project" | "org" | "account";
  scopeId: string;
  scopeName?: string;
  description?: string;
}

export function CLIcommands({
  scope,
  scopeId,
  scopeName,
  description: _description,
}: CliAgentsSectionProps) {
  const [filterText, setFilterText] = useState("");
  const [selectedCliId, setSelectedCliId] = useState<string>("claude");
  const [savedConfigs, setSavedConfigs] = useState<Record<string, CliRunnerConfig>>({});
  const [agentOrder, setAgentOrder] = useState<string[]>(() =>
    BUNDLED_CLI_AGENTS.map((b) => b.id)
  );
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live CLI info from system (available models & efforts)
  const [cliInfoCache, setCliInfoCache] = useState<Record<string, CliConfigInfo>>({});

  // Active form state
  const [label, setLabel] = useState("");
  const [model, setModel] = useState("");
  const [effort, setEffort] = useState("");
  const [command, setCommand] = useState("");
  const [promptArgs, setPromptArgs] = useState("");
  const [resumeArgs, setResumeArgs] = useState("");
  const [forkArgs, setForkArgs] = useState("");
  const [promptTransport, setPromptTransport] = useState<"argv" | "stdin">("argv");
  const [hooksEnabled, setHooksEnabled] = useState(true);
  const [extraEnv, setExtraEnv] = useState("");
  const [customArgs, setCustomArgs] = useState("");
  const [isEnabled, setIsEnabled] = useState(true);

  // Load configs for this scope
  const loadConfigs = async () => {
    if (!scopeId) return;
    try {
      const list = await api.listCliRunnerConfigs(scope, scopeId);
      const map: Record<string, CliRunnerConfig> = {};
      for (const item of list) {
        map[item.cli.toLowerCase()] = item;
      }
      setSavedConfigs(map);

      // Order agents by order_index if available
      const ordered = [...BUNDLED_CLI_AGENTS].sort((a, b) => {
        const orderA = map[a.id.toLowerCase()]?.order_index ?? 999;
        const orderB = map[b.id.toLowerCase()]?.order_index ?? 999;
        if (orderA !== orderB) return orderA - orderB;
        return 0;
      });
      setAgentOrder(ordered.map((a) => a.id));
    } catch (e: any) {
      console.error("Failed to load CLI agent configs:", e);
      setErrorMsg(typeof e === "string" ? e : e?.message || "Failed to load configs");
    }
  };

  useEffect(() => {
    loadConfigs();
  }, [scope, scopeId]);

  // Load CLI metadata (models) for selected CLI
  useEffect(() => {
    if (!selectedCliId) return;
    if (!cliInfoCache[selectedCliId]) {
      api
        .getCliConfig(selectedCliId)
        .then((info) => {
          if (info) {
            setCliInfoCache((prev) => ({ ...prev, [selectedCliId]: info }));
          }
        })
        .catch(() => {
          /* ignore unsupported cli metadata */
        });
    }
  }, [selectedCliId, cliInfoCache]);

  const bundledSpec = useMemo(
    () => BUNDLED_CLI_AGENTS.find((b) => b.id.toLowerCase() === selectedCliId.toLowerCase()),
    [selectedCliId]
  );

  const currentSaved = savedConfigs[selectedCliId.toLowerCase()];

  // Sync form when selected CLI or savedConfigs change
  useEffect(() => {
    if (currentSaved) {
      setLabel(currentSaved.label || bundledSpec?.label || selectedCliId);
      setModel(currentSaved.model || bundledSpec?.defaultModel || "");
      setEffort(currentSaved.effort || bundledSpec?.defaultEffort || "");
      setCommand(currentSaved.command || bundledSpec?.command || selectedCliId);
      setPromptArgs(currentSaved.prompt_args ?? (bundledSpec?.promptArgs || ""));
      setResumeArgs(currentSaved.resume_args ?? (bundledSpec?.resumeArgs || ""));
      setForkArgs(currentSaved.fork_args ?? (bundledSpec?.forkArgs || ""));
      setPromptTransport(
        (currentSaved.prompt_transport as "argv" | "stdin") ||
          bundledSpec?.promptTransport ||
          "argv"
      );
      setHooksEnabled(currentSaved.hooks_enabled ?? (bundledSpec?.hooksEnabled ?? true));
      setExtraEnv(currentSaved.extra_env || "");
      setCustomArgs(currentSaved.custom_args || "");
      setIsEnabled(currentSaved.is_enabled ?? true);
    } else if (bundledSpec) {
      setLabel(bundledSpec.label);
      setModel(bundledSpec.defaultModel || "");
      setEffort(bundledSpec.defaultEffort || "");
      setCommand(bundledSpec.command);
      setPromptArgs(bundledSpec.promptArgs || "");
      setResumeArgs(bundledSpec.resumeArgs || "");
      setForkArgs(bundledSpec.forkArgs || "");
      setPromptTransport(bundledSpec.promptTransport);
      setHooksEnabled(bundledSpec.hooksEnabled);
      setExtraEnv("");
      setCustomArgs("");
      setIsEnabled(true);
    } else {
      setLabel(selectedCliId);
      setModel("");
      setEffort("");
      setCommand(selectedCliId);
      setPromptArgs("");
      setResumeArgs("");
      setForkArgs("");
      setPromptTransport("argv");
      setHooksEnabled(true);
      setExtraEnv("");
      setCustomArgs("");
      setIsEnabled(true);
    }
    setSavedSuccess(false);
    setErrorMsg(null);
  }, [selectedCliId, currentSaved, bundledSpec]);

  // Combined models for active CLI (combining live CLI models with canonical cli-models catalogue)
  const modelsForCli: Array<{ id: string; name: string; contextWindow?: number; supports_reasoning?: boolean }> = useMemo(() => {
    const live = cliInfoCache[selectedCliId]?.models;
    if (live && live.length > 0) {
      return live.map((m) => ({
        id: m.id,
        name: m.name,
        contextWindow: m.context_window,
        supports_reasoning: m.supports_reasoning,
      }));
    }
    const c = selectedCliId.toLowerCase();
    const staticList = CLI_MODELS[c] || (c === "agy" ? CLI_MODELS.antigravity : []) || [];
    return staticList;
  }, [selectedCliId, cliInfoCache]);

  const supportedEfforts: string[] = useMemo(() => {
    const live = cliInfoCache[selectedCliId]?.supported_efforts;
    if (live && live.length > 0) return live;
    return getSupportedEffortsForCliModel(selectedCliId, model);
  }, [selectedCliId, model, cliInfoCache]);

  const modelDisplayName = useMemo(
    () => getCliModelDisplayName(selectedCliId, model) || model || "Default",
    [selectedCliId, model]
  );

  const cliRunnerLabel = useMemo(
    () => getCliRunnerLabel(selectedCliId),
    [selectedCliId]
  );

  // Reordering handlers
  const moveAgent = async (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= agentOrder.length) return;

    const nextOrder = [...agentOrder];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIndex, 0, moved);
    setAgentOrder(nextOrder);

    // Persist new order_index for affected agents in this scope
    try {
      for (let i = 0; i < nextOrder.length; i++) {
        const agentId = nextOrder[i].toLowerCase();
        const existing = savedConfigs[agentId];
        if (existing) {
          const updated = { ...existing, order_index: i };
          await api.saveCliRunnerConfig(scope, scopeId, updated);
          setSavedConfigs((prev) => ({ ...prev, [agentId]: updated }));
        }
      }
    } catch (err) {
      console.error("Failed to persist order_index:", err);
    }
  };

  // Handle Save
  const handleSave = async () => {
    if (!scopeId) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const currentOrderIdx = agentOrder.indexOf(selectedCliId);
      const configToSave: CliRunnerConfig = {
        cli: selectedCliId.toLowerCase(),
        label: label.trim() || selectedCliId,
        model: model.trim() || null,
        effort: effort.trim() || null,
        command: command.trim() || selectedCliId,
        prompt_args: promptArgs.trim() || null,
        resume_args: resumeArgs.trim() || null,
        fork_args: forkArgs.trim() || null,
        prompt_transport: promptTransport,
        hooks_enabled: hooksEnabled,
        extra_env: extraEnv.trim() || null,
        custom_args: customArgs.trim() || null,
        order_index: currentOrderIdx >= 0 ? currentOrderIdx : 0,
        is_enabled: isEnabled,
      };

      await api.saveCliRunnerConfig(scope, scopeId, configToSave);
      setSavedConfigs((prev) => ({
        ...prev,
        [selectedCliId.toLowerCase()]: configToSave,
      }));
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2500);
    } catch (e: any) {
      console.error("Failed to save CLI agent config:", e);
      setErrorMsg(typeof e === "string" ? e : e?.message || "Failed to save configuration");
    } finally {
      setSaving(false);
    }
  };

  // Handle Restore Default
  const handleRestoreDefault = async () => {
    if (bundledSpec) {
      setLabel(bundledSpec.label);
      setModel(bundledSpec.defaultModel || "");
      setEffort(bundledSpec.defaultEffort || "");
      setCommand(bundledSpec.command);
      setPromptArgs(bundledSpec.promptArgs || "");
      setResumeArgs(bundledSpec.resumeArgs || "");
      setForkArgs(bundledSpec.forkArgs || "");
      setPromptTransport(bundledSpec.promptTransport);
      setHooksEnabled(bundledSpec.hooksEnabled);
      setExtraEnv("");
      setCustomArgs("");
      setIsEnabled(true);
    }
    if (currentSaved) {
      try {
        await api.deleteCliRunnerConfig(scope, scopeId, selectedCliId);
        setSavedConfigs((prev) => {
          const next = { ...prev };
          delete next[selectedCliId.toLowerCase()];
          return next;
        });
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 2000);
      } catch (e: any) {
        console.error("Failed to reset override:", e);
      }
    }
  };

  // Filter list preserving custom agentOrder
  const orderedAgents = useMemo(() => {
    const list: BundledCliSpec[] = [];
    for (const id of agentOrder) {
      const found = BUNDLED_CLI_AGENTS.find((b) => b.id.toLowerCase() === id.toLowerCase());
      if (found) list.push(found);
    }
    // Append any agents not yet in agentOrder
    for (const b of BUNDLED_CLI_AGENTS) {
      if (!list.some((item) => item.id.toLowerCase() === b.id.toLowerCase())) {
        list.push(b);
      }
    }
    return list;
  }, [agentOrder]);

  const filteredAgents = useMemo(() => {
    const q = filterText.toLowerCase().trim();
    return orderedAgents.filter(
      (b) =>
        !q ||
        b.label.toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q)
    );
  }, [orderedAgents, filterText]);

  const scopeLabel =
    scope === "project"
      ? `Project (${scopeName || "Current Project"})`
      : scope === "org"
      ? `Organization (${scopeName || "Team"})`
      : "Personal Account";

  return (
    <div className="space-y-6">
      {/* Main 2-column container */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 min-h-[560px]">
        {/* Left Sidebar: Filter, Reordering with :: 6-dot icon & List */}
        <div className="md:col-span-4 flex flex-col border border-border/50 rounded-xl bg-card/40 self-start">
          <div className="p-3 border-b border-border/40 space-y-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Filter agents..."
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                className="h-8 pl-8 text-xs bg-background/60"
              />
            </div>
            <div className="flex items-center justify-between px-1 text-[11px] text-muted-foreground">
              <span>{filteredAgents.length} agents</span>
              {currentSaved && (
                <span className="text-emerald-500 font-medium">Overridden in scope</span>
              )}
            </div>
          </div>

          <div className="flex-1 p-1.5 space-y-1">
            {filteredAgents.map((item, index) => {
              const isSelected = selectedCliId.toLowerCase() === item.id.toLowerCase();
              const hasOverride = !!savedConfigs[item.id.toLowerCase()];
              return (
                <div
                  key={item.id}
                  className={cn(
                    "group flex items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium transition-all",
                    isSelected
                      ? "bg-accent text-accent-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                  )}
                >
                  {/* Left: Agent Icon + Label */}
                  <button
                    type="button"
                    onClick={() => setSelectedCliId(item.id)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left select-none focus:outline-none"
                  >
                    <div className="h-4 w-4 shrink-0 flex items-center justify-center">
                      <PresetIcon preset={item.id} className="h-4 w-4" />
                    </div>
                    <span className="truncate">{item.label}</span>
                  </button>

                  {/* Right: Override indicator + Drag / Reorder Handle (:: 6-dot icon) */}
                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    {hasOverride && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0"
                        title="Configured in this scope"
                      />
                    )}
                    <div
                      className="flex items-center gap-0.5 opacity-30 group-hover:opacity-100 transition-opacity"
                      title="Reorder agent"
                    >
                      <div className="hidden group-hover:flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveAgent(index, "up");
                          }}
                          disabled={index === 0}
                          className="rounded p-0.5 hover:bg-accent/80 disabled:opacity-20"
                          title="Move up"
                        >
                          <ArrowUp className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveAgent(index, "down");
                          }}
                          disabled={index === filteredAgents.length - 1}
                          className="rounded p-0.5 hover:bg-accent/80 disabled:opacity-20"
                          title="Move down"
                        >
                          <ArrowDown className="h-2.5 w-2.5" />
                        </button>
                      </div>
                      <GripVertical className="h-3.5 w-3.5 cursor-grab text-muted-foreground" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Pane: Agent Configuration Editor */}
        <div className="md:col-span-8 flex flex-col border border-border/50 rounded-xl bg-card/40 p-6 space-y-6">
          {/* Agent Header */}
          <div className="flex items-start justify-between pb-4 border-b border-border/30">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl border border-border/60 bg-background/80 flex items-center justify-center shadow-xs">
                <PresetIcon preset={selectedCliId} className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-semibold leading-tight flex items-center gap-2">
                  {label || bundledSpec?.label || selectedCliId}
                  {currentSaved && (
                    <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                      Scoped
                    </span>
                  )}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                  {bundledSpec?.description || `Coding agent harness for ${selectedCliId}.`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Enabled</span>
              <Toggle checked={isEnabled} onChange={setIsEnabled} />
            </div>
          </div>

          {/* Form Body */}
          <div className="space-y-5 flex-1">
            {/* Label */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Label</label>
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Agent label"
                className="h-9 text-xs bg-background/50 font-medium"
              />
            </div>

            {/* Predefined Model & Effort using StatusFooter.tsx Dropdown Design */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-border/40 bg-muted/10 p-3.5">
              {/* Model Dropdown matching StatusFooter.tsx */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Sparkles className="h-3 w-3 text-primary" />
                    Pre-set Model
                  </label>
                  <span className="text-[10px] text-muted-foreground">Auto-set before run</span>
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="w-full flex items-center justify-between rounded-md border border-input bg-background/80 px-3 py-1.5 text-xs text-foreground shadow-xs transition-colors hover:bg-accent/40 focus:outline-none"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <ProviderIcon
                          provider={selectedCliId}
                          model={model}
                          size={14}
                          className="h-3.5 w-3.5 shrink-0 opacity-80"
                        />
                        <span className="truncate font-mono text-xs">
                          {modelDisplayName}
                        </span>
                      </div>
                      <ChevronDown className="h-3 w-3 shrink-0 opacity-40 ml-1.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    className="w-64 max-h-64 overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl"
                  >
                    <div className="flex items-center gap-2 border-b border-border/50 px-2 py-1.5 text-[11px] font-semibold text-foreground mb-1">
                      <PresetIcon preset={selectedCliId} className="h-3.5 w-3.5 shrink-0" />
                      <span>{cliRunnerLabel} Models</span>
                    </div>

                    <DropdownMenuItem
                      onClick={() => setModel("")}
                      className={cn(
                        "flex items-center justify-between rounded px-2 py-1.5 text-xs font-mono cursor-pointer",
                        !model ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground"
                      )}
                    >
                      <span>Default / Inherit</span>
                      {!model && <Check className="h-3.5 w-3.5 text-primary" />}
                    </DropdownMenuItem>

                    {modelsForCli.map((m) => {
                      const isSelected =
                        model.toLowerCase() === m.id.toLowerCase() ||
                        model.replace(/^(google|anthropic|openai|xai)\//i, "").toLowerCase() === m.id.toLowerCase();
                      return (
                        <DropdownMenuItem
                          key={m.id}
                          onClick={() => setModel(m.id)}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs font-mono cursor-pointer transition-colors",
                            isSelected
                              ? "bg-accent text-accent-foreground font-medium"
                              : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0 truncate">
                            <ProviderIcon
                              provider={selectedCliId}
                              model={m.id}
                              size={14}
                              className="h-3.5 w-3.5 shrink-0 opacity-80"
                            />
                            <span className="truncate">{m.name}</span>
                          </div>
                          {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {/* Reasoning Effort Dropdown matching StatusFooter.tsx */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-foreground">Reasoning Effort</label>
                  <span className="text-[10px] text-muted-foreground">Thinking budget</span>
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="w-full flex items-center justify-between rounded-md border border-input bg-background/80 px-3 py-1.5 text-xs text-foreground shadow-xs transition-colors hover:bg-accent/40 focus:outline-none capitalize"
                    >
                      <span className="truncate font-mono text-xs">
                        {effort || "Default"}
                      </span>
                      <ChevronDown className="h-3 w-3 shrink-0 opacity-40 ml-1.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    className="w-44 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl"
                  >
                    <div className="flex items-center gap-1.5 border-b border-border/50 px-2 py-1 text-[11px] font-semibold text-foreground mb-1">
                      <span>Reasoning Effort</span>
                    </div>

                    <DropdownMenuItem
                      onClick={() => setEffort("")}
                      className={cn(
                        "flex items-center justify-between rounded px-2 py-1.5 text-xs cursor-pointer capitalize",
                        !effort ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground"
                      )}
                    >
                      <span>Default</span>
                      {!effort && <Check className="h-3.5 w-3.5 text-primary" />}
                    </DropdownMenuItem>

                    {supportedEfforts.map((eff) => {
                      const isSelected = eff.toLowerCase() === effort.toLowerCase();
                      return (
                        <DropdownMenuItem
                          key={eff}
                          onClick={() => setEffort(eff)}
                          className={cn(
                            "flex items-center justify-between rounded px-2 py-1.5 text-xs cursor-pointer capitalize",
                            isSelected
                              ? "bg-accent text-accent-foreground font-medium"
                              : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                          )}
                        >
                          <span>{eff}</span>
                          {isSelected && <Check className="h-3.5 w-3.5 text-primary" />}
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            {/* Launch Group */}
            <div className="space-y-4 pt-1">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Launch</h4>

              {/* Command */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Command</label>
                <p className="text-[11px] text-muted-foreground">Argv used to launch the agent.</p>
                <Input
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                  placeholder="command argv"
                  className="h-9 text-xs font-mono bg-background/60"
                />
              </div>

              {/* Prompt-only args */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Prompt-only args</label>
                <p className="text-[11px] text-muted-foreground">
                  Added only when launching with a prompt — e.g. --, --prompt, -i.
                </p>
                <Input
                  value={promptArgs}
                  onChange={(e) => setPromptArgs(e.target.value)}
                  placeholder="--prompt"
                  className="h-9 text-xs font-mono bg-background/60"
                />
              </div>

              {/* Resume args */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Resume args</label>
                <p className="text-[11px] text-muted-foreground">
                  Used to restore a previous session — the session id is appended after these, e.g. --resume.
                </p>
                <Input
                  value={resumeArgs}
                  onChange={(e) => setResumeArgs(e.target.value)}
                  placeholder="--resume"
                  className="h-9 text-xs font-mono bg-background/60"
                />
              </div>

              {/* Fork args */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Fork args</label>
                <p className="text-[11px] text-muted-foreground">
                  Used to clone a previous session without changing it. Put {"{sessionId}"} where the source id belongs.
                </p>
                <Input
                  value={forkArgs}
                  onChange={(e) => setForkArgs(e.target.value)}
                  placeholder="--resume '{sessionId}' --fork-session"
                  className="h-9 text-xs font-mono bg-background/60"
                />
              </div>

              {/* Prompt transport */}
              <div className="flex items-center justify-between pt-1">
                <div>
                  <label className="text-xs font-medium text-foreground block">Prompt transport</label>
                  <p className="text-[11px] text-muted-foreground">How the prompt is delivered to the process.</p>
                </div>
                <div className="flex items-center rounded-lg border border-border/70 p-0.5 bg-muted/20">
                  <button
                    type="button"
                    onClick={() => setPromptTransport("argv")}
                    className={cn(
                      "px-3 py-1 text-xs font-medium rounded-md transition-all",
                      promptTransport === "argv"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    argv
                  </button>
                  <button
                    type="button"
                    onClick={() => setPromptTransport("stdin")}
                    className={cn(
                      "px-3 py-1 text-xs font-medium rounded-md transition-all",
                      promptTransport === "stdin"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    stdin
                  </button>
                </div>
              </div>

              {/* SuperConsole hooks toggle (Fixed from Superset hooks) */}
              <div className="flex items-center justify-between border-t border-border/30 pt-3">
                <div className="flex items-center gap-1.5">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-medium text-foreground">SuperConsole hooks</span>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <HelpCircle className="h-3 w-3 text-muted-foreground/80 cursor-pointer" />
                        </TooltipTrigger>
                        <TooltipContent>
                          <p className="text-xs max-w-xs">
                            Captures session lifecycle hooks, statuses, and notifications in SuperConsole.
                          </p>
                        </TooltipContent>
                      </Tooltip>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Show status and send notifications for this agent.
                    </p>
                  </div>
                </div>
                <Toggle checked={hooksEnabled} onChange={setHooksEnabled} />
              </div>

              {/* Restore Default */}
              <div className="flex items-center justify-between border-t border-border/30 pt-3">
                <div>
                  <span className="text-xs font-medium text-foreground block">Restore default</span>
                  <p className="text-[11px] text-muted-foreground">
                    Replace this agent's launch settings with the current bundled configuration.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRestoreDefault}
                  className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="h-3 w-3" />
                  Restore
                </Button>
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex items-center justify-between pt-4 border-t border-border/40">
            <div>
              {errorMsg && (
                <div className="flex items-center gap-1.5 text-xs text-destructive">
                  <AlertCircle className="h-3.5 w-3.5" />
                  <span>{errorMsg}</span>
                </div>
              )}
              {savedSuccess && (
                <div className="flex items-center gap-1.5 text-xs text-emerald-500 font-medium">
                  <Check className="h-3.5 w-3.5" />
                  <span>Saved to {scopeLabel}!</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="h-8 px-4 text-xs font-medium gap-1.5"
              >
                {saving ? "Saving..." : "Save Agent Settings"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Re-export aliases for backward compatibility
export { CLIcommands as CliAgentsSection, CLIcommands as CliCommands, CLIcommands as CliRunnersSection };
