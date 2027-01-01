/**
 * TasksNavbar Component — TopBar Header for the Tasks Management Page
 * Displays Source switcher (All, Tasks, GitHub issues, Linear with real icon) and State pills (Open, Done, All) on the left,
 * with List | Board view toggle and Repository dropdown filter on the far right end.
 */
import { useEffect, useState } from "react";
import {
  LayoutGrid,
  List,
  ListTodo,
} from "lucide-react";
import { Linear } from "@ridemountainpig/svgl-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useWorkspaces } from "@/lib/workspace-context";
import { cn, getActiveWorkspaceFilter, setActiveWorkspaceFilter } from "@/lib/utils";

function GithubIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
      />
    </svg>
  );
}

export type TaskSource = "all" | "local" | "github" | "linear";
export type TaskStateFilter = "open" | "done" | "all";
export type TaskViewMode = "list" | "board";

export function TasksNavbar() {
  const { workspaces } = useWorkspaces();
  const initialWsId = getActiveWorkspaceFilter();

  const [source, setSource] = useState<TaskSource>("all");
  const [wsFilter, setWsFilter] = useState<number | "all">(() => initialWsId ?? "all");
  const [stateFilter, setStateFilter] = useState<TaskStateFilter>("open");
  const [viewMode, setViewMode] = useState<TaskViewMode>("list");

  // Synchronize with TasksView
  useEffect(() => {
    const onSourceSync = (e: any) => { if (e.detail) setSource(e.detail); };
    const onWsSync = (e: any) => {
      if (e.detail !== undefined) {
        setWsFilter(e.detail);
        setActiveWorkspaceFilter(e.detail === "all" ? null : e.detail);
      }
    };
    const onStateSync = (e: any) => { if (e.detail) setStateFilter(e.detail); };
    const onViewSync = (e: any) => { if (e.detail) setViewMode(e.detail); };

    window.addEventListener("tasks-source-sync", onSourceSync);
    window.addEventListener("tasks-ws-sync", onWsSync);
    window.addEventListener("tasks-state-sync", onStateSync);
    window.addEventListener("tasks-view-sync", onViewSync);

    window.dispatchEvent(new CustomEvent("tasks-nav-mounted"));

    return () => {
      window.removeEventListener("tasks-source-sync", onSourceSync);
      window.removeEventListener("tasks-ws-sync", onWsSync);
      window.removeEventListener("tasks-state-sync", onStateSync);
      window.removeEventListener("tasks-view-sync", onViewSync);
    };
  }, []);

  const wsName = (id: number | "all") => {
    if (id === "all") return "All workspaces";
    return workspaces.find((w) => w.id === id)?.name ?? "Workspace";
  };

  const handleSourceChange = (s: TaskSource) => {
    setSource(s);
    window.dispatchEvent(new CustomEvent("tasks-source-change", { detail: s }));
  };

  const handleWsChange = (id: number | "all") => {
    setWsFilter(id);
    setActiveWorkspaceFilter(id === "all" ? null : id);
    window.dispatchEvent(new CustomEvent("tasks-ws-change", { detail: id }));
  };

  const handleStateChange = (st: TaskStateFilter) => {
    setStateFilter(st);
    window.dispatchEvent(new CustomEvent("tasks-state-change", { detail: st }));
  };

  const handleViewChange = (v: TaskViewMode) => {
    setViewMode(v);
    window.dispatchEvent(new CustomEvent("tasks-view-change", { detail: v }));
  };

  return (
    <div className="flex min-w-max md:w-full items-center justify-between gap-3 text-xs select-none">
      {/* ── Left: Source Switcher + State Pills ── */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Source Switcher */}
        <div className="flex h-[26px] items-center gap-0.5 rounded-md border border-border/80 bg-background/80 p-[1px]">
          <button
            type="button"
            onClick={() => handleSourceChange("all")}
            className={cn(
              "flex h-[22px] items-center gap-1.5 rounded-sm px-2 text-[11px] font-medium transition-colors leading-none",
              source === "all"
                ? "bg-accent text-accent-foreground shadow-2xs font-semibold"
                : "text-muted-foreground hover:bg-hover hover:text-foreground"
            )}
          >
            <span>All</span>
          </button>
          <button
            type="button"
            onClick={() => handleSourceChange("local")}
            className={cn(
              "flex h-[22px] items-center gap-1.5 rounded-sm px-2 text-[11px] font-medium transition-colors leading-none",
              source === "local"
                ? "bg-accent text-accent-foreground shadow-2xs font-semibold"
                : "text-muted-foreground hover:bg-hover hover:text-foreground"
            )}
          >
            <ListTodo className="h-3 w-3" strokeWidth={1.5} />
            <span>Tasks</span>
          </button>
          <button
            type="button"
            onClick={() => handleSourceChange("github")}
            className={cn(
              "flex h-[22px] items-center gap-1.5 rounded-sm px-2 text-[11px] font-medium transition-colors leading-none",
              source === "github"
                ? "bg-accent text-accent-foreground shadow-2xs font-semibold"
                : "text-muted-foreground hover:bg-hover hover:text-foreground"
            )}
          >
            <GithubIcon className="h-3 w-3" />
            <span>GitHub issues</span>
          </button>
          <button
            type="button"
            onClick={() => handleSourceChange("linear")}
            className={cn(
              "flex h-[22px] items-center gap-1.5 rounded-sm px-2 text-[11px] font-medium transition-colors leading-none",
              source === "linear"
                ? "bg-accent text-accent-foreground shadow-2xs font-semibold"
                : "text-muted-foreground hover:bg-hover hover:text-foreground"
            )}
          >
            <Linear className="h-3 w-3 shrink-0" width={12} height={12} />
            <span>Linear</span>
          </button>
        </div>

        <div className="h-3.5 w-px bg-border/60" />

        {/* State Filter (no text label) */}
        <div className="flex h-[26px] items-center gap-0.5 rounded-md border border-border/80 bg-background/80 p-[1px]">
          <button
            type="button"
            onClick={() => handleStateChange("open")}
            className={cn(
              "h-[22px] rounded-sm px-2 text-[11px] font-medium transition-colors leading-none",
              stateFilter === "open"
                ? "bg-accent text-accent-foreground font-semibold"
                : "text-muted-foreground hover:bg-hover hover:text-foreground"
            )}
          >
            Open
          </button>
          <button
            type="button"
            onClick={() => handleStateChange("done")}
            className={cn(
              "h-[22px] rounded-sm px-2 text-[11px] font-medium transition-colors leading-none",
              stateFilter === "done"
                ? "bg-accent text-accent-foreground font-semibold"
                : "text-muted-foreground hover:bg-hover hover:text-foreground"
            )}
          >
            Done
          </button>
          <button
            type="button"
            onClick={() => handleStateChange("all")}
            className={cn(
              "h-[22px] rounded-sm px-2 text-[11px] font-medium transition-colors leading-none",
              stateFilter === "all"
                ? "bg-accent text-accent-foreground font-semibold"
                : "text-muted-foreground hover:bg-hover hover:text-foreground"
            )}
          >
            All
          </button>
        </div>
      </div>

      {/* ── Right End: List | Board View Toggle + Repository Dropdown ── */}
      <div className="ml-auto flex items-center gap-2 shrink-0">
        {/* View Mode Toggle (List | Board) on right end */}
        <div className="flex h-[26px] items-center rounded-md border border-border/80 bg-background/80 p-[1px] shrink-0">
          <button
            type="button"
            onClick={() => handleViewChange("list")}
            className={cn(
              "flex h-[22px] items-center gap-1 rounded-sm px-2 text-[11px] font-medium transition-colors",
              viewMode === "list"
                ? "bg-accent text-accent-foreground font-semibold"
                : "text-muted-foreground hover:bg-hover hover:text-foreground"
            )}
            title="List view"
          >
            <List className="h-3 w-3" />
            <span>List</span>
          </button>
          <button
            type="button"
            onClick={() => handleViewChange("board")}
            className={cn(
              "flex h-[22px] items-center gap-1 rounded-sm px-2 text-[11px] font-medium transition-colors",
              viewMode === "board"
                ? "bg-accent text-accent-foreground font-semibold"
                : "text-muted-foreground hover:bg-hover hover:text-foreground"
            )}
            title="Board view"
          >
            <LayoutGrid className="h-3 w-3" />
            <span>Board</span>
          </button>
        </div>

        {/* Repository Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="hidden lg:inline-flex [.is-real-mobile_&]:hidden h-6 px-2.5 text-xs font-normal">
              {wsName(wsFilter)}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52 text-xs">
            <DropdownMenuItem onClick={() => handleWsChange("all")}>All workspaces</DropdownMenuItem>
            {workspaces.map((w) => (
              <DropdownMenuItem key={w.id} onClick={() => handleWsChange(w.id)}>
                {w.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
