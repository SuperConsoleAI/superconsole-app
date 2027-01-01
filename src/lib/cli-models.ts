/**
 * Canonical CLI runners and models catalogue strictly aligned with cli-models.md.
 * Shared across desktop and mobile components.
 */

export interface CliModelEntry {
  id: string;
  name: string;
  contextWindow?: number;
  supports_reasoning?: boolean;
}

export const CLI_MODELS: Record<string, CliModelEntry[]> = {
  antigravity: [
    { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", contextWindow: 1000000, supports_reasoning: true },
    { id: "gemini-3.7-flash", name: "Gemini 3.7 Flash", contextWindow: 1000000, supports_reasoning: true },
    { id: "gemini-3.6-flash", name: "Gemini 3.6 Flash", contextWindow: 1000000, supports_reasoning: true },
    { id: "gemini-3.1-pro", name: "Gemini 3.1 Pro", contextWindow: 1000000, supports_reasoning: true },
    { id: "claude-sonnet-4.6", name: "Claude Sonnet 4.6 (Thinking)", contextWindow: 200000, supports_reasoning: true },
    { id: "claude-opus-4.6", name: "Claude Opus 4.6 (Thinking)", contextWindow: 200000, supports_reasoning: true },
    { id: "gpt-oss-120b", name: "GPT-OSS 120B (Medium)", contextWindow: 128000, supports_reasoning: true },
  ],
  claude: [
    { id: "haiku-5.5", name: "Haiku 5.5", contextWindow: 200000, supports_reasoning: false },
    { id: "sonnet-5.5", name: "Sonnet 5.5", contextWindow: 200000, supports_reasoning: true },
    { id: "opus-5.5", name: "Opus 5.5", contextWindow: 200000, supports_reasoning: true },
    { id: "fable-5.1", name: "Fable 5.1", contextWindow: 200000, supports_reasoning: true },
    { id: "haiku-4.5", name: "Haiku 4.5", contextWindow: 200000, supports_reasoning: false },
    { id: "default", name: "Default (Haiku 5.5)", contextWindow: 200000, supports_reasoning: false },
  ],
  droid: [
    { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", contextWindow: 128000, supports_reasoning: true },
    { id: "gpt-5.6-luna", name: "GPT-5.6 Luna", contextWindow: 128000, supports_reasoning: false },
    { id: "opus-5", name: "Opus 5", contextWindow: 200000, supports_reasoning: true },
    { id: "glm-5.2", name: "GLM-5.2", contextWindow: 128000, supports_reasoning: true },
    { id: "kimi-k3", name: "Kimi K3", contextWindow: 200000, supports_reasoning: true },
    { id: "auto", name: "Auto Model (Dynamic)", contextWindow: 200000, supports_reasoning: true },
    { id: "fable-5", name: "Fable 5", contextWindow: 200000, supports_reasoning: true },
    { id: "opus-5.5", name: "Opus 5.5", contextWindow: 200000, supports_reasoning: true },
    { id: "opus-4.8", name: "Opus 4.8", contextWindow: 200000, supports_reasoning: true },
    { id: "opus-4.7", name: "Opus 4.7", contextWindow: 200000, supports_reasoning: true },
    { id: "opus-4.6", name: "Opus 4.6", contextWindow: 200000, supports_reasoning: true },
    { id: "opus-4.5", name: "Opus 4.5", contextWindow: 200000, supports_reasoning: true },
    { id: "sonnet-5.5", name: "Sonnet 5.5", contextWindow: 200000, supports_reasoning: true },
    { id: "sonnet-5", name: "Sonnet 5", contextWindow: 200000, supports_reasoning: true },
    { id: "sonnet-4.6", name: "Sonnet 4.6", contextWindow: 200000, supports_reasoning: true },
    { id: "sonnet-4.5", name: "Sonnet 4.5", contextWindow: 200000, supports_reasoning: true },
    { id: "haiku-4.5", name: "Haiku 4.5", contextWindow: 200000, supports_reasoning: false },
    { id: "gpt-6-astra", name: "GPT-6 Astra", contextWindow: 128000, supports_reasoning: true },
    { id: "gpt-6-sol", name: "GPT-6 Sol", contextWindow: 128000, supports_reasoning: true },
    { id: "gpt-6-luna", name: "GPT-6 Luna", contextWindow: 128000, supports_reasoning: false },
    { id: "gpt-5.6-terra", name: "GPT-5.6 Terra", contextWindow: 128000, supports_reasoning: true },
    { id: "gpt-5.5", name: "GPT-5.5", contextWindow: 128000, supports_reasoning: true },
    { id: "gpt-5.5-pro", name: "GPT-5.5 Pro", contextWindow: 128000, supports_reasoning: true },
    { id: "gpt-5.4", name: "GPT-5.4", contextWindow: 128000, supports_reasoning: true },
    { id: "gpt-5.4-mini", name: "GPT-5.4 Mini", contextWindow: 128000, supports_reasoning: false },
    { id: "gpt-5.3-codex", name: "GPT-5.3-Codex", contextWindow: 128000, supports_reasoning: true },
    { id: "gpt-5.2", name: "GPT-5.2", contextWindow: 128000, supports_reasoning: true },
    { id: "inkling", name: "Inkling", contextWindow: 128000, supports_reasoning: true },
    { id: "mistral-medium-3.5", name: "Mistral Medium 3.5", contextWindow: 128000, supports_reasoning: true },
    { id: "glm-5.3-flash", name: "GLM-5.3-Flash", contextWindow: 128000, supports_reasoning: false },
    { id: "glm-5.3", name: "GLM-5.3", contextWindow: 128000, supports_reasoning: true },
    { id: "qwen3.8-max", name: "Qwen3.8 Max", contextWindow: 128000, supports_reasoning: true },
    { id: "nemotron-3-ultra", name: "Nemotron 3 Ultra", contextWindow: 128000, supports_reasoning: true },
    { id: "deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash", contextWindow: 128000, supports_reasoning: true },
    { id: "minimax-m3", name: "MiniMax M3", contextWindow: 128000, supports_reasoning: true },
    { id: "grok-4.7", name: "Grok 4.7", contextWindow: 131072, supports_reasoning: true },
    { id: "grok-4.6", name: "Grok 4.6", contextWindow: 131072, supports_reasoning: true },
    { id: "grok-4.5", name: "Grok 4.5", contextWindow: 131072, supports_reasoning: true },
  ],
  codex: [
    { id: "gpt-5.6-luna", name: "GPT-5.6 Luna", contextWindow: 272000, supports_reasoning: true },
    { id: "gpt-6-luna", name: "GPT-6 Luna", contextWindow: 272000, supports_reasoning: true },
    { id: "gpt-5.6-terra", name: "GPT-5.6 Terra", contextWindow: 272000, supports_reasoning: true },
    { id: "gpt-5.5", name: "GPT-5.5", contextWindow: 272000, supports_reasoning: true },
    { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", contextWindow: 128000, supports_reasoning: true },
    { id: "gpt-6-sol", name: "GPT-6 Sol", contextWindow: 128000, supports_reasoning: true },
    { id: "gpt-5.4", name: "GPT-5.4", contextWindow: 128000, supports_reasoning: true },
    { id: "gpt-5.4-mini", name: "GPT-5.4 Mini", contextWindow: 128000, supports_reasoning: false },
    { id: "gpt-5.3-codex", name: "GPT-5.3-Codex", contextWindow: 128000, supports_reasoning: true },
    { id: "gpt-5.2", name: "GPT-5.2", contextWindow: 128000, supports_reasoning: true },
    { id: "codex-5-6-sol", name: "Codex 5.6 Sol", contextWindow: 128000, supports_reasoning: true },
    { id: "codex-auto-review", name: "Codex Auto Review", contextWindow: 272000, supports_reasoning: true },
  ],
  grok: [
    { id: "grok-4.7", name: "Grok 4.7", contextWindow: 131072, supports_reasoning: true },
    { id: "grok-4.6", name: "Grok 4.6", contextWindow: 131072, supports_reasoning: true },
    { id: "grok-4.5", name: "Grok 4.5", contextWindow: 131072, supports_reasoning: true },
  ],
  cursor: [
    { id: "claude-sonnet-4.6", name: "Claude Sonnet 4.6", contextWindow: 200000, supports_reasoning: true },
    { id: "opus-5.5", name: "Claude Opus 5.5", contextWindow: 200000, supports_reasoning: true },
    { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", contextWindow: 128000, supports_reasoning: true },
    { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", contextWindow: 1000000, supports_reasoning: true },
  ],
  opencode: [
    { id: "claude-sonnet-4.6", name: "Claude Sonnet 4.6", contextWindow: 200000, supports_reasoning: true },
    { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", contextWindow: 128000, supports_reasoning: true },
    { id: "deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash", contextWindow: 128000, supports_reasoning: true },
    { id: "qwen3.8-max", name: "Qwen 3.8 Max", contextWindow: 128000, supports_reasoning: true },
    { id: "glm-5.3", name: "GLM 5.3", contextWindow: 128000, supports_reasoning: true },
  ],
  warp: [
    { id: "claude-sonnet-4.6", name: "Claude Sonnet 4.6", contextWindow: 200000, supports_reasoning: true },
    { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", contextWindow: 128000, supports_reasoning: true },
    { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", contextWindow: 1000000, supports_reasoning: true },
  ],
};

export function isModelValidForCli(cli?: string, model?: string): boolean {
  if (!cli || !model) return false;
  const c = cli.toLowerCase();
  const m = model.toLowerCase();
  if (c === "antigravity" || c === "agy") {
    return (
      m.includes("gemini") ||
      m.includes("deepmind") ||
      m.includes("thinking") ||
      m.includes("claude") ||
      m.includes("gpt-oss")
    );
  }
  if (c === "claude") {
    return (
      m.includes("haiku") ||
      m.includes("sonnet") ||
      m.includes("opus") ||
      m.includes("fable") ||
      m.includes("claude") ||
      m === "default"
    );
  }
  if (c === "codex") {
    return (
      m.includes("gpt") ||
      m.includes("o1") ||
      m.includes("o3") ||
      m.includes("sol") ||
      m.includes("astra") ||
      m.includes("terra") ||
      m.includes("luna") ||
      m.includes("codex")
    );
  }
  if (c === "droid") {
    return (
      m.includes("opus") ||
      m.includes("gpt") ||
      m.includes("glm") ||
      m.includes("kimi") ||
      m.includes("auto") ||
      m.includes("droid") ||
      m.includes("fable") ||
      m.includes("sol") ||
      m.includes("terra") ||
      m.includes("luna") ||
      m.includes("sonnet") ||
      m.includes("haiku")
    );
  }
  if (c === "grok" || c === "grok-build") {
    return m.includes("grok") || m.includes("xai");
  }
  if (c === "cursor") {
    return m.includes("claude") || m.includes("gpt") || m.includes("sonnet") || m.includes("gemini");
  }
  return true;
}

export function getDefaultModelForCli(cli?: string, candidateModel?: string): string | undefined {
  if (!cli) return undefined;
  const c = cli.toLowerCase();
  if (c === "bash" || c === "zsh" || c === "shell") return undefined;

  // Use candidateModel ONLY if it is actually supported and valid for this specific CLI!
  if (
    candidateModel &&
    candidateModel !== "default" &&
    candidateModel !== "workspace-default" &&
    isModelValidForCli(c, candidateModel)
  ) {
    return candidateModel;
  }

  if (c === "antigravity" || c === "agy") return "gemini-3.8-flash";
  if (c === "claude") return "haiku-5.5";
  if (c === "codex") return "gpt-5.6-luna";
  if (c === "droid") return "gpt-5.6-sol";
  if (c === "grok" || c === "grok-build") return "grok-4.7";
  if (c === "cursor") return "claude-sonnet-4.6";
  if (c === "opencode") return "claude-sonnet-4.6";
  if (c === "warp") return "claude-sonnet-4.6";
  return undefined;
}

export function getSupportedEffortsForCliModel(cli?: string, modelId?: string): string[] {
  if (!cli) return [];
  const c = cli.toLowerCase();
  const m = (modelId || "").toLowerCase();

  if (c === "antigravity" || c === "agy") {
    if (m.includes("3.1")) return ["Low", "High"];
    if (m.includes("oss")) return ["Medium"];
    if (m.includes("sonnet") || m.includes("opus")) return ["High"];
    return ["Low", "Medium", "High"];
  }

  if (c === "claude") {
    return ["Low", "Medium", "High", "Extra", "Max"];
  }

  if (c === "codex") {
    if (m.includes("terra")) {
      return ["Low", "Medium", "High", "Extra High", "Max", "Ultra"];
    }
    if (m.includes("mini") || m.includes("fast")) {
      return ["Low", "Medium", "High"];
    }
    return ["Low", "Medium", "High", "Extra High", "Max"];
  }

  if (c === "droid") {
    if (m.includes("haiku") || m.includes("luna") || m.includes("mini")) return [];
    return ["Low", "Medium", "High"];
  }

  if (c === "grok" || c === "grok-build") {
    return ["Low", "Medium", "High", "Extra High"];
  }

  if (c === "cursor") {
    return ["Low", "Medium", "High"];
  }

  return ["Low", "Medium", "High"];
}

export function getCliRunnerLabel(cli?: string): string {
  if (!cli) return "CLI";
  const c = cli.toLowerCase();
  if (c === "antigravity" || c === "agy") return "Antigravity";
  if (c === "claude") return "Claude Code";
  if (c === "codex") return "Codex";
  if (c === "droid") return "Droid";
  if (c === "grok" || c === "grok-build") return "Grok Build";
  if (c === "cursor") return "Cursor";
  if (c === "opencode") return "OpenCode";
  if (c === "warp") return "Warp";
  if (c === "shell" || c === "bash" || c === "zsh") return "Terminal";
  return cli;
}

export function getCliModelDisplayName(cli?: string, modelId?: string): string {
  if (!modelId) return "";
  const c = (cli || "").toLowerCase();
  const models = CLI_MODELS[c] || (c === "agy" ? CLI_MODELS.antigravity : undefined);
  if (models) {
    const found = models.find(
      (m) =>
        m.id.toLowerCase() === modelId.toLowerCase() ||
        m.id.toLowerCase() === modelId.replace(/^(google|anthropic|openai|xai)\//i, "").toLowerCase(),
    );
    if (found) return found.name;
  }

  const clean = modelId.includes("/") ? modelId.split("/")[1] : modelId;
  if (/^gemini-3\.8-flash/i.test(clean)) return "Gemini 3.8 Flash";
  if (/^gemini-3\.7-flash/i.test(clean)) return "Gemini 3.7 Flash";
  if (/^gemini-3\.6-flash/i.test(clean)) return "Gemini 3.6 Flash";
  if (/^gemini-3\.1-pro/i.test(clean)) return "Gemini 3.1 Pro";
  if (/^claude-sonnet-4\.6/i.test(clean)) return "Claude Sonnet 4.6";
  if (/^claude-opus-4\.6/i.test(clean)) return "Claude Opus 4.6";
  if (/^(opus-5\.5|opus)/i.test(clean)) return "Opus 5.5";
  if (/^haiku-4\.5/i.test(clean)) return "Haiku 4.5";
  if (/^(haiku-5\.5|haiku|claude-haiku)/i.test(clean)) return "Haiku 5.5";
  if (/^(fable-5\.1|fable)/i.test(clean)) return "Fable 5.1";
  if (/^(sonnet-5\.5|sonnet)/i.test(clean)) return "Sonnet 5.5";
  if (/^gpt-5\.6-luna/i.test(clean)) return "GPT-5.6 Luna";
  if (/^gpt-6-luna/i.test(clean)) return "GPT-6 Luna";
  if (/^gpt-5\.6-terra/i.test(clean)) return "GPT-5.6 Terra";
  if (/^gpt-5\.6-sol/i.test(clean)) return "GPT-5.6 Sol";
  if (/^gpt-6-sol/i.test(clean)) return "GPT-6 Sol";
  if (/^grok-4\.7/i.test(clean)) return "Grok 4.7";

  return clean;
}
