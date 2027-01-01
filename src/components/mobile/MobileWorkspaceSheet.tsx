import { useState, useEffect } from "react";
import { Check, ChevronRight, Layers } from "lucide-react";
import { api, isMobileClient, type Workspace, type Organization, type Device } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useAppleSheetDrag, SheetGrabHandle } from "./MobileBottomSheet";

interface MobileWorkspaceSheetProps {
  isOpen: boolean;
  onClose: () => void;
  organizations?: Organization[];
  activeOrgId?: number;
  onSelectOrg?: (orgId: number) => void;
  workspaces: Workspace[];
  activeWorkspaceId?: number;
  onSelectWorkspace: (wsId: number) => void;
  currentDevice?: Device | null;
}

function formatWorkspacePath(ws: Workspace, currentDevice?: Device | null): string {
  const deviceName = (currentDevice?.name || "").toLowerCase();
  const deviceOs = (currentDevice?.os || "").toLowerCase();

  const isAppleMobile =
    deviceName.includes("ipad") ||
    deviceOs.includes("ios") ||
    deviceOs.includes("ipad") ||
    deviceName.includes("iphone") ||
    (Boolean(currentDevice?.isCurrentMachine) && isMobileClient() && !deviceName.includes("mac"));

  if (isAppleMobile) {
    return `~/Documents/Workspaces/${ws.name}`;
  }

  // Mac / Desktop environment
  if (ws.path && (ws.path.startsWith("/Users/") || ws.path.startsWith("/Volumes/") || ws.path.startsWith("/opt/"))) {
    return ws.path;
  }
  if (ws.local_path_hint && (ws.local_path_hint.startsWith("/Users/") || ws.local_path_hint.startsWith("/Volumes/"))) {
    return ws.local_path_hint;
  }
  return `/Users/2.o/superconsole`;
}

export function MobileWorkspaceSheet({
  isOpen,
  onClose,
  organizations = [
    { id: 1, name: "Personal", org_id: "org-personal", created_at: "", logo_url: null },
  ],
  activeOrgId = 1,
  onSelectOrg,
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  currentDevice,
}: MobileWorkspaceSheetProps) {
  const [selectedOrgId, setSelectedOrgId] = useState(activeOrgId);

  // Sync selectedOrgId if activeOrgId changes from parent
  useEffect(() => {
    setSelectedOrgId(activeOrgId);
  }, [activeOrgId]);

  const { toggleExpanded, handleProps, sheetStyle } = useAppleSheetDrag({
    onClose,
    compactHeight: "65vh",
    expandedHeight: "90vh",
  });

  if (!isOpen) return null;

  const currentOrg = organizations.find((o) => o.id === selectedOrgId) || organizations[0];
  // Strictly filter workspaces to only those belonging to the selected organization
  const orgWorkspaces = workspaces.filter(
    (w) => w.organization_id === selectedOrgId
  );

  const handleOrgClick = (orgId: number) => {
    setSelectedOrgId(orgId);
    const targetOrg = organizations.find((o) => o.id === orgId);
    const orgIdentifier = targetOrg?.org_id || String(orgId);
    const firstWsInOrg = workspaces.find((w) => w.organization_id === orgId);

    const isDifferentOrg = orgId !== activeOrgId;

    // Always update mobile-shell's active organization & workspace immediately
    onSelectOrg?.(orgId);
    if (firstWsInOrg) {
      onSelectWorkspace(firstWsInOrg.id);
    }

    // If switching to a different org on desktop Tauri, open or focus dedicated window
    if (isDifferentOrg) {
      const isDesktopTauri =
        typeof window !== "undefined" &&
        Boolean((window as any).__TAURI_INTERNALS__) &&
        !isMobileClient();
      if (isDesktopTauri) {
        api.openWorkspaceWindow({
          workspaceId: firstWsInOrg?.id,
          orgId: orgIdentifier,
          title: `${targetOrg?.name || "Organization"} — SuperConsole`,
        }).catch(() => { });
      }
    }
  };

  const handleWorkspaceClick = (wsId: number) => {
    const targetWs = workspaces.find((w) => w.id === wsId);
    const targetOrg = targetWs ? organizations.find((o) => o.id === targetWs.organization_id) : undefined;
    const orgIdentifier = targetWs?.org_id || targetOrg?.org_id || (targetWs ? String(targetWs.organization_id) : undefined);

    if (targetWs) {
      const isDifferentOrg = targetWs.organization_id !== activeOrgId;
      if (isDifferentOrg) {
        onSelectOrg?.(targetWs.organization_id);
      }
      onSelectWorkspace(wsId);

      if (isDifferentOrg) {
        const isDesktopTauri =
          typeof window !== "undefined" &&
          Boolean((window as any).__TAURI_INTERNALS__) &&
          !isMobileClient();
        if (isDesktopTauri) {
          api.openWorkspaceWindow({
            workspaceId: wsId,
            orgId: orgIdentifier,
            title: `${targetWs.name} — SuperConsole`,
          }).catch(() => { });
        }
      }
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        style={sheetStyle}
        className="relative z-10 w-[calc(100%-0.5rem)] max-w-lg mx-auto mb-0 rounded-t-3xl rounded-b-none border-t border-x border-b-0 border-border/40 bg-card pb-6 shadow-2xl animate-in slide-in-from-bottom duration-200 text-card-foreground overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Apple Grab Pill Handle line */}
        <SheetGrabHandle handleProps={handleProps} onToggleExpanded={toggleExpanded} />

        <div className="px-2 flex-1 flex flex-col min-h-0 overflow-y-auto">
          {/* Header */}
          <div className="flex items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-muted-foreground" />
              <h3 className="text-sm font-semibold tracking-tight text-foreground">Switch Workspace</h3>
            </div>
          </div>

          {/* Organizations Section (matching Sidebar.tsx) */}
          {organizations.length > 1 && (
            <div className="py-3 border-b border-neutral-800/60">
              <span className="text-[10px] font-mono uppercase text-neutral-500 tracking-wider block mb-2 font-semibold">
                Organization
              </span>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {organizations.map((org) => {
                  const isSelected = org.id === selectedOrgId;
                  return (
                    <button
                      key={org.id}
                      type="button"
                      onClick={() => handleOrgClick(org.id)}
                      className={cn(
                        "flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors shrink-0 border",
                        isSelected
                          ? "bg-neutral-800 text-white border-neutral-700"
                          : "bg-neutral-950/60 text-neutral-400 border-neutral-800/60 hover:text-neutral-200"
                      )}
                    >
                      <span className="h-4 w-4 rounded-full bg-primary/20 text-primary text-[10px] font-bold flex items-center justify-center">
                        {org.name.charAt(0).toUpperCase()}
                      </span>
                      <span className="truncate max-w-[120px]">{org.name}</span>
                      {isSelected && <Check className="h-3 w-3 text-emerald-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Projects / Workspaces Section */}
          <div className="py-3">
            <span className="text-[10px] font-mono uppercase text-neutral-500 tracking-wider block mb-2 font-semibold">
              Projects in {currentOrg?.name || "Workspace"}
            </span>

            <div className="space-y-1.5 max-h-[45vh] overflow-y-auto pr-1">
              {orgWorkspaces.length === 0 ? (
                <div className="text-center py-6 text-neutral-500 text-xs">
                  No projects found in this organization.
                </div>
              ) : (
                orgWorkspaces.map((ws) => {
                  const isActive = ws.id === activeWorkspaceId;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => handleWorkspaceClick(ws.id)}
                      className={cn(
                        "w-full flex items-center justify-between p-3 rounded-xl text-left transition-colors border",
                        isActive
                          ? "bg-accent text-accent-foreground border-border shadow-xs"
                          : "bg-muted/40 text-foreground border-border/60 hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={cn(
                            "h-8 w-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 border",
                            isActive
                              ? "bg-primary/20 text-primary border-primary/30"
                              : "bg-card text-muted-foreground border-border"
                          )}
                        >
                          {ws.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-foreground truncate">{ws.name}</div>
                          <div className="text-[10px] text-muted-foreground font-mono truncate max-w-[200px]">
                            {formatWorkspacePath(ws, currentDevice)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isActive ? (
                          <Check className="h-4 w-4 text-primary" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
