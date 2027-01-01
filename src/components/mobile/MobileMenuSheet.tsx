import {
  ChevronRight,
  Monitor,
  Bell,
  User,
  Paintbrush,
  Terminal,
  History,
  ListTodo,
  Folder,
  Sun,
  Moon,
  Laptop,
  GitBranch,
  GitFork,
  GitCompare,
  FolderTree,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/components/theme-provider";
import { type Device } from "@/lib/api";
import type { MobileTab } from "./MobileHeader";
import { useAppleSheetDrag, SheetGrabHandle } from "./MobileBottomSheet";

export interface MobileMenuSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTab?: (tab: MobileTab) => void;
  onOpenEnvironments?: () => void;
  onOpenTerminal?: () => void;
  onOpenTasks?: () => void;
  onOpenSessions?: () => void;
  onOpenApprovals?: () => void;
  onOpenWorkspaceSheet?: () => void;
  onToggleDesktopView?: () => void;
  onOpenFiles?: () => void;
  onOpenGitSheet?: () => void;
  onOpenDiffSheet?: () => void;
  onOpenBranchesSheet?: () => void;
  activeDevice?: Device | null;
  pendingApprovalsCount?: number;
  currentWorkspaceName?: string;
}

export function MobileMenuSheet({
  isOpen,
  onClose,
  onSelectTab,
  onOpenEnvironments,
  onOpenTerminal,
  onOpenTasks,
  onOpenSessions,
  onOpenApprovals,
  onOpenWorkspaceSheet,
  onToggleDesktopView,
  onOpenFiles,
  onOpenGitSheet,
  onOpenDiffSheet,
  onOpenBranchesSheet,
  activeDevice,
  pendingApprovalsCount = 0,
  currentWorkspaceName = "Workspace",
}: MobileMenuSheetProps) {
  const { auth } = useAuth();
  const { theme, setTheme } = useTheme();

  const { toggleExpanded, handleProps, sheetStyle } = useAppleSheetDrag({
    onClose,
    compactHeight: "68vh",
    expandedHeight: "90vh",
  });

  if (!isOpen) return null;

  const handleAction = (cb?: () => void) => {
    onClose();
    cb?.();
  };

  const userName = auth?.user?.name || auth?.user?.email || "Local User";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm transition-opacity"
      onClick={onClose}
    >
      <div
        style={sheetStyle}
        className="relative z-10 w-[calc(100%-0.5rem)] max-w-lg mx-auto mb-0 rounded-t-3xl rounded-b-none border-t border-x border-b-0 border-border/40 bg-card pb-6 shadow-2xl flex flex-col overflow-hidden text-card-foreground animate-in slide-in-from-bottom duration-250 ease-out"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Apple Pill Grab Line */}
        <SheetGrabHandle handleProps={handleProps} onToggleExpanded={toggleExpanded} />

        {/* Top Header */}
        <div className="flex items-center justify-between px-3 pt-1 pb-3 shrink-0">
          <h2 className="text-xl font-bold tracking-tight text-foreground">Settings</h2>
        </div>

        {/* Scrollable Settings Groups: 0.75rem inner padding (px-3) */}
        <div className="flex-1 overflow-y-auto px-3 pb-8 space-y-4 no-scrollbar">
          {/* Top Group: Interface Mode */}
          <div>
            <div className="text-[12px] font-medium text-muted-foreground px-1 mb-1.5">
              Interface Mode
            </div>
            <div className="rounded-2xl bg-secondary/30 dark:bg-muted/40 border border-border/40 overflow-hidden shadow-xs">
              <div className="w-full flex items-center justify-between px-3.5 py-2.5 text-left">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-7 w-7 rounded-lg bg-card flex items-center justify-center shrink-0 text-foreground border border-border/40">
                    <Monitor className="h-4 w-4" />
                  </div>
                  <span className="text-[14px] font-normal text-foreground truncate">
                    Interface Mode
                  </span>
                </div>
                <div className="flex items-center rounded-lg bg-card p-0.5 border border-border/40 text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAction(onToggleDesktopView)}
                    className="px-2.5 py-1 rounded-md text-[12px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    title="Switch to App / Desktop Mode"
                  >
                    App
                  </button>
                  <div className="px-2.5 py-1 rounded-md text-[12px] font-semibold bg-secondary text-secondary-foreground shadow-xs">
                    Remote
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Group 1: Connections */}
          <div>
            <div className="text-[12px] font-medium text-muted-foreground px-1 mb-1.5">
              Connections
            </div>
            <div className="rounded-2xl bg-secondary/30 dark:bg-muted/40 border border-border divide-y divide-border overflow-hidden shadow-xs">
              {/* Account */}
              <div className="w-full flex items-center justify-between px-3.5 py-3 text-left">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-7 w-7 rounded-lg bg-card flex items-center justify-center shrink-0 text-foreground border border-border">
                    <User className="h-4 w-4" />
                  </div>
                  <span className="text-[14px] font-normal text-foreground truncate">
                    Account
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 text-muted-foreground">
                  <span className="text-[13px] text-muted-foreground truncate max-w-[140px]">
                    {userName}
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </div>

              {/* Environments */}
              <button
                type="button"
                onClick={() =>
                  handleAction(() => {
                    if (onSelectTab) onSelectTab("environments");
                    else onOpenEnvironments?.();
                  })
                }
                className="w-full flex items-center justify-between px-3.5 py-3 text-left hover:bg-accent/40 active:bg-accent/60 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-7 w-7 rounded-lg bg-card flex items-center justify-center shrink-0 text-foreground border border-border group-hover:text-primary">
                    <Laptop className="h-4 w-4" />
                  </div>
                  <span className="text-[14px] font-normal text-foreground truncate">
                    Environments
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 text-muted-foreground group-hover:text-foreground">
                  <div className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-[13px] text-muted-foreground truncate max-w-[120px]">
                      {activeDevice?.name || "1 connected"}
                    </span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground" />
                </div>
              </button>

              {/* Notifications / Approvals */}
              <button
                type="button"
                onClick={() =>
                  handleAction(() => {
                    if (onSelectTab) onSelectTab("approvals");
                    else onOpenApprovals?.();
                  })
                }
                className="w-full flex items-center justify-between px-3.5 py-3 text-left hover:bg-accent/40 active:bg-accent/60 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-7 w-7 rounded-lg bg-card flex items-center justify-center shrink-0 text-foreground border border-border group-hover:text-primary">
                    <Bell className="h-4 w-4" />
                  </div>
                  <span className="text-[14px] font-normal text-foreground truncate">
                    Notifications
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 text-muted-foreground group-hover:text-foreground">
                  {pendingApprovalsCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground text-[11px] font-bold">
                      {pendingApprovalsCount}
                    </span>
                  )}
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground" />
                </div>
              </button>
            </div>
          </div>

          {/* Group 2: Interface */}
          <div>
            <div className="text-[12px] font-medium text-muted-foreground px-1 mb-1.5">
              Interface & Quick Views
            </div>
            <div className="rounded-2xl bg-secondary/30 dark:bg-muted/40 border border-border divide-y divide-border overflow-hidden shadow-xs">
              {/* Appearance / Theme */}
              <button
                type="button"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="w-full flex items-center justify-between px-3.5 py-3 text-left hover:bg-accent/40 active:bg-accent/60 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-7 w-7 rounded-lg bg-card flex items-center justify-center shrink-0 text-foreground border border-border group-hover:text-primary">
                    <Paintbrush className="h-4 w-4" />
                  </div>
                  <span className="text-[14px] font-normal text-foreground truncate">
                    Appearance
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 text-muted-foreground group-hover:text-foreground">
                  <span className="text-[13px] text-muted-foreground capitalize flex items-center gap-1">
                    {theme === "dark" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                    <span>{theme}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground" />
                </div>
              </button>

              {/* Tasks */}
              <button
                type="button"
                onClick={() =>
                  handleAction(() => {
                    if (onSelectTab) onSelectTab("tasks");
                    else onOpenTasks?.();
                  })
                }
                className="w-full flex items-center justify-between px-3.5 py-3 text-left hover:bg-accent/40 active:bg-accent/60 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-7 w-7 rounded-lg bg-card flex items-center justify-center shrink-0 text-foreground border border-border group-hover:text-primary">
                    <ListTodo className="h-4 w-4" />
                  </div>
                  <span className="text-[14px] font-normal text-foreground truncate">
                    Tasks
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 text-muted-foreground group-hover:text-foreground">
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground" />
                </div>
              </button>

              {/* Sessions */}
              <button
                type="button"
                onClick={() =>
                  handleAction(() => {
                    if (onSelectTab) onSelectTab("sessions");
                    else onOpenSessions?.();
                  })
                }
                className="w-full flex items-center justify-between px-3.5 py-3 text-left hover:bg-accent/40 active:bg-accent/60 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-7 w-7 rounded-lg bg-card flex items-center justify-center shrink-0 text-foreground border border-border group-hover:text-primary">
                    <History className="h-4 w-4" />
                  </div>
                  <span className="text-[14px] font-normal text-foreground truncate">
                    Sessions
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 text-muted-foreground group-hover:text-foreground">
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground" />
                </div>
              </button>

              {/* Terminal */}
              <button
                type="button"
                onClick={() =>
                  handleAction(() => {
                    if (onSelectTab) onSelectTab("terminal");
                    else onOpenTerminal?.();
                  })
                }
                className="w-full flex items-center justify-between px-3.5 py-3 text-left hover:bg-accent/40 active:bg-accent/60 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-7 w-7 rounded-lg bg-card flex items-center justify-center shrink-0 text-foreground border border-border group-hover:text-primary">
                    <Terminal className="h-4 w-4" />
                  </div>
                  <span className="text-[14px] font-normal text-foreground truncate">
                    Terminal
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 text-muted-foreground group-hover:text-foreground">
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground" />
                </div>
              </button>
            </div>
          </div>

          {/* Group 3: Projects & Workspaces */}
          <div>
            <div className="text-[12px] font-medium text-muted-foreground px-1 mb-1.5">
              Projects & Workspaces
            </div>
            <div className="rounded-2xl bg-secondary/30 dark:bg-muted/40 border border-border divide-y divide-border overflow-hidden shadow-xs">
              {/* Workspaces */}
              <button
                type="button"
                onClick={() => handleAction(onOpenWorkspaceSheet)}
                className="w-full flex items-center justify-between px-3.5 py-3 text-left hover:bg-accent/40 active:bg-accent/60 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-7 w-7 rounded-lg bg-card flex items-center justify-center shrink-0 text-foreground border border-border group-hover:text-primary">
                    <Folder className="h-4 w-4" />
                  </div>
                  <span className="text-[14px] font-normal text-foreground truncate">
                    Workspace
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 text-muted-foreground group-hover:text-foreground">
                  <span className="text-[13px] text-muted-foreground truncate max-w-[130px]">
                    {currentWorkspaceName}
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground" />
                </div>
              </button>
            </div>
          </div>

          {/* Group 4: Code & Workspaces (4 New Mobile Views) */}
          <div>
            <div className="text-[12px] font-medium text-muted-foreground px-1 mb-1.5">
              Code & Worktree Surfaces
            </div>
            <div className="rounded-2xl bg-secondary/30 dark:bg-muted/40 border border-border divide-y divide-border overflow-hidden shadow-xs">
              {/* 1. Files & Folders */}
              <button
                type="button"
                onClick={() => handleAction(onOpenFiles)}
                className="w-full flex items-center justify-between px-3.5 py-3 text-left hover:bg-accent/40 active:bg-accent/60 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-7 w-7 rounded-lg bg-card flex items-center justify-center shrink-0 text-foreground border border-border group-hover:text-primary">
                    <FolderTree className="h-4 w-4" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[14px] font-normal text-foreground truncate">
                      Files Explorer
                    </span>
                    <span className="text-[11px] text-muted-foreground truncate">
                      Folder tree & file search
                    </span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground shrink-0" />
              </button>

              {/* 2. Git & Commit */}
              <button
                type="button"
                onClick={() => handleAction(onOpenGitSheet)}
                className="w-full flex items-center justify-between px-3.5 py-3 text-left hover:bg-accent/40 active:bg-accent/60 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-7 w-7 rounded-lg bg-card flex items-center justify-center shrink-0 text-foreground border border-border group-hover:text-primary">
                    <GitBranch className="h-4 w-4" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[14px] font-normal text-foreground truncate">
                      Git & Commit
                    </span>
                    <span className="text-[11px] text-muted-foreground truncate">
                      Commit, push & create PR
                    </span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground shrink-0" />
              </button>

              {/* 3. Review Changes & Diff */}
              <button
                type="button"
                onClick={() => handleAction(onOpenDiffSheet)}
                className="w-full flex items-center justify-between px-3.5 py-3 text-left hover:bg-accent/40 active:bg-accent/60 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-7 w-7 rounded-lg bg-card flex items-center justify-center shrink-0 text-foreground border border-border group-hover:text-primary">
                    <GitCompare className="h-4 w-4" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[14px] font-normal text-foreground truncate">
                      Review Changes & Diffs
                    </span>
                    <span className="text-[11px] text-muted-foreground truncate">
                      Inspect modified diffs
                    </span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground shrink-0" />
              </button>

              {/* 4. Branches & Worktrees */}
              <button
                type="button"
                onClick={() => handleAction(onOpenBranchesSheet || onOpenGitSheet)}
                className="w-full flex items-center justify-between px-3.5 py-3 text-left hover:bg-accent/40 active:bg-accent/60 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-7 w-7 rounded-lg bg-card flex items-center justify-center shrink-0 text-foreground border border-border group-hover:text-primary">
                    <GitFork className="h-4 w-4" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[14px] font-normal text-foreground truncate">
                      Branches & Worktrees
                    </span>
                    <span className="text-[11px] text-muted-foreground truncate">
                      Switch branch or worktree
                    </span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
