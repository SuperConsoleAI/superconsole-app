/**
 * Root Router Configuration — Handles navigation, workspace state synchronization,
 * route definitions, layout composition, and global shortcuts.
 */
import { useEffect, useRef, useState } from "react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  useMatchRoute,
  useNavigate,
  useParams,
  useSearch,
} from "@tanstack/react-router";
import { listen } from "@tauri-apps/api/event";

import { cn, getActiveWorkspaceFilter, setActiveWorkspaceFilter } from "@/lib/utils";
import { api, isMobileClient, type Agent } from "@/lib/api";
import { InboxView } from "@/components/InboxView";
import { Sidebar, SidebarRail } from "@/components/Sidebar";
import { TabStrip } from "@/components/TabStrip";
import { TopBar } from "@/components/TopBar";
import { TerminalView } from "@/components/TerminalView";
import { ChatView } from "@/components/ChatView";
import { FilePanel } from "@/components/FilePanel";
import { FileEditor } from "@/components/FileEditor";
import { DiffViewer } from "@/components/DiffViewer";
import { BrowserView } from "@/components/BrowserView";
import { AddWorkspaceDialog } from "@/components/AddWorkspaceDialog";
import { AgentsView } from "@/components/AgentsView";
import { SettingsPage } from "@/components/SettingsPage";
import { TasksView } from "@/components/TasksView";
import { AutomationsView } from "@/components/AutomationsView";
import { BotsView } from "@/components/bot";
import { SessionsView } from "@/components/SessionsView";
import { UsageView } from "@/components/UsageView";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { LoginScreen } from "@/components/LoginScreen";
import { WorkspaceProvider, useWorkspaces, isSameScope, normalizePath } from "@/lib/workspace-context";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import appIconUrl from "@/assets/app-icon.svg";
import { CustomizePage } from "@/components/CustomizePage";
import { MobileShell } from "@/components/mobile";

interface WorkspaceSearch {
  file?: string;
  files?: boolean;
}

function Shell() {
  const {
    workspaces,
    organizations,
    activeOrgId,
    setActiveOrgId,
    addOrganization,
    openedIds,
    tabsByWs,
    activeTabByWs,
    activeWorktreeByWs,
    visibleTabIdsByWs,
    liveSessions,
    addOpen,
    setAddOpen,
    pendingAgent,
    setPendingAgent,
    pendingNewAgent,
    setPendingNewAgent,
    pendingRepoImport,
    setPendingRepoImport,
    openWorkspace,
    openTab,
    openChatPicker,
    openChatSession,
    newChatDraft,
    setTabState,
    openFileTab,
    openDiffTab,
    openScriptTab,
    closeTab,
    activateTab,
    addWorkspace,
    removeWorkspace,
    setSessionState,
    setSessionInfo,
    switchWorktree,
  } = useWorkspaces();
  const navigate = useNavigate();
  const matchRoute = useMatchRoute();
  const params = useParams({ strict: false }) as { workspaceId?: string };
  const search = useSearch({ strict: false }) as WorkspaceSearch;
  const [unread, setUnread] = useState(0);
  const isCompactViewport = () =>
    typeof window !== "undefined" &&
    (window.innerWidth < 768 || document.documentElement.classList.contains("is-real-phone"));

  const [sidebarState, setSidebarState] = useState<"open" | "rail" | "hidden">(() =>
    isCompactViewport() ? "hidden" : "open"
  );
  const isSidebarOpen = sidebarState === "open";
  const [customizeTab, setCustomizeTab] = useState("plugins");
  const [refreshKey, setRefreshKey] = useState(0);
  const [isMobileMode, setIsMobileMode] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return window.innerWidth < 640 || isMobileClient();
    }
    return false;
  });

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 640 || isMobileClient()) {
        setIsMobileMode(true);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const onRefresh = () => setRefreshKey(k => k + 1);
    const onEnterMobile = () => setIsMobileMode(true);
    window.addEventListener("app-refresh", onRefresh);
    window.addEventListener("superconsole:enter-mobile-mode", onEnterMobile);
    return () => {
      window.removeEventListener("app-refresh", onRefresh);
      window.removeEventListener("superconsole:enter-mobile-mode", onEnterMobile);
    };
  }, []);

  useEffect(() => {
    const onTab = (e: any) => setCustomizeTab(e.detail);
    window.addEventListener("customize-tab", onTab);
    return () => window.removeEventListener("customize-tab", onTab);
  }, []);

  useEffect(() => {
    const refresh = () => api.inboxUnreadCount().then(setUnread).catch(() => { });
    refresh();
    const interval = setInterval(refresh, 10000);
    const unlisten = listen("inbox-new", refresh);
    return () => {
      clearInterval(interval);
      unlisten.then((fn) => fn());
    };
  }, []);

  const inboxActive = !!matchRoute({ to: "/inbox" });
  const tasksActive = !!matchRoute({ to: "/tasks" });
  const automationsActive = !!matchRoute({ to: "/automations" });
  const botsActive = !!matchRoute({ to: "/bots" });
  const sessionsActive = !!matchRoute({ to: "/sessions" });
  const usageActive = !!matchRoute({ to: "/usage" });
  const agentsActive = !!matchRoute({ to: "/agents" });
  const customizeActive = !!matchRoute({ to: "/customize" });
  const settingsActive = !!matchRoute({ to: "/settings" });

  const [botsVisited, setBotsVisited] = useState(false);
  const [persistedBotSlug, setPersistedBotSlug] = useState<string | null>(null);
  const [persistedBotSessionId, setPersistedBotSessionId] = useState<string | null>(null);

  useEffect(() => {
    if (botsActive) {
      setBotsVisited(true);
    }
  }, [botsActive]);

  // Auto-collapse sidebar to thin rail icon mode when opening SettingsPage or BotsView
  const collapsedViewActive = settingsActive || botsActive;
  const prevCollapsedViewActiveRef = useRef(false);
  const preCollapsedSidebarStateRef = useRef<"open" | "rail" | "hidden" | null>(null);

  useEffect(() => {
    if (isCompactViewport()) return;
    if (collapsedViewActive && !prevCollapsedViewActiveRef.current) {
      setSidebarState((curr) => {
        if (curr === "open") {
          preCollapsedSidebarStateRef.current = "open";
          return "rail";
        }
        preCollapsedSidebarStateRef.current = curr;
        return curr;
      });
    } else if (!collapsedViewActive && prevCollapsedViewActiveRef.current) {
      if (preCollapsedSidebarStateRef.current === "open") {
        setSidebarState((curr) => (curr === "rail" ? "open" : curr));
      }
      preCollapsedSidebarStateRef.current = null;
    }
    prevCollapsedViewActiveRef.current = collapsedViewActive;
  }, [collapsedViewActive]);

  const activeId = params.workspaceId ? Number(params.workspaceId) : null;
  const isDashboard = !activeId && !inboxActive && !tasksActive && !automationsActive && !botsActive && !sessionsActive && !usageActive && !agentsActive && !customizeActive && !settingsActive;
  const activeWorkspace = workspaces.find((w) => w.id === activeId) ?? null;
  const currentWorktree = activeId !== null ? activeWorktreeByWs[activeId] : undefined;
  const isCurrentMain = !currentWorktree || (activeWorkspace ? normalizePath(currentWorktree) === normalizePath(activeWorkspace.path) : true);
  const worktreeBranchName = !isCurrentMain && currentWorktree
    ? currentWorktree.split(/[/\\]/).filter(Boolean).pop()
    : undefined;

  // All tabs for the active workspace (unfiltered — used for tab existence checks).
  const allTabsForActive = activeId !== null ? (tabsByWs[activeId] ?? []) : [];
  // Use the explicitly-maintained visible tab list from context — set by switchWorktree/openWorkspace.
  // Falls back to isSameScope filter for workspaces that haven't had a scope switch yet.
  const visibleIds = activeId !== null ? visibleTabIdsByWs[activeId] : undefined;
  const activeTabs = visibleIds
    ? allTabsForActive.filter((t) => visibleIds.includes(t.id))
    : allTabsForActive.filter((tab) =>
      isSameScope(tab.worktreePath, currentWorktree, activeWorkspace?.path)
    );

  // activeTabId: prefer the stored selection if it's in current scope; else first scope tab
  const rawActiveTabId = activeId !== null ? (activeTabByWs[activeId] ?? "") : "";
  const activeTabId =
    rawActiveTabId && activeTabs.some((t) => t.id === rawActiveTabId)
      ? rawActiveTabId
      : (activeTabs[0]?.id ?? "");

  // Auto-select first tab only when stored tab is completely gone from the workspace.
  useEffect(() => {
    if (activeId === null || activeTabs.length === 0) return;
    const stored = activeTabByWs[activeId];
    if (stored && allTabsForActive.some((t) => t.id === stored)) return;
    activateTab(activeId, activeTabs[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, activeTabByWs[activeId ?? -1], activeTabs.length > 0 ? activeTabs[0].id : "", activateTab]);

  const filesOpen = search.files ?? false;
  const activeTab = activeTabs.find((t) => t.id === activeTabId) ?? (tabsByWs[activeId ?? -1] ?? []).find((t) => t.id === activeTabId);
  const openedFile = activeTab?.cli === "file" ? activeTab.relPath ?? null : null;

  let titleSuffix: string | undefined = undefined;
  if (activeWorkspace) {
    if (worktreeBranchName) {
      titleSuffix = worktreeBranchName;
    } else if (activeTab) {
      if (activeTab.cli === "file" && activeTab.relPath) {
        titleSuffix = activeTab.relPath.split('/').pop();
      } else if (activeTab.cli) {
        titleSuffix = activeTab.cli.charAt(0).toUpperCase() + activeTab.cli.slice(1);
      }
    }
  } else if (customizeActive) {
    titleSuffix = customizeTab.charAt(0).toUpperCase() + customizeTab.slice(1);
  }

  useEffect(() => {
    if (activeId !== null && activeWorkspace) {
      setActiveWorkspaceFilter(activeId);
      api.ensureMcpConfig(activeId).catch(() => { });
      const existing = tabsByWs[activeId];
      if (!existing || existing.length === 0) {
        openWorkspace(
          activeId,
          activeWorkspace.default_cli || activeWorkspace.cli || "claude",
          activeWorkspace.default_run_mode
          // No currentWorktree here — let openWorkspace use its own stored active worktree
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, activeWorkspace?.id]);

  const currentWsId = activeId ?? getActiveWorkspaceFilter() ?? (openedIds.length ? openedIds[openedIds.length - 1] : undefined);
  const navWsSearch = currentWsId ? { ws: currentWsId } : {};

  const botsWsId = (search as any)?.ws ? Number((search as any).ws) : undefined;
  const persistentBotsWs =
    workspaces.find((w) => w.id === botsWsId) ??
    activeWorkspace ??
    workspaces.find((w) => w.id === currentWsId) ??
    workspaces[0] ??
    null;

  const goToWorkspace = (id: number, extra?: Partial<WorkspaceSearch>, worktreePath?: string | null) => {
    setActiveWorkspaceFilter(id);
    const ws = workspaces.find((w) => w.id === id);
    openWorkspace(id, ws?.default_cli || ws?.cli || "claude", ws?.default_run_mode, worktreePath);
    navigate({
      to: "/workspace/$workspaceId",
      params: { workspaceId: String(id) },
      search: { files: filesOpen, ...extra },
    });
  };

  // Automatically sync window's active organization when viewing a workspace from that org
  useEffect(() => {
    if (activeWorkspace && activeWorkspace.organization_id && activeWorkspace.organization_id !== activeOrgId) {
      setActiveOrgId(activeWorkspace.organization_id);
    }
  }, [activeWorkspace, activeOrgId, setActiveOrgId]);

  // When a new window boots with ?org=... in the URL, sync activeOrgId
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const orgParam = params.get("org");
    if (orgParam && organizations.length > 0) {
      const matched = organizations.find((o) => o.org_id === orgParam || String(o.id) === orgParam);
      if (matched && matched.id !== activeOrgId) {
        setActiveOrgId(matched.id);
      }
    }
  }, [organizations, activeOrgId, setActiveOrgId]);

  // When a new window boots with ?cli=...&sessionId=... in the URL, open that tab automatically
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const cliParam = params.get("cli");
    const sessionParam = params.get("sessionId");
    if (cliParam && activeWorkspace && activeWorkspace.id === activeId) {
      if (cliParam === "chat" || cliParam === "native-chat") {
        if (sessionParam) {
          let realSessionId = sessionParam;
          if (realSessionId.includes(":chat:")) {
            realSessionId = realSessionId.split(":chat:")[1];
          }
          if (realSessionId.startsWith("draft:")) {
            newChatDraft(activeWorkspace.id);
          } else {
            openChatSession(activeWorkspace.id, realSessionId);
          }
        } else {
          newChatDraft(activeWorkspace.id);
        }
      } else {
        openTab(activeWorkspace.id, cliParam, sessionParam || undefined);
      }

      const url = new URL(window.location.href);
      url.searchParams.delete("cli");
      url.searchParams.delete("sessionId");
      window.history.replaceState({}, "", url.toString());
    }
  }, [activeWorkspace, activeId, openTab, openChatSession, newChatDraft]);

  const tabsByWsRef = useRef(tabsByWs);
  tabsByWsRef.current = tabsByWs;

  // Real-time synchronization: when a session/tab is launched on mobile,
  // open and focus that exact tab on the desktop Mac screen in real-time.
  useEffect(() => {
    // CRITICAL: Mobile devices and mobile companion web (/mobile) are remote controllers.
    // They must NEVER listen to remote-open-tab or tab-events SSE to navigate themselves to desktop views!
    if (isMobileClient() || isMobileMode) {
      return;
    }

    const handleRemoteTab = (payload: any) => {
      if (!payload || !payload.workspaceId || !payload.cli) return;
      const wsIdRaw = Number(payload.workspaceId);
      const cli = String(payload.cli);
      const sessionId = payload.sessionId ? String(payload.sessionId) : undefined;
      const initialInput = payload.initialInput ? String(payload.initialInput) : undefined;

      // Find target workspace on desktop Mac (by project_id first, then id, then fallback)
      const targetWs =
        (payload.projectId ? workspaces.find((w) => w.project_id === payload.projectId) : null) ||
        workspaces.find((w) => w.id === wsIdRaw) ||
        workspaces[0];

      if (!targetWs) return;
      const wsId = targetWs.id;

      // If this workspace belongs to another organization, switch active organization to it:
      if (targetWs.organization_id && targetWs.organization_id !== activeOrgId) {
        setActiveOrgId(targetWs.organization_id);
      }

      // Resolve scope from payload
      const hasExplicitScope = "worktreePath" in payload;
      let targetScope: string | null | undefined = undefined;
      if (hasExplicitScope) {
        const raw = payload.worktreePath;
        if (!raw || raw === "main" || normalizePath(raw) === normalizePath(targetWs.path)) {
          targetScope = null; // EXPLICIT MAIN
        } else {
          targetScope = String(raw);
        }
      }

      // Switch desktop worktree scope immediately without re-broadcasting
      if (hasExplicitScope) {
        switchWorktree(wsId, targetScope === null ? undefined : targetScope, false);
      }

      // Ensure workspace is open and added to openedIds so it renders in the DOM
      openWorkspace(wsId, cli, undefined, targetScope);

      setActiveWorkspaceFilter(wsId);
      navigate({
        to: "/workspace/$workspaceId",
        params: { workspaceId: String(wsId) },
        search: { files: filesOpen },
      });
      if (cli === "chat" || cli === "native-chat") {
        if (sessionId) {
          let realSessionId = sessionId;
          if (realSessionId.includes(":chat:")) {
            realSessionId = realSessionId.split(":chat:")[1];
          }
          if (realSessionId.startsWith("draft:")) {
            newChatDraft(wsId, targetScope);
          } else {
            openChatSession(wsId, realSessionId, undefined, targetScope);
          }
          // Real-time synchronization: notify desktop chat view to reload messages immediately!
          setTimeout(() => {
            window.dispatchEvent(new CustomEvent("chat-refresh", { detail: { sessionId: realSessionId } }));
            window.dispatchEvent(new CustomEvent("sessions-refresh", { detail: { sessionId: realSessionId } }));
          }, 60);
        } else {
          newChatDraft(wsId, targetScope);
        }
      } else {
        openTab(wsId, cli, sessionId, targetScope, initialInput);
      }

      if (typeof window !== "undefined") {
        try {
          window.focus();
        } catch { }
      }
    };

    const handleRemoteSwitchWorkspace = (payload: any) => {
      if (!payload || !payload.workspaceId) return;
      const wsId = Number(payload.workspaceId);
      const targetWs = workspaces.find((w) => w.id === wsId);
      if (!targetWs) return;

      // Strictly isolate to THIS window's active organization.
      // Other org windows are created/focused exclusively by the remote trigger in Rust/mobile.
      if (targetWs.organization_id !== activeOrgId) {
        return;
      }

      goToWorkspace(wsId);
    };

    const handleRemoteSwitchWorktree = (payload: any) => {
      if (!payload || !payload.workspaceId) return;
      const wsId = Number(payload.workspaceId);
      const targetWs = workspaces.find((w) => w.id === wsId);
      if (targetWs && targetWs.organization_id !== activeOrgId) return;

      const raw = payload.worktreePath;
      const targetScope = (!raw || raw === "main" || (targetWs && normalizePath(raw) === normalizePath(targetWs.path)))
        ? undefined
        : String(raw);

      switchWorktree(wsId, targetScope, false);
    };

    const handleRemoteOpenWorkspaceWindow = (payload: any) => {
      if (!payload) return;
      // Only desktop app running in native Tauri should spawn/focus desktop windows
      if (typeof window === "undefined" || !(window as any).__TAURI_INTERNALS__ || isMobileClient() || isMobileMode) return;

      api.openWorkspaceWindow({
        workspaceId: payload.workspaceId,
        orgId: payload.orgId,
        title: payload.title,
        cli: payload.cli,
        sessionId: payload.sessionId,
      }).catch(() => { });
    };

    const handleRemoteCloseTab = (payload: any) => {
      if (!payload || !payload.workspaceId || !payload.sessionId) return;
      const wsId = Number(payload.workspaceId);
      const sessId = String(payload.sessionId);

      const targetWs = workspaces.find((w) => w.id === wsId);
      if (targetWs && targetWs.organization_id !== activeOrgId) {
        return;
      }

      const wsTabs = tabsByWsRef.current[wsId] ?? [];
      const matchingTab = wsTabs.find(
        (t: any) => t.id === sessId || t.id.endsWith(`:${sessId}`) || t.id.includes(sessId) || sessId.includes(t.id)
      );
      closeTab(wsId, matchingTab ? matchingTab.id : sessId);
    };

    const unlistenTabPromise = listen<any>("remote-open-tab", (evt) => {
      handleRemoteTab(evt.payload);
    });

    const unlistenClosePromise = listen<any>("remote-close-tab", (evt) => {
      handleRemoteCloseTab(evt.payload);
    });

    const unlistenSwitchPromise = listen<any>("remote-switch-workspace", (evt) => {
      handleRemoteSwitchWorkspace(evt.payload);
    });

    const unlistenWorktreePromise = listen<any>("remote-switch-worktree", (evt) => {
      handleRemoteSwitchWorktree(evt.payload);
    });

    const host =
      typeof window !== "undefined" && window.location.origin.includes("1420")
        ? window.location.origin
        : "http://localhost:1420";
    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource(`${host}/api/remote/tab-events`);
      eventSource.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload && payload.type === "open-tab") {
            handleRemoteTab(payload);
          } else if (payload && payload.type === "close-tab") {
            handleRemoteCloseTab(payload);
          } else if (payload && payload.type === "switch-workspace") {
            handleRemoteSwitchWorkspace(payload);
          } else if (payload && payload.type === "switch-worktree") {
            handleRemoteSwitchWorktree(payload);
          } else if (payload && payload.type === "open-workspace-window") {
            handleRemoteOpenWorkspaceWindow(payload);
          }
        } catch { }
      };
    } catch { }

    return () => {
      unlistenTabPromise.then((fn) => fn()).catch(() => { });
      unlistenClosePromise.then((fn) => fn()).catch(() => { });
      unlistenSwitchPromise.then((fn) => fn()).catch(() => { });
      unlistenWorktreePromise.then((fn) => fn()).catch(() => { });
      if (eventSource) eventSource.close();
    };
  }, [workspaces, organizations, activeOrgId, openWorkspace, openTab, closeTab, filesOpen, navigate]);

  const { auth } = useAuth();
  const activeOrg = organizations.find((o) => o.id === activeOrgId);
  const activeCloudOrgId = activeOrg?.org_id ?? auth?.orgs?.[0]?.id ?? null;

  const handleAdd = async (
    name: string,
    path: string,
    cli: string,
    orgId?: string | null,
    projectId?: string | null,
  ) => {
    const targetCloudOrgId = orgId ?? activeCloudOrgId;
    const ws = await addWorkspace(name, path, cli, activeOrgId, targetCloudOrgId, projectId);
    if (pendingAgent) {
      await api.installCatalogAgent(ws.id, pendingAgent).catch(() => { });
      setPendingAgent(null);
    }
    if (pendingNewAgent) {
      await saveAuthoredAgent(ws.id, pendingNewAgent.agent, pendingNewAgent.skills).catch(() => { });
      setPendingNewAgent(null);
    }
    if (pendingRepoImport) {
      await api
        .installRepoAgent(ws.id, pendingRepoImport.repo, pendingRepoImport.gitRef)
        .catch(() => { });
      setPendingRepoImport(null);
    }
    navigate({
      to: "/workspace/$workspaceId",
      params: { workspaceId: String(ws.id) },
      search: {},
    });
    return ws;
  };

  const handleRemove = async (id: number) => {
    await removeWorkspace(id);
    if (activeId === id) navigate({ to: "/" });
  };

  const openedWorkspaces = workspaces.filter((w) => openedIds.includes(w.id));
  const orgWorkspaces = workspaces.filter((w) => w.organization_id === activeOrgId);
  const liveWorkspaceIds = new Set(
    [...liveSessions].map((sid) => Number(sid.split(":")[0])),
  );

  if (isMobileMode) {
    const mobileActiveWsId =
      activeWorkspace && activeWorkspace.organization_id === activeOrgId
        ? activeWorkspace.id
        : (orgWorkspaces[0]?.id ?? workspaces[0]?.id);

    return (
      <div className="flex h-screen w-screen flex-col bg-black text-foreground overflow-hidden">
        <MobileShell
          workspaces={workspaces}
          activeWorkspaceId={mobileActiveWsId}
          onSelectWorkspace={(wsId) => goToWorkspace(wsId)}
          organizations={organizations}
          activeOrgId={activeOrgId}
          onSelectOrg={setActiveOrgId}
          onToggleDesktopView={() => setIsMobileMode(false)}
          onOpenDesktopTab={(wsId, cli, customTabId, worktreePath, _projId, initialInput) => openTab(wsId, cli, customTabId, worktreePath, initialInput)}
          onOpenFileTab={openFileTab}
          onCloseDesktopTab={(wsId, sessId) => {
            const wsTabs = tabsByWs[wsId] ?? [];
            const matchingTab = wsTabs.find(
              (t) => t.id === sessId || t.id.endsWith(`:${sessId}`) || t.id.includes(sessId) || sessId.includes(t.id)
            );
            closeTab(wsId, matchingTab ? matchingTab.id : sessId);
          }}
        />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col bg-background text-foreground">
      <TopBar
        workspace={settingsActive ? null : (activeWorkspace ?? workspaces.find(w => w.id === Number((search as any).ws)) ?? null)}
        isProjectPage={!!activeWorkspace}
        isDashboard={isDashboard}
        titleSuffix={titleSuffix}
        filesOpen={filesOpen}
        sidebarOpen={isSidebarOpen}
        onToggleMobileView={() => setIsMobileMode(true)}
        onToggleSidebar={() => setSidebarState(s => {
          if (isCompactViewport()) {
            return s === "open" ? "hidden" : "open";
          }
          if (s === "open") return "rail";
          if (s === "rail") return "hidden";
          return "open";
        })}
        onToggleFiles={() =>
          activeWorkspace &&
          navigate({
            to: "/workspace/$workspaceId",
            params: { workspaceId: String(activeWorkspace.id) },
            search: { files: !filesOpen },
          })
        }
      />

      <div className="flex min-h-0 flex-1">
        {sidebarState === "open" ? (
          <div className="fixed inset-0 z-50 flex md:static md:inset-auto md:z-auto [.is-real-phone_&]:fixed [.is-real-phone_&]:inset-0 [.is-real-phone_&]:z-50">
            <Sidebar
              workspaces={orgWorkspaces}
              organizations={organizations}
              activeOrgId={activeOrgId}
              activeId={activeId}
              liveSessions={liveWorkspaceIds}
              unreadCount={unread}
              inboxActive={inboxActive}
              tasksActive={tasksActive}
              automationsActive={automationsActive}
              botsActive={botsActive}
              sessionsActive={sessionsActive}
              usageActive={usageActive}
              agentsActive={agentsActive}
              onOrgChange={(id) => {
                setActiveOrgId(id);
                if (isCompactViewport()) setSidebarState("hidden");
                navigate({ to: "/" });
              }}
              onNewOrg={addOrganization}
              onSelect={(id, worktreePath) => {
                if (isCompactViewport()) setSidebarState("hidden");
                goToWorkspace(id, undefined, worktreePath);
              }}
              onAdd={() => {
                if (isCompactViewport()) setSidebarState("hidden");
                setAddOpen(true);
              }}
              onRemove={handleRemove}
              onInbox={() => {
                if (isCompactViewport()) setSidebarState("hidden");
                navigate({ to: "/inbox", search: navWsSearch });
              }}
              onTasks={() => {
                if (isCompactViewport()) setSidebarState("hidden");
                navigate({ to: "/tasks", search: navWsSearch });
              }}
              onAutomations={() => {
                if (isCompactViewport()) setSidebarState("hidden");
                navigate({ to: "/automations", search: navWsSearch });
              }}
              onBots={() => {
                if (isCompactViewport()) setSidebarState("hidden");
                navigate({ to: "/bots", search: navWsSearch });
              }}
              onSessions={() => {
                if (isCompactViewport()) setSidebarState("hidden");
                navigate({ to: "/sessions", search: navWsSearch });
              }}
              onUsage={() => {
                if (isCompactViewport()) setSidebarState("hidden");
                navigate({ to: "/usage", search: navWsSearch });
              }}
              onAgents={() => {
                if (isCompactViewport()) setSidebarState("hidden");
                navigate({ to: "/agents", search: navWsSearch });
              }}
              customizeActive={customizeActive}
              onCustomize={() => {
                if (isCompactViewport()) setSidebarState("hidden");
                navigate({ to: "/customize", search: navWsSearch });
              }}
              onSettings={() => {
                if (isCompactViewport()) setSidebarState("hidden");
                navigate({ to: "/settings", search: navWsSearch });
              }}
              onCollapse={() => setSidebarState(isCompactViewport() ? "hidden" : "rail")}
            />
            <div
              className="flex-1 bg-black/50 backdrop-blur-[1px] md:hidden [.is-real-phone_&]:block"
              onClick={() => setSidebarState("hidden")}
            />
          </div>
        ) : sidebarState === "rail" ? (
          <SidebarRail
            workspaces={orgWorkspaces}
            organizations={organizations}
            activeOrgId={activeOrgId}
            onOrgChange={(id) => {
              setActiveOrgId(id);
              navigate({ to: "/" });
            }}
            onNewOrg={addOrganization}
            activeId={activeId}
            liveSessions={liveWorkspaceIds}
            unreadCount={unread}
            inboxActive={inboxActive}
            tasksActive={tasksActive}
            automationsActive={automationsActive}
            botsActive={botsActive}
            sessionsActive={sessionsActive}
            usageActive={usageActive}
            agentsActive={agentsActive}
            customizeActive={customizeActive}
            orgName={organizations.find((o) => o.id === activeOrgId)?.name ?? "Personal"}
            onExpand={() => setSidebarState("open")}
            onSelect={(id, worktreePath) => goToWorkspace(id, undefined, worktreePath)}
            onAdd={() => setAddOpen(true)}
            onInbox={() => navigate({ to: "/inbox", search: navWsSearch })}
            onTasks={() => navigate({ to: "/tasks", search: navWsSearch })}
            onAutomations={() => navigate({ to: "/automations", search: navWsSearch })}
            onBots={() => navigate({ to: "/bots", search: navWsSearch })}
            onSessions={() => navigate({ to: "/sessions", search: navWsSearch })}
            onUsage={() => navigate({ to: "/usage", search: navWsSearch })}
            onAgents={() => navigate({ to: "/agents", search: navWsSearch })}
            onCustomize={() => navigate({ to: "/customize", search: navWsSearch })}
            onSettings={() => navigate({ to: "/settings", search: navWsSearch })}
          />
        ) : null}

        <div className="flex min-h-0 min-w-0 flex-1">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {activeWorkspace && (
              <TabStrip
                tabs={activeTabs}
                activeTabId={activeTabId}
                liveSessions={liveSessions}
                onActivate={(tabId) => activateTab(activeWorkspace.id, tabId)}
                onClose={(tabId) => {
                  const tab = activeTabs.find((t) => t.id === tabId);
                  if (tab?.dirty) {
                    setTabState(activeWorkspace.id, tabId, { closeRequested: true });
                  } else {
                    closeTab(activeWorkspace.id, tabId);
                  }
                }}
                onOpen={(cli) => {
                  if (cli === "chat") {
                    openChatPicker(activeWorkspace.id, currentWorktree);
                  } else {
                    openTab(activeWorkspace.id, cli, undefined, currentWorktree);
                  }
                }}
              />
            )}

            <main className="relative min-h-0 min-w-0 flex-1">
              {openedWorkspaces.map((ws) =>
                (tabsByWs[ws.id] ?? []).map((tab) => {
                  const isActiveTab = ws.id === activeId && tab.id === activeTabId;
                  if (tab.cli === "chat") {
                    return (
                      <div
                        key={tab.id}
                        className={cn(
                          "absolute inset-0 bg-background",
                          isActiveTab ? "z-10 opacity-100" : "-z-10 opacity-0 pointer-events-none"
                        )}
                      >
                        <ChatView
                          workspace={ws}
                          visible={isActiveTab}
                          tabId={tab.id}
                          worktreePath={tab.worktreePath}
                          onRouteToPty={(text) => {
                            const target = (tabsByWs[ws.id] ?? []).find(
                              (t) => t.cli !== "chat",
                            );
                            if (!target) return false;
                            api.writeSession(target.id, text + "\r").catch(() => { });
                            activateTab(ws.id, target.id);
                            return true;
                          }}
                          onOpenFiles={() =>
                            navigate({
                              to: "/workspace/$workspaceId",
                              params: { workspaceId: String(ws.id) },
                              search: { files: !filesOpen },
                            })
                          }
                        />
                      </div>
                    );
                  }
                  if (tab.cli === "browser") {
                    return (
                      <div
                        key={tab.id}
                        className={cn(
                          "absolute inset-0 bg-background",
                          isActiveTab ? "z-10 opacity-100" : "-z-10 opacity-0 pointer-events-none"
                        )}
                      >
                        <BrowserView workspaceId={ws.id} tabId={tab.id} isActive={isActiveTab} />
                      </div>
                    );
                  }
                  if (tab.cli === "file") {
                    return (
                      <div
                        key={tab.id}
                        className={cn(
                          "absolute inset-0 bg-background",
                          isActiveTab ? "z-10 opacity-100" : "-z-10 opacity-0 pointer-events-none"
                        )}
                      >
                        <FileEditor
                          workspaceId={ws.id}
                          relPath={tab.relPath!}
                          tabId={tab.id}
                          worktreePath={tab.worktreePath}
                          onClose={() => closeTab(ws.id, tab.id)}
                        />
                      </div>
                    );
                  }
                  if (tab.cli === "diff") {
                    return (
                      <div
                        key={tab.id}
                        className={cn(
                          "absolute inset-0 bg-background",
                          isActiveTab ? "z-10 opacity-100" : "-z-10 opacity-0 pointer-events-none"
                        )}
                      >
                        <DiffViewer
                          workspaceId={ws.id}
                          relPath={tab.relPath!}
                          isStaged={tab.staged}
                          worktreePath={tab.worktreePath}
                          onClose={() => closeTab(ws.id, tab.id)}
                          onOpenInEditor={(path) => openFileTab(ws.id, path, tab.worktreePath)}
                        />
                      </div>
                    );
                  }
                  return (
                    <div
                      key={tab.id}
                      className={cn(
                        "absolute inset-0 bg-background",
                        isActiveTab ? "z-10 opacity-100" : "-z-10 opacity-0 pointer-events-none"
                      )}
                    >
                      <TerminalView
                        workspace={ws}
                        tab={tab}
                        visible={isActiveTab}
                        onSessionState={setSessionState}
                        onSessionInfo={setSessionInfo}
                        onOpenFiles={() =>
                          navigate({
                            to: "/workspace/$workspaceId",
                            params: { workspaceId: String(ws.id) },
                            search: { files: !filesOpen },
                          })
                        }
                      />
                    </div>
                  );
                }),
              )}
              {/* Persistent SuperBots View — kept mounted across project / settings navigation so CLI sessions and chats never freeze or reset */}
              {botsVisited && persistentBotsWs && (
                <div
                  className={cn(
                    "absolute inset-0 bg-background",
                    botsActive ? "z-20 opacity-100" : "-z-20 opacity-0 pointer-events-none"
                  )}
                >
                  <BotsView
                    workspace={persistentBotsWs}
                    initialBotSlug={persistedBotSlug}
                    initialSessionId={persistedBotSessionId}
                    onBotChange={(slug, sid) => {
                      setPersistedBotSlug(slug);
                      if (sid) setPersistedBotSessionId(sid);
                    }}
                  />
                </div>
              )}
              <Outlet key={refreshKey} />
            </main>
          </div>

          {activeWorkspace && filesOpen && (
            <div className="fixed inset-0 top-[calc(2.5rem+var(--safe-top,0px))] z-40 flex md:static md:inset-auto md:top-auto md:z-auto [.is-real-phone_&]:fixed [.is-real-phone_&]:inset-0 [.is-real-phone_&]:top-[calc(2.5rem+var(--safe-top,0px))] [.is-real-phone_&]:z-40">
              <FilePanel
                workspaceId={activeWorkspace.id}
                worktreePath={currentWorktree}
                openedFile={openedFile}
                onOpenFile={(rel) => {
                  openFileTab(activeWorkspace.id, rel, currentWorktree);
                  if (typeof window !== "undefined" && (window.innerWidth < 768 || document.documentElement.classList.contains("is-real-phone"))) {
                    navigate({
                      to: "/workspace/$workspaceId",
                      params: { workspaceId: String(activeWorkspace.id) },
                      search: { files: false },
                    });
                  }
                }}
                onOpenDiff={(rel, staged) => {
                  openDiffTab(activeWorkspace.id, rel, staged, currentWorktree);
                  if (typeof window !== "undefined" && (window.innerWidth < 768 || document.documentElement.classList.contains("is-real-phone"))) {
                    navigate({
                      to: "/workspace/$workspaceId",
                      params: { workspaceId: String(activeWorkspace.id) },
                      search: { files: false },
                    });
                  }
                }}
                onRunCommand={(cmd) => {
                  openScriptTab(activeWorkspace.id, cmd, cmd);
                }}
              />
            </div>
          )}
        </div>
      </div>

      <AddWorkspaceDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onAdd={handleAdd}
        orgId={activeCloudOrgId}
      />
    </div>
  );
}

function AuthGate() {
  const { auth, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background">
        <img src={appIconUrl} className="h-12 w-12 animate-pulse drop-shadow-sm" alt="SuperConsole" />
      </div>
    );
  }
  if (!auth) return <LoginScreen />;
  return (
    <WorkspaceProvider>
      <Shell />
    </WorkspaceProvider>
  );
}

function RootLayout() {
  return (
    <ThemeProvider>
      <TooltipProvider>
        <AuthProvider>
          <AuthGate />
        </AuthProvider>
      </TooltipProvider>
    </ThemeProvider>
  );
}

function Welcome() {
  const { setAddOpen, workspaces } = useWorkspaces();
  const firstRun = workspaces.length === 0;
  return (
    <div
      data-tauri-drag-region
      className="absolute inset-0 flex flex-col items-center justify-center gap-6 p-4 text-center select-none lg:p-0 [.is-real-mobile_&]:p-4"
    >
      <img src={appIconUrl} className="h-16 w-16 drop-shadow-sm pointer-events-none" alt="SuperConsole" />
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">
          Welcome to SuperConsole
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
          The desktop runtime for agentic repos. Bring any folder as a
          workspace and put agents to work on a schedule.
        </p>
      </div>

      {firstRun && (
        <div className="flex w-full max-w-lg flex-row gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar sm:grid sm:grid-cols-3 sm:overflow-visible">
          {[
            ["1", "Add a workspace", "Point to any repo or client folder"],
            ["2", "Pick your CLI", "Claude Code, Droid, or Antigravity"],
            ["3", "Schedule jobs", "Results land in your Inbox for review"],
          ].map(([n, title, desc]) => (
            <div key={n} className="w-[200px] shrink-0 snap-start rounded-xl border bg-card px-3 py-4 text-left sm:w-auto sm:shrink">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 text-[11px] font-semibold text-primary">
                {n}
              </span>
              <p className="mt-2 text-xs font-medium">{title}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>
      )}

      <Button
        onClick={() => setAddOpen(true)}
        className="dark:bg-[#ffffff] dark:text-[#000000] dark:hover:bg-[#ffffff]/90"
      >
        {firstRun ? "Add your first workspace" : "Add workspace"}
      </Button>

      <div className="flex lg:hidden [.is-real-mobile_&]:flex items-center rounded-lg bg-card p-0.5 border border-border/40 text-xs shrink-0">
        <div className="px-2.5 py-1 rounded-md text-[12px] font-semibold bg-primary text-primary-foreground shadow-xs">
          App
        </div>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("superconsole:enter-mobile-mode"))}
          className="px-2.5 py-1 rounded-md text-[12px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          title="Switch to Remote / Mobile Mode"
        >
          Remote
        </button>
      </div>
    </div>
  );
}

const rootRoute = createRootRoute({ component: RootLayout });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: Welcome,
});

interface WorkspaceSearchParam {
  ws?: number;
}

function InboxRoute() {
  const { ws } = inboxRoute.useSearch();
  const { workspaces, activeOrgId } = useWorkspaces();
  return (
    <div className="absolute inset-0 bg-background">
      <InboxView
        initialWorkspaceId={ws}
        workspaces={workspaces}
        activeOrgId={activeOrgId}
      />
    </div>
  );
}

const inboxRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "inbox",
  validateSearch: (search: Record<string, unknown>): WorkspaceSearchParam => ({
    ws: typeof search.ws === "number" ? search.ws : undefined,
  }),
  component: InboxRoute,
});

function TasksRoute() {
  const { ws } = tasksRoute.useSearch();
  const { workspaces, organizations, activeOrgId, openWorkspace, openTab, openResumeTab } = useWorkspaces();
  const navigate = useNavigate();
  return (
    <div className="absolute inset-0 bg-background">
      <TasksView
        initialWorkspaceId={ws}
        workspaces={workspaces}
        organizations={organizations}
        activeOrgId={activeOrgId}
        onDelegateSession={(workspaceId, cli, _prompt, worktreePath) => {
          openWorkspace(workspaceId, cli, undefined, worktreePath);
          openTab(workspaceId, cli, undefined, worktreePath);
          navigate({
            to: "/workspace/$workspaceId",
            params: { workspaceId: String(workspaceId) },
            search: {},
          });
        }}
        onResume={(workspaceId, cli, sessionId) => {
          openWorkspace(workspaceId, cli);
          openResumeTab(workspaceId, cli, sessionId);
          navigate({
            to: "/workspace/$workspaceId",
            params: { workspaceId: String(workspaceId) },
            search: {},
          });
        }}
      />
    </div>
  );
}

const tasksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "tasks",
  component: TasksRoute,
  validateSearch: (search: Record<string, unknown>): WorkspaceSearchParam => ({
    ws: typeof search.ws === "number" ? search.ws
      : typeof search.ws === "string" ? Number(search.ws) || undefined
        : undefined,
  }),
});

function AutomationsRoute() {
  const { ws } = automationsRoute.useSearch();
  const { workspaces, organizations, activeOrgId, openWorkspace, openResumeTab } = useWorkspaces();
  const navigate = useNavigate();
  return (
    <div className="absolute inset-0 bg-background">
      <AutomationsView
        initialWorkspaceId={ws}
        workspaces={workspaces}
        organizations={organizations}
        activeOrgId={activeOrgId}
        onResume={(workspaceId, cli, sessionId) => {
          openWorkspace(workspaceId, cli);
          openResumeTab(workspaceId, cli, sessionId);
          navigate({
            to: "/workspace/$workspaceId",
            params: { workspaceId: String(workspaceId) },
            search: {},
          });
        }}
      />
    </div>
  );
}

const automationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "automations",
  component: AutomationsRoute,
  validateSearch: (search: Record<string, unknown>): WorkspaceSearchParam => ({
    ws: typeof search.ws === "number" ? search.ws
      : typeof search.ws === "string" ? Number(search.ws) || undefined
        : undefined,
  }),
});

// ── SuperBots Route ──────────────────────────────────────────────────────────

function BotsRoute() {
  const { ws } = botsRoute.useSearch();
  const navigate = useNavigate();
  const { workspaces } = useWorkspaces();

  // Sync with project change event from BotNavbar
  useEffect(() => {
    const onProj = (e: any) => {
      if (typeof e.detail === "number") {
        navigate({ to: "/bots", search: { ws: e.detail } });
      }
    };
    window.addEventListener("bots-proj-change", onProj);
    return () => window.removeEventListener("bots-proj-change", onProj);
  }, [navigate]);

  // Use the workspace filter or the first available workspace
  const workspace =
    workspaces.find((w) => w.id === ws) ??
    workspaces.find((w) => w.id === getActiveWorkspaceFilter()) ??
    workspaces[0] ??
    null;

  if (!workspace) {
    return (
      <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
        Open a workspace first to use SuperBots.
      </div>
    );
  }

  // BotsView is rendered persistently at the Shell level so back/forth navigation
  // between projects, settings, and bots never unmounts or resets live CLI sessions.
  return null;
}

const botsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "bots",
  component: BotsRoute,
  validateSearch: (search: Record<string, unknown>): WorkspaceSearchParam => ({
    ws: typeof search.ws === "number" ? search.ws
      : typeof search.ws === "string" ? Number(search.ws) || undefined
        : undefined,
  }),
});

function SessionsRoute() {
  const { ws } = sessionsRoute.useSearch();
  const {
    workspaces,
    organizations,
    activeOrgId,
    openedIds,
    openChatPicker,
    openChatSession,
    openResumeTab,
  } = useWorkspaces();
  const navigate = useNavigate();
  const lastProjectId = ws ?? (openedIds.length ? openedIds[openedIds.length - 1] : null);
  return (
    <div className="absolute inset-0 bg-background">
      <SessionsView
        initialWorkspaceId={ws}
        workspaces={workspaces}
        organizations={organizations}
        activeOrgId={activeOrgId}
        lastProjectId={lastProjectId}
        onOpenChat={(id, sessionId) => {
          if (sessionId) openChatSession(id, sessionId);
          else openChatPicker(id);
          navigate({
            to: "/workspace/$workspaceId",
            params: { workspaceId: String(id) },
            search: {},
          });
        }}
        onResume={(workspaceId, cli, sessionId, worktreePath) => {
          openResumeTab(workspaceId, cli, sessionId, worktreePath);
          navigate({
            to: "/workspace/$workspaceId",
            params: { workspaceId: String(workspaceId) },
            search: {},
          });
        }}
      />
    </div>
  );
}

const sessionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "sessions",
  component: SessionsRoute,
  validateSearch: (search: Record<string, unknown>): WorkspaceSearchParam => ({
    ws: typeof search.ws === "number" ? search.ws
      : typeof search.ws === "string" ? Number(search.ws) || undefined
        : undefined,
  }),
});

function UsageRoute() {
  const { ws } = usageRoute.useSearch();
  const { workspaces } = useWorkspaces();
  return (
    <div className="absolute inset-0 bg-background">
      <UsageView initialWorkspaceId={ws} workspaces={workspaces} />
    </div>
  );
}

const usageRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "usage",
  component: UsageRoute,
  validateSearch: (search: Record<string, unknown>): WorkspaceSearchParam => ({
    ws: typeof search.ws === "number" ? search.ws
      : typeof search.ws === "string" ? Number(search.ws) || undefined
        : undefined,
  }),
});

async function saveAuthoredAgent(workspaceId: number, agent: Agent, skills: string[]) {
  const existing = await api.listSkills(workspaceId).catch(() => []);
  const projectNames = new Set(existing.map((s) => s.name));
  for (const sName of skills) {
    if (!projectNames.has(sName)) {
      await api.materializeSkillToWorkspace(workspaceId, sName).catch(() => { });
    }
  }
  await api.saveAgent(workspaceId, agent);
}

function AgentsRoute() {
  const { ws } = agentsRoute.useSearch();
  const {
    workspaces,
    organizations,
    activeOrgId,
    setAddOpen,
    setPendingAgent,
    setPendingNewAgent,
    setPendingRepoImport,
    openWorkspace,
    openResumeTab,
  } = useWorkspaces();
  const navigate = useNavigate();
  const go = (workspaceId: number) =>
    navigate({
      to: "/workspace/$workspaceId",
      params: { workspaceId: String(workspaceId) },
      search: {},
    });
  return (
    <div className="absolute inset-0 bg-background">
      <AgentsView
        initialWorkspaceId={ws}
        workspaces={workspaces}
        organizations={organizations}
        activeOrgId={activeOrgId}
        onUseInProject={async (id, workspaceId) => {
          await api.installCatalogAgent(workspaceId, id);
          go(workspaceId);
        }}
        onUseInNewProject={(id) => {
          setPendingAgent(id);
          setAddOpen(true);
        }}
        onCreateInProject={async (agent, skills, workspaceId) => {
          await saveAuthoredAgent(workspaceId, agent, skills);
          go(workspaceId);
        }}
        onCreateInNewProject={(agent, skills) => {
          setPendingNewAgent({ agent, skills });
          setAddOpen(true);
        }}
        onImportRepoNewProject={(repo, gitRef) => {
          setPendingRepoImport({ repo, gitRef });
          setAddOpen(true);
        }}
        onAddSkill={() =>
          navigate({ to: "/settings", search: { tab: "account", section: "Skills" } })
        }
        onAddConnector={(scope) =>
          navigate({ to: "/settings", search: { tab: scope, section: "Connectors" } })
        }
        onResume={(workspaceId, cli, sessionId) => {
          openWorkspace(workspaceId, cli);
          openResumeTab(workspaceId, cli, sessionId);
          navigate({
            to: "/workspace/$workspaceId",
            params: { workspaceId: String(workspaceId) },
            search: {},
          });
        }}
      />
    </div>
  );
}

const agentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "agents",
  component: AgentsRoute,
  validateSearch: (search: Record<string, unknown>): WorkspaceSearchParam => ({
    ws: typeof search.ws === "number" ? search.ws
      : typeof search.ws === "string" ? Number(search.ws) || undefined
        : undefined,
  }),
});

interface SettingsSearch {
  ws?: number;
  tab?: "account" | "org" | "project" | "profile";
  section?: string;
}

function SettingsRoute() {
  const { ws, tab, section } = settingsRoute.useSearch();
  return (
    <div className="absolute inset-0 z-20 bg-background">
      <SettingsPage initialWorkspaceId={ws} initialTab={tab} initialSection={section} />
    </div>
  );
}

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "settings",
  component: SettingsRoute,
  validateSearch: (search: Record<string, unknown>): SettingsSearch => ({
    ws: typeof search.ws === "number" ? search.ws
      : typeof search.ws === "string" ? Number(search.ws) || undefined
        : undefined,
    tab:
      search.tab === "account" || search.tab === "org" || search.tab === "project" || search.tab === "profile"
        ? search.tab
        : undefined,
    section: typeof search.section === "string" ? search.section : undefined,
  }),
});

interface CustomizeSearch {
  ws?: number;
  tab?: string;
}

function CustomizeRoute() {
  const { ws, tab } = customizeRoute.useSearch();
  return (
    <div className="absolute inset-0 bg-background">
      <CustomizePage initialWorkspaceId={ws} initialTab={tab} />
    </div>
  );
}

const customizeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "customize",
  component: CustomizeRoute,
  validateSearch: (search: Record<string, unknown>): CustomizeSearch => ({
    ws: typeof search.ws === "number" ? search.ws
      : typeof search.ws === "string" ? Number(search.ws) || undefined
        : undefined,
    tab: typeof search.tab === "string" ? search.tab : undefined,
  }),
});

function WorkspaceView() {
  return <div className="absolute inset-0" />;
}

const workspaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "workspace/$workspaceId",
  component: WorkspaceView,
  validateSearch: (search: Record<string, unknown>): WorkspaceSearch => ({
    files: search.files === true || search.files === "true" ? true : undefined,
  }),
});

function MobileRoute() {
  const { workspaces, organizations, activeOrgId, setActiveOrgId, openTab, openFileTab, closeTab, tabsByWs } = useWorkspaces();
  const [selectedWsId, setSelectedWsId] = useState<number>(() => workspaces[0]?.id || 1);
  const navigate = useNavigate();

  useEffect(() => {
    if (workspaces.length > 0 && !workspaces.some((w) => w.id === selectedWsId)) {
      setSelectedWsId(workspaces[0].id);
    }
  }, [workspaces, selectedWsId]);

  return (
    <div className="absolute inset-0 bg-black">
      <MobileShell
        workspaces={workspaces}
        activeWorkspaceId={selectedWsId}
        organizations={organizations}
        activeOrgId={activeOrgId}
        onSelectOrg={setActiveOrgId}
        onSelectWorkspace={(wsId) => setSelectedWsId(wsId)}
        onToggleDesktopView={() => navigate({ to: "/" })}
        onOpenDesktopTab={(wsId, cli, customTabId, worktreePath, _projId, initialInput) => openTab(wsId, cli, customTabId, worktreePath, initialInput)}
        onOpenFileTab={openFileTab}
        onCloseDesktopTab={(wsId, sessId) => {
          const wsTabs = tabsByWs[wsId] ?? [];
          const matchingTab = wsTabs.find(
            (t) => t.id === sessId || t.id.endsWith(`:${sessId}`) || t.id.includes(sessId) || sessId.includes(t.id)
          );
          closeTab(wsId, matchingTab ? matchingTab.id : sessId);
        }}
      />
    </div>
  );
}

const mobileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "mobile",
  component: MobileRoute,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  inboxRoute,
  tasksRoute,
  automationsRoute,
  botsRoute,
  sessionsRoute,
  usageRoute,
  agentsRoute,
  customizeRoute,
  settingsRoute,
  workspaceRoute,
  mobileRoute,
]);

const getInitialPath = () => {
  if (typeof window === "undefined") return "/";
  const path = window.location.pathname || "/";
  const search = window.location.search || "";
  const hash = window.location.hash || "";
  const full = `${path}${search}${hash}`;
  return full.startsWith("/") ? full : "/";
};

export const router = createRouter({
  routeTree,
  history: createMemoryHistory({ initialEntries: [getInitialPath()] }),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
