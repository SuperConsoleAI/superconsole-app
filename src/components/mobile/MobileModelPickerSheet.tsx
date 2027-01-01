import { useState, useMemo, useEffect, useCallback } from "react";
import {
  Check,
  Sparkles,
  Brain,
  MessageSquare,
  Search,
  Terminal,
  X,
} from "lucide-react";
import { api, type OpenrouterModel, type CliConfigInfo } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useAppleSheetDrag, SheetGrabHandle } from "./MobileBottomSheet";
import { ProviderIcon } from "@/components/ProviderIcon";
import { PresetIcon } from "@/components/PresetIcon";
import {
  formatModelDisplay,
  shortName,
  modelSupportsThinking,
} from "@/components/ChatComposer";
import {
  CLI_MODELS,
  getCliModelDisplayName,
  getSupportedEffortsForCliModel,
  isModelValidForCli,
  getDefaultModelForCli,
} from "@/lib/cli-models";
export { CLI_MODELS };

export interface ModelOption {
  id: string;
  name: string;
  provider: string;
  contextWindow?: string;
  isPopular?: boolean;
}

export interface RunnerOption {
  id: string; // "native-chat" | "antigravity" | "claude" | "codex" | "droid" | "cursor" | "opencode" | "grok" | "warp"
  label: string;
  type: "chat" | "cli";
  description: string;
}

export const RUNNER_OPTIONS: RunnerOption[] = [
  {
    id: "native-chat",
    label: "Native Chat",
    type: "chat",
    description: "Direct conversational AI inside SuperConsole",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    type: "chat",
    description: "Multi-model OpenRouter chat runner",
  },
  {
    id: "antigravity",
    label: "Antigravity",
    type: "cli",
    description: "Google DeepMind's Advanced Agentic CLI",
  },
  {
    id: "claude",
    label: "Claude Code",
    type: "cli",
    description: "Anthropic's agentic CLI for coding workflows",
  },
  {
    id: "codex",
    label: "Codex",
    type: "cli",
    description: "OpenAI's autonomous coding environment",
  },
  {
    id: "droid",
    label: "Droid",
    type: "cli",
    description: "Factory AI autonomous dev droid",
  },
  {
    id: "cursor",
    label: "Cursor",
    type: "cli",
    description: "Cursor terminal and agentic workspace",
  },
  {
    id: "opencode",
    label: "OpenCode",
    type: "cli",
    description: "Open source multi-model CLI coder",
  },
  {
    id: "grok",
    label: "xAI Grok",
    type: "cli",
    description: "xAI Grok autonomous engineering assistant",
  },
  {
    id: "warp",
    label: "Warp",
    type: "cli",
    description: "AI-integrated terminal subagent",
  },
];

export const MOBILE_ALLOWED_VENDORS = [
  "anthropic",
  "google",
  "openai",
  "x-ai",
  "openrouter",
] as const;

export const MOBILE_VENDOR_LABELS: Record<string, string> = {
  anthropic: "Anthropic",
  google: "Gemini",
  openai: "OpenAI",
  "x-ai": "Grok",
  openrouter: "Openrouter",
};

export function detectMobileVendor(modelId: string, modelName?: string): string {
  const m = `${modelId} ${modelName || ""}`.toLowerCase();
  if (m.includes("anthropic") || m.includes("claude") || m.includes("opus") || m.includes("sonnet") || m.includes("haiku")) {
    return "anthropic";
  }
  if (m.includes("openai") || /(^|\/)(gpt|o1|o3|o4|codex)/.test(m)) {
    return "openai";
  }
  if (m.includes("google") || m.includes("gemini") || m.includes("gemma")) {
    return "google";
  }
  if (m.includes("x-ai") || m.includes("grok") || m.includes("xai")) {
    return "x-ai";
  }
  return "openrouter";
}

export function getValidChatDefaultModel(model?: string, fallbackProvider?: string): string {
  if (!model) {
    return fallbackProvider === "anthropic" ? "claude-3-7-sonnet" : "gemini-3.8-flash";
  }
  const m = model.trim().toLowerCase();
  if (m === "opus" || m === "haiku" || m === "sonnet" || m === "default" || m === "auto") {
    return fallbackProvider === "anthropic" ? "claude-3-7-sonnet" : "gemini-3.8-flash";
  }
  return model;
}

const FALLBACK_MODELS: OpenrouterModel[] = [
  // Google Gemini
  { id: "gemini-3.8-flash", name: "Google: Gemini 3.8 Flash", context_length: 1000000, prompt_price: 0.15e-6, completion_price: 0.6e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "gemini-3.7-flash", name: "Google: Gemini 3.7 Flash", context_length: 1000000, prompt_price: 0.15e-6, completion_price: 0.6e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "gemini-3.6-flash", name: "Google: Gemini 3.6 Flash", context_length: 1000000, prompt_price: 0.15e-6, completion_price: 0.6e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "gemini-3.1-pro", name: "Google: Gemini 3.1 Pro", context_length: 1000000, prompt_price: 1.25e-6, completion_price: 5.0e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "gemini-2.5-pro", name: "Google: Gemini 2.5 Pro", context_length: 1000000, prompt_price: 1.25e-6, completion_price: 5.0e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "gemini-2.5-flash", name: "Google: Gemini 2.5 Flash", context_length: 1000000, prompt_price: 0.15e-6, completion_price: 0.6e-6, supports_reasoning: false, created: Date.now() / 1000 },
  { id: "gemini-2.5-flash-lite", name: "Google: Gemini 2.5 Flash Lite", context_length: 1000000, prompt_price: 0.075e-6, completion_price: 0.3e-6, supports_reasoning: false, created: Date.now() / 1000 },

  // Anthropic Claude
  { id: "claude-3-7-sonnet", name: "Anthropic: Claude 3.7 Sonnet", context_length: 200000, prompt_price: 3e-6, completion_price: 15e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "claude-3-5-sonnet", name: "Anthropic: Claude 3.5 Sonnet", context_length: 200000, prompt_price: 3e-6, completion_price: 15e-6, supports_reasoning: false, created: Date.now() / 1000 },
  { id: "claude-sonnet-4-5", name: "Anthropic: Claude Sonnet 5 / 4.5", context_length: 200000, prompt_price: 3e-6, completion_price: 15e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "claude-opus-4-1", name: "Anthropic: Claude Opus 4.1", context_length: 200000, prompt_price: 15e-6, completion_price: 75e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "claude-opus-4-6", name: "Anthropic: Claude Opus 4.6", context_length: 200000, prompt_price: 15e-6, completion_price: 75e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "claude-sonnet-4.6", name: "Anthropic: Claude Sonnet 4.6", context_length: 200000, prompt_price: 3e-6, completion_price: 15e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "claude-3-5-haiku", name: "Anthropic: Claude 3.5 Haiku", context_length: 200000, prompt_price: 0.8e-6, completion_price: 4e-6, supports_reasoning: false, created: Date.now() / 1000 },

  // OpenAI
  { id: "gpt-5", name: "OpenAI: GPT-5", context_length: 128000, prompt_price: 2.5e-6, completion_price: 10e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "gpt-4o", name: "OpenAI: GPT-4o", context_length: 128000, prompt_price: 2.5e-6, completion_price: 10e-6, supports_reasoning: false, created: Date.now() / 1000 },
  { id: "gpt-4o-mini", name: "OpenAI: GPT-4o Mini", context_length: 128000, prompt_price: 0.15e-6, completion_price: 0.6e-6, supports_reasoning: false, created: Date.now() / 1000 },
  { id: "o3", name: "OpenAI: o3", context_length: 200000, prompt_price: 10e-6, completion_price: 40e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "o3-mini", name: "OpenAI: o3-mini", context_length: 200000, prompt_price: 1.1e-6, completion_price: 4.4e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "o1", name: "OpenAI: o1", context_length: 200000, prompt_price: 15e-6, completion_price: 60e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "o1-mini", name: "OpenAI: o1-mini", context_length: 128000, prompt_price: 3e-6, completion_price: 12e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "codex-5-6-sol", name: "OpenAI: Codex 5.6 Sol", context_length: 128000, prompt_price: 2.5e-6, completion_price: 10e-6, supports_reasoning: true, created: Date.now() / 1000 },

  // xAI Grok
  { id: "x-ai/grok-3", name: "xAI: Grok 3", context_length: 131072, prompt_price: 3e-6, completion_price: 15e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "x-ai/grok-3-mini", name: "xAI: Grok 3 Mini", context_length: 131072, prompt_price: 1e-6, completion_price: 5e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "x-ai/grok-3-beta", name: "xAI: Grok 3 Beta", context_length: 131072, prompt_price: 3e-6, completion_price: 15e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "x-ai/grok-2", name: "xAI: Grok 2", context_length: 131072, prompt_price: 2e-6, completion_price: 10e-6, supports_reasoning: false, created: Date.now() / 1000 },
  { id: "x-ai/grok-2-vision", name: "xAI: Grok 2 Vision", context_length: 131072, prompt_price: 2e-6, completion_price: 10e-6, supports_reasoning: false, created: Date.now() / 1000 },
  { id: "grok-3", name: "xAI: Grok 3 (Direct)", context_length: 131072, prompt_price: 3e-6, completion_price: 15e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "grok-3-mini", name: "xAI: Grok 3 Mini (Direct)", context_length: 131072, prompt_price: 1e-6, completion_price: 5e-6, supports_reasoning: true, created: Date.now() / 1000 },

  // OpenRouter & Flagship Open Source
  { id: "deepseek/deepseek-r1", name: "DeepSeek: DeepSeek R1", context_length: 128000, prompt_price: 0.55e-6, completion_price: 2.19e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "deepseek/deepseek-chat", name: "DeepSeek: DeepSeek V3", context_length: 128000, prompt_price: 0.14e-6, completion_price: 0.28e-6, supports_reasoning: false, created: Date.now() / 1000 },
  { id: "meta-llama/llama-3.3-70b-instruct", name: "Meta: Llama 3.3 70B Instruct", context_length: 128000, prompt_price: 0.35e-6, completion_price: 0.4e-6, supports_reasoning: false, created: Date.now() / 1000 },
  { id: "meta-llama/llama-3.1-405b-instruct", name: "Meta: Llama 3.1 405B Instruct", context_length: 128000, prompt_price: 2.5e-6, completion_price: 2.5e-6, supports_reasoning: false, created: Date.now() / 1000 },
  { id: "mistralai/mistral-large-2411", name: "Mistral: Mistral Large 2411", context_length: 128000, prompt_price: 2e-6, completion_price: 6e-6, supports_reasoning: false, created: Date.now() / 1000 },
  { id: "mistralai/codestral-2501", name: "Mistral: Codestral 2501", context_length: 256000, prompt_price: 0.3e-6, completion_price: 0.9e-6, supports_reasoning: false, created: Date.now() / 1000 },
  { id: "qwen/qwen-2.5-coder-32b-instruct", name: "Qwen: Qwen 2.5 Coder 32B", context_length: 128000, prompt_price: 0.2e-6, completion_price: 0.2e-6, supports_reasoning: false, created: Date.now() / 1000 },
  { id: "moonshotai/kimi-k3", name: "Moonshot: Kimi K3", context_length: 200000, prompt_price: 0.6e-6, completion_price: 2.4e-6, supports_reasoning: true, created: Date.now() / 1000 },
  { id: "z-ai/glm-5.3", name: "Zhipu: GLM 5.3", context_length: 128000, prompt_price: 0.5e-6, completion_price: 2.0e-6, supports_reasoning: true, created: Date.now() / 1000 },
];

export interface MobileRunnerAndModelConfig {
  runner: string;
  model: string;
  provider: string;
  effort: string;
  fastMode?: boolean;
}

interface MobileModelPickerSheetProps {
  isOpen: boolean;
  onClose: () => void;
  selectedRunner?: string;
  selectedModel: string;
  selectedProvider?: string;
  currentEffort?: string | number;
  workspaceName?: string;
  workspaceChatModel?: string;
  workspaceChatProvider?: string;
  onSelectRunnerAndModel?: (config: MobileRunnerAndModelConfig) => void;
  onSelectModel?: (modelId: string, effort: number, fastMode?: boolean) => void;
}

const EFFORT_OPTIONS = [
  { id: "none", label: "Off", num: 0, hint: "Standard generation" },
  { id: "low", label: "Low", num: 1, hint: "Fast thoughts (~2K budget)" },
  { id: "medium", label: "Med", num: 2, hint: "Balanced (~4K budget)" },
  { id: "high", label: "High", num: 3, hint: "Deep reasoning (~16K budget)" },
  { id: "xhigh", label: "X-High", num: 4, hint: "Extra high reasoning depth" },
  { id: "max", label: "Max", num: 5, hint: "Comprehensive (~32K budget)" },
];

function normalizeMobileVendor(provider?: string, modelId?: string): string {
  const p = (provider || "").toLowerCase();
  if (p === "anthropic" || p === "claude") return "anthropic";
  if (p === "openai") return "openai";
  if (p === "google" || p === "gemini") return "google";
  if (p === "x-ai" || p === "grok" || p === "xai") return "x-ai";
  if (p === "openrouter") return "openrouter";
  if (modelId) {
    const detected = detectMobileVendor(modelId);
    if (detected) return detected;
  }
  return "anthropic";
}

export function MobileModelPickerSheet({
  isOpen,
  onClose,
  selectedRunner = "antigravity",
  selectedModel,
  selectedProvider,
  currentEffort = "high",
  workspaceName,
  workspaceChatModel,
  workspaceChatProvider,
  onSelectRunnerAndModel,
  onSelectModel,
}: MobileModelPickerSheetProps) {
  const [runner, setRunner] = useState(selectedRunner);
  const [model, setModel] = useState(selectedModel);
  const [activeVendor, setActiveVendor] = useState(() =>
    normalizeMobileVendor(selectedProvider, selectedModel)
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customModelValue, setCustomModelValue] = useState("");
  const [orModels, setOrModels] = useState<OpenrouterModel[]>([]);
  const [cliConfigs, setCliConfigs] = useState<Record<string, CliConfigInfo>>({});

  const { toggleExpanded, handleProps, sheetStyle } = useAppleSheetDrag({
    onClose,
    compactHeight: "68vh",
    expandedHeight: "92vh",
  });

  const isCliRunner = runner !== "native-chat" && runner !== "openrouter";

  // Reasoning effort normalization
  const normalizedInitialEffort = typeof currentEffort === "number"
    ? EFFORT_OPTIONS.find((e) => e.num === currentEffort)?.id || "high"
    : (currentEffort === "off" ? "none" : currentEffort || "high");
  const [effort, setEffort] = useState(normalizedInitialEffort);

  const loadCliConfig = useCallback(async (cliName: string) => {
    try {
      const cfg = await api.getCliConfig(cliName);
      if (cfg) {
        setCliConfigs((prev) => ({ ...prev, [cliName]: cfg }));
        return cfg;
      }
    } catch {}
    return null;
  }, []);

  // Sync state when sheet opens
  useEffect(() => {
    if (isOpen) {
      const initialRunner = selectedRunner || "antigravity";
      setRunner(initialRunner);
      setSearchQuery("");
      setShowCustomInput(false);

      const isCli = initialRunner !== "native-chat" && initialRunner !== "openrouter";
      if (isCli) {
        loadCliConfig(initialRunner).then((cfg) => {
          if (cfg) {
            const chosenModel = cfg.model || (isModelValidForCli(initialRunner, selectedModel) ? selectedModel : getDefaultModelForCli(initialRunner)) || "";
            setModel(chosenModel);
            if (cfg.effort) {
              setEffort(cfg.effort);
            } else {
              const effs = cfg.supported_efforts || getSupportedEffortsForCliModel(initialRunner, chosenModel);
              setEffort(effs.includes("High") ? "High" : effs.includes("Medium") ? "Medium" : effs[0] || "Medium");
            }
          } else {
            const chosenModel = (isModelValidForCli(initialRunner, selectedModel) ? selectedModel : getDefaultModelForCli(initialRunner)) || "";
            setModel(chosenModel);
          }
        });
      } else {
        const validChat = getValidChatDefaultModel(selectedModel || workspaceChatModel, selectedProvider || workspaceChatProvider);
        setModel(validChat);
        setActiveVendor(normalizeMobileVendor(selectedProvider || workspaceChatProvider, validChat));
        setEffort(
          typeof currentEffort === "number"
            ? EFFORT_OPTIONS.find((e) => e.num === currentEffort)?.id || "high"
            : (currentEffort === "off" ? "none" : currentEffort || "high")
        );
      }
    }
  }, [
    isOpen,
    selectedRunner,
    selectedModel,
    selectedProvider,
    currentEffort,
    workspaceChatModel,
    workspaceChatProvider,
    loadCliConfig,
  ]);

  // Listen to cli-config-changed in real-time
  useEffect(() => {
    if (!isOpen) return;
    const onConfigChange = (e?: any) => {
      const detail = e?.detail;
      if (detail?.cli) {
        const c = detail.cli;
        setCliConfigs((prev) => ({
          ...prev,
          [c]: {
            ...prev[c],
            cli: c,
            model: detail.model ?? prev[c]?.model ?? null,
            effort: detail.effort ?? prev[c]?.effort ?? null,
            raw_model_string: prev[c]?.raw_model_string ?? null,
          },
        }));
        if (isCliRunner && c.toLowerCase() === runner.toLowerCase()) {
          if (detail.model) setModel(detail.model);
          if (detail.effort) setEffort(detail.effort);
        }
      }
    };
    window.addEventListener("cli-config-changed", onConfigChange);
    return () => window.removeEventListener("cli-config-changed", onConfigChange);
  }, [isOpen, isCliRunner, runner]);

  // Fetch all models from SQLite model_pricing_cache + OpenRouter catalog
  useEffect(() => {
    let isMounted = true;
    async function loadAllModels() {
      const combined: OpenrouterModel[] = [];
      const seen = new Set<string>();

      // 1. Fetch from localdb.model_pricing_cache
      try {
        const tableRes = await api.getLocalDbTableData({
          tableName: "model_pricing_cache",
          pageSize: 500,
        });
        if (tableRes && tableRes.columns && tableRes.rows) {
          const idIdx = tableRes.columns.indexOf("model_id");
          const provIdx = tableRes.columns.indexOf("provider");
          const promptIdx = tableRes.columns.indexOf("prompt_per_1m");
          const compIdx = tableRes.columns.indexOf("completion_per_1m");
          const effortIdx = tableRes.columns.indexOf("effort");
          const baseUrlIdx = tableRes.columns.indexOf("base_url");
          const dateIdx = tableRes.columns.indexOf("date");
          const supportsReasoningIdx = tableRes.columns.indexOf("supports_reasoning");
          for (const row of tableRes.rows) {
            const mId = row[idIdx];
            if (mId && typeof mId === "string" && !seen.has(mId)) {
              seen.add(mId);
              const prov = (provIdx >= 0 && row[provIdx]) ? String(row[provIdx]).toLowerCase() : "";
              const fullId = (!mId.includes("/") && prov) ? `${prov}/${mId}` : mId;
              const promptPrice = (promptIdx >= 0 && row[promptIdx]) ? Number(row[promptIdx]) / 1e6 : 0;
              const compPrice = (compIdx >= 0 && row[compIdx]) ? Number(row[compIdx]) / 1e6 : 0;
              let supportedEfforts: string[] = [];
              if (effortIdx >= 0 && row[effortIdx]) {
                try {
                  const rawEff = typeof row[effortIdx] === "string" ? JSON.parse(row[effortIdx]) : row[effortIdx];
                  if (Array.isArray(rawEff)) {
                    supportedEfforts = rawEff;
                  }
                } catch {}
              }
              const baseUrl = (baseUrlIdx >= 0 && row[baseUrlIdx]) ? String(row[baseUrlIdx]) : undefined;
              const dateStr = (dateIdx >= 0 && row[dateIdx]) ? String(row[dateIdx]) : undefined;
              const dbSupportsReasoning = supportsReasoningIdx >= 0 ? Number(row[supportsReasoningIdx]) === 1 : false;
              const isHaiku = mId.toLowerCase().includes("haiku");
              const supportsReasoning = !isHaiku && (dbSupportsReasoning || supportedEfforts.length > 0 || modelSupportsThinking(prov, mId));
              combined.push({
                id: fullId,
                name: mId,
                context_length: 128000,
                prompt_price: promptPrice,
                completion_price: compPrice,
                supports_reasoning: supportsReasoning,
                base_url: baseUrl,
                date: dateStr,
                effort: supportedEfforts.length > 0 ? JSON.stringify(supportedEfforts) : undefined,
                reasoning: supportedEfforts.length > 0 ? { supported_efforts: supportedEfforts } : null,
                created: Date.now() / 1000,
              });
            }
          }
        }
      } catch (err) {
        console.warn("Failed to fetch model_pricing_cache in MobileModelPickerSheet:", err);
      }

      // 2. Fetch from OpenRouter catalog
      try {
        const orList = await api.listOpenrouterModels();
        for (const m of orList || []) {
          if (!seen.has(m.id)) {
            seen.add(m.id);
            combined.push(m);
          }
        }
      } catch {}

      // 3. Fallback models
      if (combined.length === 0) {
        for (const fb of FALLBACK_MODELS) {
          if (!seen.has(fb.id)) {
            seen.add(fb.id);
            combined.push(fb);
          }
        }
      }

      if (isMounted) {
        setOrModels(combined);
      }
    }

    loadAllModels();
    return () => {
      isMounted = false;
    };
  }, []);

  const allModels = orModels.length > 0 ? orModels : FALLBACK_MODELS;

  // Handle switching runner: keep chat and CLI models strictly separated!
  const handleRunnerChange = async (newRunner: string) => {
    setRunner(newRunner);
    setSearchQuery("");
    setShowCustomInput(false);

    if (newRunner === "native-chat" || newRunner === "openrouter") {
      // Switched to Chat: restore valid chat default model
      const validChat = getValidChatDefaultModel(workspaceChatModel || selectedModel, workspaceChatProvider || selectedProvider);
      setModel(validChat);
      setActiveVendor(normalizeMobileVendor(workspaceChatProvider || selectedProvider, validChat));
      setEffort("high");
    } else {
      // Switched to CLI: load CLI's real configuration from disk
      const cfg = await loadCliConfig(newRunner);
      const chosenModel = cfg?.model || getDefaultModelForCli(newRunner) || "";
      setModel(chosenModel);
      if (cfg?.effort) {
        setEffort(cfg.effort);
      } else {
        const effs = cfg?.supported_efforts || getSupportedEffortsForCliModel(newRunner, chosenModel);
        setEffort(effs.includes("High") ? "High" : effs.includes("Medium") ? "Medium" : effs[0] || "Medium");
      }
    }
  };

  const handleSelectModel = (modelId: string) => {
    setModel(modelId);
    if (isCliRunner) {
      const effs = cliConfigs[runner]?.supported_efforts || getSupportedEffortsForCliModel(runner, modelId);
      if (effs.length > 0 && !effs.some((e) => e.toLowerCase() === effort.toLowerCase())) {
        const targetEffort = effs.includes("High") ? "High" : effs.includes("Medium") ? "Medium" : effs[0];
        setEffort(targetEffort);
      }
    }
  };

  // Determine models list to display
  const displayedModels = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    let baseList: Array<{
      id: string;
      name: string;
      contextWindow?: number;
      supports_reasoning?: boolean;
      context_length?: number;
    }> = [];

    if (isCliRunner) {
      // Prioritize live models from CLI config on disk/backend
      const live = cliConfigs[runner]?.models;
      if (live && live.length > 0) {
        baseList = live.map((m: any) => ({
          id: m.id,
          name: m.name,
          contextWindow: m.context_window,
          supports_reasoning: m.supports_reasoning,
        }));
      } else {
        const c = runner.toLowerCase();
        baseList = (CLI_MODELS[c] || (c === "agy" ? CLI_MODELS.antigravity : []) || CLI_MODELS.antigravity);
      }
    } else {
      // In Chat mode, filter by active vendor tab
      if (activeVendor !== "openrouter") {
        baseList = allModels.filter((m) => detectMobileVendor(m.id, m.name) === activeVendor);
      } else {
        baseList = allModels;
      }
    }

    let list = [...baseList];

    if (q) {
      list = list.filter(
        (m) => m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)
      );
    }

    // Pin the currently selected model to the top for easy visual recognition
    const selectedIdx = list.findIndex(
      (m) =>
        m.id.toLowerCase() === model.toLowerCase() ||
        (isCliRunner &&
          (m.id.toLowerCase() === model.replace(/^(google|anthropic|openai|xai)\//i, "").toLowerCase() ||
            model.toLowerCase() === m.id.replace(/^(google|anthropic|openai|xai)\//i, "").toLowerCase()))
    );

    if (selectedIdx > 0) {
      const [selectedItem] = list.splice(selectedIdx, 1);
      list.unshift(selectedItem);
    } else if (selectedIdx === -1 && !q && model) {
      if (isCliRunner) {
        list.unshift({
          id: model,
          name: getCliModelDisplayName(runner, model),
          supports_reasoning: true,
        });
      } else {
        const modelVendor = detectMobileVendor(model);
        if (modelVendor === activeVendor || activeVendor === "openrouter") {
          list.unshift({
            id: model,
            name: formatModelDisplay(model),
            supports_reasoning: true,
            created: Date.now() / 1000,
          } as any);
        }
      }
    }

    return list;
  }, [isCliRunner, runner, cliConfigs, allModels, activeVendor, searchQuery, model]);

  const supportedEfforts = useMemo(() => {
    if (!isCliRunner) return [];
    const live = cliConfigs[runner]?.supported_efforts;
    if (live && live.length > 0) return live;
    return getSupportedEffortsForCliModel(runner, model);
  }, [isCliRunner, runner, model, cliConfigs]);

  if (!isOpen) return null;

  const selectedRunnerObj = RUNNER_OPTIONS.find((r) => r.id === runner) || RUNNER_OPTIONS[0];

  const handleApply = async () => {
    if (isCliRunner) {
      const targetEffort = effort || "Medium";
      try {
        await api.updateCliConfig(runner, model, targetEffort);
      } catch (err) {
        console.error("Failed to update CLI config:", err);
      }
      window.dispatchEvent(
        new CustomEvent("cli-config-changed", {
          detail: { cli: runner, model, effort: targetEffort },
        })
      );
      if (onSelectRunnerAndModel) {
        onSelectRunnerAndModel({
          runner,
          model,
          provider: runner,
          effort: targetEffort,
        });
      }
    } else {
      const detected = detectMobileVendor(model);
      const provider =
        runner === "openrouter"
          ? "openrouter"
          : detected === "google"
          ? "google"
          : detected === "openai"
          ? "openai"
          : detected === "anthropic"
          ? "anthropic"
          : detected === "x-ai"
          ? "x-ai"
          : "openrouter";
      const effortNum = EFFORT_OPTIONS.find((e) => e.id === effort)?.num ?? 3;

      if (onSelectRunnerAndModel) {
        onSelectRunnerAndModel({
          runner,
          model,
          provider,
          effort,
        });
      }

      if (onSelectModel) {
        onSelectModel(model, effortNum);
      }
    }

    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm transition-opacity"
      onClick={onClose}
    >
      <div
        style={sheetStyle}
        className="relative z-10 w-[calc(100%-0.5rem)] max-w-lg mx-auto mb-0 rounded-t-3xl rounded-b-none border-t border-x border-b-0 border-border/40 bg-card pb-6 shadow-2xl animate-in slide-in-from-bottom duration-200 text-card-foreground flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Apple Grab Pill Handle line */}
        <SheetGrabHandle handleProps={handleProps} onToggleExpanded={toggleExpanded} />

        <div className="px-2 flex-1 flex flex-col overflow-hidden">
          {/* Header (No divider, no X icon) */}
          <div className="flex items-center justify-between pb-2 shrink-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-1.5">
                <span>Runner & Model</span>
                {workspaceName && (
                  <span className="text-[10px] font-mono text-muted-foreground font-normal">
                    ({workspaceName})
                  </span>
                )}
              </h3>
            </div>
          </div>

        {/* Top Segmented Toggle: Chat | CLI */}
        <div className="pt-2 px-1 shrink-0">
          <div className="flex items-center rounded-lg bg-muted/70 p-0.5 border border-border text-xs">
            <button
              type="button"
              onClick={() => {
                if (isCliRunner) handleRunnerChange("native-chat");
              }}
              className={cn(
                "flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer",
                !isCliRunner
                  ? "bg-background text-foreground font-semibold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <MessageSquare className="h-3.5 w-3.5 text-primary" />
              <span>Chat</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isCliRunner) handleRunnerChange("claude");
              }}
              className={cn(
                "flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer",
                isCliRunner
                  ? "bg-background text-foreground font-semibold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Terminal className="h-3.5 w-3.5" />
              <span>CLI</span>
            </button>
          </div>
        </div>

        {/* CLI icon options (shown when CLI is selected) */}
        {isCliRunner && (
          <div className="pt-2 px-1 shrink-0">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {[
                { id: "claude", label: "Claude Code" },
                { id: "antigravity", label: "Antigravity" },
                { id: "codex", label: "Codex" },
                { id: "droid", label: "Droid" },
                { id: "cursor", label: "Cursor" },
                { id: "opencode", label: "OpenCode" },
                { id: "grok", label: "xAI Grok" },
                { id: "warp", label: "Warp" },
              ].map((item) => {
                const isSelected = item.id === runner;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleRunnerChange(item.id)}
                    className={cn(
                      "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors shrink-0 border cursor-pointer",
                      isSelected
                        ? "bg-accent text-accent-foreground border-border font-semibold shadow-2xs"
                        : "bg-card/60 text-muted-foreground border-border/60 hover:bg-accent/50 hover:text-foreground"
                    )}
                  >
                    <PresetIcon preset={item.id} className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Chat Provider Tabs (shown when Chat is selected) */}
        {!isCliRunner && (
          <div className="pt-2 px-1 shrink-0">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
              {MOBILE_ALLOWED_VENDORS.map((vendor) => {
                const isSelected = activeVendor === vendor && !searchQuery;
                return (
                  <button
                    key={vendor}
                    type="button"
                    onClick={() => {
                      setActiveVendor(vendor);
                      setSearchQuery("");
                    }}
                    className={cn(
                      "flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors shrink-0 border cursor-pointer",
                      isSelected
                        ? "bg-accent text-accent-foreground border-border font-semibold shadow-2xs"
                        : "bg-card/50 text-muted-foreground border-border/50 hover:bg-accent/40 hover:text-foreground"
                    )}
                  >
                    <ProviderIcon provider={vendor} model={`${vendor}/x`} className="h-3.5 w-3.5 opacity-80" />
                    <span>{MOBILE_VENDOR_LABELS[vendor] ?? vendor}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Search Input */}
        <div className="pt-2 px-1 shrink-0">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isCliRunner
                  ? `Search ${selectedRunnerObj.label} models…`
                  : `Search ${MOBILE_VENDOR_LABELS[activeVendor] || "all"} models…`
              }
              className="w-full h-8 pl-8 pr-3 rounded-lg bg-background border border-input text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring font-sans"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Model List */}
        <div className="flex-1 overflow-y-auto no-scrollbar py-2 px-1 space-y-1 mt-1">
          {displayedModels.length === 0 ? (
            <div className="text-center py-6 text-muted-foreground text-xs font-mono">
              No models matching "{searchQuery}"
            </div>
          ) : (
            displayedModels.map((m: any) => {
              const isSelected =
                m.id.toLowerCase() === model.toLowerCase() ||
                (isCliRunner &&
                  (m.id.toLowerCase() === model.replace(/^(google|anthropic|openai|xai)\//i, "").toLowerCase() ||
                    model.toLowerCase() === m.id.replace(/^(google|anthropic|openai|xai)\//i, "").toLowerCase()));
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelectModel(m.id)}
                  className={cn(
                    "w-full flex items-center justify-between p-2 rounded-lg border text-left transition-all cursor-pointer",
                    isSelected
                      ? "bg-accent text-accent-foreground border-border shadow-2xs font-medium"
                      : "bg-card/50 border-border/50 hover:bg-accent/40 text-foreground"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ProviderIcon provider={isCliRunner ? runner : undefined} model={m.id} className="h-4 w-4 shrink-0 opacity-80" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs truncate">
                          {shortName(m.name) || (isCliRunner ? getCliModelDisplayName(runner, m.id) : formatModelDisplay(m.id, m)) || m.id}
                        </span>
                        {m.supports_reasoning && (
                          <span title="Supports Reasoning" className="shrink-0 flex items-center">
                            <Brain className="h-3 w-3 text-muted-foreground" />
                          </span>
                        )}
                      </div>
                      {m.contextWindow && (
                        <div className="text-[10px] text-muted-foreground font-mono">
                          {m.contextWindow >= 1000000
                            ? `${(m.contextWindow / 1000000).toFixed(0)}M`
                            : `${Math.round(m.contextWindow / 1000)}k`}{" "}
                          ctx
                        </div>
                      )}
                    </div>
                  </div>

                  {isSelected && <Check className="h-4 w-4 text-foreground shrink-0 ml-2" />}
                </button>
              );
            })
          )}

          {/* Custom Model Input Option */}
          <div className="pt-1">
            {showCustomInput ? (
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-background border border-input shadow-inner">
                <input
                  type="text"
                  value={customModelValue}
                  onChange={(e) => setCustomModelValue(e.target.value)}
                  placeholder="Enter custom model ID (e.g. gpt-4.5-preview)..."
                  className="flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none font-mono"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && customModelValue.trim()) {
                      setModel(customModelValue.trim());
                      setShowCustomInput(false);
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (customModelValue.trim()) {
                      setModel(customModelValue.trim());
                      setShowCustomInput(false);
                    }
                  }}
                  className="px-2.5 py-1 bg-primary text-primary-foreground text-xs font-semibold rounded-md hover:bg-primary/90 cursor-pointer"
                >
                  Set
                </button>
                <button
                  type="button"
                  onClick={() => setShowCustomInput(false)}
                  className="p-1 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCustomModelValue(model);
                  setShowCustomInput(true);
                }}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-border/80 text-xs font-mono transition-colors cursor-pointer"
              >
                <span>+ Custom Model ID</span>
              </button>
            )}
          </div>
        </div>

        {/* Fixed Action Footer: Reasoning Effort Dropdown + Confirm Button (No divider) */}
        <div className="pt-2 bg-card shrink-0 flex items-center gap-2">
          {/* Reasoning Effort Dropdown */}
          {isCliRunner ? (
            supportedEfforts.length === 0 ? (
              <div className="flex items-center gap-1.5 bg-muted/60 px-2.5 h-9 rounded-lg border border-border shrink-0 text-muted-foreground text-xs font-sans">
                <Brain className="h-3.5 w-3.5 opacity-60" />
                <span>Effort: N/A</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 bg-muted/60 px-2.5 h-9 rounded-lg border border-border shrink-0">
                <Brain className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <select
                  value={
                    supportedEfforts.find((e) => e.toLowerCase() === effort.toLowerCase()) ||
                    supportedEfforts[0]
                  }
                  onChange={(e) => setEffort(e.target.value)}
                  className="bg-transparent text-xs text-foreground focus:outline-none cursor-pointer font-sans"
                  title="Reasoning Effort"
                >
                  {supportedEfforts.map((eff) => (
                    <option key={eff} value={eff} className="bg-popover text-popover-foreground">
                      Effort: {eff}
                    </option>
                  ))}
                </select>
              </div>
            )
          ) : (
            <div className="flex items-center gap-1.5 bg-muted/60 px-2.5 h-9 rounded-lg border border-border shrink-0">
              <Brain className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <select
                value={effort}
                onChange={(e) => setEffort(e.target.value)}
                className="bg-transparent text-xs text-foreground focus:outline-none cursor-pointer font-sans"
                title="Reasoning Effort"
              >
                <option value="none" className="bg-popover text-popover-foreground">Effort: Off</option>
                <option value="low" className="bg-popover text-popover-foreground">Effort: Low</option>
                <option value="medium" className="bg-popover text-popover-foreground">Effort: Med</option>
                <option value="high" className="bg-popover text-popover-foreground">Effort: High</option>
                <option value="xhigh" className="bg-popover text-popover-foreground">Effort: X-High</option>
                <option value="max" className="bg-popover text-popover-foreground">Effort: Max</option>
              </select>
            </div>
          )}

          {/* Confirm Button */}
          <button
            type="button"
            onClick={handleApply}
            className="flex-1 h-9 rounded-lg bg-primary hover:bg-primary/90 active:bg-primary/80 text-primary-foreground text-xs font-semibold shadow-xs transition-colors flex items-center justify-center cursor-pointer"
          >
            Confirm
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
