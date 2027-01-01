/**
 * AutomationsNavbar Component — TopBar Header for the Automations Management Page
 * Displays tab switcher (Automations vs Activity), Organization/Project dropdown filters,
 * and List vs Calendar view toggle in the TopBar.
 * Search, Refresh, and Add buttons are placed on the AutomationsView page action bar.
 */
import { useEffect, useState } from "react";
import {
  CalendarDays,
  History,
  List,
  Workflow,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useWorkspaces } from "@/lib/workspace-context";
import { cn, getActiveWorkspaceFilter, setActiveWorkspaceFilter } from "@/lib/utils";

export function AutomationsNavbar() {
  const { workspaces, organizations } = useWorkspaces();
  const initialWsId = getActiveWorkspaceFilter();

  const [tab, setTab] = useState<"tasks" | "activity">("tasks");
  const [orgFilter, setOrgFilter] = useState<number | "all">(() => {
    if (initialWsId) {
      const ws = workspaces.find((w) => w.id === initialWsId);
      if (ws?.organization_id) return ws.organization_id;
    }
    return "all";
  });
  const [projFilter, setProjFilter] = useState<number | "all">(() => initialWsId ?? "all");
  const [view, setView] = useState<"list" | "calendar">("list");

  useEffect(() => {
    if (projFilter !== "all" && orgFilter === "all" && workspaces.length > 0) {
      const ws = workspaces.find((w) => w.id === projFilter);
      if (ws?.organization_id) setOrgFilter(ws.organization_id);
    }
  }, [projFilter, orgFilter, workspaces]);

  // Synchronize state with AutomationsView
  useEffect(() => {
    const onTabSync = (e: any) => { if (e.detail) setTab(e.detail); };
    const onOrgSync = (e: any) => { if (e.detail !== undefined) setOrgFilter(e.detail); };
    const onProjSync = (e: any) => {
      if (e.detail !== undefined) {
        setProjFilter(e.detail);
        if (e.detail !== "all") setActiveWorkspaceFilter(e.detail);
      }
    };
    const onViewSync = (e: any) => { if (e.detail) setView(e.detail); };

    window.addEventListener("automations-tab-sync", onTabSync);
    window.addEventListener("automations-org-sync", onOrgSync);
    window.addEventListener("automations-proj-sync", onProjSync);
    window.addEventListener("automations-view-sync", onViewSync);

    window.dispatchEvent(new CustomEvent("automations-nav-mounted"));

    return () => {
      window.removeEventListener("automations-tab-sync", onTabSync);
      window.removeEventListener("automations-org-sync", onOrgSync);
      window.removeEventListener("automations-proj-sync", onProjSync);
      window.removeEventListener("automations-view-sync", onViewSync);
    };
  }, []);

  const orgWorkspaces =
    orgFilter === "all"
      ? workspaces
      : workspaces.filter((w) => w.organization_id === orgFilter);

  const orgName = (id: number | "all") => {
    if (id === "all") return "All orgs";
    return organizations.find((o) => o.id === id)?.name ?? "Organization";
  };

  const wsName = (id: number | "all") => {
    if (id === "all") return "All projects";
    return workspaces.find((w) => w.id === id)?.name ?? "Project";
  };

  const handleTabChange = (t: "tasks" | "activity") => {
    setTab(t);
    window.dispatchEvent(new CustomEvent("automations-tab-change", { detail: t }));
  };

  const handleOrgChange = (orgId: number | "all") => {
    setOrgFilter(orgId);
    setProjFilter("all");
    window.dispatchEvent(new CustomEvent("automations-org-change", { detail: orgId }));
  };

  const handleProjChange = (projId: number | "all") => {
    setProjFilter(projId);
    if (projId === "all") {
      setActiveWorkspaceFilter(null);
      setOrgFilter("all");
      window.dispatchEvent(new CustomEvent("automations-org-change", { detail: "all" }));
    } else {
      setActiveWorkspaceFilter(projId);
      const ws = workspaces.find((w) => w.id === projId);
      if (ws?.organization_id) {
        setOrgFilter(ws.organization_id);
        window.dispatchEvent(new CustomEvent("automations-org-change", { detail: ws.organization_id }));
      }
    }
    window.dispatchEvent(new CustomEvent("automations-proj-change", { detail: projId }));
  };

  const handleViewChange = (v: "list" | "calendar") => {
    setView(v);
    window.dispatchEvent(new CustomEvent("automations-view-change", { detail: v }));
  };

  return (
    <div className="flex min-w-max md:w-full items-center justify-between gap-3 text-xs select-none">
      {/* ── Left: Tab Switcher (Automations vs Activity) + View Mode Toggle ── */}
      <div className="flex items-center gap-2 min-w-0">
        {/* Tab Switcher */}
        <div className="flex h-[26px] items-center gap-0.5 rounded-md border border-border/80 bg-background/80 p-[1px]">
          <button
            type="button"
            onClick={() => handleTabChange("tasks")}
            className={cn(
              "flex h-[22px] items-center gap-1.5 rounded-sm px-2.5 text-[11px] font-medium transition-colors leading-none",
              tab === "tasks"
                ? "bg-accent text-accent-foreground shadow-2xs font-semibold"
                : "text-muted-foreground hover:bg-hover hover:text-foreground"
            )}
          >
            <Workflow className="h-3 w-3" strokeWidth={1.5} />
            <span>Automations</span>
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
        </div>

        {/* View Mode Toggle (List | Calendar) for Automations tab */}
        {tab === "tasks" && (
          <>
            <div className="h-3.5 w-px bg-border/60" />
            <div className="flex h-[26px] items-center rounded-md border border-border/80 bg-background/80 p-[1px] shrink-0">
              <button
                type="button"
                onClick={() => handleViewChange("list")}
                className={cn(
                  "flex h-[22px] items-center gap-1 rounded-sm px-2 text-[11px] font-medium transition-colors",
                  view === "list"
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
                onClick={() => handleViewChange("calendar")}
                className={cn(
                  "flex h-[22px] items-center gap-1 rounded-sm px-2 text-[11px] font-medium transition-colors",
                  view === "calendar"
                    ? "bg-accent text-accent-foreground font-semibold"
                    : "text-muted-foreground hover:bg-hover hover:text-foreground"
                )}
                title="Calendar view"
              >
                <CalendarDays className="h-3 w-3" />
                <span>Calendar</span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* ── Right End: Organization & Project Dropdowns matching SessionsNavbar ── */}
      <div className="ml-auto hidden lg:flex [.is-real-mobile_&]:hidden items-center gap-1.5 shrink-0">
        {/* Organization Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="h-6 px-2.5 text-xs font-normal">
              {orgName(orgFilter)}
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

        {/* Project Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="h-6 px-2.5 text-xs font-normal">
              {wsName(projFilter)}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem onClick={() => handleProjChange("all")}>All projects</DropdownMenuItem>
            {orgWorkspaces.map((w) => (
              <DropdownMenuItem key={w.id} onClick={() => handleProjChange(w.id)}>
                {w.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
