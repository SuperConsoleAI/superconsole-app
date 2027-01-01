import {
  Codex,
  Anthropic,
  DeepSeek,
  Gemini,
  Google,
  Grok,
  Groq,
  Kimi,
  Meta,
  Mistral,
  Ollama,
  OpenAI,
  OpenRouter,
  Qwen,
  Zhipu,
  Amp,
  GithubCopilot,
  Cursor,
  Devin,
  Kiro,
  Mastra,
  OpenCode,
  HermesAgent,
  ClaudeCode,
  Antigravity,
  GeminiCLI,
  Goose,
  Cline,
  RooCode,
  Windsurf,
  Trae,
  Inflection,
  OpenHands,
  Perplexity,
  Together,
  Fireworks,
  Cohere,
  Bedrock,
  WorkersAI,
  Minimax,
  Cerebras,
  SambaNova,
  Novita,
  Moonshot,
  VertexAI,
  Replicate,
  LmStudio,
  Vllm,
  Xinference,
} from "@lobehub/icons";
import { MessageSquare, Pi } from "lucide-react";
import type { ComponentType } from "react";
import claudeSvgUrl from "@/assets/icons/preset-icons/claude.svg";
import { cn } from "@/lib/utils";

type IconCmp = ComponentType<{ size?: number; className?: string }>;

const ClaudeSvgIcon: IconCmp = ({ size = 16, className }) => (
  <img
    src={claudeSvgUrl}
    alt="Claude"
    draggable={false}
    style={{ width: size, height: size }}
    className={cn("select-none object-contain shrink-0", className)}
  />
);

const PROVIDER_ICONS: Record<string, IconCmp> = {
  openrouter: OpenRouter,
  anthropic: Anthropic,
  claude: ClaudeSvgIcon,
  "claude-code": ClaudeCode,
  claudecode: ClaudeCode,
  codex: Codex,
  openai: OpenAI,
  antigravity: Antigravity,
  gemini: Google,
  "gemini-model": Gemini,
  "gemini-star": Gemini,
  "gemini-cli": GeminiCLI,
  google: Google,
  local: Ollama,
  ollama: Ollama,
  meta: Meta,
  "meta-llama": Meta,
  deepseek: DeepSeek,
  qwen: Qwen,
  "x-ai": Grok,
  grok: Grok,
  "grok-build": Grok,
  groq: Groq,
  mistral: Mistral,
  mistralai: Mistral,
  vibe: Mistral,
  moonshotai: Kimi,
  moonshot: Moonshot,
  kimi: Kimi,
  "z-ai": Zhipu,
  zhipu: Zhipu,
  amp: Amp,
  copilot: GithubCopilot,
  "copilot-cli": GithubCopilot,
  "github-copilot": GithubCopilot,
  "github-copilot-cli": GithubCopilot,
  cursor: Cursor,
  "cursor-agent": Cursor,
  devin: Devin,
  kiro: Kiro,
  mastra: Mastra,
  mastracode: Mastra,
  opencode: OpenCode,
  hermes: HermesAgent,
  "hermes-agent": HermesAgent,
  goose: Goose,
  cline: Cline,
  roocode: RooCode,
  roo: RooCode,
  windsurf: Windsurf,
  trae: Trae,
  openhands: OpenHands,
  muse: Meta,
  "muse-code": Meta,
  musecode: Meta,
  pi: Pi,
  "oh-my-pi": Pi,
  ohmypi: Pi,
  inflection: Inflection,
  perplexity: Perplexity,
  together: Together,
  fireworks: Fireworks,
  cohere: Cohere,
  bedrock: Bedrock,
  workersai: WorkersAI,
  cloudflare: WorkersAI,
  minimax: Minimax,
  cerebras: Cerebras,
  sambanova: SambaNova,
  novita: Novita,
  vertex: VertexAI,
  vertexai: VertexAI,
  replicate: Replicate,
  lmstudio: LmStudio,
  vllm: Vllm,
  xinference: Xinference,
};

export function isKnownProviderOrAgent(name: string): boolean {
  const norm = (name || "").toLowerCase().trim();
  return !!PROVIDER_ICONS[norm];
}

// Infer company provider when preferProvider is true (e.g. Anthropic, OpenAI, Google)
function inferCompanyProvider(model: string, provider?: string | null): string {
  const p = (provider || "").toLowerCase();
  if (p && PROVIDER_ICONS[p]) {
    if (p === "anthropic" || p === "claude") return "anthropic";
    if (p === "gemini" || p === "google") return "google";
    return p;
  }
  const m = model.toLowerCase();
  if (
    m.includes("anthropic") ||
    m.includes("claude") ||
    m.includes("opus") ||
    m.includes("sonnet") ||
    m.includes("haiku") ||
    m.includes("fable")
  ) {
    return "anthropic";
  }
  if (/(^|\/)(gpt|o1|o3|o4|codex|openai)/.test(m) || m.includes("openai") || m.includes("sol") || m.includes("terra") || m.includes("luna")) return "openai";
  if (m.includes("gemini") || m.includes("gemma") || m.includes("google")) return "google";
  if (m.includes("grok") || m.includes("x-ai") || m.includes("xai")) return "x-ai";
  if (m.includes("deepseek")) return "deepseek";
  if (m.includes("mistral")) return "mistral";
  if (m.includes("qwen")) return "qwen";
  if (m.includes("llama") || m.includes("meta")) return "meta";
  if (m.includes("kimi") || m.includes("moonshot")) return "moonshotai";
  if (m.includes("glm") || m.includes("zhipu")) return "zhipu";
  if (m.includes("/")) {
    const prefix = m.split("/")[0];
    if (PROVIDER_ICONS[prefix]) return prefix;
  }
  return p || "openrouter";
}

// Infer the brand from a model id (e.g. "anthropic/claude-..." or "gpt-5").
// Product/model icons (Claude, Grok, Kimi, GLM, Google, Codex) win over the company icon.
function modelBrand(model: string, provider?: string | null): string {
  const m = model.toLowerCase();
  const p = (provider || "").toLowerCase();

  // Claude models MUST use Claude icon, even if provider is Anthropic or model id starts with anthropic/
  if (
    m.includes("claude") ||
    m.includes("opus") ||
    m.includes("sonnet") ||
    m.includes("haiku") ||
    m.includes("fable")
  ) {
    return "claude";
  }

  if (p === "claude") return "claude";
  if (p === "codex" || m.includes("codex")) return "codex";
  if (m.includes("grok")) return "grok";
  if (m.includes("groq")) return "groq";
  if (m.includes("mistral")) return "mistral";
  if (m.includes("kimi")) return "kimi";
  if (m.includes("glm")) return "zhipu";
  if (m.includes("gemini") || m.includes("gemma")) return "gemini-model";
  if (m.includes("deepseek")) return "deepseek";
  if (m.includes("qwen")) return "qwen";
  if (m.includes("llama")) return "meta";
  if (m.includes("muse")) return "muse";
  if (m.includes("copilot")) return "github-copilot";
  if (m === "pi" || m === "oh-my-pi" || m === "ohmypi" || m.startsWith("pi-") || m.startsWith("pi/") || m.endsWith("/pi")) return "pi";
  if (/(^|\/)(gpt|o1|o3|o4)/.test(m) || m.includes("sol") || m.includes("terra") || m.includes("luna")) return "openai";

  if (p === "anthropic" || m.startsWith("anthropic/")) return "anthropic";
  if (m.includes("/")) return m.split("/")[0];
  if (p && PROVIDER_ICONS[p]) return p;
  return "ollama";
}

export function ProviderIcon({
  provider,
  model,
  size = 16,
  className,
  preferProvider = false,
}: {
  provider?: string | null;
  model?: string | null;
  size?: number;
  className?: string;
  preferProvider?: boolean;
}) {
  let key: string;
  const p = (provider || "").toLowerCase();
  if (preferProvider) {
    key = inferCompanyProvider(model || "", provider);
  } else {
    key = model ? modelBrand(model, provider) : p;
    if (key === "ollama" && p && PROVIDER_ICONS[p]) {
      key = p;
    }
  }
  const Icon = PROVIDER_ICONS[key] || PROVIDER_ICONS[p];
  if (!Icon) return <MessageSquare className={className} strokeWidth={1.5} />;
  return <Icon size={size} className={className} />;
}
