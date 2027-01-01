import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Blocks,
  Plug,
  Loader2,
  Webhook,
  ScrollText,
  SquareSlash,
  Search,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  Check,
  Info,
  BookText,
  Brain,
  GalleryVerticalEnd,
  FileText,
  FileDown,
  Filter,
  RefreshCw,
  X,
  ChevronDown,
} from "lucide-react";
import { GitHubLight, GitHubDark } from "@ridemountainpig/svgl-react";
import { ModelContextProtocol } from "./McpIcon";
import { api, type Agent, type HookFile, type PluginInstallPreview, type PluginListItem } from "../lib/api";
import { useWorkspaces } from "../lib/workspace-context";
import { useAuth } from "../lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PluginIcon } from "./PluginIcon";
import { SkillsView } from "./SkillsDialog";
import { RulesView, RuleEditorDialog } from "./RulesDialog";
import { CommandsView, CommandEditorDialog } from "./CommandDialog";

import { ContextView } from "./ContextDialog";
import { WikiView } from "./WikiDialog";
import { MemoryView } from "./MemoryDialog";
import { ProjectSessionsView } from "./ProjectSessionsView";
import { ConnectorManager } from "@/components/connectors/ConnectorManager";
import { AgentsView } from "./AgentsView";
import { cn } from "@/lib/utils";

// ─── Constants ────────────────────────────────────────────────────────────────

const HOOK_META: Record<string, { label: string; description: string }> = {
  "session-start": {
    label: "Session Start",
    description: "Runs when a CLI session opens. Use for env setup, notifications.",
  },
  "session-end": {
    label: "Session End",
    description: "Runs when a CLI session closes. Use for cleanup, HEARTBEAT.md updates.",
  },
  "before-prompt": {
    label: "Before Prompt",
    description: "Runs before every LLM call. Stdout injected into system prompt.",
  },
  "before-mcp": {
    label: "Before MCP Tool",
    description: "Runs before MCP tool executes. Exit code 1 blocks the tool.",
  },
  "before-shell": {
    label: "Before Shell",
    description: "Runs before shell commands in scheduled jobs.",
  },
};

const PLUGIN_CATEGORIES = ["All", "Productivity", "DevOps", "AI", "Analytics", "Communication", "Community", "Developer", "Business", "Design"];

// ─── Hook row ─────────────────────────────────────────────────────────────────

function HookRow({
  hookType,
  hook,
  onEdit,
}: {
  hookType: string;
  hook: HookFile | undefined;
  onEdit: () => void;
}) {
  const meta = HOOK_META[hookType];
  if (!meta) return null;
  const active = hook?.exists ?? false;

  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card px-3.5 py-2.5">
      {/* Active indicator */}
      {active ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.5} />
      ) : (
        <Circle className="h-4 w-4 shrink-0 text-muted-foreground/40" strokeWidth={1.5} />
      )}

      {/* Label + description */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-medium">{meta.label}</span>
          {active && (
            <Badge variant="secondary" className="text-[10px] font-normal text-primary">
              Active
            </Badge>
          )}
        </div>
        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{meta.description}</p>
      </div>

      {/* Edit button */}
      <Button
        variant="outline"
        size="sm"
        className="h-7 shrink-0 px-3 text-xs"
        onClick={onEdit}
      >
        {active ? "Edit" : "Add"}
      </Button>
    </div>
  );
}

// ─── Hook editor modal ─────────────────────────────────────────────────────────

function HookEditor({
  workspaceId,
  hookType,
  initial,
  onClose,
  onSaved,
}: {
  workspaceId: number;
  hookType: string;
  initial: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [content, setContent] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const meta = HOOK_META[hookType];

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.writeHook(workspaceId, hookType, content);
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e?.toString() || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const del = async () => {
    if (!confirm("Delete this hook script?")) return;
    try {
      await api.deleteHook(workspaceId, hookType);
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e?.toString() || "Delete failed");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-xl border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center gap-3 border-b px-5 py-3">
          <Webhook className="h-4 w-4 text-primary" strokeWidth={1.5} />
          <span className="font-semibold">{meta?.label} Hook</span>
          <span className="ml-auto text-xs text-muted-foreground">{hookType}.sh</span>
        </div>

        {/* Description */}
        <p className="border-b px-5 py-2 text-xs text-muted-foreground">{meta?.description}</p>

        {/* Editor */}
        <textarea
          className="min-h-64 flex-1 resize-none bg-transparent p-5 font-mono text-xs leading-relaxed outline-none"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          spellCheck={false}
          placeholder={`#!/bin/bash\n# ${meta?.label} hook\n`}
        />

        {/* Error */}
        {error && <p className="border-t px-5 py-2 text-xs text-destructive">{error}</p>}

        {/* Footer */}
        <div className="flex items-center gap-2 border-t px-5 py-3">
          <Button size="sm" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
          {initial && (
            <Button size="sm" variant="destructive" onClick={del}>
              Delete
            </Button>
          )}
          <Button size="sm" variant="ghost" className="ml-auto" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Plugin row ────────────────────────────────────────────────────────────────

type InstallStep =
  | { kind: "idle" }
  | { kind: "installing"; steps: { label: string; done: boolean }[] }
  | { kind: "auth"; service: string; authType: string }
  | { kind: "done" };

function PluginRow({
  plugin,
  wsName,
  onInstall,
  onUninstall,
  installing,
  uninstalling,
  scope,
}: {
  plugin: PluginListItem & { workspaceName?: string };
  wsName: string;
  onInstall: () => void;
  onUninstall: () => void;
  installing: boolean;
  uninstalling: boolean;
  scope: { type: string; id: string };
}) {
  const [expanded, setExpanded] = useState(false);
  const [installStep, setInstallStep] = useState<InstallStep>({ kind: "idle" });
  const [authValue, setAuthValue] = useState("");

  useEffect(() => {
    if (!installing) {
      if (installStep.kind === "installing") {
        const needsAuth = plugin.connectorAuth.length > 0;
        if (needsAuth) {
          setInstallStep({ kind: "auth", service: plugin.connectorAuth[0].service, authType: plugin.connectorAuth[0].authType });
        } else {
          setInstallStep({ kind: "done" });
          setTimeout(() => setInstallStep({ kind: "idle" }), 3000);
        }
      }
      return;
    }
    const steps = [
      plugin.skillCount > 0 ? `Downloading ${plugin.skillCount} skill${plugin.skillCount > 1 ? "s" : ""}` : null,
      plugin.mcpCount > 0 ? `Adding ${plugin.mcpCount} MCP server${plugin.mcpCount > 1 ? "s" : ""}` : null,
      "Registering plugin",
    ].filter(Boolean) as string[];
    setInstallStep({ kind: "installing", steps: steps.map((l) => ({ label: l, done: false })) });
    steps.forEach((_, i) => {
      setTimeout(() => {
        setInstallStep((prev) => {
          if (prev.kind !== "installing") return prev;
          const next = [...prev.steps];
          if (next[i]) next[i] = { ...next[i], done: true };
          return { kind: "installing", steps: next };
        });
      }, 400 * (i + 1));
    });
  }, [installing]);

  const showExpanded = expanded || installing || installStep.kind !== "idle";

  return (
    <div className={cn("flex flex-col rounded-lg border bg-card transition-colors", plugin.installed && "border-primary/30")}>
      {/* Main row */}
      <div
        className="flex cursor-pointer items-center gap-2.5 px-3.5 py-2.5"
        onClick={() => !installing && setExpanded((e) => !e)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === "Enter" && !installing && setExpanded((v) => !v)}
      >
        {/* Icon */}
        <PluginIcon
          pluginId={plugin.id}
          iconUrl={plugin.iconUrl}
          size={28}
          className="h-7 w-7 rounded-md"
        />

        {/* Name + badges */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-sm font-medium">{plugin.name}</span>
            {plugin.installed && (
              <Badge variant="secondary" className="shrink-0 text-[10px] font-normal">{wsName}</Badge>
            )}
            {plugin.featured && (
              <Badge className="shrink-0 bg-amber-500/15 text-[10px] text-amber-600 hover:bg-amber-500/20">Featured</Badge>
            )}

          </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2.5">
            {plugin.skillCount > 0 && <span className="flex items-center gap-1 text-[10px] text-muted-foreground" title="Skills"><ScrollText className="h-3.5 w-3.5" /> {plugin.skillCount}</span>}
            {plugin.mcpCount > 0 && <span className="flex items-center gap-1 text-[10px] text-muted-foreground" title="MCP Servers"><ModelContextProtocol className="h-3.5 w-3.5" /> {plugin.mcpCount}</span>}
            {(plugin.commandIds ? JSON.parse(plugin.commandIds).length : 0) > 0 && <span className="flex items-center gap-1 text-[10px] text-muted-foreground" title="Commands"><SquareSlash className="h-3.5 w-3.5" /> {JSON.parse(plugin.commandIds).length}</span>}
            {plugin.hookCount > 0 && <span className="flex items-center gap-1 text-[10px] text-muted-foreground" title="Hooks"><Webhook className="h-3.5 w-3.5" /> {plugin.hookCount}</span>}
            {(plugin.connectorIds ? JSON.parse(plugin.connectorIds).length : 0) > 0 && <span className="flex items-center gap-1 text-[10px] text-amber-600" title="Connectors"><Blocks className="h-3.5 w-3.5" /> {JSON.parse(plugin.connectorIds).length}</span>}
          </div>
        </div>

        {/* Right actions */}
        <div className="ml-auto flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
          {plugin.installed ? (
            <Button variant="secondary" size="sm" className="h-7 px-2 text-xs text-muted-foreground" disabled={uninstalling} onClick={onUninstall}>
              {uninstalling ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : (
                <Trash2 className="mr-1 h-2.5 w-2.5" strokeWidth={1.5} />
              )}
              {uninstalling ? "Uninstalling…" : "Uninstall"}
            </Button>
          ) : (
            <Button size="sm" className="h-7 gap-1 px-2.5 text-xs ring-1" disabled={installing} onClick={onInstall}>
              <Plus className="h-3 w-3" strokeWidth={1.5} />
              {installing ? "Installing…" : "Install"}
            </Button>
          )}

        </div>
      </div>

      {/* Expanded panel */}
      {showExpanded && (
        <div className="border-t px-4 py-3">
          {installStep.kind === "idle" && (
            <div className="space-y-1.5 text-xs text-muted-foreground">
              <p className="font-medium text-foreground mb-1">Includes</p>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {plugin.skillCount > 0 && <Badge variant="outline" className="font-normal gap-1 text-[10px]"><ScrollText className="h-3 w-3" /> {plugin.skillCount} Skill{plugin.skillCount > 1 ? "s" : ""}</Badge>}
                {plugin.mcpCount > 0 && <Badge variant="outline" className="font-normal gap-1 text-[10px]"><ModelContextProtocol className="h-3 w-3" /> {plugin.mcpCount} MCP Server{plugin.mcpCount > 1 ? "s" : ""}</Badge>}
                {(plugin.commandIds ? JSON.parse(plugin.commandIds).length : 0) > 0 && <Badge variant="outline" className="font-normal gap-1 text-[10px]"><SquareSlash className="h-3 w-3" /> {JSON.parse(plugin.commandIds).length} Command{(JSON.parse(plugin.commandIds).length > 1) ? "s" : ""}</Badge>}
                {plugin.hookCount > 0 && <Badge variant="outline" className="font-normal gap-1 text-[10px]"><Webhook className="h-3 w-3" /> {plugin.hookCount} Hook{plugin.hookCount > 1 ? "s" : ""}</Badge>}
                {(plugin.connectorIds ? JSON.parse(plugin.connectorIds).length : 0) > 0 && <Badge variant="outline" className="font-normal gap-1 text-[10px] border-amber-500/30 text-amber-600 dark:text-amber-400"><Blocks className="h-3 w-3" /> {JSON.parse(plugin.connectorIds).length} Connector{(JSON.parse(plugin.connectorIds).length > 1) ? "s" : ""}</Badge>}
              </div>
              {plugin.installed && plugin.connectorAuth.length > 0 && (
                <p className="mt-2 rounded-md bg-amber-500/10 px-2.5 py-1.5 text-amber-700">
                  Configure credentials in Settings → Connectors.
                </p>
              )}
              <p className="pt-1 text-muted-foreground/60">by {plugin.author} · v{plugin.version}</p>
            </div>
          )}
          {installStep.kind === "installing" && (
            <div className="space-y-1.5 text-xs">
              <p className="font-medium">Installing…</p>
              {installStep.steps.map((step, i) => (
                <div key={i} className={cn("flex items-center gap-2", step.done ? "text-foreground" : "text-muted-foreground")}>
                  {step.done ? <span>✓</span> : <Loader2 className="h-3 w-3 animate-spin" />}
                  {step.label}
                </div>
              ))}
            </div>
          )}
          {installStep.kind === "auth" && (
            <div className="space-y-2 text-xs">
              <p className="font-medium">Connect {installStep.service}</p>
              <p className="text-muted-foreground">
                {installStep.authType === "oauth" ? `Authorize ${installStep.service} to continue.` : `Enter your ${installStep.service} API key.`}
              </p>
              {installStep.authType === "oauth" ? (
                <Button size="sm" className="h-7 text-xs" onClick={() => setInstallStep({ kind: "done" })}>
                  Connect with {installStep.service} →
                </Button>
              ) : (
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="password"
                    placeholder="API Key"
                    value={authValue}
                    onChange={(e) => setAuthValue(e.target.value)}
                    className="h-7 flex-1 rounded-md border bg-background px-2 text-xs outline-none"
                  />
                  <Button
                    size="sm"
                    className="h-7 text-xs"
                    disabled={!authValue.trim()}
                    onClick={async () => {
                      try {
                        await api.setConnector(scope.type as any, scope.id, installStep.service, { api_key: authValue });
                      } catch (e) {
                        console.error("Failed to save connector", e);
                      }
                      setInstallStep({ kind: "done" });
                      setTimeout(() => setInstallStep({ kind: "idle" }), 3000);
                    }}
                  >
                    Save &amp; Finish
                  </Button>
                </div>
              )}
              <button className="text-muted-foreground hover:text-foreground" onClick={() => { setInstallStep({ kind: "done" }); setTimeout(() => setInstallStep({ kind: "idle" }), 3000); }}>
                Skip for now
              </button>
            </div>
          )}
          {installStep.kind === "done" && (
            <div className="space-y-0.5 text-xs">
              <p className="font-medium text-primary">✓ {plugin.name} installed!</p>
              <p className="text-muted-foreground">Your agent can now use {plugin.name} in this workspace.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main CustomizePage ────────────────────────────────────────────────────────

export function CustomizePage({ initialWorkspaceId, initialTab }: { initialWorkspaceId?: number, initialTab?: string }) {
  const navigate = useNavigate();
  const {
    workspaces,
    organizations,
    activeOrgId,
    setAddOpen,
    setPendingAgent,
    setPendingNewAgent,
    setPendingRepoImport,
    openWorkspace,
    openResumeTab,
  } = useWorkspaces();
  const { auth } = useAuth();

  const [tab, setTab] = useState<"plugins" | "agents" | "hooks" | "skills" | "commands" | "connectors" | "mcp" | "rules" | "context" | "memory" | "sessions" | "wiki">(() => {
    if (initialTab) return initialTab as any;
    return (sessionStorage.getItem("customizeTab") as any) || "plugins";
  });

  useEffect(() => {
    if (initialTab) setTab(initialTab as any);
  }, [initialTab]);

  useEffect(() => {
    sessionStorage.setItem("customizeTab", tab);
    window.dispatchEvent(new CustomEvent("customize-tab-sync", { detail: tab }));
    window.dispatchEvent(new CustomEvent("customize-tab", { detail: tab }));
  }, [tab]);

  useEffect(() => {
    const onTabChange = (e: any) => {
      if (e.detail) setTab(e.detail);
    };
    const onNavMounted = () => {
      window.dispatchEvent(new CustomEvent("customize-tab-sync", { detail: tab }));
    };
    window.addEventListener("customize-tab-change", onTabChange);
    window.addEventListener("customize-nav-mounted", onNavMounted);
    return () => {
      window.removeEventListener("customize-tab-change", onTabChange);
      window.removeEventListener("customize-nav-mounted", onNavMounted);
    };
  }, [tab]);

  type ScopeState = {
    type: "account" | "org" | "project";
    id: string;              // cloud ULID for org/account level ops
    localWorkspaceId?: number;
  };

  const [scope, setScope] = useState<ScopeState>(() => {
    if (initialWorkspaceId) {
      return { type: "project", id: "", localWorkspaceId: initialWorkspaceId };
    }
    const saved = sessionStorage.getItem("customizeScope");
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return { type: "account", id: auth?.user.id ?? "" };
  });

  useEffect(() => {
    sessionStorage.setItem("customizeScope", JSON.stringify(scope));
    window.dispatchEvent(new CustomEvent("customize-scope-sync", { detail: scope }));
  }, [scope]);

  useEffect(() => {
    const onScopeChange = (e: any) => {
      if (e.detail) {
        setScope(e.detail);
        if (e.detail.type === "project" && e.detail.localWorkspaceId) {
          navigate({ to: "/customize", search: { ws: e.detail.localWorkspaceId }, replace: true });
        } else {
          navigate({ to: "/customize", search: { ws: undefined }, replace: true });
        }
      }
    };
    const onNavMounted = () => {
      window.dispatchEvent(new CustomEvent("customize-scope-sync", { detail: scope }));
    };
    window.addEventListener("customize-scope-change", onScopeChange);
    window.addEventListener("customize-nav-mounted", onNavMounted);
    return () => {
      window.removeEventListener("customize-scope-change", onScopeChange);
      window.removeEventListener("customize-nav-mounted", onNavMounted);
    };
  }, [scope, navigate]);

  // Keep scope in sync with route param and auth.
  useEffect(() => {
    if (initialWorkspaceId) {
      const ws = workspaces.find((w) => w.id === initialWorkspaceId);
      if (ws) setScope({ type: "project", id: ws.project_id ?? "", localWorkspaceId: ws.id });
    } else if (scope.type === "account" && auth?.user.id && scope.id !== auth.user.id) {
      setScope({ type: "account", id: auth.user.id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialWorkspaceId, workspaces, auth]);

  const wsName = (localId?: number) => workspaces.find((w) => w.id === localId)?.name ?? "unknown";

  // ── Plugins state ──────────────────────────────────────────────────────────
  const [plugins, setPlugins] = useState<PluginListItem[]>([]);
  const [pluginsLoading, setPluginsLoading] = useState(false);
  const [pluginsError, setPluginsError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
    const [installing, setInstalling] = useState<string | null>(null);
  const [uninstalling, setUninstalling] = useState<string | null>(null);
  const [githubUrl, setGithubUrl] = useState("");
  const [urlInstalling, setUrlInstalling] = useState(false);
  const [urlResult, setUrlResult] = useState<string | null>(null);

  const loadPlugins = useCallback(async (q: string, cat: string, scp: { type: string, id: string }, silent = false) => {
    if (!silent) setPluginsLoading(true);
    setPluginsError(null);
    try {
      const data = q.trim()
        ? await api.searchPluginsCatalog(scp.type, scp.id, q)
        : await api.listPluginsCatalog(scp.type, scp.id, cat === "All" ? undefined : cat);
      setPlugins(data);
    } catch (e: any) {
      setPluginsError(e?.toString() || "Failed to load plugins");
      setPlugins([]);
    } finally {
      if (!silent) setPluginsLoading(false);
    }
  }, []);

  useEffect(() => { if (tab === "plugins" || tab === "mcp") loadPlugins(tab === "mcp" ? "" : query, tab === "mcp" ? "All" : category, scope); }, [tab, scope, query, category]);

  const [installPreview, setInstallPreview] = useState<{
    kind: "catalog" | "url";
    pluginId?: string;
    githubUrl?: string;
    preview: PluginInstallPreview;
  } | null>(null);
  const [confirmingInstall, setConfirmingInstall] = useState(false);

  const handleInstall = async (pluginId: string) => {
    if (!scope.id) return;
    setInstalling(pluginId);
    setPluginsError(null);
    try {
      const preview = await api.previewPluginInstall(pluginId);
      setInstallPreview({ kind: "catalog", pluginId, preview });
    } catch (e: any) {
      setPluginsError(e?.toString() || "Preview failed");
    } finally {
      setInstalling(null);
    }
  };

  const handleUninstall = async (pluginId: string) => {
    if (!scope || !confirm("Uninstall this plugin? Files are kept on disk.")) return;
    setUninstalling(pluginId);
    try { await api.uninstallPlugin(scope.type, scope.id, pluginId); await loadPlugins(query, category, scope, true); }
    catch (e: any) { setPluginsError(e?.toString() || "Uninstall failed"); }
    finally { setUninstalling(null); }
  };

  const handleInstallFromUrl = async () => {
    if (!githubUrl.trim() || !scope) return;
    setUrlInstalling(true); setUrlResult(null); setPluginsError(null);
    try {
      const url = githubUrl.trim();
      const preview = await api.previewPluginFromUrl(url);
      setInstallPreview({ kind: "url", githubUrl: url, preview });
    } catch (e: any) {
      setPluginsError(e?.toString() || "Preview from URL failed");
    } finally {
      setUrlInstalling(false);
    }
  };

  const handleConfirmInstall = async () => {
    if (!installPreview || !scope.id) return;
    setConfirmingInstall(true);
    setPluginsError(null);
    try {
      if (installPreview.kind === "catalog" && installPreview.pluginId) {
        await api.installPlugin(scope.type, scope.id, installPreview.pluginId);
      } else if (installPreview.kind === "url" && installPreview.githubUrl) {
        const msg = await api.installPluginFromUrl(scope.type, scope.id, installPreview.githubUrl);
        setUrlResult(msg);
        setGithubUrl("");
      }
      setInstallPreview(null);
      await loadPlugins(query, category, scope, true);
    } catch (e: any) {
      setPluginsError(e?.toString() || "Install failed");
    } finally {
      setConfirmingInstall(false);
    }
  };

  // ── Hooks state ────────────────────────────────────────────────────────────
  const [hooks, setHooks] = useState<HookFile[]>([]);
  const [hooksLoading, setHooksLoading] = useState(false);
  const [editingHook, setEditingHook] = useState<string | null>(null);
  const [addCommandOpen, setAddCommandOpen] = useState<any>(null);
  const [addRuleOpen, setAddRuleOpen] = useState<any>(null);

  // ── Skills sub-tab state ──────────────────────────────────────────────────
  const [skillsSubTab, setSkillsSubTab] = useState<"mine" | "library" | "create">("mine");
  const [connectorCategory, setConnectorCategory] = useState<"all" | "connectors" | "integrations">("all");

  const handleSkillsSubTabChange = (t: "mine" | "library" | "create") => {
    setSkillsSubTab(t);
    window.dispatchEvent(new CustomEvent("skills-subtab-change", { detail: t }));
  };

  const loadHooks = useCallback(async (scopeType: string, localWsId: number | undefined) => {
    if (scopeType !== "project" || !localWsId) { setHooks([]); return; }
    setHooksLoading(true);
    try { setHooks(await api.listHooks(localWsId)); }
    catch { setHooks([]); }
    finally { setHooksLoading(false); }
  }, []);

  useEffect(() => { loadHooks(scope.type, scope.localWorkspaceId); }, [scope.type, scope.localWorkspaceId, loadHooks]);

  // Broadcast search query to child views (rules, commands, wiki, memory)
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("customize-search", { detail: query }));
  }, [query]);

  const editingHookFile = hooks.find((h) => h.hookType === editingHook);


  const go = (workspaceId: number) =>
    navigate({
      to: "/workspace/$workspaceId",
      params: { workspaceId: String(workspaceId) },
      search: {},
    });

  const saveAuthoredAgent = async (workspaceId: number, agent: Agent, skills: string[]) => {
    const existing = await api.listSkills(workspaceId).catch(() => []);
    const projectNames = new Set(existing.map((s) => s.name));
    for (const sName of skills) {
      if (!projectNames.has(sName)) {
        await api.materializeSkillToWorkspace(workspaceId, sName).catch(() => {});
      }
    }
    await api.saveAgent(workspaceId, agent);
  };

  return (
    <div className="flex h-full flex-col min-w-0 overflow-hidden">
      {/* ── Top Action Bar for Customize tabs (Search + Refresh + Filter + Tab Action) ── */}
      {tab !== "agents" && (
        <div className="flex h-12 shrink-0 items-center gap-2 sm:gap-2.5 bg-card/15 px-3 sm:px-5 overflow-x-auto no-scrollbar">
          {/* Skills SubTab Switcher (My Skills | Browse Library | New / Import) before search bar */}
          {tab === "skills" && (
            <div className="flex h-7 items-center gap-0.5 rounded-md border bg-background p-[2px] shrink-0">
              <button
                type="button"
                onClick={() => handleSkillsSubTabChange("mine")}
                className={cn(
                  "flex h-full items-center px-2 text-xs font-medium rounded-sm transition-colors",
                  skillsSubTab === "mine"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted"
                )}
              >
                My Skills
              </button>
              <button
                type="button"
                onClick={() => handleSkillsSubTabChange("library")}
                className={cn(
                  "flex h-full items-center px-2 text-xs font-medium rounded-sm transition-colors",
                  skillsSubTab === "library"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted"
                )}
              >
                Browse Library
              </button>
              <button
                type="button"
                onClick={() => handleSkillsSubTabChange("create")}
                className={cn(
                  "flex h-full items-center px-2 text-xs font-medium rounded-sm transition-colors",
                  skillsSubTab === "create"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted"
                )}
              >
                New / Import
              </button>
            </div>
          )}

          {/* Connectors Category Switcher (All | Connectors | Integrations) before search bar */}
          {tab === "connectors" && (
            <div className="flex h-7 items-center gap-0.5 rounded-md border bg-background p-[2px] shrink-0">
              <button
                type="button"
                onClick={() => setConnectorCategory("all")}
                className={cn(
                  "flex h-full items-center px-2 text-xs font-medium rounded-sm transition-colors",
                  connectorCategory === "all"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted"
                )}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setConnectorCategory("connectors")}
                className={cn(
                  "flex h-full items-center px-2 text-xs font-medium rounded-sm transition-colors",
                  connectorCategory === "connectors"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted"
                )}
              >
                Connectors
              </button>
              <button
                type="button"
                onClick={() => setConnectorCategory("integrations")}
                className={cn(
                  "flex h-full items-center px-2 text-xs font-medium rounded-sm transition-colors",
                  connectorCategory === "integrations"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted"
                )}
              >
                Integrations
              </button>
            </div>
          )}

          {/* Search bar matching AgentsView / AgentsNavbar style */}
          <div className="relative flex min-w-[140px] flex-1 items-center">
            <Search className="absolute left-2.5 h-3.5 w-3.5 text-muted-foreground/60 pointer-events-none" />
            <Input
              placeholder={
                tab === "plugins"
                  ? "Search plugins by name, tag, category..."
                  : tab === "mcp"
                  ? "Search MCP servers..."
                  : tab === "skills"
                  ? "Search skills..."
                  : tab === "commands"
                  ? "Search commands..."
                  : tab === "hooks"
                  ? "Search lifecycle hooks..."
                  : tab === "rules"
                  ? "Search rules..."
                  : tab === "context"
                  ? "Search context files..."
                  : tab === "wiki"
                  ? "Search wiki pages..."
                  : tab === "memory"
                  ? "Search memory..."
                  : tab === "sessions"
                  ? "Search sessions..."
                  : tab === "connectors"
                  ? "Search connectors & integrations..."
                  : "Search..."
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (tab === "plugins" || tab === "mcp")) {
                  loadPlugins(query, category, scope);
                }
              }}
              className="h-7 w-full rounded-md pl-8 pr-7 text-xs bg-background/60 border-border/80 placeholder:text-muted-foreground/50 focus-visible:ring-1"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  if (tab === "plugins" || tab === "mcp") {
                    loadPlugins("", category, scope);
                  }
                }}
                className="absolute right-2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Filter dropdown for plugins category */}
          {tab === "plugins" && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 px-2 text-xs font-normal shrink-0"
                >
                  <Filter className="h-3 w-3 text-muted-foreground" />
                  <span>{category}</span>
                  <ChevronDown className="h-3 w-3 opacity-50" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                {PLUGIN_CATEGORIES.map((cat) => (
                  <DropdownMenuItem
                    key={cat}
                    onClick={() => {
                      setCategory(cat);
                      loadPlugins(query, cat, scope);
                    }}
                    className={cn(
                      "text-xs justify-between",
                      category === cat && "font-semibold text-primary"
                    )}
                  >
                    <span>{cat}</span>
                    {category === cat && <Check className="h-3 w-3 text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {/* Refresh button */}
          <Button
            variant="outline"
            size="icon"
            className="h-7 w-7 shrink-0"
            onClick={() => {
              if (tab === "plugins" || tab === "mcp") {
                loadPlugins(query, category, scope);
              } else if (tab === "hooks") {
                loadHooks(scope.type, scope.localWorkspaceId);
              } else if (tab === "rules") {
                window.dispatchEvent(new CustomEvent("refresh-rules"));
              } else if (tab === "commands") {
                window.dispatchEvent(new CustomEvent("refresh-commands"));
              } else if (tab === "skills") {
                window.dispatchEvent(new CustomEvent("refresh-skills"));
              } else if (tab === "context") {
                window.dispatchEvent(new CustomEvent("refresh-context"));
              } else if (tab === "wiki") {
                window.dispatchEvent(new CustomEvent("refresh-wiki"));
              } else if (tab === "memory") {
                window.dispatchEvent(new CustomEvent("refresh-memory"));
              } else if (tab === "connectors") {
                window.dispatchEvent(new CustomEvent("refresh-connectors"));
              }
            }}
            title="Refresh"
          >
            <RefreshCw
              className={cn(
                "h-3.5 w-3.5 text-muted-foreground",
                (pluginsLoading || hooksLoading) && "animate-spin"
              )}
            />
          </Button>

          {/* Context tab actions: New + Seed button next to refresh icon */}
          {tab === "context" && scope.type === "project" && (
            <>
              <Button
                size="sm"
                className="h-7 gap-1 px-2 text-xs font-medium shrink-0"
                onClick={() => window.dispatchEvent(new CustomEvent("new-context"))}
              >
                <Plus className="h-3 w-3" />
                <span>New file</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1 px-2 text-xs font-medium shrink-0"
                onClick={() => window.dispatchEvent(new CustomEvent("seed-context"))}
                title="Copy README, CLAUDE.md, brand-voice, AGENTS.md, about.md into context"
              >
                <FileDown className="h-3 w-3" />
                <span>Seed from workspace</span>
              </Button>
            </>
          )}

          {/* Tab-specific action buttons */}
          {tab === "rules" && scope.type === "project" && (
            <Button
              size="sm"
              className="h-7 gap-1 px-2 text-xs font-medium shrink-0"
              onClick={() =>
                setAddRuleOpen({
                  slug: "",
                  name: "",
                  description: "",
                  content: "",
                  alwaysApply: true,
                  isNew: true,
                })
              }
            >
              <Plus className="h-3 w-3" />
              <span>New Rule</span>
            </Button>
          )}

          {tab === "commands" && scope.type === "project" && (
            <Button
              size="sm"
              className="h-7 gap-1 px-2 text-xs font-medium shrink-0"
              onClick={() =>
                setAddCommandOpen({
                  name: "",
                  slash: "",
                  description: "",
                  content: "",
                  isNew: true,
                })
              }
            >
              <Plus className="h-3 w-3" />
              <span>Add Command</span>
            </Button>
          )}

          {tab === "wiki" && scope.type === "project" && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1 px-2 text-xs font-medium shrink-0"
                onClick={() => window.dispatchEvent(new CustomEvent("seed-wiki"))}
                title="Create pages from README, CLAUDE.md, docs/"
              >
                <FileDown className="h-3 w-3" />
                <span>Seed</span>
              </Button>
              <Button
                size="sm"
                className="h-7 gap-1 px-2 text-xs font-medium shrink-0"
                onClick={() => window.dispatchEvent(new CustomEvent("new-wiki"))}
              >
                <Plus className="h-3 w-3" />
                <span>New Page</span>
              </Button>
            </>
          )}

          {tab === "memory" && scope.type === "project" && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1 px-2 text-xs font-medium shrink-0 text-destructive hover:bg-destructive/10"
                onClick={() => window.dispatchEvent(new CustomEvent("wipe-memory"))}
                title="Wipe all memory for this project"
              >
                <Trash2 className="h-3 w-3" />
                <span>Wipe memory</span>
              </Button>
              <Button
                size="sm"
                className="h-7 gap-1 px-2 text-xs font-medium shrink-0"
                onClick={() => window.dispatchEvent(new CustomEvent("new-memory"))}
              >
                <Plus className="h-3 w-3" />
                <span>New Memory</span>
              </Button>
            </>
          )}

          {tab === "plugins" && (
            <Button
              size="sm"
              className="h-7 gap-1 px-2 text-xs font-medium shrink-0"
              onClick={() => loadPlugins(query, category, scope)}
            >
              <Search className="h-3 w-3" />
              <span>Search</span>
            </Button>
          )}
        </div>
      )}

      {/* ── Agents tab ───────────────────────────────────────────────────────── */}
      <div className={cn("min-h-0 flex-1 flex-col overflow-hidden", tab === "agents" ? "flex" : "hidden")}>
        <AgentsView
          initialWorkspaceId={scope?.type === "project" ? scope?.localWorkspaceId : undefined}
          workspaces={workspaces}
          organizations={organizations}
          activeOrgId={activeOrgId}
          onUseInProject={async (id, workspaceId) => {
            await api.installCatalogAgent(workspaceId, id);
            go(workspaceId);
          }}
          onUseInNewProject={(id) => {
            setPendingAgent(id);
            setAddOpen(true);
          }}
          onCreateInProject={async (agent, skills, workspaceId) => {
            await saveAuthoredAgent(workspaceId, agent, skills);
            go(workspaceId);
          }}
          onCreateInNewProject={(agent, skills) => {
            setPendingNewAgent({ agent, skills });
            setAddOpen(true);
          }}
          onImportRepoNewProject={(repo, gitRef) => {
            setPendingRepoImport({ repo, gitRef });
            setAddOpen(true);
          }}
          onAddSkill={() =>
            navigate({ to: "/settings", search: { tab: "account", section: "Skills" } })
          }
          onAddConnector={(scopeType) =>
            navigate({ to: "/settings", search: { tab: scopeType, section: "Connectors" } })
          }
          onResume={(workspaceId, cli, sessionId) => {
            openWorkspace(workspaceId, cli);
            openResumeTab(workspaceId, cli, sessionId);
            go(workspaceId);
          }}
        />
      </div>

      {/* ── Rules tab ────────────────────────────────────────────────────────── */}
      <div className={cn("min-h-0 flex-1 flex-col overflow-hidden", tab === "rules" ? "flex" : "hidden")}>
        {scope && scope.type === "project" ? (
             <RulesView workspaceId={scope.localWorkspaceId ?? 0} />
          ) : (
             <div className="flex flex-col items-center justify-center py-16 text-center px-5">
               <ScrollText className="h-8 w-8 text-muted-foreground/40" strokeWidth={1} />
               <p className="mt-3 text-sm text-muted-foreground">Select a project to manage rules.</p>
             </div>
          )}
      </div>

      {/* ── Context tab ──────────────────────────────────────────────────────── */}
      <div className={cn("min-h-0 flex-1 flex-col overflow-hidden", tab === "context" ? "flex" : "hidden")}>
        {scope && scope.type === "project" ? (
             <ContextView workspaceId={scope.localWorkspaceId ?? 0} hideHeader={true} />
          ) : (
             <div className="flex flex-col items-center justify-center py-16 text-center px-5">
               <FileText className="h-8 w-8 text-muted-foreground/40" strokeWidth={1} />
               <p className="mt-3 text-sm text-muted-foreground">Select a project to manage context files.</p>
             </div>
          )}
      </div>

      {/* ── Wiki tab ─────────────────────────────────────────────────────────── */}
      <div className={cn("min-h-0 flex-1 flex-col overflow-hidden", tab === "wiki" ? "flex" : "hidden")}>
        {scope && scope.type === "project" ? (
             <WikiView workspaceId={scope.localWorkspaceId ?? 0} hideSearch={true} hideHeader={true} />
          ) : (
             <div className="flex flex-col items-center justify-center py-16 text-center px-5">
               <BookText className="h-8 w-8 text-muted-foreground/40" strokeWidth={1} />
               <p className="mt-3 text-sm text-muted-foreground">Select a project to manage wiki pages.</p>
             </div>
          )}
      </div>

      {/* ── Memory tab ───────────────────────────────────────────────────────── */}
      <div className={cn("min-h-0 flex-1 flex-col overflow-hidden", tab === "memory" ? "flex" : "hidden")}>
        {scope && scope.type === "project" ? (
             <MemoryView workspaceId={scope.localWorkspaceId ?? 0} hideSearch={true} hideHeader={true} />
          ) : (
             <div className="flex flex-col items-center justify-center py-16 text-center px-5">
               <Brain className="h-8 w-8 text-muted-foreground/40" strokeWidth={1} />
               <p className="mt-3 text-sm text-muted-foreground">Select a project to manage memory.</p>
             </div>
          )}
      </div>

      {/* ── Sessions tab ─────────────────────────────────────────────────────── */}
      <div className={cn("min-h-0 flex-1 flex-col overflow-hidden", tab === "sessions" ? "flex" : "hidden")}>
        {scope && scope.type === "project" ? (
             <ProjectSessionsView workspaceId={scope.localWorkspaceId ?? 0} />
          ) : (
             <div className="flex flex-col items-center justify-center py-16 text-center px-5">
               <GalleryVerticalEnd className="h-8 w-8 text-muted-foreground/40" strokeWidth={1} />
               <p className="mt-3 text-sm text-muted-foreground">Select a project to view saved sessions.</p>
             </div>
          )}
      </div>

      {/* ── Plugins tab ──────────────────────────────────────────────────────── */}
      <div className={cn("flex-col min-h-0 flex-1", tab === "plugins" ? "flex" : "hidden")}>
        <ScrollArea className="min-h-0 flex-1">
          <div className="flex flex-col gap-3 px-5 py-4">
            {/* Category pills */}
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              {PLUGIN_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => { setCategory(cat); loadPlugins(query, cat, scope); }}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                    category === cat
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-muted-foreground hover:bg-muted",
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>



            {/* Error */}
            {pluginsError && (
              <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{pluginsError}</div>
            )}

            {/* No workspace */}
            {!scope && (
              <div className="rounded-xl border border-dashed py-16 text-center">
                <ModelContextProtocol className="mx-auto h-8 w-8 text-muted-foreground/40" strokeWidth={1} />
                <p className="mt-3 text-sm text-muted-foreground">Select a project to browse and install plugins.</p>
              </div>
            )}

            {/* Loading */}
            {pluginsLoading && (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading plugins…
              </div>
            )}

            {/* Empty */}
            {!pluginsLoading && scope && plugins.length === 0 && !pluginsError && (
              <div className="rounded-xl border border-dashed py-16 text-center">
                <ModelContextProtocol className="mx-auto h-8 w-8 text-muted-foreground/40" strokeWidth={1} />
                <p className="mt-3 text-sm text-muted-foreground">
                  {query ? "No plugins match your search." : "No plugins in catalog yet — install from a GitHub URL above."}
                </p>
              </div>
            )}

            {/* Plugin list */}
            {!pluginsLoading && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {plugins.map((p) => (
                  <PluginRow
                    key={p.id}
                    plugin={p}
                    wsName={scope ? wsName(scope.localWorkspaceId) : ""}
                    scope={scope}
                    onInstall={() => handleInstall(p.id)}
                    onUninstall={() => handleUninstall(p.id)}
                    installing={installing === p.id}
                    uninstalling={uninstalling === p.id}
                  />
                ))}
              </div>
            )}
          </div>
        </ScrollArea>
          {/* Install from URL Fixed Bottom Bar */}
          <div className="flex items-center shrink-0 border-t bg-card px-5" style={{ height: 44 }}>
            <div className="flex w-full items-center gap-3">
              <div className="relative flex-1">
                <GitHubLight className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground dark:hidden" />
                <GitHubDark className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground hidden dark:block" />
                <input
                  type="text"
                  placeholder="Paste a GitHub repo URL with a superconsole.json manifest."
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleInstallFromUrl()}
                  className="h-8 w-full rounded-md border bg-background pl-8 pr-20 text-xs outline-none focus:ring-1 focus:ring-primary"
                />
                <Button 
                  size="sm" 
                  className="absolute right-0 top-0 bottom-0 h-full rounded-l-none rounded-r-md px-3 text-[10px]" 
                  disabled={urlInstalling || !githubUrl.trim()} 
                  onClick={handleInstallFromUrl}
                >
                  {urlInstalling ? "Installing…" : "Install"}
                </Button>
              </div>
              <a
                href="https://github.com/SuperConsoleAI/plugins/blob/main/manifest/superconsole.json"
                target="_blank"
                rel="noreferrer"
                title="View manifest example"
                className="text-muted-foreground hover:text-primary transition-colors"
              >
                <Info className="h-4 w-4" />
              </a>
              {urlResult && <span className="text-[10px] text-primary truncate max-w-[150px]">✓ {urlResult}</span>}
            </div>
          </div>
        </div>

      {/* ── Hooks tab ────────────────────────────────────────────────────────── */}
      <div className={cn("min-h-0 flex-1 flex-col overflow-hidden", tab === "hooks" ? "flex" : "hidden")}>
        <ScrollArea className="min-h-0 flex-1">
          <div className="flex flex-col gap-2 px-5 py-4">
            {/* No workspace */}
            {!scope && (
              <div className="rounded-xl border border-dashed py-16 text-center">
                <Webhook className="mx-auto h-8 w-8 text-muted-foreground/40" strokeWidth={1} />
                <p className="mt-3 text-sm text-muted-foreground">Select a project to manage lifecycle hooks.</p>
              </div>
            )}

            {/* Loading */}
            {hooksLoading && (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading hooks…
              </div>
            )}

            {/* Hook rows */}
            {!hooksLoading && scope && Object.keys(HOOK_META).map((hookType) => (
              <HookRow
                key={hookType}
                hookType={hookType}
                hook={hooks.find((h) => h.hookType === hookType)}
                onEdit={() => setEditingHook(hookType)}
              />
            ))}
          </div>
        </ScrollArea>
      </div>

      {/* ── Skills tab ────────────────────────────────────────────────────────── */}
      <div className={cn("min-h-0 flex-1 flex-col overflow-hidden", tab === "skills" ? "flex" : "hidden")}>
        {scope && scope.type === "project" ? (
             <SkillsView
               workspaceId={scope.localWorkspaceId ?? 0}
               hideTabs={true}
               activeSubTab={skillsSubTab}
               onSubTabChange={handleSkillsSubTabChange}
             />
          ) : (
             <div className="flex flex-col items-center justify-center py-16 text-center px-5">
               <ScrollText className="h-8 w-8 text-muted-foreground/40" strokeWidth={1} />
               <p className="mt-3 text-sm text-muted-foreground">Select a project to manage skills.</p>
             </div>
          )}
      </div>
      
      {/* ── Commands tab ──────────────────────────────────────────────────────── */}
      <div className={cn("min-h-0 flex-1 flex-col overflow-hidden", tab === "commands" ? "flex" : "hidden")}>
        <ScrollArea className="min-h-0 flex-1">
          {scope && scope.type === "project" ? (
             <CommandsView workspaceId={scope.localWorkspaceId ?? 0} />
          ) : (
             <div className="flex flex-col items-center justify-center py-16 text-center px-5">
               <SquareSlash className="h-8 w-8 text-muted-foreground/40" strokeWidth={1} />
               <p className="mt-3 text-sm text-muted-foreground">Select a project to manage commands.</p>
             </div>
          )}
        </ScrollArea>
      </div>

      {/* ── Connectors tab ────────────────────────────────────────────────────── */}
      <div className={cn("min-h-0 flex-1 flex-col overflow-hidden", tab === "connectors" ? "flex" : "hidden")}>
        <ScrollArea className="min-h-0 flex-1">
          {scope ? (
             <div className="flex flex-col gap-3 px-5 py-4">
               <div className="rounded-xl border bg-card overflow-hidden">
                 <ConnectorManager
                   scope={scope.type}
                   scopeId={scope.type === "project" ? (scope.id || undefined) : scope.id}
                   localWorkspaceId={scope.localWorkspaceId}
                   localProjectId={scope.id}
                   category={connectorCategory}
                   searchQuery={query}
                 />
               </div>
             </div>
          ) : (
             <div className="flex flex-col items-center justify-center py-16 text-center px-5">
               <Plug className="h-8 w-8 text-muted-foreground/40" strokeWidth={1} />
               <p className="mt-3 text-sm text-muted-foreground">Select a scope to manage connectors.</p>
             </div>
          )}
        </ScrollArea>
      </div>

      {/* ── MCP tab ──────────────────────────────────────────────────────────── */}
      <div className={cn("min-h-0 flex-1 flex-col overflow-hidden", tab === "mcp" ? "flex" : "hidden")}>
        <ScrollArea className="min-h-0 flex-1">
          <div className="flex flex-col gap-2 px-5 py-4">
            <div className="rounded-xl border bg-card overflow-hidden">
              {pluginsLoading ? (
                <div className="flex justify-center p-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
              ) : plugins.filter(p => p.installed && (p.mcpCount > 0 || (p.mcpUrl && p.mcpUrl !== '[]') || (p.mcpIds && p.mcpIds !== '[]'))).length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">No MCP servers installed.</div>
              ) : (
                <div className="flex flex-col divide-y divide-border">
                  {plugins.filter(p => p.installed && (p.mcpCount > 0 || (p.mcpUrl && p.mcpUrl !== '[]') || (p.mcpIds && p.mcpIds !== '[]'))).map((p) => (
                    <div key={p.id} className="flex items-center gap-3 p-3">
                      <div className="flex h-8 w-8 items-center justify-center">
                        {p.iconUrl ? <img src={p.iconUrl} alt={p.name} className="h-6 w-6" /> : <ModelContextProtocol className="h-5 w-5 text-muted-foreground" />}
                      </div>
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-medium">{p.name}</span>
                          <img src={`https://github.com/${p.author}.png?size=32`} className="w-3.5 h-3.5 rounded-full" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                        </div>
                        <span className="text-xs text-muted-foreground">{p.author}</span>
                      </div>
                      <Check className="ml-auto h-4 w-4 text-muted-foreground/50" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </ScrollArea>
      </div>

      {/* ── Hook editor modal ─────────────────────────────────────────────────── */}
      {editingHook && scope && (
        <HookEditor
          workspaceId={scope.localWorkspaceId ?? 0}
          hookType={editingHook}
          initial={editingHookFile?.content ?? ""}
          onClose={() => setEditingHook(null)}
          onSaved={() => loadHooks(scope.type, scope.localWorkspaceId)}
        />
      )}

      {/* ── Command editor modal ──────────────────────────────────────────────── */}
      {scope && scope.type === "project" && (
        <>
          <CommandEditorDialog 
            workspaceId={scope.localWorkspaceId ?? 0} 
            editing={addCommandOpen} 
            setEditing={setAddCommandOpen} 
          />
          <RuleEditorDialog 
            workspaceId={scope.localWorkspaceId ?? 0} 
            editing={addRuleOpen} 
            setEditing={setAddRuleOpen} 
          />
        </>
      )}

      {/* ── Plugin install preview modal (P4-05) ─────────────────────────────── */}
      {installPreview && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-xl border bg-card shadow-xl flex flex-col">
            <div className="border-b px-5 py-3.5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">
                  Review Plugin Before Installing: {installPreview.preview.name}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  v{installPreview.preview.version} by {installPreview.preview.author || "unknown"} — nothing has been written to disk yet.
                </p>
              </div>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setInstallPreview(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs">
              {installPreview.preview.description && (
                <p className="text-muted-foreground">{installPreview.preview.description}</p>
              )}
              <div>
                <div className="font-semibold mb-1">
                  Skills ({installPreview.preview.skills.length})
                </div>
                {installPreview.preview.skills.length === 0 ? (
                  <p className="text-muted-foreground">None</p>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {installPreview.preview.skills.map((s) => (
                      <Badge key={s} variant="secondary" className="text-[11px]">{s}</Badge>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <div className="font-semibold mb-1">
                  Commands ({installPreview.preview.commands.length})
                </div>
                {installPreview.preview.commands.length === 0 ? (
                  <p className="text-muted-foreground">None</p>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {installPreview.preview.commands.map((c) => (
                      <Badge key={c} variant="secondary" className="text-[11px]">/{c}</Badge>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <div className="font-semibold mb-1">
                  Hooks ({installPreview.preview.hooks.length})
                </div>
                {installPreview.preview.hooks.length === 0 ? (
                  <p className="text-muted-foreground">None</p>
                ) : (
                  <div className="space-y-2">
                    {installPreview.preview.hooks.map((h) => (
                      <div key={h.hookType} className="rounded-md border bg-muted/40 p-2">
                        <div className="font-mono font-medium mb-1">{h.hookType}.sh</div>
                        <pre className="whitespace-pre-wrap break-all font-mono text-[11px] max-h-40 overflow-y-auto">
                          {h.content}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <div className="font-semibold mb-1">
                  MCP Servers ({installPreview.preview.mcps.length})
                </div>
                {installPreview.preview.mcps.length === 0 ? (
                  <p className="text-muted-foreground">None</p>
                ) : (
                  <div className="space-y-2">
                    {installPreview.preview.mcps.map((m) => (
                      <div key={m.id} className="rounded-md border bg-muted/40 p-2 font-mono text-[11px]">
                        <div className="font-semibold">{m.id}</div>
                        <div className="mt-1 break-all">
                          {m.command} {m.args.join(" ")}
                        </div>
                        {m.env.length > 0 && (
                          <div className="mt-1 text-muted-foreground">
                            Env keys: {m.env.map(([k]) => k).join(", ")}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="border-t px-5 py-3 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setInstallPreview(null)} disabled={confirmingInstall}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleConfirmInstall} disabled={confirmingInstall}>
                {confirmingInstall ? "Installing…" : "Confirm Install"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
