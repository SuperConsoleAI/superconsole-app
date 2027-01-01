import { useCallback, useEffect, useState } from "react";
import {
  Search,
  ChevronDown,
  ChevronRight,
  File,
  FilePlus,
  Folder,
  FolderPlus,
  ListCollapse,
  RefreshCw,
  Trash2,
  MoreVertical,
  MessageSquare,
  Copy,
  FileCode,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from "@/components/ui/dropdown-menu";
import { useWorkspaces } from "@/lib/workspace-context";
import {
  FinderIcon,
  MacTerminalIcon,
  ITerm2Icon,
  XcodeIcon,
} from "@/components/FinderIdeDropdown";
import {
  CursorDark,
  VisualStudioCode,
  SublimeText,
  ZedDark,
  Warp,
  Ghostty,
} from "@ridemountainpig/svgl-react";
import { Antigravity, Devin } from "@lobehub/icons";
import { api, type FileEntry } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn, copyToClipboard } from "@/lib/utils";
import { FileSearchDialog } from "@/components/FileSearchDialog";

interface FilesTabProps {
  workspaceId: number;
  worktreePath?: string;
  onOpenFile: (relPath: string) => void;
  openedFile: string | null;
  modifiedFiles?: Set<string>;
  untrackedFiles?: Set<string>;
}

interface TreeNodeProps extends FilesTabProps {
  entry: FileEntry;
  depth: number;
  refreshKey: number;
  collapseKey: number;
  onDelete: (relPath: string) => void;
}

function TreeNode({
  entry,
  depth,
  refreshKey,
  onDelete,
  modifiedFiles,
  untrackedFiles,
  ...rest
}: TreeNodeProps) {
  const isDir = Boolean(entry?.is_dir);
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [children, setChildren] = useState<FileEntry[] | null>(null);
  const { workspaces, newChatDraft, tabsByWs } = useWorkspaces();

  const currentWs = workspaces.find((w) => w.id === rest.workspaceId);
  const basePath = rest.worktreePath || currentWs?.path || "";
  const fullPath = basePath ? `${basePath}/${entry.rel_path}` : entry.rel_path;

  useEffect(() => {
    if (rest.collapseKey > 0) {
      setOpen(false);
    }
  }, [rest.collapseKey]);

  useEffect(() => {
    if (open) {
      api.listDir(rest.workspaceId, entry.rel_path, rest.worktreePath)
        .then((items) => setChildren(Array.isArray(items) ? items : []))
        .catch(() => setChildren([]));
    }
  }, [open, entry.rel_path, rest.workspaceId, rest.worktreePath]);

  const isActive = rest.openedFile === entry.rel_path;
  const isModified = modifiedFiles?.has(entry.rel_path);
  const isUntracked = untrackedFiles?.has(entry.rel_path);

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        style={{ paddingLeft: depth * 14 + 8 }}
        onClick={() =>
          isDir ? setOpen((o) => !o) : rest.onOpenFile(entry.rel_path)
        }
        onKeyDown={(e) =>
          e.key === "Enter" &&
          (isDir ? setOpen((o) => !o) : rest.onOpenFile(entry.rel_path))
        }
        className={cn(
          "group flex cursor-pointer items-center gap-1.5 rounded-md py-1 pr-2 text-[13px] transition-colors",
          isActive ? "bg-accent text-accent-foreground" : "hover:bg-accent/50"
        )}
      >
        {isDir ? (
          open ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          )
        ) : (
          <span className="w-3.5 shrink-0" />
        )}
        {isDir ? (
          <Folder className="h-3.5 w-3.5 shrink-0 text-primary/70" />
        ) : (
          <File className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        )}
        <span
          className={cn(
            "truncate",
            isModified && "text-amber-400 font-medium",
            isUntracked && "text-emerald-400"
          )}
        >
          {entry.name}
        </span>

        {isModified && (
          <span className="ml-1 text-[10px] font-bold text-amber-400">M</span>
        )}
        {isUntracked && (
          <span className="ml-1 text-[10px] font-bold text-emerald-400">U</span>
        )}

        <div
          className={cn(
            "ml-auto shrink-0",
            menuOpen ? "block" : "hidden group-hover:block"
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={cn(
                  "flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer",
                  menuOpen && "bg-accent text-foreground"
                )}
                title="Options"
              >
                <MoreVertical className="h-3 w-3" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              side="bottom"
              sideOffset={4}
              className="w-52 z-50"
            >
              <DropdownMenuItem
                className="cursor-pointer gap-2 font-medium text-primary focus:text-primary"
                onClick={async () => {
                  const activeTabs = tabsByWs[rest.workspaceId] || [];
                  const hasChatTab = activeTabs.some((t) => t.cli === "chat");
                  if (!hasChatTab) {
                    newChatDraft(rest.workspaceId, rest.worktreePath);
                  }
                  window.dispatchEvent(
                    new CustomEvent("add-to-chat", { detail: { path: entry.rel_path } }),
                  );
                  await copyToClipboard(`@${entry.rel_path}`);
                }}
              >
                <MessageSquare className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Add to Chat</span>
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              {!entry.is_dir && (
                <DropdownMenuItem
                  onClick={() => rest.onOpenFile(entry.rel_path)}
                  className="cursor-pointer gap-2"
                >
                  <FileCode className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span>Open in Editor</span>
                </DropdownMenuItem>
              )}

              <DropdownMenuItem
                className="cursor-pointer gap-2"
                onClick={async () => {
                  try {
                    await api.openPathInApp(fullPath, "Finder");
                  } catch {
                    window.open(`file://${fullPath}`);
                  }
                }}
              >
                <FinderIcon className="size-3.5 shrink-0" />
                <span>Reveal in Finder</span>
              </DropdownMenuItem>

              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="cursor-pointer gap-2">
                  <VisualStudioCode className="size-3.5 shrink-0" />
                  <span>Open in IDE</span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-48" sideOffset={6}>
                  <DropdownMenuItem
                    onClick={() => api.openPathInApp(fullPath, "Cursor")}
                    className="cursor-pointer gap-2"
                  >
                    <CursorDark className="size-3.5 shrink-0" />
                    <span>Cursor</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => api.openPathInApp(fullPath, "Antigravity")}
                    className="cursor-pointer gap-2"
                  >
                    <Antigravity size={14} className="shrink-0" />
                    <span>Antigravity</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => api.openPathInApp(fullPath, "Devin")}
                    className="cursor-pointer gap-2"
                  >
                    <Devin size={14} className="shrink-0" />
                    <span>Devin</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => api.openPathInApp(fullPath, "Zed")}
                    className="cursor-pointer gap-2"
                  >
                    <ZedDark className="size-3.5 shrink-0" />
                    <span>Zed</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => api.openPathInApp(fullPath, "Sublime Text")}
                    className="cursor-pointer gap-2"
                  >
                    <SublimeText className="size-3.5 shrink-0" />
                    <span>Sublime Text</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => api.openPathInApp(fullPath, "Xcode")}
                    className="cursor-pointer gap-2"
                  >
                    <XcodeIcon className="size-3.5 shrink-0" />
                    <span>Xcode</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => api.openPathInApp(fullPath, "Visual Studio Code")}
                    className="cursor-pointer gap-2"
                  >
                    <VisualStudioCode className="size-3.5 shrink-0" />
                    <span>VS Code</span>
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="cursor-pointer gap-2">
                  <MacTerminalIcon className="size-3.5 shrink-0" />
                  <span>Terminal</span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-40" sideOffset={6}>
                  <DropdownMenuItem
                    onClick={() => api.openPathInApp(fullPath, "Terminal")}
                    className="cursor-pointer gap-2"
                  >
                    <MacTerminalIcon className="size-3.5 shrink-0" />
                    <span>Terminal</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => api.openPathInApp(fullPath, "iTerm")}
                    className="cursor-pointer gap-2"
                  >
                    <ITerm2Icon className="size-3.5 shrink-0" />
                    <span>iTerm2</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => api.openPathInApp(fullPath, "Ghostty")}
                    className="cursor-pointer gap-2"
                  >
                    <Ghostty className="size-3.5 shrink-0" />
                    <span>Ghostty</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => api.openPathInApp(fullPath, "Warp")}
                    className="cursor-pointer gap-2"
                  >
                    <Warp className="size-3.5 shrink-0" />
                    <span>Warp</span>
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                className="cursor-pointer gap-2"
                onClick={async () => {
                  await copyToClipboard(entry.rel_path);
                }}
              >
                <Copy className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span>Copy Relative Path</span>
              </DropdownMenuItem>

              <DropdownMenuItem
                className="cursor-pointer gap-2"
                onClick={async () => {
                  await copyToClipboard(fullPath);
                }}
              >
                <Copy className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span>Copy Full Path</span>
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                onClick={() => onDelete(entry.rel_path)}
                className="cursor-pointer gap-2 text-destructive focus:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                <span>Delete</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {open && (
        <>
          {(children || []).slice(0, 150).map((child) => (
            <TreeNode
              key={child.rel_path}
              entry={child}
              depth={depth + 1}
              refreshKey={refreshKey}
              onDelete={onDelete}
              modifiedFiles={modifiedFiles}
              untrackedFiles={untrackedFiles}
              {...rest}
            />
          ))}
          {(children || []).length > 150 && (
            <div
              style={{ paddingLeft: (depth + 1) * 14 + 8 }}
              className="py-1 text-[11px] text-muted-foreground italic"
            >
              Showing first 150 of {(children || []).length} items
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function FilesTab({
  workspaceId,
  worktreePath,
  onOpenFile,
  openedFile,
  modifiedFiles,
  untrackedFiles,
}: FilesTabProps) {
  const [roots, setRoots] = useState<FileEntry[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [creating, setCreating] = useState<"file" | "folder" | null>(null);
  const [newName, setNewName] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [collapseKey, setCollapseKey] = useState(0);

  const refresh = useCallback(() => {
    setIsRefreshing(true);
    api.listDir(workspaceId, "", worktreePath)
      .then((items) => setRoots(Array.isArray(items) ? items : []))
      .catch(() => setRoots([]))
      .finally(() => {
        setRefreshKey((k) => k + 1);
        setTimeout(() => setIsRefreshing(false), 500);
      });
  }, [workspaceId, worktreePath]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    try {
      await api.createEntry(workspaceId, name, creating === "folder", worktreePath);
      const isFile = creating === "file";
      setNewName("");
      setCreating(null);
      refresh();
      if (isFile && typeof onOpenFile === "function") {
        onOpenFile(name);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleDelete = async (relPath: string) => {
    if (!confirm(`Delete ${relPath}?`)) return;
    await api.deleteEntry(workspaceId, relPath, worktreePath).catch(console.error);
    refresh();
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-border/50 px-2">
        <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
          Explorer
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
            onClick={() => setCreating("file")}
            title="New file"
          >
            <FilePlus className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
            onClick={() => setCreating("folder")}
            title="New folder"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
            onClick={refresh}
            disabled={isRefreshing}
            title="Refresh"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 transition-transform", isRefreshing && "animate-spin text-primary")} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
            onClick={() => setCollapseKey((k) => k + 1)}
            title="Collapse all"
          >
            <ListCollapse className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
            onClick={() => setSearchOpen(true)}
            title="Search files"
          >
            <Search className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <FileSearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        workspaceId={workspaceId}
        worktreePath={worktreePath}
        onSelect={onOpenFile}
      />

      {creating && (
        <div className="border-b p-2">
          <Input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCreate();
              if (e.key === "Escape") {
                setCreating(null);
                setNewName("");
              }
            }}
            placeholder={creating === "file" ? "path/to/file.ts" : "folder-name"}
            className="h-7 text-xs"
          />
        </div>
      )}

      <ScrollArea className="flex-1 min-h-0">
        <div className="p-1.5">
          {(roots || []).slice(0, 200).map((entry) => (
            <TreeNode
              key={entry.rel_path}
              entry={entry}
              depth={0}
              refreshKey={refreshKey}
              collapseKey={collapseKey}
              workspaceId={workspaceId}
              worktreePath={worktreePath}
              onOpenFile={onOpenFile}
              openedFile={openedFile}
              onDelete={handleDelete}
              modifiedFiles={modifiedFiles}
              untrackedFiles={untrackedFiles}
            />
          ))}
          {(roots || []).length > 200 && (
            <div className="px-3 py-1.5 text-[11px] text-muted-foreground italic">
              Showing first 200 of {(roots || []).length} items
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
