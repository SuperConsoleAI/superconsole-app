import { useEffect, useState, useCallback } from "react";
import { api, type ApiTokenRecord, type ApiTokenCreated } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Plus,
  KeyRound,
  Copy,
  Check,
  Trash2,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return isNaN(d.getTime())
      ? iso
      : d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
  } catch {
    return iso;
  }
}

export function ApiKeysSection() {
  const [tokens, setTokens] = useState<ApiTokenRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Modal dialog states
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [generating, setGenerating] = useState(false);
  const [createdToken, setCreatedToken] = useState<ApiTokenCreated | null>(null);
  const [copiedNew, setCopiedNew] = useState(false);

  const fetchTokens = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listApiTokens();
      setTokens(list);
    } catch (e) {
      console.error("Failed to fetch API tokens:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTokens();
  }, [fetchTokens]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setGenerating(true);
    try {
      const res = await api.createApiToken(name.trim(), description.trim());
      setCreatedToken(res);
      await fetchTokens();
    } catch (e) {
      console.error("Failed to create API key:", e);
    } finally {
      setGenerating(false);
    }
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setCreatedToken(null);
    setName("");
    setDescription("");
    setCopiedNew(false);
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Are you sure you want to revoke this API key? External clients using it will lose access.")) {
      return;
    }
    try {
      await api.deleteApiToken(id);
      await fetchTokens();
    } catch (e) {
      console.error("Failed to delete token:", e);
    }
  };

  const copyToClipboard = (text: string, id: number) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const copyNewToken = (token: string) => {
    navigator.clipboard.writeText(token);
    setCopiedNew(true);
    setTimeout(() => setCopiedNew(false), 2000);
  };

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      {/* Action Toolbar */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => openUrl("https://docs.superconsole.ai/integrations/mcp")}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline cursor-pointer"
        >
          <span>Learn more about MCP integrations</span>
          <ExternalLink className="h-3 w-3" />
        </button>

        <Button
          onClick={() => {
            setCreatedToken(null);
            setName("");
            setDescription("");
            setIsDialogOpen(true);
          }}
          className="bg-[#a3e635] text-black hover:bg-[#84cc16] font-medium text-xs gap-1.5 h-8 px-3 rounded-lg shadow-xs shrink-0 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
          <span>Generate key</span>
        </Button>
      </div>

      {/* Keys List */}
      <div className="rounded-xl border border-border/80 divide-y divide-border/60 overflow-hidden bg-card shadow-xs">
        {loading && tokens.length === 0 ? (
          <div className="flex h-32 items-center justify-center text-xs text-muted-foreground">
            <RefreshCw className="h-4 w-4 animate-spin mr-2" />
            Loading API keys...
          </div>
        ) : tokens.length === 0 ? (
          <div className="p-8 text-center">
            <KeyRound className="mx-auto h-8 w-8 text-muted-foreground/50 mb-2" />
            <h3 className="text-sm font-medium text-foreground">No active API keys</h3>
            <p className="mt-1 text-xs text-muted-foreground max-w-sm mx-auto">
              Generate an API key to allow external agent harnesses and MCP tools (like Claude Desktop) to connect to SuperConsole.
            </p>
          </div>
        ) : (
          tokens.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between p-4 hover:bg-muted/20 transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground">
                  <KeyRound className="h-4 w-4 text-primary" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-foreground truncate">{t.name}</span>
                    <span className="font-mono text-[11px] text-muted-foreground bg-muted/40 px-2 py-0.5 rounded border border-border/50">
                      {t.tokenMasked}
                    </span>
                  </div>
                  {t.description && (
                    <p className="text-[11px] text-muted-foreground truncate">{t.description}</p>
                  )}
                  <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
                    <span>Created {formatDate(t.createdAt)}</span>
                    {t.lastUsedAt ? (
                      <span>• Last active {formatDate(t.lastUsedAt)}</span>
                    ) : (
                      <span>• Never used</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-4">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => copyToClipboard(t.tokenMasked, t.id)}
                  title="Copy masked token"
                >
                  {copiedId === t.id ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10"
                  onClick={() => handleDelete(t.id)}
                  title="Revoke key"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Generate API Key Modal Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          {!createdToken ? (
            <form onSubmit={handleGenerate}>
              <DialogHeader>
                <DialogTitle className="text-base font-semibold">Generate new API key</DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Create a secure token for MCP clients (like Claude Desktop) or remote automations.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3.5 py-4">
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Key Name <span className="text-destructive">*</span>
                  </label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Claude Desktop MCP"
                    className="h-8 text-xs font-medium"
                    required
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Description <span className="text-muted-foreground font-normal">(optional)</span>
                  </label>
                  <Input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Access local project workspace tools"
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCloseDialog}
                  className="text-xs h-8"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={!name.trim() || generating}
                  className="bg-[#a3e635] text-black hover:bg-[#84cc16] text-xs h-8 font-medium"
                >
                  {generating ? "Generating..." : "Generate key"}
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <div>
              <DialogHeader>
                <div className="flex items-center gap-2 text-emerald-500 mb-1">
                  <ShieldCheck className="h-5 w-5" />
                  <DialogTitle className="text-base font-semibold text-foreground">API key generated</DialogTitle>
                </div>
                <DialogDescription className="text-xs text-muted-foreground">
                  Make sure to copy your API key now. You will not be able to view it again.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-4">
                <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-2.5">
                  <span className="font-mono text-xs font-medium text-foreground flex-1 break-all select-all">
                    {createdToken.token}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1 shrink-0 font-medium"
                    onClick={() => copyNewToken(createdToken.token)}
                  >
                    {copiedNew ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-500" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </Button>
                </div>

                <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-500">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span className="text-[11px] leading-relaxed text-amber-500/90 font-medium">
                    Store this key in a secure place. If you lose it, you will need to revoke it and generate a new one.
                  </span>
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleCloseDialog}
                  className="w-full text-xs h-8"
                >
                  Done
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
