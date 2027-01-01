/**
 * Workspace Context & Provider — Central state machine for workspaces and sessions
 * Manages active workspaces, multi-tab lifecycle, session restoration, default session routing,
 * and background agent state synchronization across the desktop runtime.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  api,
  CLI_PRESETS,
  getActiveRemoteHost,
  type Agent,
  type Organization,
  type SessionInfo,
  type SessionTab,
  type Workspace,
  type WorkspaceTrustInfo,
  type WorktreeItem,
} from "@/lib/api";
import { extractCleanResumeId } from "@/lib/utils";

export interface PendingNewAgent {
  agent: Agent;
  skills: string[];
}

interface WorkspaceContextValue {
  workspaces: Workspace[];
  organizations: Organization[];
  activeOrgId: number;
  setActiveOrgId: (id: number) => void;
  addOrganization: (name: string, orgId?: string | null) => Promise<void>;
  addWorkspace: (
    name: string,
    path: string,
    cli: string,
    targetOrgId?: number,
    targetCloudOrgId?: string | null,
    targetProjectId?: string | null,
  ) => Promise<Workspace>;
  openedIds: number[];
  tabsByWs: Record<number, SessionTab[]>;
  activeTabByWs: Record<number, string>;
  activeWorktreeByWs: Record<number, string | undefined>;
  visibleTabIdsByWs: Record<number, string[]>;
  setActiveWorktree: (workspaceId: number, worktreePath?: string) => void;
  switchWorktree: (workspaceId: number, worktreePath?: string, broadcast?: boolean) => void;
  liveSessions: Set<string>;
  sessionInfos: Map<string, SessionInfo>;
  addOpen: boolean;
  setAddOpen: (open: boolean) => void;
  pendingAgent: string | null;
  setPendingAgent: (id: string | null) => void;
  pendingNewAgent: PendingNewAgent | null;
  setPendingNewAgent: (a: PendingNewAgent | null) => void;
  pendingRepoImport: { repo: string; gitRef: string } | null;
  setPendingRepoImport: (r: { repo: string; gitRef: string } | null) => void;
  openWorkspace: (id: number, defaultCli: string, runMode?: string, worktreePath?: string | null) => void;
  openTab: (workspaceId: number, cli: string, customTabId?: string, worktreePath?: string | null, initialInput?: string) => void;
  openScriptTab: (workspaceId: number, label: string, script: string) => void;
  openResumeTab: (workspaceId: number, cli: string, resumeId: string, worktreePath?: string) => void;
  // Multi-session chat: each session (and the picker) is its own tab.
  // Picker tab id `{ws}:chat`; session tab `{ws}:chat:{sessionId}`; a fresh
  // draft `{ws}:chat:draft:{n}` until its first message creates a session.
  openChatPicker: (workspaceId: number, worktreePath?: string | null) => void;
  openChatSession: (workspaceId: number, sessionId: string, label?: string, worktreePath?: string | null) => void;
  newChatDraft: (workspaceId: number, worktreePath?: string | null) => void;
  setChatTabLabel: (workspaceId: number, tabId: string, label: string) => void;
  bindChatDraftToSession: (
    workspaceId: number,
    draftTabId: string,
    sessionId: string,
    label: string,
  ) => void;
  openFileTab: (workspaceId: number, relPath: string, worktreePath?: string) => void;
  openDiffTab: (workspaceId: number, relPath: string, staged?: boolean, worktreePath?: string) => void;
  setTabState: (workspaceId: number, tabId: string, state: Partial<SessionTab>) => void;
  closeTab: (workspaceId: number, tabId: string) => void;
  activateTab: (workspaceId: number, tabId: string) => void;
  removeWorkspace: (id: number) => Promise<void>;
  updateWorkspaceFields: (id: number, fields: Partial<Workspace>) => Promise<void>;
  setSessionState: (sessionId: string, live: boolean) => void;
  setSessionInfo: (sessionId: string, info: SessionInfo) => void;
  // Global worktree cache — loaded once per workspace, shared across sidebar and context
  worktreesByWs: Record<number, WorktreeItem[]>;
  loadWorktrees: (workspaceId: number, force?: boolean) => Promise<void>;
}

export function normalizePath(p?: string | null): string {
  if (!p) return "";
  return p.replace(/[/\\]+$/, "").toLowerCase();
}

export function resolveWorktreeScope(
  worktreePath?: string | null,
  workspacePath?: string | null,
): string | undefined {
  if (!worktreePath) return undefined;
  const norm = normalizePath(worktreePath);
  if (!norm || norm === "main") return undefined;
  if (workspacePath && norm === normalizePath(workspacePath)) return undefined;
  return worktreePath;
}

export function isSameScope(
  tabWorktreePath?: string | null,
  activeWorktreePath?: string | null,
  workspacePath?: string | null,
): boolean {
  const tabScope = resolveWorktreeScope(tabWorktreePath, workspacePath);
  const activeScope = resolveWorktreeScope(activeWorktreePath, workspacePath);

  if (tabScope === undefined && activeScope === undefined) {
    return true;
  }
  if (tabScope === undefined || activeScope === undefined) {
    return false;
  }
  return normalizePath(tabScope) === normalizePath(activeScope);
}

export function resolveValidRunnerCli(cli?: string | null): string {
  if (!cli || cli === "file" || cli === "diff" || cli === "browser") {
    return "claude";
  }
  return cli;
}

export function getScopeKey(workspaceId: number, worktreePath?: string | null, workspacePath?: string | null): string {
  const scope = resolveWorktreeScope(worktreePath, workspacePath);
  if (!scope) {
    return `${workspaceId}:main`;
  }
  return `${workspaceId}:wt:${normalizePath(scope)}`;
}

const cliLabel = (cli: string) =>
  CLI_PRESETS.find((p) => p.id === cli)?.label ?? cli;

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function getInitialOrgId(): number {
  if (typeof window !== "undefined") {
    // 1. Check window URL query params first (?org=...)
    const params = new URLSearchParams(window.location.search);
    const orgParam = params.get("org");
    if (orgParam) {
      const num = Number(orgParam);
      if (!isNaN(num) && num > 0) {
        sessionStorage.setItem("superconsole-window-org", String(num));
        return num;
      }
      sessionStorage.setItem("superconsole-window-org-slug", orgParam);
    }

    // 2. Check window-scoped sessionStorage
    const sessionOrg = sessionStorage.getItem("superconsole-window-org");
    if (sessionOrg) {
      const num = Number(sessionOrg);
      if (!isNaN(num) && num > 0) {
        return num;
      }
    }

    // 3. Fallback to localStorage
    const saved = localStorage.getItem("superconsole-org");
    if (saved) {
      const num = Number(saved);
      if (!isNaN(num) && num > 0) {
        return num;
      }
    }
  }
  return 1;
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeOrgId, setActiveOrgIdState] = useState<number>(getInitialOrgId);
  const [openedIds, setOpenedIds] = useState<number[]>([]);
  const [tabsByWs, setTabsByWs] = useState<Record<number, SessionTab[]>>({});
  const tabsByWsRef = useRef<Record<number, SessionTab[]>>({});
  tabsByWsRef.current = tabsByWs;
  const [activeTabByWs, setActiveTabByWs] = useState<Record<number, string>>({});
  const activeTabByWsRef = useRef<Record<number, string>>({});
  activeTabByWsRef.current = activeTabByWs;
  const [activeWorktreeByWs, setActiveWorktreeByWs] = useState<Record<number, string | undefined>>({});
  const activeWorktreeByWsRef = useRef<Record<number, string | undefined>>({});
  activeWorktreeByWsRef.current = activeWorktreeByWs;
  const activeTabByScopeRef = useRef<Record<string, string>>({});
  // Explicit list of visible tab IDs per workspace for the current scope.
  // Set by switchWorktree/openWorkspace — no filter math needed in the render.
  const [visibleTabIdsByWs, setVisibleTabIdsByWs] = useState<Record<number, string[]>>({});

  // Helper: recompute and persist visible tab IDs for a workspace+scope.
  // Call after any operation that changes tabsByWs or activeWorktreeByWs.
  const updateVisibleTabs = useCallback(
    (workspaceId: number, tabs: SessionTab[], activeWorktree: string | undefined, wsPath: string | undefined) => {
      const visible = tabs
        .filter((t) => isSameScope(t.worktreePath, activeWorktree, wsPath))
        .map((t) => t.id);
      setVisibleTabIdsByWs((prev) => {
        const cur = prev[workspaceId];
        if (cur && cur.length === visible.length && cur.every((id, i) => id === visible[i])) return prev;
        return { ...prev, [workspaceId]: visible };
      });
    },
    [],
  );

  const setActiveWorktree = useCallback((workspaceId: number, worktreePath?: string) => {
    activeWorktreeByWsRef.current[workspaceId] = worktreePath;
    setActiveWorktreeByWs((prev) => ({ ...prev, [workspaceId]: worktreePath }));
  }, []);
  const [liveSessions, setLiveSessions] = useState<Set<string>>(new Set());
  const [sessionInfos, setSessionInfos] = useState<Map<string, SessionInfo>>(new Map());
  const [addOpen, setAddOpen] = useState(false);
  const [pendingAgent, setPendingAgent] = useState<string | null>(null);
  const [pendingNewAgent, setPendingNewAgent] = useState<PendingNewAgent | null>(null);
  const [pendingRepoImport, setPendingRepoImport] = useState<{
    repo: string;
    gitRef: string;
  } | null>(null);
  const [trustPrompt, setTrustPrompt] = useState<{
    info: WorkspaceTrustInfo;
    pendingAction?: () => void;
    error?: string;
  } | null>(null);
  const [trustApproving, setTrustApproving] = useState(false);

  // Global worktree cache — persists across sidebar opens, enables instant switching
  const [worktreesByWs, setWorktreesByWs] = useState<Record<number, WorktreeItem[]>>({});
  const worktreesByWsRef = useRef<Record<number, WorktreeItem[]>>({});
  worktreesByWsRef.current = worktreesByWs;
  const worktreeFetchInFlight = useRef<Record<number, boolean>>({});

  const loadWorktrees = useCallback(async (workspaceId: number, force = false) => {
    if (worktreeFetchInFlight.current[workspaceId]) return;
    if (!force && worktreesByWsRef.current[workspaceId]?.length) return;
    worktreeFetchInFlight.current[workspaceId] = true;
    try {
      const list = await api.gitWorktreeList(workspaceId);
      worktreesByWsRef.current[workspaceId] = list;
      setWorktreesByWs((prev) => ({ ...prev, [workspaceId]: list }));
    } catch {
      /* ignore \u2014 sidebar shows loading state */
    } finally {
      worktreeFetchInFlight.current[workspaceId] = false;
    }
  }, []);

  useEffect(() => {
    api.listWorkspaces().then(setWorkspaces).catch(console.error);
    api.listOrganizations().then((orgList) => {
      setOrganizations(orgList);
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const orgParam = params.get("org") || sessionStorage.getItem("superconsole-window-org-slug");
        if (orgParam) {
          const matched = orgList.find(
            (o) => String(o.id) === orgParam || o.org_id === orgParam
          );
          if (matched) {
            setActiveOrgIdState(matched.id);
            sessionStorage.setItem("superconsole-window-org", String(matched.id));
          }
        }
      }
    }).catch(console.error);
  }, []);

  const setActiveOrgId = useCallback((id: number) => {
    setActiveOrgIdState(id);
    if (typeof window !== "undefined") {
      sessionStorage.setItem("superconsole-window-org", String(id));
      localStorage.setItem("superconsole-org", String(id));
    }
  }, []);

  const addOrganization = useCallback(async (name: string, orgId?: string | null) => {
    const org = await api.addOrganization(name, orgId);
    setOrganizations((prev) => [...prev, org].sort((a, b) => a.name.localeCompare(b.name)));
    setActiveOrgIdState(org.id);
    if (typeof window !== "undefined") {
      sessionStorage.setItem("superconsole-window-org", String(org.id));
      localStorage.setItem("superconsole-org", String(org.id));
    }
  }, []);

  // Register this window's active organization with Tauri so remote events target this window
  const lastRegisteredOrgRef = useRef<string | null>(null);
  useEffect(() => {
    if (activeOrgId) {
      const org = organizations.find((o) => o.id === activeOrgId);
      const orgKey = org?.org_id || String(activeOrgId);
      if (lastRegisteredOrgRef.current !== orgKey) {
        lastRegisteredOrgRef.current = orgKey;
        api.registerWindowOrg(orgKey).catch(() => {});
        if (org?.id) {
          api.registerWindowOrg(String(org.id)).catch(() => {});
        }
      }
    }
  }, [activeOrgId, organizations]);

  const openTab = useCallback((workspaceId: number, cli: string, customTabId?: string, worktreePath?: string | null, initialInput?: string) => {
    const isChat = cli === "chat" || cli === "native-chat";
    const ws = workspaces.find((w) => w.id === workspaceId);
    const resolvedWorktree = resolveWorktreeScope(
      worktreePath !== undefined ? worktreePath : activeWorktreeByWsRef.current[workspaceId],
      ws?.path,
    );

    let tabId = customTabId;
    if (!tabId) {
      if (isChat) {
        tabId = resolvedWorktree
          ? `${workspaceId}:chat:picker:${Date.now()}`
          : `${workspaceId}:chat`;
      } else {
        tabId = `${workspaceId}:${cli}-${Date.now()}`;
      }
    }

    setOpenedIds((ids) => (ids.includes(workspaceId) ? ids : [...ids, workspaceId]));

    const existingTabs = tabsByWsRef.current[workspaceId] ?? [];
    let updatedTabs = existingTabs;

    if (!existingTabs.some((t) => t.id === tabId)) {
      if (isChat) {
        const isDraft = tabId.includes(":draft:");
        const isPicker = tabId === `${workspaceId}:chat` || tabId.startsWith(`${workspaceId}:chat:picker`);
        const label = isPicker ? "Chats" : isDraft ? "New chat" : "Chat";
        const tab: SessionTab = {
          id: tabId,
          cli: "chat",
          label,
          worktreePath: resolvedWorktree,
        };
        updatedTabs = [...existingTabs, tab];
      } else if (cli === "file") {
        const fileRel = customTabId?.includes(":file:")
          ? customTabId.split(":file:").slice(1).join(":file:")
          : undefined;
        const tab: SessionTab = {
          id: tabId,
          cli: "file",
          label: (fileRel || "").split("/").pop() || fileRel || "File",
          relPath: fileRel || "",
          preview: true,
          dirty: false,
          worktreePath: resolvedWorktree,
        };
        updatedTabs = [...existingTabs, tab];
      } else {
        const cliCount = existingTabs.filter((t) => t.cli === cli && isSameScope(t.worktreePath, resolvedWorktree, ws?.path)).length;
        const n = cliCount + 1;
        const baseLabel = cli === "shell" ? "Terminal" : cliLabel(cli);
        const tab: SessionTab = {
          id: tabId,
          cli,
          label: n === 1 ? baseLabel : `${baseLabel} ${n}`,
          worktreePath: resolvedWorktree,
          initialInput,
        };
        updatedTabs = [...existingTabs, tab];
      }
    } else if (initialInput) {
      // Tab is already open: forward initial input directly to session!
      api.writeSession(tabId, initialInput + "\r").catch(() => {});
    }

    tabsByWsRef.current[workspaceId] = updatedTabs;
    setTabsByWs((prev) => ({ ...prev, [workspaceId]: updatedTabs }));

    if (cli !== "shell" && !isChat && cli !== "file" && cli !== "browser" && cli !== "diff") {
      api.updateWorkspaceCli(workspaceId, cli).catch(() => {});
      setWorkspaces((ws) =>
        ws.map((w) => (w.id === workspaceId ? { ...w, cli } : w)),
      );
    }

    activeTabByWsRef.current[workspaceId] = tabId;
    setActiveTabByWs((a) => ({ ...a, [workspaceId]: tabId }));
    activeWorktreeByWsRef.current[workspaceId] = resolvedWorktree;
    setActiveWorktreeByWs((prev) => ({ ...prev, [workspaceId]: resolvedWorktree }));
    const scopeKey = getScopeKey(workspaceId, resolvedWorktree, ws?.path);
    activeTabByScopeRef.current[scopeKey] = tabId;
    updateVisibleTabs(workspaceId, updatedTabs, resolvedWorktree, ws?.path);
  }, [workspaces, updateVisibleTabs]);

  const openResumeTab = useCallback(
    (workspaceId: number, cli: string, resumeId: string, worktreePath?: string) => {
      setOpenedIds((ids) => (ids.includes(workspaceId) ? ids : [...ids, workspaceId]));

      const ws = workspaces.find((w) => w.id === workspaceId);
      const cleanId = extractCleanResumeId(resumeId) || resumeId;
      const resolvedWt = resolveWorktreeScope(
        worktreePath !== undefined ? worktreePath : activeWorktreeByWsRef.current[workspaceId],
        ws?.path,
      );

      // 1. Check if a tab for this session / resumeId is already open in this workspace:
      const existingTabs = tabsByWsRef.current[workspaceId] ?? [];
      const openTab = existingTabs.find(
        (t) =>
          t.resumeId === cleanId ||
          t.resumeId === resumeId ||
          t.id === cleanId ||
          t.id === resumeId ||
          (cleanId && t.id.includes(cleanId))
      );

      if (openTab) {
        // Tab is already open! Switch to it rather than duplicating
        activeTabByWsRef.current[workspaceId] = openTab.id;
        setActiveTabByWs((a) => ({ ...a, [workspaceId]: openTab.id }));
        activeWorktreeByWsRef.current[workspaceId] = openTab.worktreePath;
        setActiveWorktreeByWs((prev) => ({ ...prev, [workspaceId]: openTab.worktreePath }));
        const scopeKey = getScopeKey(workspaceId, openTab.worktreePath, ws?.path);
        activeTabByScopeRef.current[scopeKey] = openTab.id;
        return;
      }

      // 2. Open tab with a deterministic ID tied to the session
      const id = `${workspaceId}:${cli}:resume:${cleanId}`;
      const nextTabs = [
        ...existingTabs,
        {
          id,
          cli,
          label: `${cliLabel(cli)} (resumed)`,
          resumeId: cleanId,
          worktreePath: resolvedWt,
        },
      ];
      tabsByWsRef.current[workspaceId] = nextTabs;
      setTabsByWs((prev) => ({ ...prev, [workspaceId]: nextTabs }));
      activeTabByWsRef.current[workspaceId] = id;
      setActiveTabByWs((a) => ({ ...a, [workspaceId]: id }));
      activeWorktreeByWsRef.current[workspaceId] = resolvedWt;
      setActiveWorktreeByWs((prev) => ({ ...prev, [workspaceId]: resolvedWt }));
      const scopeKey = getScopeKey(workspaceId, resolvedWt, ws?.path);
      activeTabByScopeRef.current[scopeKey] = id;
      updateVisibleTabs(workspaceId, nextTabs, resolvedWt, ws?.path);
    },
    [workspaces, updateVisibleTabs],
  );

  const activateTab = useCallback((workspaceId: number, tabId: string) => {
    activeTabByWsRef.current[workspaceId] = tabId;
    setActiveTabByWs((a) => ({ ...a, [workspaceId]: tabId }));
    // Update the per-scope memory ref so switchWorktree can restore this tab when coming back.
    // This is a ref-only update — no state mutation, no re-render.
    const ws = workspaces.find((w) => w.id === workspaceId);
    const tabs = tabsByWsRef.current[workspaceId] ?? [];
    const target = tabs.find((t) => t.id === tabId);
    if (target) {
      const scopeKey = getScopeKey(workspaceId, target.worktreePath, ws?.path);
      activeTabByScopeRef.current[scopeKey] = tabId;
    }
  }, [workspaces]);

  const openChatPicker = useCallback(
    (workspaceId: number, worktreePath?: string | null) => {
      const ws = workspaces.find((w) => w.id === workspaceId);
      const resolvedWt = resolveWorktreeScope(
        worktreePath !== undefined ? worktreePath : activeWorktreeByWsRef.current[workspaceId],
        ws?.path,
      );
      setOpenedIds((ids) => (ids.includes(workspaceId) ? ids : [...ids, workspaceId]));

      const allTabs = tabsByWsRef.current[workspaceId] ?? [];
      const existingPicker = allTabs.find(
        (t) =>
          t.cli === "chat" &&
          (t.id === `${workspaceId}:chat` || t.id.startsWith(`${workspaceId}:chat:picker`)) &&
          isSameScope(t.worktreePath, resolvedWt, ws?.path),
      );

      if (existingPicker) {
        activateTab(workspaceId, existingPicker.id);
        return;
      }

      openTab(workspaceId, "chat", undefined, resolvedWt);
    },
    [workspaces, activateTab, openTab],
  );

  const activateOrAddChatTab = useCallback(
    (workspaceId: number, tab: SessionTab) => {
      setOpenedIds((ids) => (ids.includes(workspaceId) ? ids : [...ids, workspaceId]));
      const ws = workspaces.find((w) => w.id === workspaceId);
      const resolvedWt = resolveWorktreeScope(tab.worktreePath, ws?.path);
      const normalizedTab: SessionTab = { ...tab, worktreePath: resolvedWt };

      const currentTabs = tabsByWsRef.current[workspaceId] ?? [];
      const alreadyExists = currentTabs.some((t) => t.id === normalizedTab.id);
      const updatedTabs = alreadyExists ? currentTabs : [...currentTabs, normalizedTab];

      tabsByWsRef.current[workspaceId] = updatedTabs;
      setTabsByWs((prev) => ({
        ...prev,
        [workspaceId]: updatedTabs,
      }));

      activeTabByWsRef.current[workspaceId] = normalizedTab.id;
      setActiveTabByWs((a) => (a[workspaceId] === normalizedTab.id ? a : { ...a, [workspaceId]: normalizedTab.id }));

      activeWorktreeByWsRef.current[workspaceId] = resolvedWt;
      setActiveWorktreeByWs((prev) =>
        normalizePath(prev[workspaceId]) === normalizePath(resolvedWt)
          ? prev
          : { ...prev, [workspaceId]: resolvedWt },
      );

      const scopeKey = getScopeKey(workspaceId, resolvedWt, ws?.path);
      activeTabByScopeRef.current[scopeKey] = normalizedTab.id;
      updateVisibleTabs(workspaceId, updatedTabs, resolvedWt, ws?.path);
    },
    [workspaces, updateVisibleTabs],
  );

  const openChatSession = useCallback(
    (workspaceId: number, sessionId: string, label?: string, worktreePath?: string | null) => {
      const ws = workspaces.find((w) => w.id === workspaceId);
      const resolvedWt = resolveWorktreeScope(
        worktreePath !== undefined ? worktreePath : activeWorktreeByWsRef.current[workspaceId],
        ws?.path,
      );
      activateOrAddChatTab(workspaceId, {
        id: `${workspaceId}:chat:${sessionId}`,
        cli: "chat",
        label: label?.trim() || "Chat",
        worktreePath: resolvedWt,
      });
    },
    [workspaces, activateOrAddChatTab],
  );

  // Always open a fresh draft tab so a new chat never shows a prior
  // conversation, even if an earlier draft is still pending a reply.
  const newChatDraft = useCallback(
    (workspaceId: number, worktreePath?: string | null) => {
      const ws = workspaces.find((w) => w.id === workspaceId);
      const resolvedWt = resolveWorktreeScope(
        worktreePath !== undefined ? worktreePath : activeWorktreeByWsRef.current[workspaceId],
        ws?.path,
      );
      activateOrAddChatTab(workspaceId, {
        id: `${workspaceId}:chat:draft:${Date.now()}`,
        cli: "chat",
        label: "New chat",
        worktreePath: resolvedWt,
      });
    },
    [workspaces, activateOrAddChatTab],
  );

  const setChatTabLabel = useCallback(
    (workspaceId: number, tabId: string, label: string) => {
      const next = label.trim() || "Chat";
      setTabsByWs((prev) => {
        const tabs = prev[workspaceId] ?? [];
        return {
          ...prev,
          [workspaceId]: tabs.map((t) => (t.id === tabId ? { ...t, label: next } : t)),
        };
      });
    },
    [],
  );

  // Once a draft's first message creates a real session, rebrand the tab so it
  // dedupes with reopens and shows the chat title.
  const bindChatDraftToSession = useCallback(
    (workspaceId: number, draftTabId: string, sessionId: string, label: string) => {
      const newId = `${workspaceId}:chat:${sessionId}`;
      const prevTabs = tabsByWsRef.current[workspaceId] ?? [];
      const nextTabs = prevTabs.map((t) =>
        t.id === draftTabId ? { ...t, id: newId, label: label.trim() || "Chat" } : t,
      );
      tabsByWsRef.current[workspaceId] = nextTabs;
      setTabsByWs((prev) => {
        const tabs = prev[workspaceId] ?? [];
        const next = tabs.map((t) =>
          t.id === draftTabId ? { ...t, id: newId, label: label.trim() || "Chat" } : t,
        );
        return { ...prev, [workspaceId]: next };
      });
      activeTabByWsRef.current[workspaceId] = newId;
      setActiveTabByWs((a) =>
        a[workspaceId] === draftTabId ? { ...a, [workspaceId]: newId } : a,
      );
      // Also update visibleTabIdsByWs so the router's activeTabs filter includes the new session id.
      // Without this the router sees activeTabId = newId but visibleTabIds still has draftTabId
      // → activeTab not found → falls back to first tab → looks like the tab "closed".
      setVisibleTabIdsByWs((prev) => {
        const ids = prev[workspaceId] ?? [];
        const updated = ids.map((id) => (id === draftTabId ? newId : id));
        return { ...prev, [workspaceId]: updated };
      });
    },
    [],
  );

  const openFileTab = useCallback((workspaceId: number, relPath: string, worktreePath?: string) => {
    setOpenedIds((ids) => (ids.includes(workspaceId) ? ids : [...ids, workspaceId]));
    const ws = workspaces.find((w) => w.id === workspaceId);
    const resolvedWt = resolveWorktreeScope(
      worktreePath !== undefined ? worktreePath : activeWorktreeByWsRef.current[workspaceId],
      ws?.path,
    );
    const scopeKey = getScopeKey(workspaceId, resolvedWt, ws?.path);
    const tabId = `${workspaceId}:file:${relPath}`;

    const tabs = tabsByWsRef.current[workspaceId] ?? [];
    let updatedTabs = tabs;
    const existingIdx = tabs.findIndex(
      (t) => t.cli === "file" && t.relPath === relPath && isSameScope(t.worktreePath, resolvedWt, ws?.path),
    );

    if (existingIdx === -1) {
      const newTab: SessionTab = {
        id: tabId,
        cli: "file",
        label: (relPath || "").split("/").pop() || relPath || "File",
        relPath: relPath || "",
        preview: true,
        dirty: false,
        worktreePath: resolvedWt,
      };

      const previewIdx = tabs.findIndex(
        (t) => t.cli === "file" && t.preview && !t.dirty && isSameScope(t.worktreePath, resolvedWt, ws?.path),
      );
      if (previewIdx !== -1) {
        const next = [...tabs];
        next[previewIdx] = newTab;
        updatedTabs = next;
      } else {
        updatedTabs = [...tabs, newTab];
      }
    }

    tabsByWsRef.current[workspaceId] = updatedTabs;
    setTabsByWs((prev) => ({ ...prev, [workspaceId]: updatedTabs }));

    activeTabByWsRef.current[workspaceId] = tabId;
    activeTabByScopeRef.current[scopeKey] = tabId;
    setActiveTabByWs((a) => ({ ...a, [workspaceId]: tabId }));
    updateVisibleTabs(workspaceId, updatedTabs, resolvedWt, ws?.path);
  }, [workspaces, updateVisibleTabs]);

  const openDiffTab = useCallback((workspaceId: number, relPath: string, staged?: boolean, worktreePath?: string) => {
    setOpenedIds((ids) => (ids.includes(workspaceId) ? ids : [...ids, workspaceId]));
    const ws = workspaces.find((w) => w.id === workspaceId);
    const resolvedWt = resolveWorktreeScope(
      worktreePath !== undefined ? worktreePath : activeWorktreeByWsRef.current[workspaceId],
      ws?.path,
    );
    const scopeKey = getScopeKey(workspaceId, resolvedWt, ws?.path);
    const tabId = `${workspaceId}:diff:${relPath}${staged ? ":staged" : ""}`;

    const tabs = tabsByWsRef.current[workspaceId] ?? [];
    let updatedTabs = tabs;
    const existingIdx = tabs.findIndex(
      (t) => t.cli === "diff" && t.relPath === relPath && !!t.staged === !!staged && isSameScope(t.worktreePath, resolvedWt, ws?.path),
    );

    if (existingIdx === -1) {
      const fileName = (relPath || "").split("/").pop() || relPath || "Diff";
      const newTab: SessionTab = {
        id: tabId,
        cli: "diff",
        label: `${fileName} (diff${staged ? ": staged" : ""})`,
        relPath: relPath || "",
        staged: !!staged,
        preview: true,
        dirty: false,
        worktreePath: resolvedWt,
      };

      const previewIdx = tabs.findIndex(
        (t) => (t.cli === "file" || t.cli === "diff") && t.preview && !t.dirty && isSameScope(t.worktreePath, resolvedWt, ws?.path),
      );
      if (previewIdx !== -1) {
        const next = [...tabs];
        next[previewIdx] = newTab;
        updatedTabs = next;
      } else {
        updatedTabs = [...tabs, newTab];
      }
    }

    tabsByWsRef.current[workspaceId] = updatedTabs;
    setTabsByWs((prev) => ({ ...prev, [workspaceId]: updatedTabs }));

    activeTabByWsRef.current[workspaceId] = tabId;
    activeTabByScopeRef.current[scopeKey] = tabId;
    setActiveTabByWs((a) => ({ ...a, [workspaceId]: tabId }));
    updateVisibleTabs(workspaceId, updatedTabs, resolvedWt, ws?.path);
  }, [workspaces, updateVisibleTabs]);

  const setTabState = useCallback((workspaceId: number, tabId: string, state: Partial<SessionTab>) => {
    setTabsByWs((prev) => {
      const tabs = prev[workspaceId];
      if (!tabs) return prev;
      return {
        ...prev,
        [workspaceId]: tabs.map((t) => (t.id === tabId ? { ...t, ...state } : t)),
      };
    });
  }, []);

  const switchWorktree = useCallback(
    (workspaceId: number, targetWorktreePath?: string, broadcast = true) => {
      setOpenedIds((ids) => (ids.includes(workspaceId) ? ids : [...ids, workspaceId]));

      const ws = workspaces.find((w) => w.id === workspaceId);
      const resolvedTarget = resolveWorktreeScope(targetWorktreePath, ws?.path);

      const currentActive = resolveWorktreeScope(activeWorktreeByWsRef.current[workspaceId], ws?.path);
      const isAlreadyActive = normalizePath(currentActive) === normalizePath(resolvedTarget);

      // Save the current active tab to the current scope's ref BEFORE switching.
      // This way switching back to this worktree restores where you left off.
      const currentScopeKey = getScopeKey(workspaceId, currentActive, ws?.path);
      const currentTabId = activeTabByWsRef.current[workspaceId];
      if (currentTabId) {
        activeTabByScopeRef.current[currentScopeKey] = currentTabId;
      }

      // 1. Update active worktree in memory
      activeWorktreeByWsRef.current[workspaceId] = resolvedTarget;
      setActiveWorktreeByWs((prev) => {
        if (normalizePath(prev[workspaceId]) === normalizePath(resolvedTarget)) return prev;
        return { ...prev, [workspaceId]: resolvedTarget };
      });

      // Broadcast to other windows/devices ONLY if scope changed and broadcast is requested
      if (!isAlreadyActive && broadcast) {
        api.remoteSwitchWorktree(workspaceId, resolvedTarget).catch(() => {});
      }

      // 2. Find tabs belonging to this scope
      const allTabs = tabsByWsRef.current[workspaceId] ?? [];
      const scopeTabs = allTabs.filter((t) =>
        isSameScope(t.worktreePath, resolvedTarget, ws?.path)
      );

      const scopeKey = getScopeKey(workspaceId, resolvedTarget, ws?.path);

      if (scopeTabs.length > 0) {
        const rememberedTabId = activeTabByScopeRef.current[scopeKey];
        const stillExists = rememberedTabId && scopeTabs.some((t) => t.id === rememberedTabId);
        const tabIdToActivate = stillExists ? rememberedTabId : scopeTabs[scopeTabs.length - 1].id;
        activeTabByScopeRef.current[scopeKey] = tabIdToActivate;
        activeTabByWsRef.current[workspaceId] = tabIdToActivate;
        setVisibleTabIdsByWs((prev) => ({ ...prev, [workspaceId]: scopeTabs.map((t) => t.id) }));
        setActiveTabByWs((prev) => (prev[workspaceId] === tabIdToActivate ? prev : { ...prev, [workspaceId]: tabIdToActivate }));
      } else {
        // 3. This scope has NO tabs open yet! Initialize the default tab in this scope!
        const isChat = ws?.default_run_mode === "chat" || ws?.default_cli === "chat";
        if (isChat) {
          activateOrAddChatTab(workspaceId, {
            id: `${workspaceId}:chat:draft:${Date.now()}`,
            cli: "chat",
            label: "New chat",
            worktreePath: resolvedTarget,
          });
        } else {
          const runner = resolveValidRunnerCli(ws?.default_cli || ws?.cli);
          const tabId = `${workspaceId}:${runner}-${Date.now()}`;
          const baseLabel = runner === "shell" ? "Terminal" : cliLabel(runner);
          const newTab: SessionTab = {
            id: tabId,
            cli: runner,
            label: baseLabel,
            worktreePath: resolvedTarget,
          };
          const nextTabs = [...allTabs, newTab];
          tabsByWsRef.current[workspaceId] = nextTabs;
          setTabsByWs((prev) => ({
            ...prev,
            [workspaceId]: nextTabs,
          }));
          activeTabByWsRef.current[workspaceId] = tabId;
          activeTabByScopeRef.current[scopeKey] = tabId;
          setVisibleTabIdsByWs((prev) => ({ ...prev, [workspaceId]: [tabId] }));
          setActiveTabByWs((prev) => ({ ...prev, [workspaceId]: tabId }));
        }
      }
    },
    [workspaces, activateOrAddChatTab],
  );

  const openWorkspace = useCallback(
    (id: number, defaultCli: string, runMode?: string, worktreePath?: string | null) => {
      setOpenedIds((ids) => (ids.includes(id) ? ids : [...ids, id]));

      const ws = workspaces.find((w) => w.id === id);
      const isLocalMobile =
        typeof document !== "undefined" &&
        document.documentElement.classList.contains("is-real-mobile") &&
        !getActiveRemoteHost();
      const isChat = isLocalMobile || runMode === "chat" || defaultCli === "chat";
      const targetCli = isChat ? "chat" : resolveValidRunnerCli(defaultCli || "claude");

      const tabs = tabsByWsRef.current[id] ?? [];
      // null = explicitly navigate to main (ignore last-active worktree)
      // undefined = restore last-active worktree (normal open)
      // string = specific worktree path
      const rawScope = worktreePath === null
        ? undefined  // main
        : worktreePath !== undefined
          ? worktreePath
          : activeWorktreeByWsRef.current[id]; // restore last
      const resolvedTarget = resolveWorktreeScope(rawScope, ws?.path);

      // Save current active tab to current scope ref before switching scope.
      // This lets back-and-forth switching restore exactly where you left off.
      const currentScopeForSave = resolveWorktreeScope(activeWorktreeByWsRef.current[id], ws?.path);
      const currentTabForSave = activeTabByWsRef.current[id];
      if (currentTabForSave) {
        const currentScopeKeyForSave = getScopeKey(id, currentScopeForSave, ws?.path);
        activeTabByScopeRef.current[currentScopeKeyForSave] = currentTabForSave;
      }

      const scopeTabs = tabs.filter((t) => isSameScope(t.worktreePath, resolvedTarget, ws?.path));

      let tabIdToActivate = "";
      let updatedTabs = tabs;

      if (scopeTabs.length > 0) {
        const scopeKey = getScopeKey(id, resolvedTarget, ws?.path);
        const rememberedTabId = activeTabByScopeRef.current[scopeKey];
        const activeTabStillExists = rememberedTabId && scopeTabs.some((t) => t.id === rememberedTabId);
        tabIdToActivate = activeTabStillExists ? rememberedTabId : scopeTabs[scopeTabs.length - 1].id;
      } else {
        // Only start default run session when scope has 0 tabs:
        if (isChat) {
          tabIdToActivate = resolvedTarget ? `${id}:chat:picker:${Date.now()}` : `${id}:chat`;
          updatedTabs = [...tabs, { id: tabIdToActivate, cli: "chat", label: "Chats", worktreePath: resolvedTarget }];
        } else {
          tabIdToActivate = `${id}:${targetCli}-${Date.now()}`;
          updatedTabs = [...tabs, { id: tabIdToActivate, cli: targetCli, label: cliLabel(targetCli), worktreePath: resolvedTarget }];
        }
      }

      const scopeKey = getScopeKey(id, resolvedTarget, ws?.path);
      activeTabByScopeRef.current[scopeKey] = tabIdToActivate;
      activeTabByWsRef.current[id] = tabIdToActivate;
      activeWorktreeByWsRef.current[id] = resolvedTarget;
      tabsByWsRef.current[id] = updatedTabs;

      setTabsByWs((prev) => ({ ...prev, [id]: updatedTabs }));
      setActiveTabByWs((a) => ({ ...a, [id]: tabIdToActivate }));
      setActiveWorktreeByWs((wts) => ({ ...wts, [id]: resolvedTarget }));
      // Compute scope-visible tabs and store explicitly — read in router without any filter math.
      const scopeVisible = updatedTabs.filter((t) => isSameScope(t.worktreePath, resolvedTarget, ws?.path));
      setVisibleTabIdsByWs((prev) => ({ ...prev, [id]: scopeVisible.map((t) => t.id) }));

      // P4-01 / P5-05: Prompt Workspace Trust when untrusted workspace has hooks, project MCPs, or scripts (or hashes changed).
      api
        .getWorkspaceTrustInfo(id)
        .then((info) => {
          if (
            info.requiresReapproval &&
            (info.hooks.length > 0 ||
              info.mcpServers.length > 0 ||
              Boolean(info.scriptSetup) ||
              Boolean(info.scriptRun) ||
              Boolean(info.scriptTeardown))
          ) {
            setTrustPrompt((cur) => cur ?? { info });
          }
        })
        .catch(() => {});
    },
    [workspaces],
  );

  const openScriptTab = useCallback(
    (workspaceId: number, label: string, script: string) => {
      const launchTab = () => {
        setOpenedIds((ids) => (ids.includes(workspaceId) ? ids : [...ids, workspaceId]));
        const ws = workspaces.find((w) => w.id === workspaceId);
        const resolvedWt = resolveWorktreeScope(activeWorktreeByWsRef.current[workspaceId], ws?.path);
        const tab: SessionTab = {
          id: `${workspaceId}:script:${Date.now()}`,
          cli: "shell",
          label,
          initialInput: script,
          worktreePath: resolvedWt,
        };
        const nextTabs = [...(tabsByWsRef.current[workspaceId] ?? []), tab];
        tabsByWsRef.current[workspaceId] = nextTabs;
        setTabsByWs((prev) => ({ ...prev, [workspaceId]: nextTabs }));
        activeTabByWsRef.current[workspaceId] = tab.id;
        setActiveTabByWs((a) => ({ ...a, [workspaceId]: tab.id }));
      };

      // P4-01 / P5-05: Check Workspace Trust + SHA-256 hash approval before executing setup/run/teardown scripts (fail closed)
      const isConfiguredScript = workspaces.some(
        (w) =>
          w.id === workspaceId &&
          ((w.script_setup?.trim() && script.trim() === w.script_setup.trim()) ||
            (w.script_run?.trim() && script.trim() === w.script_run.trim()) ||
            (w.script_teardown?.trim() && script.trim() === w.script_teardown.trim())),
      );
      api
        .getWorkspaceTrustInfo(workspaceId)
        .then((info) => {
          if (info.requiresReapproval && (isConfiguredScript || Object.keys(info.currentHashes).length > 0)) {
            setTrustPrompt({ info, pendingAction: launchTab });
          } else {
            launchTab();
          }
        })
        .catch((err) => {
          console.error("Blocked script launch because Workspace Trust check failed:", err);
        });
    },
    [workspaces],
  );

  const closeTab = useCallback((workspaceId: number, tabId: string) => {
    api.stopSession(tabId).catch(() => {});
    const ws = workspaces.find((w) => w.id === workspaceId);
    const tabs = tabsByWsRef.current[workspaceId] ?? [];
    const closingTab = tabs.find((t) => t.id === tabId);
    const remainingTabs = tabs.filter((t) => t.id !== tabId);
    tabsByWsRef.current[workspaceId] = remainingTabs;

    setTabsByWs((prev) => ({ ...prev, [workspaceId]: remainingTabs }));

    if (activeTabByWsRef.current[workspaceId] === tabId) {
      const scopeTabs = remainingTabs.filter((t) =>
        isSameScope(t.worktreePath, closingTab?.worktreePath, ws?.path)
      );
      if (scopeTabs.length > 0) {
        const nextTab = scopeTabs[scopeTabs.length - 1];
        activeTabByWsRef.current[workspaceId] = nextTab.id;
        const scopeKey = getScopeKey(workspaceId, closingTab?.worktreePath, ws?.path);
        activeTabByScopeRef.current[scopeKey] = nextTab.id;
        setActiveTabByWs((a) => ({ ...a, [workspaceId]: nextTab.id }));
      } else {
        const isChat = ws?.default_run_mode === "chat" || ws?.default_cli === "chat";
        const runner = resolveValidRunnerCli(ws?.default_cli || ws?.cli);
        const newTabId = isChat
          ? (closingTab?.worktreePath ? `${workspaceId}:chat:picker:${Date.now()}` : `${workspaceId}:chat`)
          : `${workspaceId}:${runner}-${Date.now()}`;
        const newTabLabel = isChat ? "Chats" : (runner === "shell" ? "Terminal" : cliLabel(runner));
        const newTab: SessionTab = {
          id: newTabId,
          cli: isChat ? "chat" : runner,
          label: newTabLabel,
          worktreePath: closingTab?.worktreePath,
        };
        const nextTabs = [...remainingTabs, newTab];
        tabsByWsRef.current[workspaceId] = nextTabs;
        setTabsByWs((prev) => ({ ...prev, [workspaceId]: nextTabs }));
        activeTabByWsRef.current[workspaceId] = newTabId;
        const scopeKey = getScopeKey(workspaceId, closingTab?.worktreePath, ws?.path);
        activeTabByScopeRef.current[scopeKey] = newTabId;
        setActiveTabByWs((a) => ({ ...a, [workspaceId]: newTabId }));
      }
    }

    setLiveSessions((prev) => {
      const next = new Set(prev);
      next.delete(tabId);
      return next;
    });

    // Refresh visible tab list after close
    const finalTabs = tabsByWsRef.current[workspaceId] ?? [];
    const activeWt = activeWorktreeByWsRef.current[workspaceId];
    updateVisibleTabs(workspaceId, finalTabs, activeWt, ws?.path);
  }, [workspaces, updateVisibleTabs]);


  const addWorkspace = useCallback(
    async (
      name: string,
      path: string,
      cli: string,
      targetOrgId?: number,
      targetCloudOrgId?: string | null,
      targetProjectId?: string | null,
    ) => {
      const orgNumericId = targetOrgId ?? activeOrgId;
      const orgObj = organizations.find((o) => o.id === orgNumericId);
      const resolvedCloudOrgId = targetCloudOrgId ?? orgObj?.org_id;
      const ws = await api.addWorkspace(
        name,
        path,
        cli,
        orgNumericId,
        resolvedCloudOrgId,
        targetProjectId,
      );
      setWorkspaces((prev) => [...prev, ws].sort((a, b) => a.name.localeCompare(b.name)));
      openWorkspace(ws.id, ws.default_cli || cli, ws.default_run_mode);
      return ws;
    },
    [openWorkspace, activeOrgId, organizations],
  );

  const removeWorkspace = useCallback(async (id: number) => {
    await api.removeWorkspace(id);
    setWorkspaces((prev) => prev.filter((w) => w.id !== id));
    setOpenedIds((ids) => ids.filter((i) => i !== id));
    setTabsByWs((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setLiveSessions((prev) => {
      const next = new Set([...prev].filter((sid) => !sid.startsWith(`${id}:`)));
      return next;
    });
  }, []);

  const updateWorkspaceFields = useCallback(
    async (id: number, fields: Partial<Workspace>) => {
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === id ? { ...w, ...fields } : w)),
      );
      const w = workspaces.find((x) => x.id === id);
      if (!w) return;
      const merged = { ...w, ...fields };
      await api.updateWorkspace(id, {
        defaultRunMode: merged.default_run_mode,
        defaultCli: merged.default_cli,
        defaultProvider: merged.default_provider,
        defaultModel: merged.default_model,
        scriptSetup: merged.script_setup,
        scriptRun: merged.script_run,
        scriptTeardown: merged.script_teardown,
        scriptAutoRun: merged.script_auto_run,
        repoUrl: merged.repo_url,
        description: merged.description,
        tagline: merged.tagline,
        details: merged.details,
        logoUrl: merged.logo_url,
        imageUrl: merged.image_url,
        slider: typeof merged.slider === "string" ? merged.slider : JSON.stringify(merged.slider ?? []),
      });
    },
    [workspaces],
  );

  const setSessionState = useCallback((sessionId: string, live: boolean) => {
    setLiveSessions((prev) => {
      const next = new Set(prev);
      if (live) next.add(sessionId);
      else next.delete(sessionId);
      return next;
    });
  }, []);

  const setSessionInfo = useCallback((sessionId: string, info: SessionInfo) => {
    setSessionInfos((prev) => new Map(prev).set(sessionId, info));
  }, []);

  return (
    <WorkspaceContext.Provider
      value={{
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
        setActiveWorktree,
        switchWorktree,
        liveSessions,
        sessionInfos,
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
        openScriptTab,
        openResumeTab,
        openChatPicker,
        openChatSession,
        newChatDraft,
        setChatTabLabel,
        bindChatDraftToSession,
        openFileTab,
        openDiffTab,
        setTabState,
        closeTab,
        activateTab,
        addWorkspace,
        removeWorkspace,
        updateWorkspaceFields,
        setSessionState,
        setSessionInfo,
        worktreesByWs,
        loadWorktrees,
      }}
    >
      {children}
      {trustPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
        >
          <div className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-xl border bg-card text-foreground shadow-xl flex flex-col">
            <div className="border-b px-5 py-3.5">
              <h3 className="text-sm font-semibold">
                Trust This Workspace?
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                {trustPrompt.info.reason}
              </p>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs">
              <p className="text-muted-foreground">
                While untrusted, workspace hooks, project MCP servers, scheduled command exit conditions, and setup/run scripts remain blocked. Review all executable items below before trusting:
              </p>

              {trustPrompt.info.hooks.length > 0 && (
                <div className="space-y-2">
                  <div className="font-semibold">
                    Workspace Hooks ({trustPrompt.info.hooks.length})
                  </div>
                  {trustPrompt.info.hooks.map((h) => (
                    <div key={h.filename} className="rounded-md border bg-muted/40 p-2.5">
                      <div className="flex items-center justify-between font-mono font-medium mb-1">
                        <span>.superconsole/hooks/{h.filename}</span>
                        <span className="text-[10px] text-muted-foreground">
                          sha256:{h.sha256.slice(0, 12)}…
                        </span>
                      </div>
                      <pre className="whitespace-pre-wrap break-all font-mono text-[11px] max-h-40 overflow-y-auto">
                        {h.content}
                      </pre>
                    </div>
                  ))}
                </div>
              )}

              {trustPrompt.info.mcpServers.length > 0 && (
                <div className="space-y-2">
                  <div className="font-semibold">
                    Project MCP Servers ({trustPrompt.info.mcpServers.length})
                  </div>
                  {trustPrompt.info.mcpServers.map((m) => (
                    <div
                      key={`${m.configFile}:${m.name}`}
                      className="rounded-md border bg-muted/40 p-2.5 font-mono text-[11px]"
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>
                          {m.name} ({m.configFile})
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          sha256:{m.sha256.slice(0, 12)}…
                        </span>
                      </div>
                      <div className="mt-1 break-all">
                        {m.command} {m.args.join(" ")}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {(trustPrompt.info.scriptSetup || trustPrompt.info.scriptRun || trustPrompt.info.scriptTeardown) && (
                <div className="space-y-2">
                  <div className="font-semibold">Workspace Scripts</div>
                  {trustPrompt.info.scriptSetup && (
                    <div className="rounded-md border bg-muted/40 p-2.5">
                      <div className="font-mono font-medium mb-1">script_setup</div>
                      <pre className="whitespace-pre-wrap break-all font-mono text-[11px]">
                        {trustPrompt.info.scriptSetup}
                      </pre>
                    </div>
                  )}
                  {trustPrompt.info.scriptRun && (
                    <div className="rounded-md border bg-muted/40 p-2.5">
                      <div className="font-mono font-medium mb-1">script_run</div>
                      <pre className="whitespace-pre-wrap break-all font-mono text-[11px]">
                        {trustPrompt.info.scriptRun}
                      </pre>
                    </div>
                  )}
                  {trustPrompt.info.scriptTeardown && (
                    <div className="rounded-md border bg-muted/40 p-2.5">
                      <div className="font-mono font-medium mb-1">script_teardown</div>
                      <pre className="whitespace-pre-wrap break-all font-mono text-[11px]">
                        {trustPrompt.info.scriptTeardown}
                      </pre>
                    </div>
                  )}
                </div>
              )}
              {trustPrompt.error && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
                  Failed to approve workspace trust: {trustPrompt.error}
                </div>
              )}
            </div>
            <div className="border-t px-5 py-3 flex justify-end gap-2">
              <button
                type="button"
                disabled={trustApproving}
                onClick={() => setTrustPrompt(null)}
                className="rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-accent disabled:opacity-50"
              >
                Keep Untrusted
              </button>
              <button
                type="button"
                disabled={trustApproving}
                onClick={async () => {
                  const targetWsId = trustPrompt.info.workspaceId;
                  const next = trustPrompt.pendingAction;
                  setTrustApproving(true);
                  try {
                    await api.approveWorkspaceTrust(targetWsId);
                    setWorkspaces((prev) =>
                      prev.map((w) => (w.id === targetWsId ? { ...w, trusted: true } : w)),
                    );
                    setTrustPrompt(null);
                    next?.();
                  } catch (err) {
                    setTrustPrompt((cur) =>
                      cur ? { ...cur, error: err instanceof Error ? err.message : String(err) } : null,
                    );
                  } finally {
                    setTrustApproving(false);
                  }
                }}
                className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {trustApproving ? "Approving…" : "Trust Workspace & Approve"}
              </button>
            </div>
          </div>
        </div>
      )}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspaces() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspaces must be used within WorkspaceProvider");
  return ctx;
}
