import { useState, useEffect, useRef } from "react";
import { useRouter, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Brain,
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  FileText,
  Folder,
  GitBranch,
  GitCommit,
  Library,
  PanelRight,
  Play,
  Plus,
  CheckCircle,
  Terminal,
  ScrollText,
  SquareSlash,
  Upload,
  Smartphone,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { SuperConsoleLogoIcon } from "@/components/SuperConsoleLogoIcon";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { JobsDialog } from "@/components/JobsDialog";
import { AgentsDialog } from "@/components/AgentsDialog";
import { SkillsDialog } from "@/components/SkillsDialog";
import { CommandDialog } from "@/components/CommandDialog";
import { MemoryDialog } from "@/components/MemoryDialog";
import { WikiDialog } from "@/components/WikiDialog";
import { ContextDialog } from "@/components/ContextDialog";
import { GitDialog } from "@/components/GitDialog";
import { FinderIdeDropdown } from "@/components/FinderIdeDropdown";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useWorkspaces } from "@/lib/workspace-context";
import { type Workspace, type GitStatus, api, getActiveRemoteHost, setActiveRemoteHost, type RemoteHostConfig } from "@/lib/api";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { cn } from "@/lib/utils";

import {
  InboxNavbar,
  AutomationsNavbar,
  TasksNavbar,
  SessionsNavbar,
  UsageNavbar,
  AgentsNavbar,
  BotNavbar,
  CustomizeNavbar,
  CustomizeScopeSelector,
  SettingsNavbar,
} from "@/components/navbars";

interface TopBarProps {
  isProjectPage?: boolean;
  isDashboard?: boolean;
  titleSuffix?: string;
  workspace: Workspace | null;
  filesOpen: boolean;
  sidebarOpen: boolean;
  onToggleFiles: () => void;
  onToggleSidebar: () => void;
  onToggleMobileView?: () => void;
}

export function TopBar({
  workspace,
  filesOpen,
  sidebarOpen,
  onToggleFiles,
  onToggleSidebar,
  onToggleMobileView,
  isProjectPage,
  isDashboard = false,
  titleSuffix,
}: TopBarProps) {
  const router = useRouter();
  const navigate = useNavigate();
  const { openScriptTab, workspaces, organizations, activeOrgId, setActiveOrgId, openWorkspace, setAddOpen } = useWorkspaces();
  const currentWorkspace = workspace ?? (workspaces.length > 0 ? workspaces[0] : null);
  const currentOrg = organizations.find((o) => o.id === activeOrgId) ?? organizations[0];
  const orgWorkspaces = workspaces.filter((w) => w.organization_id === activeOrgId);
  const pathname = router.state.location.pathname;
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [jobsOpen, setJobsOpen] = useState(false);
  const [agentsOpen, setAgentsOpen] = useState(false);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [commandsOpen, setCommandsOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [wikiOpen, setWikiOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [gitOpen, setGitOpen] = useState(false);
  const [gitDialogStep, setGitDialogStep] = useState<"commit" | "publish">("commit");

  // Git status — null means "not a git repo" → hide button
  // undefined means "not yet loaded"
  const [gitStatus, setGitStatus] = useState<GitStatus | null | undefined>(undefined);
  const [isGitRepo, setIsGitRepo] = useState<boolean | null>(null); // null = unknown
  const [initializingGit, setInitializingGit] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Window controls for Windows/Linux
  const [showWinControls, setShowWinControls] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);

  // Remote host connection state
  const [activeRemote, setActiveRemote] = useState<RemoteHostConfig | null>(() => getActiveRemoteHost());

  useEffect(() => {
    const handleRemoteChanged = () => {
      setActiveRemote(getActiveRemoteHost());
    };
    window.addEventListener("superconsole:remote-host-changed", handleRemoteChanged);
    return () => {
      window.removeEventListener("superconsole:remote-host-changed", handleRemoteChanged);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const userAgent = navigator.userAgent || "";
    const platform = (navigator as any).userAgentData?.platform || navigator.platform || "";
    const isMac = userAgent.includes("Mac") || platform.includes("Mac");
    const isTouch = /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent);
    if (!isMac && !isTouch) {
      setShowWinControls(true);
      try {
        const appWin = getCurrentWindow();
        appWin.isMaximized().then(setIsMaximized).catch(() => { });
        const unlisten = appWin.onResized(() => {
          appWin.isMaximized().then(setIsMaximized).catch(() => { });
        });
        return () => {
          unlisten.then((fn) => fn()).catch(() => { });
        };
      } catch {
        // running outside Tauri
      }
    }
  }, []);

  const handleMinimize = async () => {
    try {
      await getCurrentWindow().minimize();
    } catch { }
  };

  const handleMaximize = async () => {
    try {
      await getCurrentWindow().toggleMaximize();
      const max = await getCurrentWindow().isMaximized();
      setIsMaximized(max);
    } catch { }
  };

  const handleClose = async () => {
    try {
      await getCurrentWindow().close();
    } catch { }
  };

  const handleMouseDown = async (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (
      target.closest("button") ||
      target.closest("input") ||
      target.closest("textarea") ||
      target.closest("a") ||
      target.closest("[role='menuitem']") ||
      target.closest("[role='button']") ||
      target.closest("[data-no-drag]")
    ) {
      return;
    }
    try {
      await getCurrentWindow().startDragging();
    } catch { }
  };

  const handleDoubleClick = async (e: React.MouseEvent) => {
    // On macOS, the OS natively handles double-clicking on data-tauri-drag-region.
    // Firing toggleMaximize() in JS on macOS creates a race condition where the window
    // expands and immediately snaps back to normal size.
    const userAgent = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
    const platform = typeof navigator !== "undefined" ? (navigator as any).userAgentData?.platform || navigator.platform || "" : "";
    const isMac = userAgent.includes("Mac") || platform.includes("Mac");
    if (isMac) return;

    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (
      target.closest("button") ||
      target.closest("input") ||
      target.closest("textarea") ||
      target.closest("a") ||
      target.closest("[role='menuitem']") ||
      target.closest("[role='button']") ||
      target.closest("[data-no-drag]")
    ) {
      return;
    }
    try {
      const win = getCurrentWindow();
      await win.toggleMaximize();
      const max = await win.isMaximized();
      setIsMaximized(max);
    } catch { }
  };

  const pollGitStatus = async (wsId: number) => {
    try {
      const status = await api.gitStatus(wsId);
      setGitStatus(status);
      setIsGitRepo(true);
    } catch {
      // Not a git repo or git not available — hide branch button
      setGitStatus(null);
      setIsGitRepo(false);
    }
  };

  useEffect(() => {
    if (!workspace || !isProjectPage) {
      setGitStatus(undefined);
      setIsGitRepo(null);
      if (pollRef.current) clearInterval(pollRef.current);
      return;
    }
    const wsId = workspace.id;
    pollGitStatus(wsId);
    // 4s poll — fast enough to feel live without hammering git
    pollRef.current = setInterval(() => pollGitStatus(wsId), 4_000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [workspace?.id, isProjectPage]);

  const handleInitGit = async () => {
    if (!workspace) return;
    setInitializingGit(true);
    try {
      await api.gitInitRepo(workspace.id);
      await pollGitStatus(workspace.id);
    } catch (e) {
      console.error("git init failed:", e);
    } finally {
      setInitializingGit(false);
    }
  };

  const handleCommitted = () => {
    // Refresh git status after a commit
    if (workspace) pollGitStatus(workspace.id);
  };

  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    async function initFullscreen() {
      try {
        const appWindow = getCurrentWindow();
        const fs = await appWindow.isFullscreen();
        setIsFullscreen(fs);

        unlisten = await appWindow.onResized(async () => {
          try {
            const isFs = await appWindow.isFullscreen();
            setIsFullscreen(isFs);
          } catch { }
        });
      } catch {
        setIsFullscreen(Boolean(document.fullscreenElement));
      }
    }

    initFullscreen();

    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);

    return () => {
      if (unlisten) unlisten();
      document.removeEventListener("fullscreenchange", handleFsChange);
    };
  }, []);

  const activeNavbar = !isDashboard && !isProjectPage ? (
    pathname === "/tasks" ? <TasksNavbar /> :
      pathname === "/automations" ? <AutomationsNavbar /> :
        pathname === "/bots" ? <BotNavbar workspace={workspace ?? currentWorkspace} /> :
          pathname === "/inbox" ? <InboxNavbar /> :
            pathname === "/sessions" ? <SessionsNavbar /> :
              pathname === "/usage" ? <UsageNavbar /> :
                pathname === "/agents" ? <AgentsNavbar /> :
                  pathname === "/customize" ? <CustomizeNavbar /> :
                    pathname === "/settings" ? <SettingsNavbar /> :
                      null
  ) : null;

  return (
    <header
      data-tauri-drag-region
      onMouseDown={handleMouseDown}
      onDoubleClick={handleDoubleClick}
      className={cn(
        "relative z-10 flex shrink-0 select-none flex-col justify-center pt-[var(--safe-top,0px)] min-h-[calc(2.5rem+var(--safe-top,0px))] md:h-[calc(2.5rem+var(--safe-top,0px))] box-border",
        isDashboard ? "border-b-0 bg-transparent" : "border-b bg-card/60 backdrop-blur"
      )}
    >
      <div
        className={cn(
          "pointer-events-none absolute left-0 top-0 hidden md:block [.is-real-phone_&]:hidden w-64 border-r border-sidebar-border bg-sidebar",
          sidebarOpen ? "opacity-100" : "opacity-0"
        )}
        style={{ zIndex: -1, bottom: "-1px" }}
      />
      {workspace && (
        <div
          className={cn(
            "pointer-events-none absolute right-0 top-0 border-l border-border bg-sidebar",
            filesOpen ? "opacity-100" : "opacity-0"
          )}
          style={{ zIndex: -1, bottom: 0, width: "var(--file-panel-width, 256px)" }}
        />
      )}

      {/* Row containing all controls */}
      <div className="flex h-10 w-full items-center shrink-0">
        {/* Left controls container — exactly matches sidebar width (w-64 = 256px) when open */}
        <div
          className={cn(
            "flex items-center shrink-0 transition-all",
            isFullscreen || showWinControls
              ? "pl-3"
              : "pl-3 lg:pl-[84px] [.is-real-mobile_&]:pl-3",
            sidebarOpen ? "w-auto pr-3 md:w-64 md:justify-between [.is-real-phone_&]:w-auto" : "w-auto pr-3"
          )}
        >
          <div className="flex items-center gap-[5px] min-w-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn("h-7 w-7 lg:h-6 lg:w-6 [.is-real-mobile_&]:h-7 [.is-real-mobile_&]:w-7 shrink-0", !sidebarOpen && "text-primary")}
                  onClick={onToggleSidebar}
                >
                  <SuperConsoleLogoIcon className="size-5 lg:size-4 [.is-real-mobile_&]:size-5" strokeWidth={1.5} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{sidebarOpen ? "Hide sidebar" : "Show sidebar"}</TooltipContent>
            </Tooltip>
            <button
              type="button"
              onClick={() => navigate({ to: "/" })}
              className={cn(
                "truncate font-brand text-[17px] lg:text-[15px] [.is-real-mobile_&]:text-[17px] font-semibold tracking-tight text-foreground select-none hover:opacity-80 transition-opacity cursor-pointer text-left leading-none",
                isProjectPage && "hidden md:inline"
              )}
              title="Dashboard"
            >
              Super<span className="font-normal text-muted-foreground">Console</span>
            </button>
            {isProjectPage && (
              <div className="flex md:hidden items-center h-7 overflow-hidden rounded-md border border-input bg-background shadow-xs px-2 gap-1.5 text-[11px] font-medium text-foreground max-w-[150px] shrink-0">
                <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span className="truncate font-semibold text-foreground">
                  {workspace?.name}
                </span>
              </div>
            )}
            {!sidebarOpen && (
              <div className="hidden md:flex [.is-real-phone_&]:hidden items-center gap-0.5 ml-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsRefreshing(true);
                    router.invalidate();
                    window.dispatchEvent(new CustomEvent("app-refresh"));
                    setTimeout(() => setIsRefreshing(false), 700);
                  }}
                  title="Refresh page"
                  className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-hover hover:text-foreground transition-colors cursor-pointer"
                >
                  <RefreshCw
                    className={cn(
                      "h-3 w-3 transition-transform duration-500",
                      isRefreshing && "animate-spin text-primary"
                    )}
                    strokeWidth={1.5}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => router.history.back()}
                  title="Go back"
                  className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-hover hover:text-foreground transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={() => router.history.forward()}
                  title="Go forward"
                  className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-hover hover:text-foreground transition-colors cursor-pointer"
                >
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </div>
            )}
          </div>
        </div>

        {!sidebarOpen && (
          <div className="hidden md:block [.is-real-phone_&]:hidden h-4 w-px bg-border/80 shrink-0 self-center" />
        )}

        {!isDashboard && (
          !isProjectPage ? (
            <div
              data-tauri-drag-region
              className={cn(
                "hidden md:flex min-w-0 flex-1 items-center h-full pl-5",
                showWinControls ? "pr-3" : "pr-5"
              )}
            >
              {activeNavbar}
            </div>
          ) : (
            workspace && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <div
                    className={cn(
                      "hidden md:flex min-w-0 cursor-default items-center gap-1.5 pointer-events-auto",
                      !(sidebarOpen || filesOpen) &&
                      "absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2",
                      (sidebarOpen || filesOpen) && "ml-4"
                    )}
                  >
                    <span className="truncate text-xs font-medium">
                      {workspace.name}
                      {titleSuffix ? ` — ${titleSuffix}` : ""}
                    </span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>{workspace.path}</TooltipContent>
              </Tooltip>
            )
          ))}

        {/* Draggable spacer to fill remaining horizontal space and allow moving the window */}
        <div
          data-tauri-drag-region
          className={cn(
            "flex-1 h-full min-w-[12px] pointer-events-auto self-stretch",
            !(isDashboard || isProjectPage) && "md:hidden"
          )}
        />

        {/* Mobile Org (icon-only) + Project selector (or Customize Scope selector on /customize) */}
        <div className={cn("flex md:hidden [.is-real-phone_&]:flex items-center gap-1.5 shrink-0", !isProjectPage && "pr-2")}>
          {pathname === "/customize" ? (
            <CustomizeScopeSelector />
          ) : isProjectPage ? null : (
            <>
              {/* Org icon-only dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex h-7 w-7 items-center justify-center rounded-md border border-input bg-background shadow-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer shrink-0"
                    title={currentOrg ? `Organization: ${currentOrg.name}` : "Switch Organization"}
                    aria-label="Switch Organization"
                  >
                    <Building2 className="h-3.5 w-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Organizations
                  </div>
                  {organizations.map((org) => (
                    <DropdownMenuItem
                      key={org.id}
                      onClick={() => {
                        setActiveOrgId(org.id);
                        if (isProjectPage) navigate({ to: "/" });
                      }}
                      className="gap-2 justify-between"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate">{org.name}</span>
                      </span>
                      {org.id === activeOrgId && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Project selector dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex items-center h-7 overflow-hidden rounded-md border border-input bg-background shadow-xs px-2 gap-1.5 text-[11px] font-medium text-foreground hover:bg-accent transition-colors cursor-pointer max-w-[130px] shrink-0"
                    title="Switch Project"
                  >
                    <Folder className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate max-w-[80px] font-semibold text-foreground">
                      {workspace?.name || "Projects"}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Projects
                  </div>
                  {orgWorkspaces.length === 0 ? (
                    <div className="px-2 py-1.5 text-xs text-muted-foreground">
                      No projects in {currentOrg?.name || "org"}
                    </div>
                  ) : (
                    orgWorkspaces.map((ws) => (
                      <DropdownMenuItem
                        key={ws.id}
                        onClick={() => {
                          openWorkspace(ws.id, ws.default_cli || "claude", ws.default_run_mode);
                          navigate({ to: "/workspace/$workspaceId", params: { workspaceId: String(ws.id) } });
                        }}
                        className="gap-2 justify-between"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Folder className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          <span className="truncate">{ws.name}</span>
                        </span>
                        {ws.id === workspace?.id && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                      </DropdownMenuItem>
                    ))
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setAddOpen(true)} className="gap-2">
                    <Plus className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span>Add workspace</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </div>

        {isProjectPage && (
          <div className="flex h-full items-center gap-1.5 pr-2">
            <div id="topbar-portal" className="flex items-center gap-2" />
            {/* ── Mobile Companion Toggle (icon only, before git) ── */}
            {onToggleMobileView && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="inline-flex [.is-real-mobile_&]:hidden h-6 w-6 text-muted-foreground hover:text-foreground"
                    onClick={onToggleMobileView}
                    title="Mobile Companion"
                  >
                    <Smartphone className="size-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Mobile Companion</TooltipContent>
              </Tooltip>
            )}
            {/* ── Git: Initialize Git (non-repo) ─────────── */}
            {workspace && isGitRepo === false && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="inline-flex [.is-real-mobile_&]:hidden h-6 px-2.5 text-[11px] gap-1.5 text-muted-foreground hover:text-foreground leading-none"
                    onClick={handleInitGit}
                    disabled={initializingGit}
                  >
                    <GitBranch className="size-3" strokeWidth={1.5} />
                    {initializingGit ? "Initializing…" : "Initialize Git"}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Initialize git repository in this workspace</TooltipContent>
              </Tooltip>
            )}

            {/* ── Git: single split button ───────────────────── */}
            {workspace && isProjectPage && gitStatus && (() => {
              const isDirty = gitStatus.isDirty
              const noRemote = !gitStatus.hasRemote
              const hasAhead = gitStatus.ahead > 0

              // Which label + icon to show on the left action button
              const label = isDirty ? "Commit"
                : noRemote ? "Publish"
                  : hasAhead ? "Push"
                    : null   // clean + remote + no commits to push → hide

              if (!label) return null

              const icon = isDirty
                ? <GitCommit className="size-3" strokeWidth={1.5} />
                : <Upload className="size-3" />

              const openCommit = () => { setGitDialogStep("commit"); setGitOpen(true) }
              const openPublish = () => { setGitDialogStep("publish"); setGitOpen(true) }

              return (
                <div className={cn(
                  "flex [.is-real-mobile_&]:hidden items-center h-6 overflow-hidden rounded-md border bg-background shadow-sm",
                  isDirty ? "border-amber-400/50" : "border-input"
                )}>
                  {/* Left: direct action — same px/hover as Manage left cell */}
                  <button
                    onClick={isDirty || hasAhead ? openCommit : openPublish}
                    className={cn(
                      "flex items-center gap-1.5 px-1.5 h-full text-[11px] font-medium leading-none hover:bg-accent transition-colors",
                      isDirty ? "text-amber-400" : "text-muted-foreground"
                    )}
                  >
                    {icon}
                    {label}
                  </button>

                  {/* Divider — same as Manage */}
                  <div className="w-px h-full bg-border shrink-0" />

                  {/* Right: ▾ dropdown — same px/hover as Manage right cell */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className={cn(
                        "px-1 h-full flex items-center hover:bg-accent transition-colors",
                        isDirty ? "text-amber-400" : "text-muted-foreground"
                      )}>
                        <ChevronDown className="size-3 shrink-0" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                      <DropdownMenuItem
                        onClick={openCommit}
                        disabled={!isDirty && gitStatus.hasCommits}
                        className="gap-2"
                      >
                        <GitCommit className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <div>
                          <div>Commit</div>
                          {!isDirty && gitStatus.hasCommits && (
                            <div className="text-[10px] text-muted-foreground normal-case font-normal">
                              Worktree is clean
                            </div>
                          )}
                        </div>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={openPublish} className="gap-2">
                        <Upload className="h-3.5 w-3.5" />
                        Publish repository…
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )
            })()}

            {workspace && isProjectPage && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-6 p-0 overflow-hidden gap-0">
                    <div className="flex h-full items-center px-1.5 hover:bg-accent">
                      <span className="text-[11px] font-medium leading-none text-muted-foreground">Manage</span>
                    </div>
                    <div className="h-full w-px bg-border shrink-0" />
                    <div className="flex h-full items-center px-1 hover:bg-accent">
                      <ChevronDown className="size-3 text-muted-foreground shrink-0" />
                    </div>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem
                    onClick={() =>
                      workspace.script_run?.trim()
                        ? openScriptTab(workspace.id, "Run", workspace.script_run)
                        : null
                    }
                    disabled={!workspace.script_run?.trim()}
                  >
                    <Play className="mr-2 h-4 w-4" />
                    <span>Run script</span>
                  </DropdownMenuItem>

                  <DropdownMenuItem onClick={() => setSkillsOpen(true)}>
                    <ScrollText className="mr-2 h-4 w-4" />
                    <span>Skills</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setCommandsOpen(true)}>
                    <SquareSlash className="mr-2 h-4 w-4" />
                    <span>Commands</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setMemoryOpen(true)}>
                    <Brain className="mr-2 h-4 w-4" />
                    <span>Memory</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setWikiOpen(true)}>
                    <Library className="mr-2 h-4 w-4" />
                    <span>Wiki</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setContextOpen(true)}>
                    <FileText className="mr-2 h-4 w-4" />
                    <span>Context</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setJobsOpen(true)}>
                    <CalendarClock className="mr-2 h-4 w-4" />
                    <span>Schedule</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setAgentsOpen(true)}>
                    <Bot className="mr-2 h-4 w-4" />
                    <span>Agents</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {workspace && isProjectPage && (
              <div className="[.is-real-mobile_&]:hidden">
                <FinderIdeDropdown workspace={workspace} />
              </div>
            )}

            {workspace && isProjectPage && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant={filesOpen ? "secondary" : "ghost"}
                    size="icon"
                    className={cn("h-6 w-6", filesOpen && "text-primary")}
                    onClick={onToggleFiles}
                  >
                    {filesOpen ? (
                      <X className="size-4" strokeWidth={1.5} />
                    ) : (
                      <PanelRight className="size-4" strokeWidth={1} />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{filesOpen ? "Close files" : "Files"}</TooltipContent>
              </Tooltip>
            )}
          </div>
        )}

        {isProjectPage && filesOpen && (
          <div
            className="shrink-0 hidden md:flex [.is-real-phone_&]:hidden items-center justify-end px-2.5 z-50 pointer-events-auto border-l border-border/40"
            style={{ width: "var(--file-panel-width, 256px)" }}
          >
            {filesOpen && workspace && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-6 gap-1 px-2 text-[11px] font-medium text-foreground hover:bg-accent shadow-none"
                  >
                    <Play className="h-3 w-3 fill-current text-primary" />
                    <span>Run</span>
                    <ChevronDown className="h-3 w-3 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onClick={() => openScriptTab(workspace.id, "Dev Server", "npm run dev")}>
                    <Play className="mr-2 h-3.5 w-3.5 text-primary" />
                    <span>Dev Server</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openScriptTab(workspace.id, "Test", "npm test")}>
                    <CheckCircle className="mr-2 h-3.5 w-3.5 text-emerald-400" />
                    <span>Run Tests</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openScriptTab(workspace.id, "Build", "npm run build")}>
                    <Terminal className="mr-2 h-3.5 w-3.5 text-sky-400" />
                    <span>Build Project</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => openScriptTab(workspace.id, "Cargo Check", "cargo check")}>
                    <Terminal className="mr-2 h-3.5 w-3.5 text-amber-400" />
                    <span>Cargo Check</span>
                  </DropdownMenuItem>
                  {workspace.script_run?.trim() && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => openScriptTab(workspace.id, "Custom Run", workspace.script_run!)}>
                        <Play className="mr-2 h-3.5 w-3.5 text-violet-400" />
                        <span>Workspace Script</span>
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )}

        {activeRemote && (
          <div
            className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-500 mx-2 shrink-0 select-none z-50 pointer-events-auto"
            style={{ WebkitAppRegion: "no-drag" } as any}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-medium truncate max-w-[140px]">
              Remote: {activeRemote.hostname || activeRemote.url}
            </span>
            <button
              type="button"
              className="ml-0.5 text-muted-foreground hover:text-destructive transition-colors text-xs font-bold leading-none cursor-pointer"
              title="Disconnect remote host"
              onClick={() => setActiveRemoteHost(null)}
            >
              ×
            </button>
          </div>
        )}

        {showWinControls && (
          <div
            className="ml-auto flex h-full items-center shrink-0 border-l border-border/40 select-none z-50 pointer-events-auto"
            style={{ WebkitAppRegion: "no-drag" } as any}
          >
            <button
              type="button"
              onClick={handleMinimize}
              className="flex h-full w-10 items-center justify-center text-muted-foreground hover:bg-muted/80 hover:text-foreground transition-colors cursor-pointer"
              title="Minimize"
              aria-label="Minimize"
            >
              <svg width="10" height="1" viewBox="0 0 10 1">
                <rect width="10" height="1" fill="currentColor" />
              </svg>
            </button>
            <button
              type="button"
              onClick={handleMaximize}
              className="flex h-full w-10 items-center justify-center text-muted-foreground hover:bg-muted/80 hover:text-foreground transition-colors cursor-pointer"
              title={isMaximized ? "Restore" : "Maximize"}
              aria-label={isMaximized ? "Restore" : "Maximize"}
            >
              {isMaximized ? (
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1">
                  <rect x="2.5" y="0.5" width="7" height="7" />
                  <polyline points="0.5,2.5 0.5,9.5 7.5,9.5" />
                </svg>
              ) : (
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1">
                  <rect x="0.5" y="0.5" width="9" height="9" />
                </svg>
              )}
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="flex h-full w-10 items-center justify-center text-muted-foreground hover:bg-[#e81123] hover:text-white transition-colors cursor-pointer"
              title="Close"
              aria-label="Close"
            >
              <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.2">
                <line x1="0.5" y1="0.5" x2="9.5" y2="9.5" />
                <line x1="9.5" y1="0.5" x2="0.5" y2="9.5" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {activeNavbar && (
        <div className="flex md:hidden h-9 w-full items-center border-t border-border/60 px-3 overflow-x-auto no-scrollbar">
          {activeNavbar}
        </div>
      )}

      {currentWorkspace && (
        <>
          <JobsDialog
            workspaceId={currentWorkspace.id}
            workspaces={workspaces}
            organizations={organizations}
            open={jobsOpen}
            onOpenChange={setJobsOpen}
          />
          <AgentsDialog
            workspaceId={currentWorkspace.id}
            open={agentsOpen}
            onOpenChange={setAgentsOpen}
          />
          <SkillsDialog
            workspaceId={currentWorkspace.id}
            open={skillsOpen}
            onOpenChange={setSkillsOpen}
          />
          <CommandDialog
            workspaceId={currentWorkspace.id}
            open={commandsOpen}
            onOpenChange={setCommandsOpen}
          />
          <MemoryDialog
            workspaceId={currentWorkspace.id}
            open={memoryOpen}
            onOpenChange={setMemoryOpen}
          />
          <WikiDialog
            workspaceId={currentWorkspace.id}
            open={wikiOpen}
            onOpenChange={setWikiOpen}
          />
          <ContextDialog
            workspaceId={currentWorkspace.id}
            open={contextOpen}
            onOpenChange={setContextOpen}
          />
          {workspace && gitStatus && (
            <GitDialog
              workspaceId={workspace.id}
              gitStatus={gitStatus}
              open={gitOpen}
              onClose={() => setGitOpen(false)}
              onCommitted={handleCommitted}
              initialStep={gitDialogStep}
            />
          )}
        </>
      )}
    </header>
  );
}



