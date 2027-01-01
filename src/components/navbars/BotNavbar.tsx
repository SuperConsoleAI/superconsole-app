/**
 * BotNavbar — TopBar header controls for the SuperBots page.
 * Displays page title, active organization and project selectors,
 * and a "+ New Bot" trigger button so users always know which
 * project they are creating and running bots in.
 */
import { useState, useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Bot, ChevronDown, FolderGit2, History, Plus, ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useWorkspaces } from "@/lib/workspace-context";
import { cn, getActiveWorkspaceFilter, setActiveWorkspaceFilter } from "@/lib/utils";
import type { Workspace } from "@/lib/api";

interface BotNavbarProps {
  workspace?: Workspace | null;
}

export function BotNavbar({ workspace }: BotNavbarProps) {
  const navigate = useNavigate();
  const { workspaces, organizations } = useWorkspaces();

  const [tab, setTab] = useState<"bots" | "activity" | "handoffs">("bots");
  const initialWsId = workspace?.id ?? getActiveWorkspaceFilter() ?? (workspaces[0]?.id ?? "all");
  const [projFilter, setProjFilter] = useState<number | "all">(() => initialWsId);
  const [orgFilter, setOrgFilter] = useState<number | "all">(() => {
    if (typeof initialWsId === "number") {
      const ws = workspaces.find((w) => w.id === initialWsId);
      if (ws?.organization_id) return ws.organization_id;
    }
    return "all";
  });

  // Sync if workspace prop changes externally
  useEffect(() => {
    if (workspace?.id && workspace.id !== projFilter) {
      setProjFilter(workspace.id);
      if (workspace.organization_id) {
        setOrgFilter(workspace.organization_id);
      }
    }
  }, [workspace?.id, workspace?.organization_id]);

  useEffect(() => {
    if (projFilter !== "all" && orgFilter === "all" && workspaces.length > 0) {
      const ws = workspaces.find((w) => w.id === projFilter);
      if (ws?.organization_id) setOrgFilter(ws.organization_id);
    }
  }, [projFilter, orgFilter, workspaces]);

  // Sync with global workspace events and tab sync
  useEffect(() => {
    const onTabSync = (e: any) => {
      if (e.detail && (e.detail === "bots" || e.detail === "activity" || e.detail === "handoffs")) {
        setTab(e.detail);
      }
    };
    const onProjSync = (e: any) => {
      if (e.detail !== undefined) {
        setProjFilter(e.detail);
        if (e.detail !== "all") setActiveWorkspaceFilter(e.detail);
      }
    };
    const onOrgSync = (e: any) => {
      if (e.detail !== undefined) setOrgFilter(e.detail);
    };

    window.addEventListener("bots-tab-sync", onTabSync);
    window.addEventListener("bots-proj-sync", onProjSync);
    window.addEventListener("bots-org-sync", onOrgSync);
    window.dispatchEvent(new CustomEvent("bots-nav-mounted"));

    return () => {
      window.removeEventListener("bots-tab-sync", onTabSync);
      window.removeEventListener("bots-proj-sync", onProjSync);
      window.removeEventListener("bots-org-sync", onOrgSync);
    };
  }, []);

  const handleTabChange = (t: "bots" | "activity" | "handoffs") => {
    setTab(t);
    window.dispatchEvent(new CustomEvent("bots-tab-change", { detail: t }));
  };

  const orgWorkspaces =
    orgFilter === "all"
      ? workspaces
      : workspaces.filter((w) => w.organization_id === orgFilter);

  const currentWs =
    typeof projFilter === "number"
      ? workspaces.find((w) => w.id === projFilter) ?? workspace ?? workspaces[0]
      : workspace ?? workspaces[0];

  const orgName = (id: number | "all") => {
    if (id === "all") return "All orgs";
    return organizations.find((o) => o.id === id)?.name ?? "Organization";
  };

  const wsName = (id: number | "all") => {
    if (id === "all") return "Select project";
    return workspaces.find((w) => w.id === id)?.name ?? "Project";
  };

  const handleOrgChange = (orgId: number | "all") => {
    setOrgFilter(orgId);
    if (orgId !== "all") {
      const firstInOrg = workspaces.find((w) => w.organization_id === orgId);
      if (firstInOrg) {
        handleProjChange(firstInOrg.id);
        return;
      }
    }
    window.dispatchEvent(new CustomEvent("bots-org-change", { detail: orgId }));
  };

  const handleProjChange = (projId: number | "all") => {
    setProjFilter(projId);
    if (projId === "all") {
      setActiveWorkspaceFilter(null);
      window.dispatchEvent(new CustomEvent("bots-proj-change", { detail: "all" }));
    } else {
      setActiveWorkspaceFilter(projId);
      const ws = workspaces.find((w) => w.id === projId);
      if (ws?.organization_id) {
        setOrgFilter(ws.organization_id);
        window.dispatchEvent(new CustomEvent("bots-org-change", { detail: ws.organization_id }));
      }
      navigate({ to: "/bots", search: { ws: projId } });
      window.dispatchEvent(new CustomEvent("bots-proj-change", { detail: projId }));
    }
  };

  const handleOpenCreateBot = () => {
    window.dispatchEvent(new CustomEvent("superbots-open-create"));
  };

  return (
    <div className="flex min-w-max md:w-full items-center justify-between gap-3 text-xs select-none">
      {/* ── Left: Tab Switcher (SuperBots vs Activity) ── */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex h-[26px] items-center gap-0.5 rounded-md border border-border/80 bg-background/80 p-[1px]">
          <button
            type="button"
            onClick={() => handleTabChange("bots")}
            className={cn(
              "flex h-[22px] items-center gap-1.5 rounded-sm px-2.5 text-[11px] font-medium transition-colors leading-none",
              tab === "bots"
                ? "bg-accent text-accent-foreground shadow-2xs font-semibold"
                : "text-muted-foreground hover:bg-hover hover:text-foreground"
            )}
          >
            <Bot className="h-3 w-3" strokeWidth={1.5} />
            <span>SuperBots</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("activity")}
            className={cn(
              "flex h-[22px] items-center gap-1.5 rounded-sm px-2.5 text-[11px] font-medium transition-colors leading-none",
              tab === "activity"
                ? "bg-accent text-accent-foreground shadow-2xs font-semibold"
                : "text-muted-foreground hover:bg-hover hover:text-foreground"
            )}
          >
            <History className="h-3 w-3" strokeWidth={1.5} />
            <span>Activity</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("handoffs")}
            className={cn(
              "flex h-[22px] items-center gap-1.5 rounded-sm px-2.5 text-[11px] font-medium transition-colors leading-none",
              tab === "handoffs"
                ? "bg-accent text-accent-foreground shadow-2xs font-semibold"
                : "text-muted-foreground hover:bg-hover hover:text-foreground"
            )}
          >
            <ArrowRightLeft className="h-3 w-3" strokeWidth={1.5} />
            <span>Handoffs</span>
          </button>
        </div>
      </div>

      {/* ── Right End: Org Dropdown, Project Dropdown, and New Bot Action ── */}
      <div className="ml-auto flex items-center gap-1.5 shrink-0">
        {/* Organization Dropdown */}
        {organizations.length > 1 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="hidden lg:inline-flex [.is-real-mobile_&]:hidden h-6 px-2.5 text-xs font-normal">
                {orgName(orgFilter)}
                <ChevronDown className="h-3 w-3 ml-1 text-muted-foreground opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuItem onClick={() => handleOrgChange("all")}>All orgs</DropdownMenuItem>
              {organizations.map((o) => (
                <DropdownMenuItem key={o.id} onClick={() => handleOrgChange(o.id)}>
                  {o.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* Project / Workspace Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className={cn(
                "hidden lg:inline-flex [.is-real-mobile_&]:hidden h-6 px-2.5 text-xs font-medium transition-colors",
                "border-border hover:border-primary/50",
                typeof projFilter === "number" && "bg-background font-medium"
              )}
              title={currentWs ? `Active Project: ${currentWs.name} (${currentWs.path})` : "Select project"}
            >
              <FolderGit2 className="h-3 w-3 mr-1.5 text-primary shrink-0" />
              <span className="truncate max-w-[130px]">{wsName(projFilter)}</span>
              <ChevronDown className="h-3 w-3 ml-1 text-muted-foreground opacity-60 shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <div className="px-2 py-1.5 text-[11px] font-semibold text-muted-foreground border-b border-border/30">
              Select Workspace for Bots
            </div>
            {orgWorkspaces.map((w) => {
              const isSelected = w.id === projFilter;
              return (
                <DropdownMenuItem
                  key={w.id}
                  onClick={() => handleProjChange(w.id)}
                  className={cn(
                    "flex items-center justify-between text-xs py-1.5 cursor-pointer",
                    isSelected && "font-semibold bg-accent text-accent-foreground"
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FolderGit2 className={cn("h-3.5 w-3.5 shrink-0", isSelected ? "text-primary" : "text-muted-foreground")} />
                    <span className="truncate">{w.name}</span>
                  </div>
                  {isSelected && (
                    <span className="text-[10px] font-medium text-primary px-1.5 py-0.2 rounded bg-primary/10">
                      active
                    </span>
                  )}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* [+ New Bot] Trigger Button */}
        <Button
          size="sm"
          className="h-6 px-2 sm:px-2.5 text-xs font-medium gap-1 bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs"
          onClick={handleOpenCreateBot}
          title={currentWs ? `Create a new bot in ${currentWs.name}` : "Create new bot"}
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">New Bot</span>
        </Button>
      </div>
    </div>
  );
}

export { BotNavbar as BotsNavbar };
