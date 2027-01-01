import { useState, useMemo } from "react";
import { Brain, Check, ChevronDown, X } from "lucide-react";
import { PresetIcon } from "@/components/PresetIcon";
import { ProviderIcon } from "@/components/ProviderIcon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CLI_MODELS,
  getCliModelDisplayName,
  getSupportedEffortsForCliModel,
  getCliRunnerLabel,
} from "@/lib/cli-models";
import { cn } from "@/lib/utils";

export interface CliModelPickerProps {
  cli: string;
  model: string;
  onSelectModel: (modelId: string) => void;
  effort?: string;
  onSelectEffort?: (effort: string) => void;
  className?: string;
  size?: "sm" | "xs";
}

export function CliModelPicker({
  cli,
  model,
  onSelectModel,
  effort = "Medium",
  onSelectEffort,
  className,
  size = "sm",
}: CliModelPickerProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [customInput, setCustomInput] = useState(false);
  const [customValue, setCustomValue] = useState("");

  const c = (cli || "claude").toLowerCase();
  const models = useMemo(() => {
    return CLI_MODELS[c] || (c === "agy" ? CLI_MODELS.antigravity : []) || [];
  }, [c]);

  const cliLabel = useMemo(() => getCliRunnerLabel(c), [c]);
  const modelDisplayName = useMemo(() => getCliModelDisplayName(c, model), [c, model]);
  const supportedEfforts = useMemo(() => getSupportedEffortsForCliModel(c, model), [c, model]);

  const handlePick = (mId: string) => {
    onSelectModel(mId);
    setMenuOpen(false);
    setCustomInput(false);
    const effs = getSupportedEffortsForCliModel(c, mId);
    if (effs.length > 0 && onSelectEffort) {
      if (!effs.some((e) => e.toLowerCase() === (effort || "").toLowerCase())) {
        onSelectEffort(effs.includes("High") ? "High" : effs[0]);
      }
    }
  };

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      {/* CLI Model selector */}
      {customInput ? (
        <div className="flex items-center gap-1">
          <input
            autoFocus
            value={customValue}
            onChange={(e) => setCustomValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && customValue.trim()) {
                handlePick(customValue.trim());
              }
            }}
            placeholder="custom model id"
            className="h-8 w-36 rounded-md border border-input bg-background px-2 font-mono text-xs focus:outline-none"
          />
          <Button
            size="sm"
            className="h-8 px-2 text-xs"
            onClick={() => customValue.trim() && handlePick(customValue.trim())}
          >
            Set
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground"
            onClick={() => setCustomInput(false)}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : (
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size={size === "xs" ? "sm" : "sm"}
              className="h-8 gap-1.5 font-normal max-w-[220px] justify-between"
              title={`CLI: ${cliLabel} • Model: ${modelDisplayName}`}
            >
              <div className="flex items-center gap-1.5 truncate min-w-0">
                <ProviderIcon provider={c} model={model} size={14} className="h-3.5 w-3.5 shrink-0 opacity-70" />
                <span className="truncate font-mono text-xs">{modelDisplayName || "Select model"}</span>
              </div>
              <ChevronDown className="h-3 w-3 opacity-40 shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56 p-1">
            <div className="flex items-center gap-1.5 border-b border-border/50 px-2 py-1.5 text-[11px] font-semibold text-foreground mb-1">
              <PresetIcon preset={c} className="h-3.5 w-3.5 shrink-0" />
              <span>{cliLabel} Models</span>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-0.5">
              {models.map((m) => {
                const isSelected =
                  m.id.toLowerCase() === (model || "").toLowerCase() ||
                  m.id.toLowerCase() === (model || "").replace(/^(google|anthropic|openai|xai)\//i, "").toLowerCase();
                return (
                  <DropdownMenuItem
                    key={m.id}
                    onClick={() => handlePick(m.id)}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs font-mono cursor-pointer transition-colors",
                      isSelected
                        ? "bg-accent text-accent-foreground font-medium"
                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ProviderIcon provider={c} model={m.id} size={14} className="h-3.5 w-3.5 shrink-0 opacity-80" />
                      <span className="truncate">{m.name}</span>
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                  </DropdownMenuItem>
                );
              })}
            </div>
            <div className="border-t border-border/50 pt-1 mt-1">
              <DropdownMenuItem
                onClick={() => {
                  setCustomValue(model);
                  setCustomInput(true);
                  setMenuOpen(false);
                }}
                className="text-xs text-muted-foreground font-mono"
              >
                + Custom model id…
              </DropdownMenuItem>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {/* Effort selector for this CLI model */}
      {supportedEfforts.length > 0 && onSelectEffort && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="h-8 gap-1.5 font-normal capitalize">
              <Brain className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{`Effort: ${effort || supportedEfforts[0]}`}</span>
              <ChevronDown className="h-3 w-3 opacity-40 ml-0.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {supportedEfforts.map((eff) => {
              const isSelected = (effort || "").toLowerCase() === eff.toLowerCase();
              return (
                <DropdownMenuItem
                  key={eff}
                  onClick={() => onSelectEffort(eff)}
                  className="flex items-center justify-between text-xs gap-3 font-sans"
                >
                  <span>{eff}</span>
                  {isSelected && <Check className="h-3.5 w-3.5 text-primary" />}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
