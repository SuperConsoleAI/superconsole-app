import { type ReactNode, useEffect, useMemo, useState, useRef } from "react";
import { Check, ChevronDown, FileDiff, Folder, GitBranch, SquareTerminal } from "lucide-react";
import { api, type Workspace } from "@/lib/api";
import { useWorkspaces } from "@/lib/workspace-context";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  CLI_MODELS,
  type CliModelEntry,
  getCliModelDisplayName,
  getCliRunnerLabel,
  getDefaultModelForCli,
  getSupportedEffortsForCliModel,
} from "@/lib/cli-models";

function fmtK(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return `${n}`;
}

interface StatusFooterProps {
  workspace: Workspace;
  onOpenFiles: () => void;
  // Re-fetch git stats when this changes (e.g. message count).
  refreshKey?: number | string;
  context?: number;
  contextLimit?: number;
  tokens?: number;
  cost?: number;
  leftExtra?: ReactNode;
  cli?: string;
  cliModel?: string;
  cliEffort?: string;
  onModelChange?: (model: string) => void;
  onEffortChange?: (effort: string) => void;
}

export function StatusFooter({
  workspace,
  onOpenFiles,
  refreshKey,
  context = 0,
  contextLimit = 0,
  tokens = 0,
  cost = 0,
  leftExtra,
  cli,
  cliModel,
  cliEffort,
  onModelChange,
  onEffortChange,
}: StatusFooterProps) {
  const { activeWorktreeByWs } = useWorkspaces();
  const currentWorktree = activeWorktreeByWs[workspace.id];

  const [git, setGit] = useState<{
    branch: string | null;
    insertions: number;
    deletions: number;
  }>({ branch: null, insertions: 0, deletions: 0 });

  const [model, setModel] = useState<string>(() => {
    return (
      cliModel ||
      getDefaultModelForCli(cli, workspace.default_model) ||
      ""
    );
  });

  const [effort, setEffort] = useState<string>(() => {
    return cliEffort || "Low";
  });

  const isAiCli = Boolean(
    cli &&
    cli !== "shell" &&
    cli !== "bash" &&
    cli !== "zsh" &&
    cli !== "file" &&
    cli !== "browser" &&
    cli !== "chat"
  );

  useEffect(() => {
    if (cliModel) {
      setModel(cliModel);
    } else if (cli) {
      setModel(getDefaultModelForCli(cli, workspace.default_model) || "");
    }
  }, [cliModel, cli, workspace.default_model]);

  useEffect(() => {
    if (cliEffort) {
      setEffort(cliEffort);
    }
  }, [cliEffort]);

  // Dynamic models and efforts loaded from CLI in real-time
  const [liveModels, setLiveModels] = useState<CliModelEntry[] | null>(null);
  const [liveEfforts, setLiveEfforts] = useState<string[] | null>(null);
  const lastUserActionRef = useRef<number>(0);

  // Load active model & effort from the CLI's native settings (e.g. agy settings.json, codex config.toml)
  useEffect(() => {
    if (!cli || !isAiCli) {
      setLiveModels(null);
      setLiveEfforts(null);
      return;
    }

    let isMounted = true;
    const fetchConfig = () => {
      api
        .getCliConfig(cli)
        .then((cfg) => {
          if (!isMounted) return;
          if (cfg.models && cfg.models.length > 0) {
            setLiveModels(
              cfg.models.map((m) => ({
                id: m.id,
                name: m.name,
                contextWindow: m.context_window,
                supports_reasoning: m.supports_reasoning,
              }))
            );
          } else {
            setLiveModels(null);
          }

          // Only apply polled model & effort to local state if the user hasn't made a manual change in the last 3.5 seconds
          if (Date.now() - lastUserActionRef.current > 3500) {
            if (cfg.model) {
              setModel(cfg.model);
            }
            if (cfg.effort) {
              setEffort(cfg.effort);
            }
          }
          if (cfg.supported_efforts) {
            setLiveEfforts(cfg.supported_efforts);
          } else {
            setLiveEfforts(null);
          }
        })
        .catch(() => {});
    };

    fetchConfig();
    const interval = setInterval(fetchConfig, 2500);
    const onFocus = () => fetchConfig();
    window.addEventListener("focus", onFocus);

    const onConfigChange = (e: any) => {
      if (e.detail?.cli && e.detail.cli.toLowerCase() === cli?.toLowerCase()) {
        if (e.detail.model) setModel(e.detail.model);
        if (e.detail.effort) setEffort(e.detail.effort);
      }
    };
    window.addEventListener("cli-config-changed", onConfigChange);

    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("cli-config-changed", onConfigChange);
    };
  }, [cli, isAiCli]);

  const modelsForCli = useMemo(() => {
    if (liveModels && liveModels.length > 0) return liveModels;
    if (!cli) return [];
    const c = cli.toLowerCase();
    return CLI_MODELS[c] || (c === "agy" ? CLI_MODELS.antigravity : []) || [];
  }, [cli, liveModels]);

  const cliLabel = useMemo(() => getCliRunnerLabel(cli), [cli]);
  const modelDisplayName = useMemo(() => getCliModelDisplayName(cli, model), [cli, model]);

  const supportedEfforts = useMemo(() => {
    if (liveEfforts && liveEfforts.length > 0) return liveEfforts;
    return getSupportedEffortsForCliModel(cli, model);
  }, [cli, model, liveEfforts]);

  const handleSelectModel = async (modelId: string) => {
    lastUserActionRef.current = Date.now();
    setModel(modelId);
    onModelChange?.(modelId);
    const effs = getSupportedEffortsForCliModel(cli, modelId);
    setLiveEfforts(effs);
    let targetEffort = effort;
    if (effs.length > 0 && !effs.some((e) => e.toLowerCase() === effort.toLowerCase())) {
      targetEffort = effs.includes("High") ? "High" : effs[0];
      setEffort(targetEffort);
      onEffortChange?.(targetEffort);
    }
    if (cli) {
      try {
        await api.updateCliConfig(cli, modelId, targetEffort);
      } catch (err) {
        console.error("Failed to update CLI config:", err);
      }
      window.dispatchEvent(
        new CustomEvent("cli-config-changed", {
          detail: { cli, model: modelId, effort: targetEffort },
        })
      );
    }
    api
      .updateWorkspace(workspace.id, {
        defaultRunMode: workspace.default_run_mode,
        defaultCli: workspace.default_cli,
        defaultProvider: workspace.default_provider,
        defaultModel: modelId,
        scriptSetup: workspace.script_setup || "",
        scriptRun: workspace.script_run || "",
        scriptTeardown: workspace.script_teardown || "",
        scriptAutoRun: workspace.script_auto_run || false,
        repoUrl: workspace.repo_url || "",
        description: workspace.description || "",
        tagline: workspace.tagline || null,
        details: workspace.details || null,
        logoUrl: workspace.logo_url || null,
        imageUrl: workspace.image_url || null,
        slider:
          typeof workspace.slider === "string"
            ? workspace.slider
            : JSON.stringify(workspace.slider ?? []),
      })
      .catch(() => {});
  };

  const handleSelectEffort = async (eff: string) => {
    lastUserActionRef.current = Date.now();
    setEffort(eff);
    onEffortChange?.(eff);
    if (cli) {
      try {
        await api.updateCliConfig(cli, model, eff);
      } catch (err) {
        console.error("Failed to update CLI config:", err);
      }
      window.dispatchEvent(
        new CustomEvent("cli-config-changed", {
          detail: { cli, model, effort: eff },
        })
      );
    }
  };

  useEffect(() => {
    api
      .gitInfo(workspace.id, currentWorktree)
      .then((data) => {
        setGit(data || { branch: null, insertions: 0, deletions: 0 });
      })
      .catch(() => setGit({ branch: null, insertions: 0, deletions: 0 }));
  }, [workspace.id, currentWorktree, refreshKey]);

  return (
    <div className="flex shrink-0 flex-nowrap items-center justify-between gap-x-3 gap-y-1 overflow-x-auto no-scrollbar whitespace-nowrap px-3 pb-2 pt-1.5 text-[10px] text-muted-foreground md:flex-wrap md:overflow-visible">
      <div className="flex shrink-0 md:min-w-0 items-center gap-1.5">
        {leftExtra}
        <span
          className="flex shrink-0 items-center gap-1.5 rounded border px-1.5 py-0.5"
          title="Uncommitted changes vs HEAD"
        >
          <FileDiff className="h-3 w-3" />
          <span className="text-emerald-500">+{git?.insertions ?? 0}</span>
          <span className="text-red-500">-{git?.deletions ?? 0}</span>
        </span>
        <button
          className="flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 hover:text-foreground"
          title="Toggle files panel"
          onClick={onOpenFiles}
        >
          <Folder className="h-3 w-3" />
          File explorer
        </button>

        {/* Current CLI Model Chip */}
        {isAiCli ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="flex shrink-0 items-center gap-1.5 rounded border border-border/70 bg-transparent px-1.5 py-0.5 text-[10px] text-muted-foreground transition-all hover:border-border hover:bg-accent/30 hover:text-foreground focus:outline-none"
                title={`CLI Runner: ${cliLabel} • Current Model: ${modelDisplayName} (click to change)`}
              >
                <PresetIcon preset={cli!} className="h-3 w-3 shrink-0 opacity-60" />
                <span className="text-muted-foreground font-normal">{cliLabel}</span>
                <span className="opacity-30">·</span>
                <ProviderIcon provider={cli} model={model} size={11} className="h-3 w-3 shrink-0 opacity-60" />
                <span className="max-w-[130px] truncate font-mono text-[10px] text-muted-foreground">
                  {modelDisplayName}
                </span>
                <ChevronDown className="h-2.5 w-2.5 shrink-0 opacity-40" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="top"
              align="start"
              className="w-56 rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-xl"
            >
              <div className="flex items-center gap-2 border-b border-border/50 px-2 py-1.5 text-[11px] font-semibold text-foreground mb-1">
                <PresetIcon preset={cli!} className="h-3.5 w-3.5 shrink-0" />
                <span>{cliLabel} Models</span>
              </div>
              <div className="max-h-60 overflow-y-auto space-y-0.5">
                {modelsForCli.length > 0 ? (
                  modelsForCli.map((m) => {
                    const isSelected =
                      m.id.toLowerCase() === model.toLowerCase() ||
                      m.id.toLowerCase() === model.replace(/^(google|anthropic|openai|xai)\//i, "").toLowerCase();
                    return (
                      <DropdownMenuItem
                        key={m.id}
                        onClick={() => handleSelectModel(m.id)}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs font-mono cursor-pointer transition-colors",
                          isSelected
                            ? "bg-accent text-accent-foreground font-medium"
                            : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                        )}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ProviderIcon provider={cli} model={m.id} size={13} className="h-3.5 w-3.5 shrink-0 opacity-80" />
                          <span className="truncate">{m.name}</span>
                        </div>
                        {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                      </DropdownMenuItem>
                    );
                  })
                ) : (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground font-mono">
                    {modelDisplayName || "Default"}
                  </div>
                )}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : cli === "shell" ? (
          <span
            className="flex shrink-0 items-center gap-1 rounded border border-border/70 px-1.5 py-0.5 text-[10px] text-muted-foreground"
            title="Terminal Shell Session"
          >
            <SquareTerminal className="h-3 w-3 shrink-0" />
            <span>Terminal</span>
          </span>
        ) : null}

        {/* Current Reasoning Effort Chip */}
        {isAiCli && supportedEfforts.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="flex shrink-0 items-center gap-1 rounded border border-border/70 bg-transparent px-1.5 py-0.5 text-[10px] text-muted-foreground transition-all hover:border-border hover:bg-accent/30 hover:text-foreground focus:outline-none"
                title={`Reasoning effort: ${effort} (click to change)`}
              >
                <span className="font-mono text-muted-foreground">{effort}</span>
                <ChevronDown className="h-2.5 w-2.5 shrink-0 opacity-50" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="top"
              align="start"
              className="w-40 rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-xl"
            >
              <div className="flex items-center gap-1.5 border-b border-border/50 px-2 py-1 text-[11px] font-semibold text-foreground mb-1">
                <span>Reasoning Effort</span>
              </div>
              <div className="space-y-0.5">
                {supportedEfforts.map((eff) => {
                  const isSelected = eff.toLowerCase() === effort.toLowerCase();
                  return (
                    <DropdownMenuItem
                      key={eff}
                      onClick={() => handleSelectEffort(eff)}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs font-mono cursor-pointer transition-colors",
                        isSelected
                          ? "bg-accent text-accent-foreground font-medium"
                          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                      )}
                    >
                      <span>{eff}</span>
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                    </DropdownMenuItem>
                  );
                })}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="flex shrink-0 md:min-w-0 items-center gap-1.5">
        {context > 0 && (() => {
          if (contextLimit > 0) {
            const usagePct = Math.round((context / contextLimit) * 100);
            return (
              <span
                className={`shrink-0 rounded border px-1.5 py-0.5 tabular-nums ${
                  usagePct > 70 ? "text-amber-500" : "text-muted-foreground"
                }`}
                title={`Context window: ${usagePct}% used (${context.toLocaleString()} / ${contextLimit.toLocaleString()} tokens)`}
              >
                {usagePct}% ctx
              </span>
            );
          }
          return (
            <span className="shrink-0 rounded border px-1.5 py-0.5" title="Current context window usage">
              ctx {fmtK(context)}
            </span>
          );
        })()}
        {tokens > 0 && (
          <span
            className="shrink-0 rounded border px-1.5 py-0.5"
            title="Session total tokens and estimated cost"
          >
            {fmtK(tokens)} tok · ${cost.toFixed(4)}
          </span>
        )}
        <button
          className="flex shrink-0 md:min-w-0 items-center gap-1 rounded border px-1.5 py-0.5 hover:text-foreground"
          title={currentWorktree || workspace.path}
          onClick={() => api.revealWorkspaceDir(currentWorktree || workspace.path).catch(() => {})}
        >
          <Folder className="h-3 w-3 shrink-0" />
          <span className="md:truncate font-mono">
            {currentWorktree
              ? `~/${currentWorktree.split(/[/\\]/).filter(Boolean).pop()}`
              : `~/${workspace.name}`}
          </span>
        </button>
        <span className="flex shrink-0 md:min-w-0 items-center gap-1 rounded border px-1.5 py-0.5">
          <GitBranch className="h-3 w-3 shrink-0" />
          <span className="md:truncate">{git?.branch ?? "no branch"}</span>
        </span>
      </div>
    </div>
  );
}
