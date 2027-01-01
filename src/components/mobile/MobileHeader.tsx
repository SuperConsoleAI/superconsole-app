import { ChevronDown, MoreHorizontal, ChevronLeft } from "lucide-react";
import { type Workspace, type Device, type Organization } from "@/lib/api";

export type MobileTab = "inbox" | "tasks" | "sessions" | "terminal" | "environments" | "approvals" | "chat" | "bots";

interface MobileHeaderProps {
  organizations?: Organization[];
  activeOrgId?: number;
  workspaces?: Workspace[];
  activeWorkspaceId?: number;
  onOpenWorkspaceSheet?: () => void;
  activeDevice?: Device | null;
  activeTab?: MobileTab;
  onSelectTab?: (tab: MobileTab) => void;
  onOpenEnvironments?: () => void;
  onOpenTerminal?: () => void;
  onOpenSearch?: () => void;
  onOpenTasks?: () => void;
  onOpenSessions?: () => void;
  pendingApprovalsCount?: number;
  onOpenApprovals?: () => void;
  onToggleDesktopView?: () => void;
  onOpenMenu?: () => void;

  // Custom subpage headers (e.g. Files page, settings, diffs)
  onBack?: () => void;
  title?: string;
  rightName?: string;
  hideProjectChip?: boolean;
  hideMenuButton?: boolean;
}

export function MobileHeader({
  organizations,
  activeOrgId,
  workspaces = [],
  activeWorkspaceId,
  onOpenWorkspaceSheet,
  activeTab: _activeTab = "inbox",
  onSelectTab,
  pendingApprovalsCount = 0,
  onOpenMenu,
  onBack,
  title,
  rightName,
  hideProjectChip = false,
  hideMenuButton = false,
}: MobileHeaderProps) {
  const currentOrg = organizations?.find((o) => o.id === activeOrgId) || organizations?.[0];
  // Strictly isolate workspaces to only the active organization if defined
  const safeWorkspaces = workspaces || [];
  const orgWorkspaces = activeOrgId
    ? safeWorkspaces.filter((w) => w.organization_id === activeOrgId)
    : safeWorkspaces;
  const currentWs =
    orgWorkspaces.find((w) => w.id === activeWorkspaceId) ||
    orgWorkspaces[0] ||
    safeWorkspaces.find((w) => w.id === activeWorkspaceId) ||
    safeWorkspaces[0];

  return (
    <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-md px-3 select-none flex flex-col justify-end pt-[var(--safe-top,0px)] h-[calc(2.75rem+var(--safe-top,0px))] min-h-[calc(2.75rem+var(--safe-top,0px))] box-border">
      <div className="flex items-center justify-between w-full h-[2.75rem] gap-2">
        {/* Left end: Back button (if onBack provided) OR full text "SuperConsole" */}
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 h-[2rem] px-1.5 -ml-1 rounded-md text-foreground hover:bg-accent active:scale-95 transition-all cursor-pointer font-medium text-xs shrink-0"
            title="Back"
          >
            <ChevronLeft className="h-5 w-5 shrink-0" />
            <span className="font-semibold text-sm leading-none">{title || "Files"}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onSelectTab?.("inbox")}
            className="flex items-center shrink-0 hover:opacity-80 active:scale-98 transition-all cursor-pointer p-0.5 focus:outline-none"
            title="SuperConsole Home"
          >
            <span className="font-brand text-[17px] font-semibold tracking-tight text-foreground select-none">
              Super<span className="font-normal text-muted-foreground">Console</span>
            </span>
          </button>
        )}

        {/* Right end: Name (if hideProjectChip/hideMenuButton or rightName) OR [project dropdown] | [...] */}
        {hideProjectChip && hideMenuButton ? (
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <span className="font-semibold text-xs text-foreground/90 truncate max-w-[190px] text-right">
              {rightName || currentWs?.name}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            {/* Workspace / Project selector */}
            {!hideProjectChip && (
              <button
                type="button"
                onClick={onOpenWorkspaceSheet}
                className="flex items-center h-[2rem] overflow-hidden rounded-md border border-input bg-background shadow-xs px-2 gap-1.5 text-[11px] font-medium text-foreground hover:bg-accent transition-colors cursor-pointer max-w-[140px] shrink-0"
                title="Switch Workspace"
              >
                <span className="h-4 w-4 rounded bg-primary/20 text-primary font-bold text-[10px] flex items-center justify-center shrink-0">
                  {currentWs?.name?.[0]?.toUpperCase() || currentOrg?.name?.[0]?.toUpperCase() || "W"}
                </span>

                <span className="truncate max-w-[90px] font-semibold text-foreground">
                  {currentWs?.name || "Workspace"}
                </span>

                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              </button>
            )}

            {/* [...] Button to open iOS Slideover Menu */}
            {!hideMenuButton && (
              <button
                type="button"
                onClick={onOpenMenu}
                className="relative h-[2rem] w-[2rem] rounded-md border border-input bg-background shadow-xs flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer shrink-0"
                title="Settings & Menu"
              >
                <MoreHorizontal className="h-4 w-4" />
                {pendingApprovalsCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-3.5 min-w-[14px] px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center leading-none shadow-xs">
                    {pendingApprovalsCount}
                  </span>
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
