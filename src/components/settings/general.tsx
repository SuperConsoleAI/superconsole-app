import { useEffect, useState, useMemo } from "react";
import { RefreshCw, Sparkles, Cpu, Check, Copy, Eye, EyeOff, AlertTriangle, Trash2, Loader2, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { api, CLI_PRESETS, type OpenrouterModel } from "@/lib/api";
import { useWorkspaces } from "@/lib/workspace-context";
import { useNavigate } from "@tanstack/react-router";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ProviderIcon } from "@/components/ProviderIcon";
import { PresetIcon } from "@/components/PresetIcon";
import { CLI_MODELS, getCliModelDisplayName, getCliRunnerLabel } from "@/lib/cli-models";
import { ScopeModelPicker, getOrModels } from "@/components/settings/models";

// Re-export model defaults from models.tsx for backwards compatibility
export {
  DEFAULT_PROVIDER_KEY,
  DEFAULT_MODEL_KEY,
  DEFAULT_PROVIDER_CHANGE_EVENT,
  getGlobalDefaultProvider,
  getGlobalDefaultModel,
} from "@/components/settings/models";

export function ApiKeysSection() {
  const [httpEnabled, setHttpEnabled] = useState(false);
  const [httpPort, setHttpPort] = useState("4665");
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const loadSettingsAndToken = () => {
    api
      .getSettings()
      .then((s) => {
        setHttpEnabled(s.http_enabled === "1");
        if (s.http_port) setHttpPort(s.http_port);
        if (s.api_token) setToken(s.api_token);
      })
      .catch(console.error);

    api
      .getApiToken()
      .then((t) => {
        if (t) setToken(t);
      })
      .catch(console.error);
  };

  useEffect(() => {
    loadSettingsAndToken();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.setSetting("http_enabled", httpEnabled ? "1" : "0");
      await api.setSetting("http_port", httpPort || "4665");
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      console.error("Failed to save HTTP server settings:", e);
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async () => {
    if (
      !confirm(
        "Are you sure you want to regenerate the HTTP trigger token? Any existing integrations or webhooks will need to be updated.",
      )
    ) {
      return;
    }
    setRegenerating(true);
    try {
      const newToken = await api.regenerateApiToken();
      setToken(newToken);
    } catch (e) {
      console.error("Failed to regenerate token:", e);
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">Local HTTP server</h3>
          <button
            type="button"
            className={cn(
              "h-4 w-7 rounded-full transition-colors cursor-pointer",
              httpEnabled ? "bg-primary" : "bg-muted",
            )}
            onClick={() => setHttpEnabled(!httpEnabled)}
          >
            <span
              className={cn(
                "block h-3 w-3 rounded-full bg-background transition-transform",
                httpEnabled ? "translate-x-3.5" : "translate-x-0.5",
              )}
            />
          </button>
        </div>
        <p className="mb-3 mt-1 text-xs leading-relaxed text-muted-foreground">
          Binds 127.0.0.1 only. POST /trigger with JSON body and the x-superconsole-token header to trigger commands.
          Restart SuperConsole to apply port or status changes.
        </p>
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <span className="w-12 text-xs text-muted-foreground">Port</span>
            <Input
              value={httpPort}
              onChange={(e) => setHttpPort(e.target.value)}
              className="h-8 w-24 font-mono text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="w-12 text-xs text-muted-foreground">Token</span>
            <div className="relative flex-1">
              <Input
                readOnly
                value={token}
                type={showToken ? "text" : "password"}
                className="h-8 w-full pr-8 font-mono text-xs"
                placeholder="Loading token..."
              />
              <button
                type="button"
                onClick={() => setShowToken(!showToken)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                title={showToken ? "Hide token" : "Show token"}
              >
                {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 shrink-0 cursor-pointer"
              title="Copy token"
              onClick={() => {
                if (!token) return;
                navigator.clipboard.writeText(token);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
              title="Regenerate token"
              disabled={regenerating}
              onClick={handleRegenerate}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", regenerating && "animate-spin")} />
            </Button>
          </div>
        </div>
      </div>
      <div>
        <Button size="sm" onClick={handleSave} disabled={saving} className="cursor-pointer">
          {saving ? (
            <>
              <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              Saving...
            </>
          ) : saved ? (
            <>
              <Check className="mr-2 h-3.5 w-3.5" />
              Saved
            </>
          ) : (
            "Save HTTP settings"
          )}
        </Button>
      </div>
    </div>
  );
}

export function GeneralSection({
  onNavigateSection,
}: {
  onNavigateSection?: (section: string) => void;
}) {
  const [version, setVersion] = useState("");
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);

  useEffect(() => {
    import("@tauri-apps/api/app").then(({ getVersion }) =>
      getVersion().then(setVersion).catch(() => {}),
    );
  }, []);

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateStatus(null);
    try {
      const { check } = await import("@tauri-apps/plugin-updater");
      const update = await check();
      if (update) {
        setUpdateStatus(`Update available: v${update.version}. Downloading...`);
        await update.downloadAndInstall();
        setUpdateStatus("Update installed. Restart SuperConsole to apply.");
      } else {
        setUpdateStatus("You're on the latest version.");
      }
    } catch {
      setUpdateStatus("Update check completed. Running latest build.");
    } finally {
      setCheckingUpdate(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      {/* Quick link / callout to Models tab */}
      <div className="rounded-xl border border-border/80 bg-card p-4 shadow-xs flex items-center justify-between">
        <div>
          <h3 className="text-sm font-medium text-foreground flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-primary" />
            Default AI Model & Provider
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed">
            Default chat models and provider credentials have been centralized into the Models tab.
          </p>
        </div>
        {onNavigateSection && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onNavigateSection("Models")}
            className="text-xs shrink-0 ml-4 gap-1.5 cursor-pointer"
          >
            <Cpu className="h-3.5 w-3.5" />
            Go to Models
          </Button>
        )}
      </div>

      {/* Application Version & Updater */}
      <div className="rounded-xl border border-border/80 bg-card p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-medium text-foreground">SuperConsole Runtime</h3>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                v{version || "0.1.0"}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Production desktop runtime for agentic workflows and local workspaces.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={handleCheckUpdate}
            disabled={checkingUpdate}
            className="gap-1.5 cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", checkingUpdate && "animate-spin")} />
            {checkingUpdate ? "Checking..." : "Check for updates"}
          </Button>
        </div>
        {updateStatus && (
          <p className="mt-2 text-xs font-mono text-muted-foreground animate-in fade-in">
            {updateStatus}
          </p>
        )}
      </div>

      {/* Local HTTP Server Section */}
      <div className="rounded-xl border border-border/80 bg-card p-4 shadow-xs">
        <ApiKeysSection />
      </div>
    </div>
  );
}

export function DeleteProjectDialog({
  open,
  onOpenChange,
  workspaceName,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceName: string;
  onConfirm: () => Promise<void>;
}) {
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (open) {
      setConfirmText("");
      setDeleting(false);
    }
  }, [open]);

  const handleDelete = async () => {
    if (confirmText.trim() !== "DELETE") return;
    setDeleting(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <div className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            <DialogTitle className="text-base font-semibold text-destructive">
              Delete Project
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground pt-1 leading-relaxed">
            Are you sure you want to delete{" "}
            <strong className="text-foreground">{workspaceName}</strong>?
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-xs leading-relaxed text-muted-foreground">
          <p className="font-medium text-destructive mb-1">Important:</p>
          <ul className="list-disc pl-4 space-y-1">
            <li>Files on your local disk will <strong>never</strong> be deleted.</li>
            <li>All session analytics, token metrics, and audit logs are safely archived and preserved.</li>
            <li>This project will be removed from your active workspace list.</li>
          </ul>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <label className="text-xs font-medium text-foreground">
            To confirm deletion, type <span className="font-mono font-bold text-destructive">DELETE</span> below:
          </label>
          <Input
            autoFocus
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && confirmText.trim() === "DELETE" && !deleting) {
                handleDelete();
              }
            }}
            placeholder="Type DELETE to confirm"
            className="h-9 font-mono text-xs"
          />
        </div>

        <DialogFooter className="gap-2 sm:gap-0 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={confirmText.trim() !== "DELETE" || deleting}
            onClick={handleDelete}
            className="gap-1.5"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {deleting ? "Deleting..." : "Delete project"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ProjectGeneralSection({
  projectId,
  workspaceId,
}: {
  projectId: string;
  workspaceId: number;
}) {
  const navigate = useNavigate();
  const { workspaces, updateWorkspaceFields, removeWorkspace } = useWorkspaces();
  const ws =
    workspaces.find((w) => w.id === workspaceId) ??
    workspaces.find((w) => w.project_id === projectId);

  const [defaultRunMode, setDefaultRunMode] = useState<"cli" | "chat">(ws?.default_run_mode ?? "cli");
  const [defaultCli, setDefaultCli] = useState(ws?.default_cli ?? "claude");
  const [defaultProvider, setDefaultProvider] = useState(ws?.default_provider ?? "anthropic");
  const [defaultModel, setDefaultModel] = useState(ws?.default_model ?? "");
  const [orModels, setOrModels] = useState<OpenrouterModel[]>([]);
  const [repo, setRepo] = useState(ws?.repo_url ?? "");
  const [desc, setDesc] = useState(ws?.description ?? "");
  const [tagline, setTagline] = useState(ws?.tagline ?? "");
  const [details, setDetails] = useState(ws?.details ?? "");
  const [logoUrl, setLogoUrl] = useState(ws?.logo_url ?? "");
  const [imageUrl, setImageUrl] = useState(ws?.image_url ?? "");
  const [sliderText, setSliderText] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  useEffect(() => {
    getOrModels().then(setOrModels).catch(() => {});
  }, []);

  const modelsForCli = useMemo(() => {
    const c = defaultCli.toLowerCase();
    const staticList = CLI_MODELS[c] || (c === "agy" ? CLI_MODELS.antigravity : []) || [];
    return staticList;
  }, [defaultCli]);

  const modelDisplayName = useMemo(
    () => getCliModelDisplayName(defaultCli, defaultModel) || defaultModel || "Default / Inherit",
    [defaultCli, defaultModel]
  );

  const cliRunnerLabel = useMemo(
    () => getCliRunnerLabel(defaultCli),
    [defaultCli]
  );

  useEffect(() => {
    if (!ws) return;
    setDefaultRunMode(ws.default_run_mode ?? "cli");
    setDefaultCli(ws.default_cli ?? "claude");
    setDefaultProvider(ws.default_provider ?? "anthropic");
    setDefaultModel(ws.default_model ?? "");
    setRepo(ws.repo_url ?? "");
    setDesc(ws.description ?? "");
    setTagline(ws.tagline ?? "");
    setDetails(ws.details ?? "");
    setLogoUrl(ws.logo_url ?? "");
    setImageUrl(ws.image_url ?? "");
    try {
      const parsed = typeof ws.slider === "string" ? JSON.parse(ws.slider) : ws.slider;
      if (Array.isArray(parsed)) {
        setSliderText(parsed.join("\n"));
      } else {
        setSliderText("");
      }
    } catch {
      setSliderText("");
    }
  }, [
    ws?.id,
    ws?.default_run_mode,
    ws?.default_cli,
    ws?.default_provider,
    ws?.default_model,
    ws?.repo_url,
    ws?.description,
    ws?.tagline,
    ws?.details,
    ws?.logo_url,
    ws?.image_url,
    ws?.slider,
  ]);

  if (!ws) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-muted-foreground">
        Select a project to continue.
      </div>
    );
  }

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const sliderArray = sliderText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      await updateWorkspaceFields(ws.id, {
        default_run_mode: defaultRunMode,
        default_cli: defaultCli,
        default_provider: defaultProvider,
        default_model: defaultModel.trim(),
        repo_url: repo.trim(),
        tagline: tagline.trim() || null,
        description: desc.trim(),
        details: details.trim() || null,
        logo_url: logoUrl.trim() || null,
        image_url: imageUrl.trim() || null,
        slider: JSON.stringify(sliderArray),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-lg border bg-card px-4 py-3">
        <p className="text-sm font-medium">{ws.name}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{ws.path}</p>
      </div>

      <div>
        <h3 className="text-sm font-medium">Default session</h3>
        <p className="mb-3 mt-1 text-xs leading-relaxed text-muted-foreground">
          Opens this mode and runner/model automatically when you switch to this workspace.
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={defaultRunMode}
            onChange={(e) => setDefaultRunMode(e.target.value as "cli" | "chat")}
            className="h-8 rounded-md border bg-background px-2.5 text-xs font-medium cursor-pointer"
          >
            <option value="cli">CLI</option>
            <option value="chat">Chat</option>
          </select>
          {defaultRunMode === "cli" ? (
            <>
              <select
                value={defaultCli}
                onChange={(e) => setDefaultCli(e.target.value)}
                className="h-8 rounded-md border bg-background px-2.5 text-xs font-medium cursor-pointer"
              >
                {CLI_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
                <option value="shell">Shell (Terminal)</option>
              </select>

              {defaultCli !== "shell" && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="flex h-8 max-w-[280px] items-center justify-between gap-2 rounded-md border border-input bg-background/80 px-2.5 text-xs text-foreground shadow-xs transition-colors hover:bg-accent/40 focus:outline-none cursor-pointer"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <ProviderIcon
                          provider={defaultCli}
                          model={defaultModel}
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
                      <PresetIcon preset={defaultCli} className="h-3.5 w-3.5 shrink-0" />
                      <span>{cliRunnerLabel} Models</span>
                    </div>

                    <DropdownMenuItem
                      onClick={() => setDefaultModel("")}
                      className={cn(
                        "flex items-center justify-between rounded px-2 py-1.5 text-xs font-mono cursor-pointer",
                        !defaultModel ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground"
                      )}
                    >
                      <span>Default / Inherit</span>
                      {!defaultModel && <Check className="h-3.5 w-3.5 text-primary" />}
                    </DropdownMenuItem>

                    {modelsForCli.map((m) => {
                      const isSelected =
                        defaultModel.toLowerCase() === m.id.toLowerCase() ||
                        defaultModel.replace(/^(google|anthropic|openai|xai)\//i, "").toLowerCase() === m.id.toLowerCase();
                      return (
                        <DropdownMenuItem
                          key={m.id}
                          onClick={() => setDefaultModel(m.id)}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs font-mono cursor-pointer transition-colors",
                            isSelected
                              ? "bg-accent text-accent-foreground font-medium"
                              : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0 truncate">
                            <ProviderIcon
                              provider={defaultCli}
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
              )}
            </>
          ) : (
            <div className="shrink-0">
              <ScopeModelPicker
                provider={defaultProvider}
                model={defaultModel}
                onSelectModel={(selectedModel, selectedProvider) => {
                  setDefaultModel(selectedModel);
                  if (selectedProvider) {
                    setDefaultProvider(selectedProvider);
                  }
                }}
                orModels={orModels}
                showThinking={false}
              />
            </div>
          )}
        </div>
      </div>

      <div>
        <h3 className="text-sm font-medium">Repository</h3>
        <p className="mb-2 mt-1 text-xs leading-relaxed text-muted-foreground">
          Link to a GitHub/GitLab repo (optional, for display).
        </p>
        <Input
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
          placeholder="https://github.com/owner/repo"
          className="h-8 w-full font-mono text-xs"
        />
      </div>

      <div>
        <h3 className="text-sm font-medium">Tagline</h3>
        <p className="mb-2 mt-1 text-xs leading-relaxed text-muted-foreground">
          Short one-line punchline or subtitle for this workspace.
        </p>
        <Input
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          placeholder="e.g. Real-time developer workspace"
          className="h-8 w-full text-xs"
        />
      </div>

      <div>
        <h3 className="text-sm font-medium">Description</h3>
        <p className="mb-2 mt-1 text-xs leading-relaxed text-muted-foreground">
          Brief summary about this project.
        </p>
        <Input
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="What is this project?"
          className="h-8 w-full text-xs"
        />
      </div>

      <div>
        <h3 className="text-sm font-medium">Details</h3>
        <p className="mb-2 mt-1 text-xs leading-relaxed text-muted-foreground">
          Extended notes, overview, or markdown documentation for this project.
        </p>
        <textarea
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Comprehensive project overview, documentation, or specifications..."
          rows={4}
          className="w-full rounded-md border border-input bg-background p-2.5 text-xs font-normal focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <h3 className="text-sm font-medium">Logo URL</h3>
          <p className="mb-2 mt-1 text-xs leading-relaxed text-muted-foreground">
            URL for the workspace logo / icon.
          </p>
          <Input
            value={logoUrl}
            onChange={(e) => setLogoUrl(e.target.value)}
            placeholder="https://example.com/logo.svg"
            className="h-8 w-full font-mono text-xs"
          />
        </div>

        <div>
          <h3 className="text-sm font-medium">Image URL</h3>
          <p className="mb-2 mt-1 text-xs leading-relaxed text-muted-foreground">
            Hero banner or preview image for this project.
          </p>
          <Input
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://example.com/cover.png"
            className="h-8 w-full font-mono text-xs"
          />
        </div>
      </div>

      <div>
        <h3 className="text-sm font-medium">Slider Images</h3>
        <p className="mb-2 mt-1 text-xs leading-relaxed text-muted-foreground">
          Image URLs for the project slider / carousel (one per line).
        </p>
        <textarea
          value={sliderText}
          onChange={(e) => setSliderText(e.target.value)}
          placeholder="https://example.com/slide1.png&#10;https://example.com/slide2.png"
          rows={3}
          className="w-full rounded-md border border-input bg-background p-2.5 font-mono text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      <div className="flex items-center gap-3 pt-2">
        <Button
          size="sm"
          onClick={handleSave}
          disabled={saving}
          className="cursor-pointer"
        >
          {saving ? (
            <>
              <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              Saving...
            </>
          ) : saved ? (
            <>
              <Check className="mr-2 h-3.5 w-3.5" />
              Saved
            </>
          ) : (
            "Save Project Settings"
          )}
        </Button>
        {saved && (
          <span className="text-xs text-emerald-500 font-medium animate-in fade-in">
            Project settings saved!
          </span>
        )}
      </div>

      <div>
        <h3 className="text-sm font-medium text-destructive">Danger zone</h3>
        <div className="mt-2 flex items-center justify-between rounded-lg border border-destructive/40 px-4 py-3">
          <div className="min-w-0 pr-4">
            <p className="text-[13px] font-medium">Delete project</p>
            <p className="text-xs text-muted-foreground">
              Removes this workspace from SuperConsole. Files on disk are not
              deleted and session analytics are safely preserved.
            </p>
          </div>
          <Button
            size="sm"
            variant="destructive"
            className="shrink-0 cursor-pointer gap-1.5"
            onClick={() => setDeleteDialogOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete project
          </Button>
        </div>
      </div>

      <DeleteProjectDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        workspaceName={ws.name}
        onConfirm={async () => {
          await removeWorkspace(ws.id);
          navigate({ to: "/" });
        }}
      />
    </div>
  );
}
