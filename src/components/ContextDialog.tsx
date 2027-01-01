import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, FileDown, FileText, Plus, Trash2 } from "lucide-react";
import { api, type ContextFile } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

interface ContextDialogProps {
  workspaceId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type Editing = { slug: string; isNew: boolean; content: string; initialContent: string } | null;

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function ContextView({ workspaceId, hideHeader = false }: { workspaceId: number; hideHeader?: boolean }) {
  const [files, setFiles] = useState<ContextFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);

  const refresh = useCallback(() => {
    if (!workspaceId) return;
    api.listContextFiles(workspaceId).then(setFiles).catch((e) => setError(String(e)));
  }, [workspaceId]);

  useEffect(() => {
    setEditing(null);
    setError(null);
    refresh();
  }, [workspaceId, refresh]);

  useEffect(() => {
    const onNewContext = () => setEditing({ slug: "", isNew: true, content: "", initialContent: "" });
    const onSeedContext = async () => {
      setBusy(true);
      setError(null);
      try {
        await api.seedContextFiles(workspaceId);
        refresh();
      } catch (e) {
        setError(String(e));
      } finally {
        setBusy(false);
      }
    };
    const onRefresh = () => refresh();
    window.addEventListener("new-context", onNewContext);
    window.addEventListener("seed-context", onSeedContext);
    window.addEventListener("refresh-context", onRefresh);
    return () => {
      window.removeEventListener("new-context", onNewContext);
      window.removeEventListener("seed-context", onSeedContext);
      window.removeEventListener("refresh-context", onRefresh);
    };
  }, [workspaceId, refresh]);

  const openEditor = async (slug: string) => {
    try {
      const content = await api.readContextFile(workspaceId, slug);
      setEditing({ slug, isNew: false, content, initialContent: content });
    } catch (e) {
      setError(String(e));
    }
  };

  const isDirty = editing ? (editing.isNew ? (editing.slug.trim().length > 0 || editing.content.trim().length > 0) : editing.content !== editing.initialContent) : false;

  const save = async () => {
    if (!editing) return;
    if (!editing.slug.trim()) {
      setError("File name is required.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.writeContextFile(workspaceId, editing.slug.trim(), editing.content);
      setEditing(null);
      refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 p-5 h-full min-h-0 overflow-hidden">
      {!hideHeader && (
        <div className="flex flex-col gap-1 shrink-0">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <FileText className="h-5 w-5 text-primary" strokeWidth={1} />
            Context
          </h2>
          <p className="text-sm text-muted-foreground">
            Files your agent can reference on demand. Not injected automatically — fetched when relevant.
          </p>
        </div>
      )}

        {error && <p className="text-xs text-destructive shrink-0">{error}</p>}

        {editing ? (
          <div className="flex flex-col gap-2 flex-1 min-h-0 overflow-hidden">
            <div className="flex items-center justify-between shrink-0">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-fit px-2"
                onClick={() => setEditing(null)}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Button>
              {isDirty && (
                <Button size="sm" className="h-7 text-xs px-3" onClick={save} disabled={busy || !editing.slug.trim()}>
                  {busy ? "Saving…" : "Save file"}
                </Button>
              )}
            </div>
            <Input
              value={editing.slug}
              onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
              placeholder="file-name (e.g. brand-voice)"
              className="h-8 text-sm shrink-0"
              disabled={!editing.isNew}
            />
            <textarea
              value={editing.content}
              onChange={(e) => setEditing({ ...editing, content: e.target.value })}
              placeholder="Markdown content the agent can reference on demand."
              className="flex-1 w-full min-h-0 resize-none rounded-md border border-input bg-transparent p-3 font-mono text-xs leading-relaxed outline-none focus:ring-1 focus:ring-primary overflow-y-auto"
            />
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {!hideHeader && (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  className="h-8"
                  onClick={() => setEditing({ slug: "", isNew: true, content: "", initialContent: "" })}
                >
                  <Plus className="h-3.5 w-3.5" />
                  New file
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8"
                  disabled={busy}
                  title="Copy README, CLAUDE.md, brand-voice, AGENTS.md, about.md into context"
                  onClick={async () => {
                    setBusy(true);
                    setError(null);
                    try {
                      await api.seedContextFiles(workspaceId);
                      refresh();
                    } catch (e) {
                      setError(String(e));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <FileDown className="h-3.5 w-3.5" />
                  Seed from workspace
                </Button>
              </div>
            )}

            <ScrollArea className="flex-1 min-h-0">
              <div className="flex flex-col gap-1.5 pr-2">
                {files.length === 0 && (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No context files yet. Add files your agent should know about.
                  </p>
                )}
                {files.map((f) => (
                  <div
                    key={f.slug}
                    className="group flex items-center gap-2 rounded-lg border bg-card px-3 py-2"
                  >
                    <button
                      className="min-w-0 flex-1 text-left"
                      onClick={() => openEditor(f.slug)}
                    >
                      <span className="truncate text-sm font-medium">{f.slug}.md</span>
                    </button>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {fmtSize(f.size_bytes)}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
                      title="Delete"
                      onClick={() =>
                        api
                          .deleteContextFile(workspaceId, f.slug)
                          .then(refresh)
                          .catch((err) => setError(String(err)))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        )}
        <p className="mt-3 border-t border-border/50 pt-3 text-center text-xs text-muted-foreground">
          Plain Markdown files in <code className="font-mono">.superconsole/</code> —{" "}
          open in Obsidian, VS Code, or any editor. Committed to git automatically.
        </p>
    </div>
  );
}

export function ContextDialog({ workspaceId, open, onOpenChange }: ContextDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl h-[80vh] flex flex-col p-0 overflow-hidden">
        {open && <ContextView workspaceId={workspaceId} />}
      </DialogContent>
    </Dialog>
  );
}
