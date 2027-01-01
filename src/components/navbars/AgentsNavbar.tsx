/**
 * AgentsNavbar Component
 * Top bar header controls for the Agents view.
 * Handles the Agents vs Activity vs Catalog tabs, along with creation and import triggers.
 */
import { useState, useEffect } from "react";
import { GitBranch, History, ListTodo, Plus, RefreshCw, Search, X } from "lucide-react";
import { CpuAi } from "@/components/CpuAiIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useWorkspaces } from "@/lib/workspace-context";
import { cn, getActiveWorkspaceFilter, setActiveWorkspaceFilter } from "@/lib/utils";

type AgentTab = "agents" | "activity" | "library";

export function AgentsNavbar() {
  const { workspaces, organizations } = useWorkspaces();
  const [tab, setTab] = useState<AgentTab>("agents");
  const [searchQuery, setSearchQuery] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const initialWsId = getActiveWorkspaceFilter();
  const [projFilter, setProjFilter] = useState<number | "all">(() => initialWsId ?? "all");
  const [orgFilter, setOrgFilter] = useState<number | "all">(() => {
    if (initialWsId) {
      const ws = workspaces.find((w) => w.id === initialWsId);
      if (ws?.organization_id) return ws.organization_id;
    }
    return "all";
  });

  useEffect(() => {
    if (projFilter !== "all" && orgFilter === "all" && workspaces.length > 0) {
      const ws = workspaces.find((w) => w.id === projFilter);
      if (ws?.organization_id) setOrgFilter(ws.organization_id);
    }
  }, [projFilter, orgFilter, workspaces]);

  useEffect(() => {
    const onTabSync = (e: any) => {
      if (e.detail) setTab(e.detail);
    };
    const onOrgSync = (e: any) => {
      if (e.detail !== undefined) setOrgFilter(e.detail);
    };
    const onProjSync = (e: any) => {
      if (e.detail !== undefined) {
        setProjFilter(e.detail);
        if (e.detail !== "all") setActiveWorkspaceFilter(e.detail);
      }
    };
    const onSearchSync = (e: any) => {
      if (e.detail !== undefined) setSearchQuery(e.detail);
    };
    const onRefreshingSync = (e: any) => {
      if (e.detail !== undefined) setIsRefreshing(!!e.detail);
    };

    window.addEventListener("agents-tab-sync", onTabSync);
    window.addEventListener("agents-org-sync", onOrgSync);
    window.addEventListener("agents-proj-sync", onProjSync);
    window.addEventListener("agents-search-sync", onSearchSync);
    window.addEventListener("agents-refreshing-sync", onRefreshingSync);

    window.dispatchEvent(new CustomEvent("agents-nav-mounted"));

    return () => {
      window.removeEventListener("agents-tab-sync", onTabSync);
      window.removeEventListener("agents-org-sync", onOrgSync);
      window.removeEventListener("agents-proj-sync", onProjSync);
      window.removeEventListener("agents-search-sync", onSearchSync);
      window.removeEventListener("agents-refreshing-sync", onRefreshingSync);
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

  const handleTabChange = (t: AgentTab) => {
    setTab(t);
    window.dispatchEvent(new CustomEvent("agents-tab-change", { detail: t }));
  };

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    window.dispatchEvent(new CustomEvent("agents-search-change", { detail: q }));
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    window.dispatchEvent(new CustomEvent("agents-refresh"));
  };

  const handleImport = () => {
    window.dispatchEvent(new CustomEvent("agents-import-open"));
  };

  const handleAdd = () => {
    if (tab === "library") {
      window.dispatchEvent(new CustomEvent("agents-catalog-open"));
    } else {
      window.dispatchEvent(new CustomEvent("agents-create-open"));
    }
  };

  const handleOrgChange = (orgId: number | "all") => {
    setOrgFilter(orgId);
    setProjFilter("all");
    window.dispatchEvent(new CustomEvent("agents-org-change", { detail: orgId }));
  };

  const handleProjChange = (projId: number | "all") => {
    setProjFilter(projId);
    if (projId === "all") {
      setActiveWorkspaceFilter(null);
      setOrgFilter("all");
      window.dispatchEvent(new CustomEvent("agents-org-change", { detail: "all" }));
    } else {
      setActiveWorkspaceFilter(projId);
      const ws = workspaces.find((w) => w.id === projId);
      if (ws?.organization_id) {
        setOrgFilter(ws.organization_id);
        window.dispatchEvent(new CustomEvent("agents-org-change", { detail: ws.organization_id }));
      }
    }
    window.dispatchEvent(new CustomEvent("agents-proj-change", { detail: projId }));
  };

  return (
    <div className="flex min-w-max md:w-full items-center justify-between gap-2.5">
      {/* Left: Tab Switcher (Agents | Activity | Catalog) */}
      <div className="flex h-[26px] items-center gap-0.5 rounded-md border bg-background p-[1px] shrink-0">
        <button
          type="button"
          onClick={() => handleTabChange("agents")}
          className={cn(
            "flex h-[22px] items-center justify-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors leading-none",
            tab === "agents"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted"
          )}
        >
          <CpuAi size={14} className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Agents</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("activity")}
          className={cn(
            "flex h-[22px] items-center justify-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors leading-none",
            tab === "activity"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted"
          )}
        >
          <History className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Activity</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("library")}
          className={cn(
            "flex h-[22px] items-center justify-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors leading-none",
            tab === "library"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted"
          )}
        >
          <ListTodo className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Catalog</span>
        </button>
      </div>

      {/* Middle: Search bar */}
      <div className="relative flex min-w-[160px] max-w-sm flex-1 items-center">
        <Search className="absolute left-2.5 h-3.5 w-3.5 text-muted-foreground/60 pointer-events-none" />
        <Input
          placeholder={
            tab === "agents"
              ? "Search agents by name, skills..."
              : tab === "activity"
              ? "Search activity..."
              : "Search catalog agents..."
          }
          value={searchQuery}
          onChange={(e) => handleSearchChange(e.target.value)}
          className="h-6.5 w-full rounded-md pl-8 pr-7 text-xs bg-background border-border/80 placeholder:text-muted-foreground/50 focus-visible:ring-1"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => handleSearchChange("")}
            className="absolute right-2 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Right: Actions (Refresh, Import, Add) and Org/Project filters */}
      <div className="flex items-center gap-1.5 shrink-0">
        <Button
          variant="outline"
          size="icon"
          className="h-6 w-6 shrink-0"
          onClick={handleRefresh}
          title="Refresh"
        >
          <RefreshCw
            className={cn(
              "h-3.5 w-3.5 text-muted-foreground",
              isRefreshing && "animate-spin"
            )}
          />
        </Button>

        {tab === "agents" && (
          <>
            <Button
              variant="outline"
              size="sm"
              className="h-6 gap-1 px-2 text-xs font-normal shrink-0"
              onClick={handleImport}
              title="Import from GitHub repo"
            >
              <GitBranch className="h-3 w-3" strokeWidth={1.5} />
              <span>Import</span>
            </Button>
            <Button
              size="sm"
              className="h-6 gap-1 px-2 text-xs font-medium shrink-0"
              onClick={handleAdd}
            >
              <Plus className="h-3 w-3" />
              <span>New agent</span>
            </Button>
          </>
        )}

        {tab === "library" && (
          <Button
            size="sm"
            className="h-6 gap-1 px-2 text-xs font-medium shrink-0"
            onClick={handleAdd}
            title="Add an agent to the shared catalog"
          >
            <Plus className="h-3 w-3" />
            <span>Add to catalog</span>
          </Button>
        )}

        {tab !== "library" && (
          <div className="hidden lg:flex [.is-real-mobile_&]:hidden items-center gap-1.5">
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
        )}
      </div>
    </div>
  );
}
