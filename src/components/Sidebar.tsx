/**
 * Sidebar & SidebarRail Components — Primary workspace navigation and control surface
 * Manages organization switcher, navigation rail, workspace selection, and theme controls.
 */
import { useState, useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  AppWindow,
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  Folder,
  ChartNoAxesColumn,
  FolderPlus,
  GalleryHorizontalEnd,
  GitPullRequest,
  Inbox,
  LaptopMinimal,
  ListTodo,
  Loader2,
  LogOut,
  MoreVertical,
  Puzzle,
  Plus,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  User,
  Workflow,
  X,
} from "lucide-react";
import { SuperConsoleLogoIcon } from "@/components/SuperConsoleLogoIcon";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  api,
  getActiveRemoteHost,
  type Organization,
  type Workspace,
  type WorktreeItem,
  type GitPrDetails,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useWorkspaces } from "@/lib/workspace-context";
import { cn } from "@/lib/utils";

interface SidebarRailProps {
  workspaces: Workspace[];
  organizations?: Organization[];
  activeOrgId?: number;
  onOrgChange?: (id: number) => void;
  onNewOrg?: (name: string) => Promise<void>;
  activeId: number | null;
  liveSessions: Set<number>;
  unreadCount: number;
  inboxActive: boolean;
  tasksActive: boolean;
  automationsActive?: boolean;
  botsActive?: boolean;
  sessionsActive: boolean;
  usageActive?: boolean;
  agentsActive?: boolean;
  customizeActive: boolean;
  orgName: string;
  onExpand: () => void;
  onSelect: (id: number, worktreePath?: string | null) => void;
  onAdd: () => void;
  onInbox: () => void;
  onTasks: () => void;
  onAutomations?: () => void;
  onBots?: () => void;
  onSessions: () => void;
  onUsage?: () => void;
  onAgents?: () => void;
  onCustomize: () => void;
  onSettings: () => void;
}

export function SidebarRail({
  workspaces,
  organizations = [],
  activeOrgId = 1,
  onOrgChange,
  onNewOrg,
  activeId,
  liveSessions,
  unreadCount,
  inboxActive,
  tasksActive,
  automationsActive = false,
  botsActive = false,
  sessionsActive,
  usageActive = false,
  agentsActive: _agentsActive,
  customizeActive,
  orgName: _orgName,
  onExpand: _onExpand,
  onSelect,
  onAdd,
  onInbox,
  onTasks,
  onAutomations,
  onBots,
  onSessions,
  onUsage,
  onAgents: _onAgents,
  onCustomize,
  onSettings,
}: SidebarRailProps) {
  const { auth, signOut } = useAuth();
  const [orgDialogOpen, setOrgDialogOpen] = useState(false);
  const [newOrgName, setNewOrgName] = useState("");
  const railButton = (active: boolean) =>
    cn(
      "relative flex h-9 w-9 items-center justify-center rounded-lg transition-colors",
      active ? "bg-accent text-primary" : "text-icon hover:bg-hover hover:text-sidebar-foreground",
    );

  return (
    <aside className="flex h-full w-12 shrink-0 flex-col items-center border-r border-sidebar-border bg-sidebar py-2">
      <Tooltip>
        <TooltipTrigger asChild>
          <button className={railButton(inboxActive)} onClick={onInbox}>
            <Inbox className="h-4 w-4" strokeWidth={1.5} />
            {unreadCount > 0 && (
              <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">Inbox</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <button className={railButton(tasksActive)} onClick={onTasks}>
            <ListTodo className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">Tasks</TooltipContent>
      </Tooltip>

      {onAutomations && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button className={railButton(automationsActive)} onClick={onAutomations}>
              <Workflow className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Automations</TooltipContent>
        </Tooltip>
      )}

      {onBots && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button id="nav-bots" className={railButton(botsActive)} onClick={onBots}>
              <Bot className="h-4 w-4" strokeWidth={1.5} />
              {/* Phase 2: pending approval badge */}
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Bots</TooltipContent>
        </Tooltip>
      )}

      <Tooltip>
        <TooltipTrigger asChild>
          <button className={railButton(sessionsActive)} onClick={onSessions}>
            <GalleryHorizontalEnd className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">Sessions</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <button className={railButton(customizeActive)} onClick={onCustomize}>
            <Puzzle className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">Customize</TooltipContent>
      </Tooltip>

      <div className="my-1 h-px w-6 bg-sidebar-border" />

      <div className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto">
        {workspaces.map((ws) => (
          <Tooltip key={ws.id}>
            <TooltipTrigger asChild>
              <button className={railButton(activeId === ws.id)} onClick={() => onSelect(ws.id)}>
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-sm bg-muted text-[10px] font-semibold uppercase text-icon ring-[1px] ring-border">
                  {ws.name[0]}
                </span>
                {liveSessions.has(ws.id) && (
                  <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">{ws.name}</TooltipContent>
          </Tooltip>
        ))}
      </div>

      <div className="flex flex-col items-center gap-0">
        {onOrgChange && (
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <button
                    className="relative flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-hover hover:text-sidebar-foreground"
                  >
                    <User className="h-4 w-4" />
                  </button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent side="right">Account & Organization</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="start" side="right" sideOffset={8} className="w-56">
              <OrgAccountMenuContent
                organizations={organizations}
                activeOrgId={activeOrgId}
                onOrgChange={onOrgChange}
                setOrgDialogOpen={setOrgDialogOpen}
                auth={auth}
                signOut={signOut}
              />
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              className="relative flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-hover hover:text-sidebar-foreground"
              onClick={onAdd}
            >
              <FolderPlus className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">New workspace</TooltipContent>
        </Tooltip>
        {onUsage && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                id="rail-usage"
                className={cn(
                  "relative flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
                  usageActive
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-hover hover:text-sidebar-foreground",
                )}
                onClick={onUsage}
              >
                <ChartNoAxesColumn className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Usage & quotas</TooltipContent>
          </Tooltip>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              className="relative flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-hover hover:text-sidebar-foreground"
              onClick={onSettings}
            >
              <Settings className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Settings</TooltipContent>
        </Tooltip>
      </div>

      {onNewOrg && (
        <Dialog open={orgDialogOpen} onOpenChange={setOrgDialogOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>New organization</DialogTitle>
            </DialogHeader>
            <Input
              autoFocus
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && newOrgName.trim()) {
                  onNewOrg(newOrgName.trim());
                  setNewOrgName("");
                  setOrgDialogOpen(false);
                }
              }}
              placeholder="Acme Agency"
            />
            <DialogFooter>
              <Button variant="ghost" onClick={() => setOrgDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  if (newOrgName.trim()) {
                    onNewOrg(newOrgName.trim());
                    setNewOrgName("");
                    setOrgDialogOpen(false);
                  }
                }}
              >
                Create
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </aside>
  );
}

interface SidebarProps {
  workspaces: Workspace[];
  organizations: Organization[];
  activeOrgId: number;
  activeId: number | null;
  liveSessions: Set<number>;
  unreadCount: number;
  inboxActive: boolean;
  tasksActive: boolean;
  automationsActive?: boolean;
  botsActive?: boolean;
  sessionsActive: boolean;
  usageActive?: boolean;
  agentsActive?: boolean;
  customizeActive?: boolean;
  onOrgChange: (id: number) => void;
  onNewOrg: (name: string) => Promise<void>;
  onSelect: (id: number, worktreePath?: string | null) => void;
  onAdd: () => void;
  onRemove: (id: number) => void;
  onInbox: () => void;
  onTasks: () => void;
  onAutomations?: () => void;
  onBots?: () => void;
  onSessions: () => void;
  onUsage?: () => void;
  onAgents?: () => void;
  onCustomize?: () => void;
  onSettings: () => void;
  onCollapse?: () => void;
}


function OrgAvatar({ name, logoUrl }: { name: string; logoUrl?: string | null }) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt=""
        className="h-4 w-4 shrink-0 rounded-full object-cover"
      />
    );
  }
  return (
    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[9px] font-semibold uppercase text-primary">
      {name.trim().charAt(0) || "?"}
    </span>
  );
}

function OrgAccountMenuContent({
  organizations,
  activeOrgId,
  onOrgChange,
  setOrgDialogOpen,
  auth,
  signOut,
}: {
  organizations: Organization[];
  activeOrgId: number;
  onOrgChange: (id: number) => void;
  setOrgDialogOpen: (open: boolean) => void;
  auth: ReturnType<typeof useAuth>["auth"];
  signOut: ReturnType<typeof useAuth>["signOut"];
}) {
  return (
    <>
      {auth && (
        <>
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            {auth.user.logo_url ? (
              <img
                src={auth.user.logo_url}
                alt=""
                className="h-7 w-7 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[11px] font-semibold uppercase text-primary">
                {(auth.user.name ?? auth.user.email).trim().charAt(0)}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium leading-tight">
                {auth.user.name ?? auth.user.email}
              </span>
              <span className="block truncate text-[10px] text-muted-foreground">
                {auth.user.email}
              </span>
            </span>
          </div>
          <DropdownMenuSeparator />
        </>
      )}

      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          Switch Organization
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="w-56" sideOffset={8}>
          {organizations.map((org) => (
            <DropdownMenuItem
              key={org.id}
              className="flex items-center justify-between group cursor-pointer"
              onSelect={() => onOrgChange(org.id)}
            >
              <div className="flex items-center gap-2 min-w-0">
                <OrgAvatar name={org.name} logoUrl={org.logo_url} />
                <span className="truncate">{org.name}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0 ml-auto">
                {org.id === activeOrgId && <Check className="h-3.5 w-3.5 text-primary" />}
                <button
                  type="button"
                  title={`Open ${org.name} in new window`}
                  className="inline-flex [.is-real-mobile_&]:hidden p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent/80 transition-opacity"
                  onClick={(e) => {
                    e.stopPropagation();
                    api.openWorkspaceWindow({
                      orgId: org.org_id || String(org.id),
                      title: `${org.name} — SuperConsole`,
                    });
                  }}
                >
                  <AppWindow className="h-3.5 w-3.5" />
                </button>
              </div>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setOrgDialogOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Create Organization
          </DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>

      {organizations.length > 1 && (
        <div className="[.is-real-mobile_&]:hidden">
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <AppWindow className="h-3.5 w-3.5 mr-2" />
              Open in New Window
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-56" sideOffset={8}>
              {organizations.map((org) => (
                <DropdownMenuItem
                  key={org.id}
                  className="cursor-pointer"
                  onSelect={() => {
                    api.openWorkspaceWindow({
                      orgId: org.org_id || String(org.id),
                      title: `${org.name} — SuperConsole`,
                    });
                  }}
                >
                  <OrgAvatar name={org.name} logoUrl={org.logo_url} />
                  <span className="truncate">{org.name}</span>
                  {org.id === activeOrgId && (
                    <span className="ml-auto text-[10px] text-muted-foreground font-mono">Current</span>
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </div>
      )}

      <DropdownMenuSeparator />

      <DropdownMenuItem
        onSelect={() => signOut?.()}
        className="text-destructive focus:text-destructive"
      >
        <LogOut className="h-3.5 w-3.5" />
        Sign out
      </DropdownMenuItem>
    </>
  );
}

function GithubIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  );
}

function WorktreeHoverCard({
  worktree,
  workspace,
  children,
  inDropdown = false,
}: {
  worktree: WorktreeItem;
  workspace: Workspace;
  children: React.ReactNode;
  inDropdown?: boolean;
}) {
  const [showChecks, setShowChecks] = useState(true);
  const [prDetails, setPrDetails] = useState<GitPrDetails | null>(null);
  const [requested, setRequested] = useState(false);

  const handleOpenChange = (isOpen: boolean) => {
    if (isOpen && !requested) {
      setRequested(true);
      api.gitGetPrDetails(workspace.id, worktree.path).then(setPrDetails).catch(() => { });
    }
  };

  const hasPr = Boolean(prDetails?.hasPr || prDetails?.prNumber);
  const checks = prDetails?.checks ?? [];
  const passedChecks = checks.filter((c) => c.conclusion === "success" || c.status === "completed").length;

  return (
    <Tooltip delayDuration={inDropdown ? 0 : 300} onOpenChange={handleOpenChange}>
      <TooltipTrigger asChild>
        {children}
      </TooltipTrigger>
      <TooltipContent
        side="right"
        align="start"
        sideOffset={inDropdown ? 6 : 8}
        className={cn(
          "w-80 rounded-xl bg-[#1c1b18] text-foreground border border-border/70 p-3.5 shadow-2xl z-50 text-left select-none space-y-2.5 font-sans pointer-events-auto",
          inDropdown &&
          "!animate-none !transform-none !transition-none data-[state=open]:!animate-none data-[state=closed]:!animate-none data-[side=right]:!slide-in-from-left-0 data-[side=left]:!slide-in-from-right-0 data-[side=top]:!slide-in-from-bottom-0 data-[side=bottom]:!slide-in-from-top-0 [&>svg]:hidden [&_[data-slot=tooltip-arrow]]:hidden"
        )}
      >
        {/* Header: BRANCH */}
        <div className="space-y-0.5">
          <span className="text-[10px] font-semibold text-muted-foreground/80 tracking-wider uppercase block">
            BRANCH
          </span>
          <div className="flex items-center justify-between gap-1.5">
            <span className="font-mono text-xs font-semibold text-foreground truncate">
              {worktree.branch}
            </span>
            <ExternalLink className="h-3.5 w-3.5 text-muted-foreground/80 shrink-0" />
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>{worktree.createdAt ? new Date(worktree.createdAt).toLocaleDateString() : "Active now"}</span>
            {worktree.headSha && (
              <span className="font-mono text-[10px] text-muted-foreground/70">
                {worktree.headSha.slice(0, 7)}
              </span>
            )}
          </div>
        </div>

        {/* PR Badges & Title (if real PR exists) */}
        {hasPr ? (
          <div className="space-y-1.5 pt-1 border-t border-border/30">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400">
                #{prDetails?.prNumber} {prDetails?.state || "Open"}
              </span>
              {prDetails?.reviewDecision && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400">
                  {prDetails.reviewDecision}
                </span>
              )}
            </div>
            {prDetails?.title && (
              <p className="text-xs text-foreground/90 font-medium leading-snug">
                {prDetails.title}
              </p>
            )}
          </div>
        ) : (
          <div className="pt-1 border-t border-border/30 space-y-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                Local Worktree
              </span>
              <span className="text-[10px] text-muted-foreground/60">No PR open</span>
            </div>
            <p className="font-mono text-[11px] text-muted-foreground truncate" title={worktree.path}>
              {worktree.path}
            </p>
          </div>
        )}

        {/* CI Checks Rollup (only if real checks exist) */}
        {hasPr && checks.length > 0 && (
          <div className="space-y-1 pt-1 border-t border-border/30">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowChecks(!showChecks);
              }}
              className="flex items-center justify-between w-full text-xs cursor-pointer text-emerald-400 hover:text-emerald-300 font-medium"
            >
              <div className="flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>{passedChecks}/{checks.length} checks</span>
              </div>
              <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                {showChecks ? "Hide checks" : "Show checks"}
                {showChecks ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </span>
            </button>

            {showChecks && (
              <div className="pl-4 space-y-1 pt-0.5">
                {checks.map((chk, i) => (
                  <div key={i} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <Check className="h-3 w-3 text-emerald-400 shrink-0" />
                    <span className="truncate">{chk.name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Bottom Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (prDetails?.url) {
              openUrl(prDetails.url);
            } else {
              openUrl(`https://github.com/search?q=${encodeURIComponent(worktree.branch)}`);
            }
          }}
          className="w-full h-8 rounded-lg bg-card/90 hover:bg-card border border-border/50 text-xs font-medium text-foreground flex items-center justify-between px-3 cursor-pointer transition-colors mt-2"
        >
          <div className="flex items-center gap-2">
            <GithubIcon className="h-3.5 w-3.5 text-foreground" />
            <span>{hasPr ? "View on GitHub" : "Search on GitHub"}</span>
          </div>
          <div className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground">
            <span className="px-1 rounded bg-muted/60">⌘</span>
            <span className="px-1 rounded bg-muted/60">⇧</span>
            <span className="px-1 rounded bg-muted/60">P</span>
          </div>
        </button>
      </TooltipContent>
    </Tooltip>
  );
}

export function Sidebar({
  workspaces,
  organizations,
  activeOrgId,
  activeId,
  liveSessions,
  unreadCount,
  inboxActive,
  tasksActive,
  automationsActive = false,
  botsActive = false,
  sessionsActive,
  usageActive = false,
  agentsActive: _agentsActive,
  customizeActive,
  onOrgChange,
  onNewOrg,
  onSelect,
  onAdd,
  onRemove: _onRemove,
  onInbox,
  onTasks,
  onAutomations,
  onBots,
  onSessions,
  onUsage,
  onAgents: _onAgents,
  onCustomize,
  onSettings,
  onCollapse: _onCollapse,
}: SidebarProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [orgDialogOpen, setOrgDialogOpen] = useState(false);
  const [orgName, setOrgName] = useState("");
  const { auth, signOut } = useAuth();

  // Worktree management — use global context cache for instant cross-workspace access
  const {
    tabsByWs,
    activeWorktreeByWs,
    closeTab,
    switchWorktree,
    worktreesByWs,
    loadWorktrees,
  } = useWorkspaces();
  const [loadingWorktrees, setLoadingWorktrees] = useState<Record<number, boolean>>({});
  const [expandedWorkspaces, setExpandedWorkspaces] = useState<Set<number>>(new Set());
  const [createWorktreeWs, setCreateWorktreeWs] = useState<Workspace | null>(null);
  const [newWorktreeBranch, setNewWorktreeBranch] = useState("");
  const [newWorktreeBase, setNewWorktreeBase] = useState("");
  const [isCreatingWorktree, setIsCreatingWorktree] = useState(false);
  const [createWorktreeError, setCreateWorktreeError] = useState<string | null>(null);

  // Wrap loadWorktrees to track loading UI state
  const loadWorktreesWithUI = async (wsId: number, force = false) => {
    const alreadyLoaded = (worktreesByWs[wsId]?.length ?? 0) > 0;
    if (!force && alreadyLoaded) return;
    setLoadingWorktrees((prev) => ({ ...prev, [wsId]: true }));
    try {
      await loadWorktrees(wsId, force);
    } finally {
      setLoadingWorktrees((prev) => ({ ...prev, [wsId]: false }));
    }
  };

  // Automatically preload worktrees for all workspaces (skip on local mobile where git CLI is unavailable)
  useEffect(() => {
    const isRealMobile =
      typeof document !== "undefined" &&
      document.documentElement.classList.contains("is-real-mobile");
    if (isRealMobile && !getActiveRemoteHost()) return;
    workspaces.forEach((w) => {
      loadWorktrees(w.id);
    });
  }, [workspaces, loadWorktrees]);

  const toggleExpand = (wsId: number, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setExpandedWorkspaces((prev) => {
      const next = new Set(prev);
      if (next.has(wsId)) {
        next.delete(wsId);
      } else {
        next.add(wsId);
        loadWorktreesWithUI(wsId);
      }
      return next;
    });
  };

  const handleSelectWorktree = (ws: Workspace, wt: WorktreeItem, wtIndex: number) => {
    const normalize = (p: string) => p.replace(/[/\\]+$/, "").toLowerCase();
    // Index 0 is always the main worktree in git. Also check path equality and isBare as fallback.
    const isMain = wtIndex === 0 || wt.isBare || normalize(wt.path) === normalize(ws.path);

    setExpandedWorkspaces((prev) => new Set(prev).add(ws.id));
    if (activeId !== ws.id) {
      // Cross-workspace: null = explicitly open main (openWorkspace ignores last-active worktree)
      onSelect(ws.id, isMain ? null : wt.path);
    } else {
      // Same workspace: undefined = main, string = specific tree
      switchWorktree(ws.id, isMain ? undefined : wt.path);
    }
  };

  const handleRemoveWorktree = async (
    e: React.MouseEvent,
    workspaceId: number,
    worktreePath: string,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      await api.gitWorktreeRemove(workspaceId, worktreePath, true, true);
      const normalize = (p: string) => p.replace(/[/\\]+$/, "").toLowerCase();
      const normRemoved = normalize(worktreePath);
      const wsTabs = tabsByWs[workspaceId] ?? [];
      const deadTabs = wsTabs.filter(
        (t) => t.worktreePath && normalize(t.worktreePath) === normRemoved,
      );
      for (const t of deadTabs) {
        closeTab(workspaceId, t.id);
      }
      const currentActiveWt = activeWorktreeByWs[workspaceId];
      if (currentActiveWt && normalize(currentActiveWt) === normRemoved) {
        switchWorktree(workspaceId, undefined);
      }
      await loadWorktreesWithUI(workspaceId, true);
    } catch (err: any) {
      console.error("Failed to remove worktree:", err);
      const msg = typeof err === "string" ? err : err?.message || "Failed to remove worktree";
      alert(msg);
    }
  };

  const handleOpenCreateWorktree = (ws: Workspace) => {
    setCreateWorktreeWs(ws);
    setNewWorktreeBranch(`wt-${Math.random().toString(36).substring(2, 7)}`);
    setNewWorktreeBase("");
    setCreateWorktreeError(null);
  };

  const handleCreateWorktreeSubmit = async () => {
    if (!createWorktreeWs) return;
    const branch = newWorktreeBranch.trim();
    if (!branch || isCreatingWorktree) return;

    setIsCreatingWorktree(true);
    setCreateWorktreeError(null);
    try {
      await api.gitWorktreeCreate(
        createWorktreeWs.id,
        branch,
        newWorktreeBase.trim() || undefined,
      );
      await loadWorktrees(createWorktreeWs.id, true);
      const list = worktreesByWs[createWorktreeWs.id] ?? await api.gitWorktreeList(createWorktreeWs.id);
      setCreateWorktreeWs(null);
      setNewWorktreeBranch("");
      setNewWorktreeBase("");
      const createdIdx = list.findIndex((w) => w.branch === branch);
      const createdWt = createdIdx !== -1 ? list[createdIdx] : undefined;
      if (createdWt) {
        handleSelectWorktree(createWorktreeWs, createdWt, createdIdx);
      }
    } catch (err: any) {
      const msg = typeof err === "string" ? err : err?.message || err?.toString() || `Failed to create worktree "${branch}"`;
      setCreateWorktreeError(msg);
    } finally {
      setIsCreatingWorktree(false);
    }
  };

  const createOrg = async () => {
    const name = orgName.trim();
    if (!name) return;
    await onNewOrg(name);
    setOrgName("");
    setOrgDialogOpen(false);
  };

  const handleToggleFlag = async (
    e: React.MouseEvent,
    wsId: number,
    flags: { isActive?: boolean; isPublic?: boolean; showUsage?: boolean; showTeam?: boolean },
  ) => {
    e.stopPropagation();
    try {
      await api.updateWorkspaceFlags(wsId, flags);
      router.invalidate();
      window.dispatchEvent(new CustomEvent("app-refresh"));
    } catch (err) {
      console.error("Failed to update workspace flags:", err);
    }
  };

  const filteredWorkspaces = searchQuery.trim()
    ? workspaces.filter((ws) =>
      ws.name.toLowerCase().includes(searchQuery.toLowerCase().trim()),
    )
    : workspaces;

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground pt-[var(--safe-top,0px)] md:pt-0 [.is-real-phone_&]:pt-[var(--safe-top,0px)]">
      {/* Mobile phone drawer header */}
      <div className="flex md:hidden [.is-real-phone_&]:flex h-10 shrink-0 items-center justify-between px-3">
        <div className="flex items-center gap-[5px] min-w-0">
          <button
            type="button"
            onClick={() => _onCollapse?.()}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-foreground hover:bg-hover transition-colors focus:outline-none"
            title="Hide sidebar"
          >
            <SuperConsoleLogoIcon className="size-5" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() => {
              router.navigate({ to: "/" });
              _onCollapse?.();
            }}
            className="truncate font-brand text-[17px] font-semibold tracking-tight text-foreground select-none hover:opacity-80 transition-opacity cursor-pointer text-left leading-none focus:outline-none"
            title="Dashboard"
          >
            Super<span className="font-normal text-muted-foreground">Console</span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => _onCollapse?.()}
          className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-hover hover:text-foreground transition-colors"
          title="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {/* Top Search & Navigation row */}
      <div className="px-2 py-1">
        <div className="flex h-8 items-center gap-1.5 rounded-md border border-border/70 bg-card/60 pl-2 pr-1 py-1 shadow-xs transition-colors focus-within:border-primary/60 focus-within:ring-1 focus-within:ring-primary/20">
          <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search..."
            className="w-full min-w-0 bg-transparent text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
          />
          <div className="flex items-center gap-0.5 shrink-0 border-l border-border/60 pl-1">
            <button
              onClick={() => {
                setIsRefreshing(true);
                router.invalidate();
                window.dispatchEvent(new CustomEvent("app-refresh"));
                setTimeout(() => setIsRefreshing(false), 700);
              }}
              title="Refresh page"
              className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-hover hover:text-foreground transition-colors"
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
              onClick={() => router.history.back()}
              title="Go back"
              className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-hover hover:text-foreground transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
            <button
              onClick={() => router.history.forward()}
              title="Go forward"
              className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-hover hover:text-foreground transition-colors cursor-pointer"
            >
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-0 px-2 py-1">
        <div
          role="button"
          tabIndex={0}
          onClick={onInbox}
          onKeyDown={(e) => e.key === "Enter" && onInbox()}
          className={cn(
            "flex h-8 cursor-pointer items-center gap-2.5 rounded-md px-2 text-[14px] font-normal transition-colors hover:bg-hover hover:text-sidebar-foreground",
            inboxActive ? "bg-accent text-primary" : "text-sidebar-foreground",
          )}
        >
          <Inbox
            strokeWidth={1.5}
            className={cn("h-3.5 w-3.5 shrink-0", inboxActive ? "text-primary" : "text-icon")}
          />
          <span className="truncate">Inbox</span>
          {unreadCount > 0 && (
            <span className="ml-auto rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary-foreground">
              {unreadCount}
            </span>
          )}
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={onTasks}
          onKeyDown={(e) => e.key === "Enter" && onTasks()}
          className={cn(
            "flex h-8 cursor-pointer items-center gap-2.5 rounded-md px-2 text-[14px] font-normal transition-colors hover:bg-hover hover:text-sidebar-foreground",
            tasksActive ? "bg-accent text-primary" : "text-sidebar-foreground",
          )}
        >
          <ListTodo
            strokeWidth={1.5}
            className={cn("h-3.5 w-3.5 shrink-0", tasksActive ? "text-primary" : "text-icon")}
          />
          <span className="truncate">Tasks</span>
        </div>

        {onAutomations && (
          <div
            role="button"
            tabIndex={0}
            onClick={onAutomations}
            onKeyDown={(e) => e.key === "Enter" && onAutomations()}
            className={cn(
              "flex h-8 cursor-pointer items-center gap-2.5 rounded-md px-2 text-[14px] font-normal transition-colors hover:bg-hover hover:text-sidebar-foreground",
              automationsActive ? "bg-accent text-primary" : "text-sidebar-foreground",
            )}
          >
            <Workflow
              strokeWidth={1.5}
              className={cn("h-3.5 w-3.5 shrink-0", automationsActive ? "text-primary" : "text-icon")}
            />
            <span className="truncate">Automations</span>
          </div>
        )}

        {onBots && (
          <div
            id="sidebar-bots-nav"
            role="button"
            tabIndex={0}
            onClick={onBots}
            onKeyDown={(e) => e.key === "Enter" && onBots()}
            className={cn(
              "flex h-8 cursor-pointer items-center gap-2.5 rounded-md px-2 text-[14px] font-normal transition-colors hover:bg-hover hover:text-sidebar-foreground",
              botsActive ? "bg-accent text-primary" : "text-sidebar-foreground",
            )}
          >
            <Bot
              strokeWidth={1.5}
              className={cn("h-3.5 w-3.5 shrink-0", botsActive ? "text-primary" : "text-icon")}
            />
            <span className="truncate">SuperBots</span>
          </div>
        )}

        <div
          role="button"
          tabIndex={0}
          onClick={onSessions}
          onKeyDown={(e) => e.key === "Enter" && onSessions()}
          className={cn(
            "flex h-8 cursor-pointer items-center gap-2.5 rounded-md px-2 text-[14px] font-normal transition-colors hover:bg-hover hover:text-sidebar-foreground",
            sessionsActive ? "bg-accent text-primary" : "text-sidebar-foreground",
          )}
        >
          <GalleryHorizontalEnd
            strokeWidth={1.5}
            className={cn("h-3.5 w-3.5 shrink-0", sessionsActive ? "text-primary" : "text-icon")}
          />
          <span className="truncate">Sessions</span>
        </div>

        {onCustomize && (
          <div
            role="button"
            tabIndex={0}
            onClick={onCustomize}
            onKeyDown={(e) => e.key === "Enter" && onCustomize()}
            className={cn(
              "flex h-8 cursor-pointer items-center gap-2.5 rounded-md px-2 text-[14px] font-normal transition-colors hover:bg-hover hover:text-sidebar-foreground",
              customizeActive ? "bg-accent text-primary" : "text-sidebar-foreground",
            )}
          >
            <Puzzle
              strokeWidth={1.5}
              className={cn("h-3.5 w-3.5 shrink-0", customizeActive ? "text-primary" : "text-icon")}
            />
            <span className="truncate">Customize</span>
          </div>
        )}
      </div>

      <div className="px-3 pt-2.5 pb-1">
        <span className="text-[0.75rem] font-medium text-muted-foreground select-none">
          Workspace
        </span>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col pb-2">
          {workspaces.length === 0 && (
            <div className="mx-3 mt-4 rounded-lg border border-dashed px-3 py-8 text-center">
              <p className="text-xs leading-relaxed text-muted-foreground">
                No workspaces yet.
                <br />
                Add any repo or folder to
                <br />
                start an agent session.
              </p>
            </div>
          )}
          {workspaces.length > 0 && filteredWorkspaces.length === 0 && (
            <div className="mx-3 mt-4 px-3 py-4 text-center">
              <p className="text-xs text-muted-foreground">No matching workspaces</p>
            </div>
          )}
          {filteredWorkspaces.map((ws) => {
            const active = activeId === ws.id;
            const isExpanded = expandedWorkspaces.has(ws.id);
            const worktrees = worktreesByWs[ws.id] ?? [];
            const hasTrees = worktrees.length > 1;

            const handleWorkspaceClick = (e: React.MouseEvent) => {
              const isRealMobile =
                typeof document !== "undefined" &&
                document.documentElement.classList.contains("is-real-mobile");
              if (isRealMobile && !getActiveRemoteHost()) {
                onSelect(ws.id);
                return;
              }
              if (hasTrees) {
                toggleExpand(ws.id, e);
                return;
              }
              if (worktreesByWs[ws.id] === undefined) {
                loadWorktreesWithUI(ws.id)
                  .then(() => {
                    const list = worktreesByWs[ws.id] ?? [];
                    if (list.length > 1) {
                      toggleExpand(ws.id);
                    } else {
                      // Single tree — just navigate, don't call switchWorktree
                      onSelect(ws.id);
                    }
                  })
                  .catch(() => {
                    onSelect(ws.id);
                  });
                return;
              }
              // Workspace with one (or zero loaded) worktree — just navigate
              onSelect(ws.id);
            };

            return (
              <div key={ws.id} className="flex flex-col">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={handleWorkspaceClick}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleWorkspaceClick(e as unknown as React.MouseEvent);
                    }
                  }}
                  className={cn(
                    "group relative flex cursor-pointer items-center gap-3 pl-[15px] pr-2.5 py-[0.65rem] transition-colors",
                    active ? "bg-accent" : "hover:bg-hover",
                  )}
                >
                  {active && (
                    <span className="absolute inset-y-0 left-0 w-[3px] bg-primary" />
                  )}
                  <div className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                    {/* Workspace logo/avatar: hidden on hover when hasTrees */}
                    <span
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded-sm bg-muted text-[10px] font-semibold uppercase text-icon ring-[1px] ring-border transition-all",
                        hasTrees && "group-hover:hidden",
                      )}
                    >
                      {ws.name[0]}
                    </span>

                    {/* Chevron toggle: only when hasTrees, shown on hover in place of the logo */}
                    {hasTrees && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleExpand(ws.id, e);
                        }}
                        className="hidden h-4 w-4 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-background/80 transition-colors group-hover:flex cursor-pointer"
                        title={isExpanded ? "Collapse worktrees" : "Expand worktrees"}
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                  <span className="truncate text-[13px] font-medium leading-tight flex-1">
                    {ws.name}
                  </span>
                  {liveSessions.has(ws.id) && (
                    <span className="relative flex h-1.5 w-1.5 shrink-0">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    </span>
                  )}

                  {/* Actions: [+] Add Worktree & [...] Workspace Options */}
                  <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenCreateWorktree(ws);
                          }}
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground/60 hover:bg-background/80 hover:text-foreground transition-colors cursor-pointer"
                          title="New Worktree"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top">New Worktree</TooltipContent>
                    </Tooltip>

                    {/* Workspace options dropdown (three dots) */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          onClick={(e) => e.stopPropagation()}
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground/60 hover:bg-background/80 hover:text-foreground data-[state=open]:opacity-100 transition-colors cursor-pointer"
                          title="Workspace options"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        sideOffset={4}
                        className="w-56"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* Worktrees Submenu */}
                        <DropdownMenuSub
                          onOpenChange={(open) => {
                            if (open) {
                              loadWorktreesWithUI(ws.id);
                            }
                          }}
                        >
                          <DropdownMenuSubTrigger className="cursor-pointer">
                            <GitPullRequest className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                            <span>Worktrees</span>
                            {worktreesByWs[ws.id] && worktreesByWs[ws.id].length > 0 && (
                              <span className="ml-auto text-[10px] text-muted-foreground font-mono">
                                {worktreesByWs[ws.id].length}
                              </span>
                            )}
                          </DropdownMenuSubTrigger>
                          <DropdownMenuSubContent className="w-64" sideOffset={6}>
                            <DropdownMenuItem
                              onClick={() => handleOpenCreateWorktree(ws)}
                              className="cursor-pointer font-medium text-primary focus:text-primary"
                            >
                              <Plus className="mr-2 h-3.5 w-3.5" />
                              <span>Create New Worktree...</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {loadingWorktrees[ws.id] ? (
                              <div className="flex items-center gap-2 px-2 py-2 text-xs text-muted-foreground">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                <span>Loading worktrees...</span>
                              </div>
                            ) : !worktreesByWs[ws.id] || worktreesByWs[ws.id].length === 0 ? (
                              <div className="px-2 py-2 text-xs text-muted-foreground">
                                No worktrees found
                              </div>
                            ) : (
                              worktreesByWs[ws.id].map((wt, wtIdx) => {
                                const normalize = (p: string) => p.replace(/[/\\]+$/, "").toLowerCase();
                                const isMain = wtIdx === 0 || wt.isBare || normalize(wt.path) === normalize(ws.path);
                                const activeWorktree = activeWorktreeByWs[ws.id];
                                const isWtActive = active && (
                                  (isMain && (!activeWorktree || normalize(activeWorktree) === normalize(ws.path))) ||
                                  (!isMain && activeWorktree && normalize(activeWorktree) === normalize(wt.path))
                                );

                                return (
                                  <WorktreeHoverCard key={wt.path} worktree={wt} workspace={ws} inDropdown>
                                    <DropdownMenuItem
                                      className={cn(
                                        "cursor-pointer flex items-center justify-between group/wt",
                                        isWtActive && "bg-accent font-medium text-foreground",
                                      )}
                                      onClick={() => {
                                        handleSelectWorktree(ws, wt, wtIdx);
                                      }}
                                    >
                                      <div className="flex items-center gap-2 min-w-0 flex-1">
                                        {isMain ? (
                                          <LaptopMinimal
                                            className={cn(
                                              "h-3.5 w-3.5 shrink-0",
                                              isWtActive ? "text-primary" : "text-muted-foreground",
                                            )}
                                          />
                                        ) : (
                                          <GitPullRequest
                                            className={cn(
                                              "h-3.5 w-3.5 shrink-0",
                                              isWtActive ? "text-primary" : "text-muted-foreground",
                                            )}
                                          />
                                        )}
                                        <span className="truncate text-xs font-mono">{wt.branch}</span>
                                      </div>
                                      <div className="flex items-center gap-1 shrink-0 ml-1">
                                        {isMain ? (
                                          <span className="text-[10px] text-muted-foreground font-mono">(main)</span>
                                        ) : (
                                          <>
                                            <span className="text-[10px] text-emerald-400 font-mono">wt</span>
                                            <button
                                              type="button"
                                              title="Remove worktree"
                                              onClick={(e) => handleRemoveWorktree(e, ws.id, wt.path)}
                                              className="opacity-0 group-hover/wt:opacity-100 p-0.5 hover:text-destructive hover:bg-destructive/10 rounded transition-all ml-1 cursor-pointer"
                                            >
                                              <Trash2 className="h-3 w-3" />
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </DropdownMenuItem>
                                  </WorktreeHoverCard>
                                );
                              })
                            )}
                          </DropdownMenuSubContent>
                        </DropdownMenuSub>

                        <DropdownMenuSeparator />

                        <DropdownMenuItem
                          onClick={() =>
                            api.openWorkspaceWindow({
                              workspaceId: ws.id,
                              title: `${ws.name} — SuperConsole`,
                            })
                          }
                          className="cursor-pointer"
                        >
                          <AppWindow className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                          <span>Open in New Window</span>
                        </DropdownMenuItem>

                        <DropdownMenuItem
                          onClick={() => {
                            onSelect(ws.id);
                            router.navigate({ to: "/settings", search: { tab: "project" } });
                          }}
                          className="cursor-pointer"
                        >
                          <Settings className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                          <span>Project Settings</span>
                        </DropdownMenuItem>

                        <DropdownMenuSeparator />

                        <DropdownMenuSub>
                          <DropdownMenuSubTrigger className="cursor-pointer">
                            <SlidersHorizontal className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                            <span>Visibility & Flags</span>
                          </DropdownMenuSubTrigger>
                          <DropdownMenuSubContent className="w-52">
                            <DropdownMenuItem
                              onClick={(e) =>
                                handleToggleFlag(e, ws.id, {
                                  isActive: !(ws.is_active ?? true),
                                })
                              }
                              className="cursor-pointer flex items-center justify-between"
                            >
                              <span className="text-xs">Active Status</span>
                              <span
                                className={cn(
                                  "text-[10px] px-1.5 py-0.5 rounded font-medium",
                                  (ws.is_active ?? true)
                                    ? "bg-emerald-500/15 text-emerald-500"
                                    : "bg-muted text-muted-foreground",
                                )}
                              >
                                {(ws.is_active ?? true) ? "Active" : "Archived"}
                              </span>
                            </DropdownMenuItem>

                            <DropdownMenuItem
                              onClick={(e) =>
                                handleToggleFlag(e, ws.id, {
                                  isPublic: !(ws.is_public ?? false),
                                })
                              }
                              className="cursor-pointer flex items-center justify-between"
                            >
                              <span className="text-xs">Public Mode</span>
                              <span
                                className={cn(
                                  "text-[10px] px-1.5 py-0.5 rounded font-medium",
                                  ws.is_public
                                    ? "bg-blue-500/15 text-blue-500"
                                    : "bg-muted text-muted-foreground",
                                )}
                              >
                                {ws.is_public ? "Public" : "Private"}
                              </span>
                            </DropdownMenuItem>

                            <DropdownMenuItem
                              onClick={(e) =>
                                handleToggleFlag(e, ws.id, {
                                  showUsage: !(ws.show_usage ?? false),
                                })
                              }
                              className="cursor-pointer flex items-center justify-between"
                            >
                              <span className="text-xs">Show Usage</span>
                              <span
                                className={cn(
                                  "text-[10px] px-1.5 py-0.5 rounded font-medium",
                                  (ws.show_usage ?? false)
                                    ? "bg-primary/15 text-primary"
                                    : "bg-muted text-muted-foreground",
                                )}
                              >
                                {(ws.show_usage ?? false) ? "On" : "Off"}
                              </span>
                            </DropdownMenuItem>

                            <DropdownMenuItem
                              onClick={(e) =>
                                handleToggleFlag(e, ws.id, {
                                  showTeam: !(ws.show_team ?? false),
                                })
                              }
                              className="cursor-pointer flex items-center justify-between"
                            >
                              <span className="text-xs">Show Team</span>
                              <span
                                className={cn(
                                  "text-[10px] px-1.5 py-0.5 rounded font-medium",
                                  ws.show_team
                                    ? "bg-primary/15 text-primary"
                                    : "bg-muted text-muted-foreground",
                                )}
                              >
                                {ws.show_team ? "On" : "Off"}
                              </span>
                            </DropdownMenuItem>
                          </DropdownMenuSubContent>
                        </DropdownMenuSub>

                        <DropdownMenuSeparator />

                        <DropdownMenuItem
                          onClick={() => {
                            navigator.clipboard.writeText(ws.path);
                          }}
                          className="cursor-pointer"
                        >
                          <Copy className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                          <span>Copy Path</span>
                        </DropdownMenuItem>

                        <DropdownMenuItem
                          onClick={() => {
                            api.revealWorkspaceDir(ws.path).catch(() => {});
                          }}
                          className="cursor-pointer"
                        >
                          <Folder className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                          <span>Reveal in Finder</span>
                        </DropdownMenuItem>

                        {_onRemove && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => _onRemove(ws.id)}
                              className="cursor-pointer text-destructive focus:text-destructive"
                            >
                              <Trash2 className="mr-2 h-3.5 w-3.5" />
                              <span>Remove Workspace</span>
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {/* Render worktree items below under workspace */}
                {isExpanded && (
                  <div className="flex flex-col pl-[33px] pr-2 py-0.5 space-y-0.5">
                    {loadingWorktrees[ws.id] && (!worktreesByWs[ws.id] || worktreesByWs[ws.id].length === 0) ? (
                      <div className="flex items-center gap-1.5 py-1 px-2 text-[11px] text-muted-foreground">
                        <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                        <span>Loading worktrees...</span>
                      </div>
                    ) : (
                      worktrees.map((wt, wtIdx) => {
                        const normalize = (p: string) => p.replace(/[/\\]+$/, "").toLowerCase();
                        const isMain = wtIdx === 0 || wt.isBare || normalize(wt.path) === normalize(ws.path);
                        const activeWorktree = activeWorktreeByWs[ws.id];
                        const isWtActive = active && (
                          (isMain && (!activeWorktree || normalize(activeWorktree) === normalize(ws.path))) ||
                          (!isMain && activeWorktree && normalize(activeWorktree) === normalize(wt.path))
                        );

                        return (
                          <div
                            key={wt.path}
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectWorktree(ws, wt, wtIdx);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.stopPropagation();
                                handleSelectWorktree(ws, wt, wtIdx);
                              }
                            }}
                            className={cn(
                              "group/wt flex cursor-pointer items-center justify-between rounded-md px-2 py-1 text-xs transition-colors select-none",
                              isWtActive
                                ? "bg-accent text-foreground font-medium"
                                : "text-muted-foreground hover:bg-hover hover:text-foreground",
                            )}
                          >
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              {isMain ? (
                                <LaptopMinimal
                                  className={cn(
                                    "h-3.5 w-3.5 shrink-0",
                                    isWtActive ? "text-primary" : "text-muted-foreground/70",
                                  )}
                                />
                              ) : (
                                <GitPullRequest
                                  className={cn(
                                    "h-3.5 w-3.5 shrink-0",
                                    isWtActive ? "text-primary" : "text-muted-foreground/70",
                                  )}
                                />
                              )}
                              <span className="truncate font-mono text-[11px]">{wt.branch}</span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0 ml-1">
                              {isMain ? (
                                <span className="text-[10px] text-muted-foreground/80 font-mono">(main)</span>
                              ) : (
                                <span className="text-[10px] text-emerald-400 font-mono">wt</span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </ScrollArea>

      <div className="flex h-[44px] shrink-0 items-center justify-between border-t border-sidebar-border px-2">
        <div className="flex items-center gap-0">
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 text-muted-foreground hover:bg-hover hover:text-sidebar-foreground"
                  >
                    <User className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent side="top">Account & Organization</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="start" side="top" sideOffset={8} className="w-56 mb-1">
              <OrgAccountMenuContent
                organizations={organizations}
                activeOrgId={activeOrgId}
                onOrgChange={onOrgChange}
                setOrgDialogOpen={setOrgDialogOpen}
                auth={auth}
                signOut={signOut}
              />
            </DropdownMenuContent>
          </DropdownMenu>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 text-muted-foreground hover:bg-hover hover:text-sidebar-foreground"
                onClick={onAdd}
              >
                <FolderPlus className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">New workspace</TooltipContent>
          </Tooltip>
        </div>

        <div className="flex shrink-0 items-center gap-0">
          {onUsage && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  id="nav-usage"
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "h-8 w-8 shrink-0 transition-colors",
                    usageActive
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-hover hover:text-sidebar-foreground",
                  )}
                  onClick={onUsage}
                >
                  <ChartNoAxesColumn className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">Usage & quotas</TooltipContent>
            </Tooltip>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 text-muted-foreground hover:bg-hover hover:text-sidebar-foreground"
                onClick={onSettings}
              >
                <Settings className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">Settings</TooltipContent>
          </Tooltip>
        </div>
      </div>

      <Dialog open={orgDialogOpen} onOpenChange={setOrgDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>New organization</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && createOrg()}
            placeholder="Acme Agency"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOrgDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={createOrg}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Worktree Dialog */}
      <Dialog
        open={Boolean(createWorktreeWs)}
        onOpenChange={(open) => {
          if (!open) {
            setCreateWorktreeWs(null);
            setCreateWorktreeError(null);
          }
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm font-semibold">
              <GitPullRequest className="h-4 w-4 text-primary" />
              <span>Create New Worktree</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3.5 py-1 text-xs">
            {createWorktreeWs && (
              <div className="rounded-md border border-border/60 bg-muted/30 p-2 text-muted-foreground">
                <span className="font-semibold text-foreground">{createWorktreeWs.name}</span>
                <span className="block truncate font-mono text-[11px] mt-0.5">{createWorktreeWs.path}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Branch / Worktree Name
              </label>
              <Input
                autoFocus
                value={newWorktreeBranch}
                onChange={(e) => setNewWorktreeBranch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleCreateWorktreeSubmit();
                  }
                }}
                placeholder="e.g. feature/auth-redesign"
                className="font-mono text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Base Branch <span className="text-[10px] text-muted-foreground/70">(optional, defaults to HEAD)</span>
              </label>
              <Input
                value={newWorktreeBase}
                onChange={(e) => setNewWorktreeBase(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleCreateWorktreeSubmit();
                  }
                }}
                placeholder="main"
                className="font-mono text-xs"
              />
            </div>

            {createWorktreeError && (
              <div className="rounded-md bg-destructive/10 border border-destructive/20 p-2 text-[11px] text-destructive">
                {createWorktreeError}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => {
                setCreateWorktreeWs(null);
                setCreateWorktreeError(null);
              }}
              disabled={isCreatingWorktree}
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateWorktreeSubmit}
              disabled={!newWorktreeBranch.trim() || isCreatingWorktree}
            >
              {isCreatingWorktree ? (
                <>
                  <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create Worktree"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </aside>
  );
}


