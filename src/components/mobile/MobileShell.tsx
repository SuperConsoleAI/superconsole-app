/**
 * MobileShell Component
 * Primary mobile surface for SuperConsole providing bottom dock navigation,
 * workspace switcher, environment selector, model picker, inbox approvals,
 * live interactive PTY terminal streaming, and real-time native chat sessions.
 */
import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  Inbox,
  Terminal,
  Radio,
  ListTodo,
  History,
  Bell,
  Bot,
} from "lucide-react";

import { listen } from "@tauri-apps/api/event";
import {
  api,
  getActiveRemoteHost,
  setActiveRemoteHost,
  isMobileClient,
  type Workspace,
  type Device,
  type RemoteGatewayInfo,
  type Organization,
  type InboxItem,
  type Job,
} from "@/lib/api";
import { MobileHeader, type MobileTab } from "./MobileHeader";
import { MobileInboxView, type MobileTaskSummary } from "./MobileInboxView";
import { MobileTaskDetailView, type MobileTaskDetail } from "./MobileTaskDetailView";
import { MobileDiffSheet, type DiffFile } from "./MobileDiffSheet";
import { MobileModelPickerSheet, type MobileRunnerAndModelConfig } from "./MobileModelPickerSheet";
import { MobileMenuSheet } from "./MobileMenuSheet";
import { MobileEnvironmentsSheet } from "./MobileEnvironmentsSheet";
import { MobileWorkspaceSheet } from "./MobileWorkspaceSheet";
import { MobileTerminalView, type TerminalSession, getDefaultModelForCli, isModelValidForCli, resolveRunnerCli } from "./MobileTerminalView";
import { getCliModelDisplayName } from "@/lib/cli-models";
import { MobileTasksView } from "./MobileTasksView";
import { MobileSessionsView } from "./MobileSessionsView";
import { MobileChatView } from "./MobileChatView";
import { MobileFilesView } from "./MobileFilesView";
import { MobileBotsView } from "@/components/bot/MobileBotsView";
import { MobileGitSheet } from "./MobileGitSheet";
import { MobileBranchesSheet } from "./MobileBranchesSheet";
import { MobileWorktreeSheet } from "./MobileWorktreeSheet";
import { JobsDialog } from "@/components/JobsDialog";
import { formatModelDisplay, providerOfModel } from "@/components/ChatComposer";
import { useTheme } from "@/components/theme-provider";
import { useWorkspaces } from "@/lib/workspace-context";
import { extractCleanResumeId, copyToClipboard } from "@/lib/utils";
import { cn } from "@/lib/utils";

function getCliStartupBanner(cli: string, _workspaceName: string, workspacePath: string): string[] {
  const pathDisplay = workspacePath || "~";
  const norm = cli.toLowerCase();
  const name = norm === "antigravity" || norm === "agy" ? "Antigravity" : cli.toUpperCase();
  return [
    `❯ ${name} session (${pathDisplay})`,
  ];
}

function formatRelativeTime(dateStr?: string | null): string {
  if (!dateStr) return "Just now";
  try {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    if (diffMs < 0 || isNaN(diffMs)) return dateStr;
    const diffSec = Math.floor(diffMs / 1000);
    if (diffSec < 60) return "Just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    return `${diffDay}d ago`;
  } catch {
    return dateStr;
  }
}

const FALLBACK_DEVICE: Device = {
  id: "current-machine",
  orgId: "org_default",
  userId: null,
  name: "2.O’s MacBook Air",
  os: "macOS (Apple Silicon)",
  ipAddress: "127.0.0.1",
  status: "online",
  isCurrentMachine: true,
  lastSeenAt: "Just now",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const EMPTY_DIFF_FILES: DiffFile[] = [];

function getDisplayWorkspacePath(ws?: Workspace | null, worktree?: string | null, currentDevice?: Device | null): string {
  if (!ws) return "~";

  const deviceName = (currentDevice?.name || "").toLowerCase();
  const deviceOs = (currentDevice?.os || "").toLowerCase();

  const isAppleMobile =
    deviceName.includes("ipad") ||
    deviceOs.includes("ios") ||
    deviceOs.includes("ipad") ||
    deviceName.includes("iphone") ||
    (Boolean(currentDevice?.isCurrentMachine) && isMobileClient() && !deviceName.includes("mac"));

  if (isAppleMobile) {
    if (worktree) {
      const leaf = worktree.split("/").filter(Boolean).pop() || "branch";
      return `~/Documents/Workspaces/${ws.name}/${leaf}`;
    }
    return `~/Documents/Workspaces/${ws.name}`;
  }

  // Mac / Desktop environment
  if (worktree && (worktree.startsWith("/Users/") || worktree.startsWith("/Volumes/") || worktree.startsWith("/opt/"))) {
    return worktree;
  }
  if (ws.path && (ws.path.startsWith("/Users/") || ws.path.startsWith("/Volumes/") || ws.path.startsWith("/opt/"))) {
    return ws.path;
  }
  if (ws.local_path_hint && (ws.local_path_hint.startsWith("/Users/") || ws.local_path_hint.startsWith("/Volumes/"))) {
    return ws.local_path_hint;
  }
  return `/Users/2.o/superconsole`;
}

interface MobileShellProps {
  workspaces?: Workspace[];
  activeWorkspaceId?: number;
  onSelectWorkspace?: (wsId: number) => void;
  organizations?: Organization[];
  activeOrgId?: number;
  onSelectOrg?: (orgId: number) => void;
  devices?: Device[];
  activeDevice?: Device | null;
  onSelectDevice?: (device: Device) => void;
  onToggleDesktopView?: () => void;
  onOpenDesktopTab?: (workspaceId: number, cli: string, customTabId?: string, worktreePath?: string, projectId?: string, initialInput?: string) => void;
  onOpenFileTab?: (workspaceId: number, relPath: string, worktreePath?: string) => void;
  onCloseDesktopTab?: (workspaceId: number, sessionId: string) => void;
  className?: string;
}

export function MobileShell({
  onOpenDesktopTab,
  onOpenFileTab,
  onCloseDesktopTab,
  workspaces = [
    {
      id: 1,
      name: "SuperConsole",
      path: "/Users/2.o/superconsole",
      cli: "superconsole",
      organization_id: 1,
      org_id: "org-1",
      created_at: new Date().toISOString(),
      project_id: "proj-1",
      default_run_mode: "cli",
      default_cli: "bash",
      default_provider: "anthropic",
      default_model: "claude-3-7-sonnet",
      script_setup: "",
      script_run: "",
      script_teardown: "",
      script_auto_run: false,
      repo_url: "",
      description: "AI Agent Orchestration & Terminal Workspace",
      env_files: "",
    },
  ],
  activeWorkspaceId = 1,
  onSelectWorkspace,
  organizations = [
    { id: 1, name: "Personal", org_id: "org-personal", created_at: "", logo_url: null },
  ],
  activeOrgId = 1,
  onSelectOrg,
  devices: initialDevices,
  activeDevice,
  onSelectDevice,
  onToggleDesktopView,
  className,
}: MobileShellProps) {
  // Navigation tabs: 'inbox' | 'tasks' | 'sessions' | 'terminal' | 'environments' | 'approvals'
  const { theme } = useTheme();
  const [activeTab, setActiveTab] = useState<MobileTab>("inbox");
  const [dockOpen, setDockOpen] = useState(false);
  const touchStartY = useRef<number | null>(null);
  const touchStartX = useRef<number | null>(null);
  const touchDockStartY = useRef<number | null>(null);

  // Live real devices state fetched directly from SQLite / localdb
  const [liveDevices, setLiveDevices] = useState<Device[]>(initialDevices && initialDevices.length > 0 ? initialDevices : []);
  const [gatewayInfo, setGatewayInfo] = useState<RemoteGatewayInfo | null>(null);

  // Fetch real registered devices from database
  const fetchLiveDevices = useCallback(async () => {
    try {
      const currentOrg = organizations.find((o) => o.id === activeOrgId) || organizations[0];
      const orgId = currentOrg?.org_id || "org_default";

      const [deviceList, deviceId, gatewayRes] = await Promise.all([
        api.listDevices(orgId).catch(() => []),
        api.getCurrentDeviceId().catch(() => ""),
        api.getRemoteGatewayInfo().catch(() => null),
      ]);
      if (gatewayRes) setGatewayInfo(gatewayRes);
      const activeGateway = gatewayRes || gatewayInfo;

      const formatDeviceName = (rawName: string) => {
        if (!rawName || rawName === "superconsole-host" || rawName === "superconsole-device" || rawName === "localhost") {
          return "2.O’s MacBook Air";
        }
        if (rawName.toLowerCase().includes("ipad")) {
          return "iPad";
        }
        if (rawName.toLowerCase().includes("iphone")) {
          return "iPhone";
        }
        if (rawName.includes("2Os-MacBook-Air") || rawName.includes("2.O")) {
          return "2.O’s MacBook Air";
        }
        if (rawName.toLowerCase().includes("macbook-air")) {
          return "MacBook Air";
        }
        if (rawName.toLowerCase().includes("macbook-pro")) {
          return "MacBook Pro";
        }
        return rawName.replace(/\.local$/, "");
      };

      const isIpad = typeof navigator !== "undefined" && (navigator.userAgent.includes("iPad") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 0) || navigator.platform === "iPad");
      const isMac = !isIpad && typeof navigator !== "undefined" && navigator.userAgent.includes("Mac");
      const isMobileClient = typeof navigator !== "undefined" && (isIpad || navigator.userAgent.includes("iPhone") || navigator.userAgent.includes("Android"));

      if (deviceList && deviceList.length > 0) {
        const formatted = deviceList.map((d) => ({
          ...d,
          name: formatDeviceName(d.name),
          isCurrentMachine: d.id === deviceId || d.isCurrentMachine,
        }));

        // On companion/mobile, if list only contains the mobile device itself, ensure host MacBook Air is included
        const hasHost = formatted.some((d) => !d.isCurrentMachine && (d.name.includes("Mac") || d.os?.toLowerCase().includes("mac") || d.os?.toLowerCase().includes("darwin")));
        if (!hasHost && (isIpad || isMobileClient)) {
          const hostIp = activeGateway?.localIp || (typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1" && window.location.hostname !== "tauri.localhost" ? window.location.hostname : "192.168.29.159");
          const hostName = activeGateway?.hostname ? formatDeviceName(activeGateway.hostname) : "2.O’s MacBook Air";
          formatted.unshift({
            id: "host-macbook-air",
            orgId: orgId,
            userId: null,
            name: hostName,
            os: "macOS (Apple Silicon)",
            ipAddress: hostIp,
            status: "online",
            isCurrentMachine: false,
            lastSeenAt: "Just now",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
        setLiveDevices(formatted);
      } else {
        const detectedName = isIpad ? "iPad" : isMac ? "2.O’s MacBook Air" : "Local Machine";
        const detectedOs = isIpad ? "iPadOS" : isMac ? "macOS (Apple Silicon)" : "Linux (x86_64)";
        const currentDeviceObj: Device = {
          id: deviceId || "current-machine",
          orgId,
          userId: null,
          name: activeGateway?.hostname && !isIpad ? formatDeviceName(activeGateway.hostname) : detectedName,
          os: detectedOs,
          ipAddress: activeGateway?.localIp || "127.0.0.1",
          status: "online",
          isCurrentMachine: true,
          lastSeenAt: "Just now",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        if (isIpad || isMobileClient) {
          const hostIp = activeGateway?.localIp || (typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1" && window.location.hostname !== "tauri.localhost" ? window.location.hostname : "192.168.29.159");
          const hostName = activeGateway?.hostname ? formatDeviceName(activeGateway.hostname) : "2.O’s MacBook Air";
          setLiveDevices([
            {
              id: "host-macbook-air",
              orgId,
              userId: null,
              name: hostName,
              os: "macOS (Apple Silicon)",
              ipAddress: hostIp,
              status: "online",
              isCurrentMachine: false,
              lastSeenAt: "Just now",
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            currentDeviceObj,
          ]);
        } else {
          setLiveDevices([currentDeviceObj]);
        }
      }
    } catch (err) {
      console.warn("Failed to load real devices in MobileShell:", err);
    }
  }, [activeOrgId, organizations]);

  useEffect(() => {
    fetchLiveDevices();
    const unlisten = listen("devices-changed", fetchLiveDevices);
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [fetchLiveDevices]);

  // Workspaces strictly isolated to active organization
  const orgWorkspaces = useMemo(() => {
    return workspaces.filter((w) => w.organization_id === activeOrgId);
  }, [workspaces, activeOrgId]);

  const availableWorkspaces = orgWorkspaces.length > 0 ? orgWorkspaces : workspaces;

  // Active workspace metadata strictly isolated to the active organization
  const currentWs =
    orgWorkspaces.find((w) => w.id === activeWorkspaceId) ||
    orgWorkspaces[0] ||
    workspaces.find((w) => w.id === activeWorkspaceId) ||
    workspaces[0];
  const currentWorkspaceId = currentWs?.id ?? 1;
  const currentWorkspaceName = currentWs?.name || "Workspace";
  const { activeWorktreeByWs } = useWorkspaces();
  const currentWorktree = activeWorktreeByWs[currentWorkspaceId];

  // When activeOrgId changes, ensure selected workspace belongs to the active organization
  useEffect(() => {
    if (activeOrgId && orgWorkspaces.length > 0) {
      const isCurrentInOrg = orgWorkspaces.some((w) => w.id === activeWorkspaceId);
      if (!isCurrentInOrg && orgWorkspaces[0]) {
        onSelectWorkspace?.(orgWorkspaces[0].id);
      }
    }
  }, [activeOrgId, activeWorkspaceId, orgWorkspaces, onSelectWorkspace]);

  // Real inbox items fetched from localdb / centraldb
  const [inboxItems, setInboxItems] = useState<InboxItem[]>([]);
  // User-created tasks in this session grouped by workspace_id, backed by localStorage
  const [localWorkspaceTasks, setLocalWorkspaceTasks] = useState<Record<number, MobileTaskDetail[]>>(() => {
    try {
      const saved = localStorage.getItem("superconsole_mobile_tasks");
      if (saved) return JSON.parse(saved);
    } catch { }
    return {};
  });
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem("superconsole_mobile_tasks", JSON.stringify(localWorkspaceTasks));
    } catch { }
  }, [localWorkspaceTasks]);

  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(() => {
    try {
      return localStorage.getItem("superconsole_selected_device_id") || null;
    } catch {
      return null;
    }
  });

  const handleSelectDevice = useCallback(async (device: Device) => {
    setSelectedDeviceId(device.id);
    try {
      localStorage.setItem("superconsole_selected_device_id", device.id);
    } catch { }
    onSelectDevice?.(device);

    if (!device.isCurrentMachine) {
      const devIp = (device.ipAddress && device.ipAddress !== "127.0.0.1" && device.ipAddress !== "localhost" && !device.ipAddress.includes("29.43"))
        ? device.ipAddress
        : (gatewayInfo?.localIp && gatewayInfo.localIp !== "127.0.0.1" && !gatewayInfo.localIp.includes("29.43"))
          ? gatewayInfo.localIp
          : (typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1" && window.location.hostname !== "tauri.localhost"
            ? window.location.hostname
            : "192.168.29.159");
      const targetUrl = devIp.startsWith("http")
        ? devIp
        : `http://${devIp}:${(device as any).port || 1420}`;
      setActiveRemoteHost({
        url: targetUrl,
        token: (device as any).token || "",
        hostname: device.name,
        connectedAt: new Date().toISOString(),
      });
      try {
        await api.syncToRemote(targetUrl, (device as any).token);
      } catch (e) {
        console.warn("Direct device sync failed:", e);
      }
    } else {
      setActiveRemoteHost(null);
    }
  }, [onSelectDevice, gatewayInfo?.localIp]);

  const handlePairHost = useCallback(async (hostUrl: string) => {
    try {
      const trimmed = hostUrl.trim().replace(/\/$/, "");
      await api.syncToRemote(trimmed);
      setActiveRemoteHost({
        url: trimmed,
        token: "",
        hostname: "2.O’s MacBook Air",
        connectedAt: new Date().toISOString(),
      });
      await fetchLiveDevices();
      return true;
    } catch (e) {
      console.warn("Manual pair failed:", e);
      return false;
    }
  }, [fetchLiveDevices]);

  const displayDevices = useMemo(() => {
    return liveDevices.length > 0 ? liveDevices : initialDevices || [];
  }, [liveDevices, initialDevices]);

  const currentDevice = useMemo(() => {
    const isMobile = isMobileClient();
    const remoteMac =
      displayDevices.find(
        (d) =>
          !d.isCurrentMachine &&
          (d.name.toLowerCase().includes("mac") ||
            d.os?.toLowerCase().includes("mac") ||
            d.os?.toLowerCase().includes("darwin"))
      ) || displayDevices.find((d) => !d.isCurrentMachine);

    return (
      activeDevice ||
      (selectedDeviceId ? displayDevices.find((d) => d.id === selectedDeviceId) : null) ||
      (isMobile && remoteMac ? remoteMac : null) ||
      displayDevices.find((h) => h.isCurrentMachine) ||
      displayDevices[0] ||
      FALLBACK_DEVICE
    );
  }, [activeDevice, selectedDeviceId, displayDevices]);

  const currentDeviceRef = useRef(currentDevice);
  useEffect(() => {
    currentDeviceRef.current = currentDevice;
  }, [currentDevice]);

  // Ensure active remote host is registered whenever a remote machine (Mac) is active
  useEffect(() => {
    if (!currentDevice.isCurrentMachine) {
      const devIp = (currentDevice.ipAddress && currentDevice.ipAddress !== "127.0.0.1" && currentDevice.ipAddress !== "localhost" && !currentDevice.ipAddress.includes("29.43"))
        ? currentDevice.ipAddress
        : (gatewayInfo?.localIp && gatewayInfo.localIp !== "127.0.0.1" && !gatewayInfo.localIp.includes("29.43"))
          ? gatewayInfo.localIp
          : (typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1" && window.location.hostname !== "tauri.localhost"
            ? window.location.hostname
            : "192.168.29.159");
      const targetUrl = devIp.startsWith("http")
        ? devIp
        : `http://${devIp}:${(currentDevice as any).port || 1420}`;
      setActiveRemoteHost({
        url: targetUrl,
        token: (currentDevice as any).token || "",
        hostname: currentDevice.name,
        connectedAt: new Date().toISOString(),
      });
    } else {
      setActiveRemoteHost(null);
    }
  }, [currentDevice, gatewayInfo?.localIp]);

  const getTargetHostUrl = useCallback(() => {
    if (typeof window !== "undefined" && window.location.origin.includes("1420")) {
      return window.location.origin;
    }
    const remoteHost = getActiveRemoteHost();
    if (remoteHost?.url && !remoteHost.url.includes("localhost") && !remoteHost.url.includes("127.0.0.1") && !remoteHost.url.includes("29.43")) {
      return remoteHost.url;
    }
    if (currentDevice && !currentDevice.isCurrentMachine && currentDevice.ipAddress && currentDevice.ipAddress !== "127.0.0.1" && currentDevice.ipAddress !== "localhost" && !currentDevice.ipAddress.includes("29.43")) {
      return currentDevice.ipAddress.startsWith("http")
        ? currentDevice.ipAddress
        : `http://${currentDevice.ipAddress}:${(currentDevice as any).port || 1420}`;
    }
    return "http://192.168.29.159:1420";
  }, [currentDevice]);

  // Fetch real inbox items — stable callback with AbortController timeout to prevent UI thread hangs
  const fetchInbox = useCallback(async () => {
    try {
      const dev = currentDeviceRef.current;
      const remoteHost = getActiveRemoteHost();
      let targetHostUrl: string | null = null;

      if (!dev.isCurrentMachine) {
        if (remoteHost?.url) {
          targetHostUrl = remoteHost.url;
        } else if (dev.ipAddress) {
          const rawIp = dev.ipAddress.trim();
          targetHostUrl = rawIp.startsWith("http://") || rawIp.startsWith("https://")
            ? rawIp
            : `http://${rawIp}:${(dev as any).port || 1420}`;
        }
      }

      if (targetHostUrl) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 2500);
          const res = await fetch(`${targetHostUrl.replace(/\/$/, "")}/api/inbox`, {
            headers: remoteHost?.token ? { Authorization: `Bearer ${remoteHost.token}` } : {},
            signal: controller.signal,
          });
          clearTimeout(timeoutId);
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data)) {
              setInboxItems(data);
              return;
            }
          }
        } catch { }
      }

      const items = await api.listInbox();
      setInboxItems(items || []);
    } catch (err) {
      console.warn("Failed to load inbox items in MobileShell:", err);
    }
  }, []);

  const lastHadPendingRef = useRef(false);

  useEffect(() => {
    fetchInbox();
    const unlisten = listen("inbox-new", fetchInbox);

    let timerId: any = null;
    let isCancelled = false;

    // Lightweight adaptive polling:
    // Polls /api/bots/pending (fast indexed query).
    // If pending approvals exist: polls every 3s and refreshes inbox.
    // If idle (no pending approvals): slows down to 10s to conserve battery and bandwidth.
    const pollPending = async () => {
      try {
        const pending = await api.listPendingApprovals();
        if (isCancelled) return;
        const hasPending = Boolean(pending && pending.length > 0);

        if (hasPending || lastHadPendingRef.current) {
          fetchInbox();
        }
        lastHadPendingRef.current = hasPending;

        const nextInterval = hasPending ? 3000 : 10000;
        timerId = setTimeout(pollPending, nextInterval);
      } catch {
        if (!isCancelled) {
          timerId = setTimeout(pollPending, 10000);
        }
      }
    };

    pollPending();

    return () => {
      isCancelled = true;
      if (timerId) clearTimeout(timerId);
      unlisten.then((fn) => fn());
    };
  }, [fetchInbox]);

  // Resolved remote host URL for P2P sync and remote handoff
  const targetHostUrl = useMemo(() => {
    const remoteHost = getActiveRemoteHost();
    if (remoteHost?.url) return remoteHost.url;
    if (currentDevice && !currentDevice.isCurrentMachine && currentDevice.ipAddress) {
      const raw = currentDevice.ipAddress.trim();
      return raw.startsWith("http://") || raw.startsWith("https://")
        ? raw
        : `http://${raw}:${(currentDevice as any).port || 1420}`;
    }
    if (
      typeof window !== "undefined" &&
      window.location.hostname !== "localhost" &&
      window.location.hostname !== "127.0.0.1" &&
      window.location.hostname !== "tauri.localhost"
    ) {
      return `${window.location.protocol}//${window.location.host}`;
    }
    return gatewayInfo?.localIp ? `http://${gatewayInfo.localIp}:1420` : null;
  }, [currentDevice?.id, currentDevice?.ipAddress, currentDevice?.isCurrentMachine, gatewayInfo?.localIp]);

  // Re-fetch inbox immediately when switching environment/device
  useEffect(() => {
    fetchInbox();
  }, [selectedDeviceId, fetchInbox]);

  // Auto-sync with remote host on companion startup and persist connection with periodic background refresh
  useEffect(() => {
    const remoteHost = getActiveRemoteHost();
    const isMobileClient = typeof navigator !== "undefined" && (
      navigator.userAgent.includes("iPad") ||
      navigator.userAgent.includes("iPhone") ||
      navigator.userAgent.includes("Android") ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    );
    const targetUrl = targetHostUrl || (gatewayInfo?.localIp ? `http://${gatewayInfo.localIp}:1420` : "http://192.168.29.159:1420");

    const performSync = () => {
      if (isMobileClient || remoteHost?.url) {
        api.syncToRemote(targetUrl, remoteHost?.token).then(() => {
          if (!remoteHost) {
            setActiveRemoteHost({
              url: targetUrl,
              token: "",
              hostname: gatewayInfo?.hostname || "Host Machine",
              connectedAt: new Date().toISOString(),
            });
          }
          fetchLiveDevices();
          fetchInbox();
        }).catch((err) => {
          console.warn("Auto-sync to host failed:", err);
        });
      }
    };

    performSync();

    // Periodic 15s background sync to keep companion app real-time like web
    const intervalId = setInterval(performSync, 15000);

    // Sync when user switches back to the app / unlocks iPad
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        performSync();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchLiveDevices, fetchInbox, gatewayInfo]);

  // Reset selected task if workspace switches
  useEffect(() => {
    setSelectedTaskId(null);
  }, [activeWorkspaceId]);

  // Map real inbox items for the current workspace with collision guard
  const currentInboxTasks: MobileTaskDetail[] = useMemo(() => {
    const currentName = currentWs?.name?.toLowerCase().trim();
    return inboxItems
      .filter((item) => {
        // 1. Device isolation:
        // When viewing an environment, filter tasks to those generated by that device.
        if (currentDevice?.id) {
          if (item.device_id && item.device_id !== currentDevice.id) {
            return false;
          }
          const isIpadEnv =
            currentDevice.os?.toLowerCase().includes("ios") ||
            currentDevice.os?.toLowerCase().includes("ipad") ||
            currentDevice.name?.toLowerCase().includes("ipad");
          // If viewing iPad environment and item has no device_id or belongs to Mac, exclude
          if (isIpadEnv && (!item.device_id || item.device_id !== currentDevice.id)) {
            return false;
          }
        }

        // 2. Strict Project title prefix guard:
        // If an item title explicitly mentions another project (e.g. "Shopify-AI-Toolkit — ..."),
        // it must never leak into "untitled00" or another workspace.
        const itemTitle = (item.title || "").trim();
        if (itemTitle.includes(" — ") || itemTitle.includes(": ")) {
          const prefix = itemTitle.split(/ — |: /)[0].trim().toLowerCase();
          if (currentName && prefix !== currentName) {
            return false;
          }
        }

        // 3. Project isolation via globally unique ULID project_id:
        if (currentWs?.project_id && item.project_id) {
          return item.project_id === currentWs.project_id;
        }

        // If item has project_id but doesn't match currentWs, do not leak across projects
        if (item.project_id && currentWs?.project_id && item.project_id !== currentWs.project_id) {
          return false;
        }

        // 4. Fallback: match by title prefix if item has title like "Shopify-AI-Toolkit — ..."
        if (currentName) {
          const itemTitleLower = itemTitle.toLowerCase();
          const isExplicitCurrent = itemTitleLower.startsWith(`${currentName} —`) || itemTitleLower.startsWith(`${currentName}:`);
          if (isExplicitCurrent) return true;

          const belongsToAnother = orgWorkspaces.some((other) => {
            if (other.id === currentWorkspaceId) return false;
            const otherName = other.name.toLowerCase().trim();
            return itemTitleLower.startsWith(`${otherName} —`) || itemTitleLower.startsWith(`${otherName}:`);
          });
          if (belongsToAnother) return false;
        }

        // 5. Last resort: workspace_id only if neither has project_id
        if (!currentWs?.project_id && !item.project_id) {
          return item.workspace_id === currentWorkspaceId;
        }

        return false;
      })
      .map((item) => {
        const isApproval =
          item.status === "approval" ||
          item.status === "pending" ||
          Boolean(item.approval_id && item.status !== "approved" && item.status !== "rejected" && item.status !== "read");
        const status: "approval" | "working" | "done" =
          isApproval
            ? "approval"
            : item.status === "unread"
              ? "working"
              : "done";
        const isChat = !item.output?.includes("cargo") && !item.output?.includes("npm");
        return {
          id: `inbox-${item.id}`,
          title: item.title,
          approvalId: item.approval_id,
          branchName: item.job_id
            ? (isChat ? `chat/job-${item.job_id}` : `cli/job-${item.job_id}`)
            : (isChat ? `chat/job-${item.id}` : `cli/job-${item.id}`),
          modelName: "SuperConsole Agent",
          status,
          elapsedTime: formatRelativeTime(item.created_at),
          changedFilesCount: 0,
          additions: 0,
          deletions: 0,
          summaryText: item.output || item.title,
          steps: [
            {
              id: `s-${item.id}`,
              type: "status",
              title: item.title,
              detail: item.output
                ? item.output.length > 80
                  ? item.output.slice(0, 80) + "..."
                  : item.output
                : undefined,
              isSuccess: true,
            },
          ],
        };
      });
  }, [inboxItems, currentWs, currentWorkspaceId, orgWorkspaces, currentDevice]);

  // Combine user-created tasks in this workspace with real inbox items
  const activeWorkspaceTasks: MobileTaskDetail[] = useMemo(() => {
    const userTasks = localWorkspaceTasks[currentWorkspaceId] || [];
    return [...userTasks, ...currentInboxTasks];
  }, [localWorkspaceTasks, currentInboxTasks, currentWorkspaceId]);

  // Helper to ensure valid chat model that doesn't leak CLI shorthand aliases
  const getValidChatModel = (modelCandidate?: string, providerCandidate?: string): string => {
    if (!modelCandidate) {
      return providerCandidate === "anthropic" ? "claude-3-7-sonnet" : "google/gemini-2.5-flash";
    }
    const m = modelCandidate.trim().toLowerCase();
    if (m === "opus" || m === "haiku" || m === "sonnet" || m === "default" || m === "auto") {
      return providerCandidate === "anthropic" ? "claude-3-7-sonnet" : "google/gemini-2.5-flash";
    }
    return modelCandidate;
  };

  // Workspace-specific chat configurations (model & provider set by user for chat)
  const [workspaceChatConfigs, setWorkspaceChatConfigs] = useState<
    Record<number, { model: string; provider: string; effort: string }>
  >({});

  // Workspace-specific active runner selection ("native-chat" | "claude" | "antigravity" | ...)
  const [workspaceRunners, setWorkspaceRunners] = useState<Record<number, string>>({});

  // Workspace/runner CLI configurations (model & effort per CLI runner)
  const [workspaceCliConfigs, setWorkspaceCliConfigs] = useState<
    Record<string, { model: string; effort: string }>
  >({});

  // Active Chat Configuration for current workspace
  const activeChatConfig = useMemo(() => {
    const saved = workspaceChatConfigs[currentWorkspaceId];
    if (saved?.model) return saved;
    const defaultChatModel = getValidChatModel(currentWs?.default_model, currentWs?.default_provider);
    const defaultChatProvider = currentWs?.default_provider || providerOfModel(defaultChatModel);
    return {
      model: defaultChatModel,
      provider: defaultChatProvider,
      effort: saved?.effort || "high",
    };
  }, [currentWorkspaceId, currentWs, workspaceChatConfigs]);

  // Active runner for current workspace
  const activeRunner = useMemo(() => {
    if (workspaceRunners[currentWorkspaceId]) {
      return workspaceRunners[currentWorkspaceId];
    }
    if (currentWs?.default_run_mode === "chat") {
      return "native-chat";
    }
    return currentWs?.default_cli || currentWs?.cli || "antigravity";
  }, [currentWorkspaceId, currentWs, workspaceRunners]);

  // Active CLI Configuration for current CLI runner
  const activeCliConfig = useMemo(() => {
    const targetRunner = (activeRunner === "native-chat" || activeRunner === "openrouter")
      ? (currentWs?.default_cli || "claude")
      : activeRunner;
    const saved = workspaceCliConfigs[targetRunner];
    const model = saved?.model || getDefaultModelForCli(targetRunner) || "gemini-3.8-flash";
    const effort = saved?.effort || "Medium";
    return { runner: targetRunner, model, effort };
  }, [activeRunner, currentWs, workspaceCliConfigs]);

  // Active configuration dynamically derived: chat and CLI never overwrite each other!
  const activeConfig: MobileRunnerAndModelConfig = useMemo(() => {
    const isChat = activeRunner === "native-chat" || activeRunner === "openrouter";
    if (isChat) {
      return {
        runner: activeRunner,
        model: activeChatConfig.model,
        provider: activeChatConfig.provider,
        effort: activeChatConfig.effort,
      };
    }
    return {
      runner: activeRunner,
      model: activeCliConfig.model,
      provider: activeRunner,
      effort: activeCliConfig.effort,
    };
  }, [activeRunner, activeChatConfig, activeCliConfig]);

  const runnerLabel = useMemo(() => {
    const map: Record<string, string> = {
      "native-chat": "Chat",
      antigravity: "Antigravity",
      claude: "Claude",
      codex: "Codex",
      droid: "Droid",
      cursor: "Cursor",
      opencode: "OpenCode",
      grok: "Grok",
      warp: "Warp",
    };
    return map[activeConfig.runner] || activeConfig.runner;
  }, [activeConfig.runner]);

  const modelLabel = useMemo(() => {
    if (activeConfig.runner !== "native-chat" && activeConfig.runner !== "openrouter") {
      return getCliModelDisplayName(activeConfig.runner, activeConfig.model);
    }
    return formatModelDisplay(activeConfig.model);
  }, [activeConfig.runner, activeConfig.model]);

  // Sheet modals
  const [showWorkspaceSheet, setShowWorkspaceSheet] = useState(false);
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [showMenuSheet, setShowMenuSheet] = useState(false);
  const [chatPickerContext, setChatPickerContext] = useState<{ model?: string; provider?: string } | null>(null);
  const [showEnvironmentsSheet, setShowEnvironmentsSheet] = useState(false);
  const [showDiffSheet, setShowDiffSheet] = useState(false);
  const [showFilesView, setShowFilesView] = useState(false);
  const [showGitSheet, setShowGitSheet] = useState(false);
  const [gitSheetInitialView, setGitSheetInitialView] = useState<"menu" | "branches" | "commit">("menu");
  const [showBranchesSheet, setShowBranchesSheet] = useState(false);
  const [showWorktreeSheet, setShowWorktreeSheet] = useState(false);
  const [showJobsDialog, setShowJobsDialog] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [activeDiffTask, setActiveDiffTask] = useState<MobileTaskDetail | null>(null);

  // Terminal & Active Input Focus state (scoped per workspace to prevent leakage)
  const [focusInputTrigger, setFocusInputTrigger] = useState<number>(0);
  const [activeChatSessionId, setActiveChatSessionId] = useState<string | null>(null);

  const getStoredTerminalSessions = useCallback((wsId: number, wsName: string): TerminalSession[] => {
    try {
      const saved = localStorage.getItem(`superconsole_mobile_terminal_sessions_${wsId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((s) => (s.id.startsWith("term-default") ? { ...s, cli: "shell", model: undefined } : s));
        }
      }
    } catch { }
    return [
      { id: `term-default-${wsId}`, name: `zsh (${wsName})`, type: "bash", cli: "shell", isActive: true },
    ];
  }, []);

  const getStoredTerminalLogs = useCallback((wsId: number, hostName: string, hostIp: string, wsPath: string): Record<string, string[]> => {
    // Terminal logs are RAM-only and re-fetched from host PTY backlog over SSE;
    // purge any legacy localStorage terminal log keys left from earlier builds.
    try {
      localStorage.removeItem(`superconsole_mobile_terminal_logs_${wsId}`);
    } catch { }
    return {
      [`term-default-${wsId}`]: [
        "SuperConsole Pocket Terminal (Darwin arm64)",
        `Connected to host: ${hostName} (${hostIp || "Loopback"})`,
        `❯ ${wsPath || "~"}`,
      ],
    };
  }, []);

  const [terminalSessions, setTerminalSessions] = useState<TerminalSession[]>(() =>
    getStoredTerminalSessions(currentWorkspaceId, currentWorkspaceName)
  );
  const [activeTerminalId, setActiveTerminalId] = useState<string>(() => {
    const init = getStoredTerminalSessions(currentWorkspaceId, currentWorkspaceName);
    return init.find((s) => s.isActive)?.id || init[0]?.id || `term-default-${currentWorkspaceId}`;
  });
  const [terminalLogsBySession, setTerminalLogsBySession] = useState<Record<string, string[]>>(() =>
    getStoredTerminalLogs(currentWorkspaceId, currentDevice.name, currentDevice.ipAddress || "", currentWs?.path || "~")
  );
  const [terminalLogs, setTerminalLogs] = useState<string[]>([]);

  // Load real model & effort from the active CLI config (e.g. ~/.claude/settings.json) on mount & workspace switch
  useEffect(() => {
    if (!activeConfig.runner || activeConfig.runner === "native-chat" || activeConfig.runner === "openrouter") return;
    let isMounted = true;
    api.getCliConfig(activeConfig.runner).then((cfg) => {
      if (!isMounted || !cfg) return;
      if (cfg.model) {
        setWorkspaceCliConfigs((prev) => {
          const cur = prev[activeConfig.runner];
          if (cur?.model === cfg.model && (!cfg.effort || cur?.effort === cfg.effort)) return prev;
          return {
            ...prev,
            [activeConfig.runner]: {
              model: cfg.model!,
              effort: cfg.effort || cur?.effort || "Medium",
            },
          };
        });
        setTerminalSessions((prev) =>
          prev.map((s) => {
            const itemCli = resolveRunnerCli(s.cli, s.name);
            if (itemCli && itemCli === activeConfig.runner) {
              return { ...s, model: cfg.model! };
            }
            return s;
          })
        );
      }
    }).catch(() => { });
    return () => {
      isMounted = false;
    };
  }, [activeConfig.runner]);

  // Workspace-switching synchronization: isolated state per workspace
  const prevWorkspaceIdRef = useRef<number>(currentWorkspaceId);

  useEffect(() => {
    const prevWsId = prevWorkspaceIdRef.current;
    if (prevWsId !== currentWorkspaceId) {
      // 1. Save previous workspace session metadata (logs stay in memory & SSE backlog)
      try {
        localStorage.setItem(`superconsole_mobile_terminal_sessions_${prevWsId}`, JSON.stringify(terminalSessions));
      } catch { }

      // 2. Load current workspace state
      const nextSessions = getStoredTerminalSessions(currentWorkspaceId, currentWorkspaceName);
      const nextLogs = getStoredTerminalLogs(currentWorkspaceId, currentDevice.name, currentDevice.ipAddress || "", currentWs?.path || "~");
      const activeSess = nextSessions.find((s) => s.isActive) || nextSessions[0];

      setTerminalSessions(nextSessions);
      setTerminalLogsBySession(nextLogs);
      setActiveTerminalId(activeSess.id);

      prevWorkspaceIdRef.current = currentWorkspaceId;
    }
  }, [currentWorkspaceId, currentWorkspaceName, currentDevice.name, currentDevice.ipAddress, currentWs?.path, getStoredTerminalSessions, getStoredTerminalLogs, terminalSessions, terminalLogsBySession]);

  // Persist sessions and logs scoped by currentWorkspaceId
  useEffect(() => {
    try {
      localStorage.setItem(`superconsole_mobile_terminal_sessions_${currentWorkspaceId}`, JSON.stringify(terminalSessions));
    } catch { }
  }, [terminalSessions, currentWorkspaceId]);

  const updateSessionLogs = useCallback((sessId: string, linesOrFn: string[] | ((prevLines: string[]) => string[])) => {
    setTerminalLogsBySession((prev) => {
      const current = prev[sessId] || [];
      const updated = typeof linesOrFn === "function" ? linesOrFn(current) : linesOrFn;
      return { ...prev, [sessId]: updated };
    });
  }, []);

  useEffect(() => {
    setTerminalSessions((prev) =>
      prev.map((s) => (s.id.startsWith("term-default") ? { ...s, name: `zsh (${currentWorkspaceName})` } : s))
    );
  }, [currentWorkspaceName]);

  const activeTerminalSession = useMemo(() => {
    return terminalSessions.find((s) => s.id === activeTerminalId) || terminalSessions[0];
  }, [terminalSessions, activeTerminalId]);

  const activeTerminalLogs = useMemo(() => {
    return terminalLogsBySession[activeTerminalId] || terminalLogs;
  }, [terminalLogsBySession, activeTerminalId, terminalLogs]);

  const pendingApprovalsCount = activeWorkspaceTasks.filter((t) => t.status === "approval").length;
  const selectedTask = activeWorkspaceTasks.find((t) => t.id === selectedTaskId);

  // Swipe gesture handling for revealing/hiding dock:
  // Must ONLY trigger from the middle area horizontally (not side edges where users scroll with thumbs),
  // and from the bottom area (bottom 120px), so it NEVER interferes with scrolling content.
  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    const width = window.innerWidth;
    const height = window.innerHeight;

    const isMiddleX = touch.clientX >= width * 0.25 && touch.clientX <= width * 0.75;
    const isBottomY = touch.clientY >= height - 120;

    if (isMiddleX && isBottomY) {
      touchStartX.current = touch.clientX;
      touchStartY.current = touch.clientY;
    } else {
      touchStartX.current = null;
      touchStartY.current = null;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current === null || touchStartX.current === null) return;
    const touch = e.changedTouches[0];
    const deltaY = touch.clientY - touchStartY.current;
    const deltaX = touch.clientX - touchStartX.current;

    // Upward swipe in middle bottom area (at least 35px upwards, predominantly vertical)
    if (deltaY < -35 && Math.abs(deltaY) > Math.abs(deltaX) * 1.5) {
      setDockOpen(true);
    }
    touchStartX.current = null;
    touchStartY.current = null;
  };

  // Handlers
  const handleSelectRunnerAndModel = async (cfg: MobileRunnerAndModelConfig) => {
    const isChat = cfg.runner === "native-chat" || cfg.runner === "openrouter";

    // 1. Update active runner for current workspace
    setWorkspaceRunners((prev) => ({
      ...prev,
      [currentWorkspaceId]: cfg.runner,
    }));

    const curWs = workspaces.find((w) => w.id === currentWorkspaceId);

    if (isChat) {
      // 2. Chat mode: Update chat config for workspace
      setWorkspaceChatConfigs((prev) => ({
        ...prev,
        [currentWorkspaceId]: {
          model: cfg.model,
          provider: cfg.provider,
          effort: cfg.effort || "high",
        },
      }));

      if (curWs) {
        api.updateWorkspace(currentWorkspaceId, {
          defaultRunMode: "chat",
          defaultModel: cfg.model, // only update defaultModel in DB when isChat is true!
          defaultProvider: cfg.provider,
          defaultCli: curWs.default_cli || "antigravity",
          scriptSetup: curWs.script_setup || "",
          scriptRun: curWs.script_run || "",
          scriptTeardown: curWs.script_teardown || "",
          scriptAutoRun: curWs.script_auto_run || false,
          repoUrl: curWs.repo_url || "",
          description: curWs.description || "",
          tagline: curWs.tagline || null,
          details: curWs.details || null,
          logoUrl: curWs.logo_url || null,
          imageUrl: curWs.image_url || null,
          slider: typeof curWs.slider === "string" ? curWs.slider : JSON.stringify(curWs.slider ?? []),
        }).catch(console.error);
      }
    } else {
      // 3. CLI mode: Update CLI runner config
      setWorkspaceCliConfigs((prev) => ({
        ...prev,
        [cfg.runner]: {
          model: cfg.model,
          effort: cfg.effort || "Medium",
        },
      }));

      if (curWs) {
        // Keep existing chat defaultModel in DB! Do NOT overwrite with CLI model!
        const safeChatModel = getValidChatModel(curWs.default_model, curWs.default_provider);
        api.updateWorkspace(currentWorkspaceId, {
          defaultRunMode: "cli",
          defaultCli: cfg.runner,
          defaultModel: safeChatModel,
          defaultProvider: curWs.default_provider,
          scriptSetup: curWs.script_setup || "",
          scriptRun: curWs.script_run || "",
          scriptTeardown: curWs.script_teardown || "",
          scriptAutoRun: curWs.script_auto_run || false,
          repoUrl: curWs.repo_url || "",
          description: curWs.description || "",
          tagline: curWs.tagline || null,
          details: curWs.details || null,
          logoUrl: curWs.logo_url || null,
          imageUrl: curWs.image_url || null,
          slider: typeof curWs.slider === "string" ? curWs.slider : JSON.stringify(curWs.slider ?? []),
        }).catch(console.error);

        api.updateWorkspaceCli(currentWorkspaceId, cfg.runner).catch(console.error);
      }

      // Update CLI configuration on disk
      try {
        await api.updateCliConfig(cfg.runner, cfg.model, cfg.effort);
      } catch (err) {
        console.error("Failed to update CLI config:", err);
      }

      // Update running terminal sessions
      setTerminalSessions((prev) =>
        prev.map((s) => {
          const itemCli = resolveRunnerCli(s.cli, s.name);
          if (s.id === activeTerminalId || (itemCli && itemCli.toLowerCase() === cfg.runner.toLowerCase())) {
            return {
              ...s,
              cli: cfg.runner,
              model: cfg.model,
            };
          }
          return s;
        })
      );

      // If active terminal is live Claude or Codex, send /model and /effort
      if (activeTerminalSession && activeTerminalSession.cli === cfg.runner) {
        if (cfg.runner === "claude") {
          const alias = cfg.model.includes("haiku")
            ? (cfg.model.includes("4.5") ? "haiku-4.5" : "haiku")
            : cfg.model.includes("opus")
              ? "opus"
              : cfg.model.includes("sonnet")
                ? "sonnet"
                : cfg.model;
          api.writeSession(activeTerminalId, `/model ${alias}\r`).catch(() => { });
          if (cfg.effort) {
            api.writeSession(activeTerminalId, `/effort ${cfg.effort.toLowerCase()}\r`).catch(() => { });
          }
        } else if (cfg.runner === "codex") {
          api.writeSession(activeTerminalId, `/model ${cfg.model}\r`).catch(() => { });
        }
      }

      window.dispatchEvent(
        new CustomEvent("cli-config-changed", {
          detail: { cli: cfg.runner, model: cfg.model, effort: cfg.effort },
        })
      );
    }
  };

  useEffect(() => {
    const handleCliConfigChange = (e: any) => {
      const detail = e.detail;
      if (!detail?.cli) return;
      const { cli, model, effort } = detail;
      if (model) {
        setTerminalSessions((prev) =>
          prev.map((s) => {
            const itemCli = resolveRunnerCli(s.cli, s.name);
            if (itemCli && itemCli === cli) {
              return { ...s, model };
            }
            return s;
          })
        );
        setWorkspaceCliConfigs((prev) => ({
          ...prev,
          [cli]: {
            model,
            effort: effort || prev[cli]?.effort || "Medium",
          },
        }));
      }
    };
    window.addEventListener("cli-config-changed", handleCliConfigChange);
    return () => window.removeEventListener("cli-config-changed", handleCliConfigChange);
  }, []);

  const handleQuickApprove = async (taskId: string) => {
    if (taskId.startsWith("inbox-")) {
      const inboxId = Number(taskId.replace("inbox-", ""));
      const item = inboxItems.find((i) => i.id === inboxId);
      if (item?.approval_id) {
        await api.approveBotAction(item.approval_id, undefined, false).catch(console.error);
      }
      if (!isNaN(inboxId)) {
        await api.markInboxRead(inboxId).catch(console.error);
        fetchInbox();
      }
    } else {
      setLocalWorkspaceTasks((prev) => ({
        ...prev,
        [currentWorkspaceId]: (prev[currentWorkspaceId] || []).map((t) =>
          t.id === taskId ? { ...t, status: "done" as const } : t
        ),
      }));
    }
    if (selectedTaskId === taskId) {
      setSelectedTaskId(null);
    }
  };

  const handleQuickDeny = async (taskId: string) => {
    if (taskId.startsWith("inbox-")) {
      const inboxId = Number(taskId.replace("inbox-", ""));
      const item = inboxItems.find((i) => i.id === inboxId);
      if (item?.approval_id) {
        await api.denyBotAction(item.approval_id, "Denied from mobile companion").catch(console.error);
      }
      if (!isNaN(inboxId)) {
        await api.markInboxRead(inboxId).catch(console.error);
        fetchInbox();
      }
    } else {
      setLocalWorkspaceTasks((prev) => ({
        ...prev,
        [currentWorkspaceId]: (prev[currentWorkspaceId] || []).map((t) =>
          t.id === taskId ? { ...t, status: "done" as const } : t
        ),
      }));
    }
    if (selectedTaskId === taskId) {
      setSelectedTaskId(null);
    }
  };

  const handleOpenDiffForTask = (task: MobileTaskDetail | MobileTaskSummary) => {
    const fullTask = activeWorkspaceTasks.find((t) => t.id === task.id);
    if (fullTask) {
      setActiveDiffTask(fullTask);
      setShowDiffSheet(true);
    }
  };

  const handleNewTaskPrompt = async (prompt: string) => {
    const isChat = activeConfig.runner === "native-chat" || activeConfig.runner === "openrouter";
    const runnerDisplay = activeConfig.runner === "openrouter" ? "OpenRouter" : isChat ? "Native Chat" : (runnerLabel || activeConfig.runner);
    const newTask: MobileTaskDetail = {
      id: `task-${Date.now()}`,
      title: prompt,
      branchName: isChat
        ? `chat/job-${Date.now().toString().slice(-4)}`
        : `cli/job-${Date.now().toString().slice(-4)}`,
      modelName: modelLabel,
      status: "working",
      elapsedTime: "Just now",
      changedFilesCount: 0,
      additions: 0,
      deletions: 0,
      summaryText: `Agent dispatched with ${runnerDisplay} using ${modelLabel}`,
      runner: activeConfig.runner,
      provider: activeConfig.provider,
      steps: [
        {
          id: `step-${Date.now()}-1`,
          type: "status",
          title: `Runner: ${runnerDisplay} (${isChat ? "In-App Chat" : "Workspace Agent CLI"})`,
          detail: `Mode: ${activeConfig.runner}`,
          isSuccess: true,
        },
        {
          id: `step-${Date.now()}-2`,
          type: "think",
          title: `Model: ${modelLabel} (${activeConfig.model})`,
          detail: activeConfig.effort && activeConfig.effort !== "none" ? `Effort: ${activeConfig.effort}` : undefined,
          isSuccess: true,
        },
        {
          id: `step-${Date.now()}-3`,
          type: "command",
          title: `Project: "${currentWorkspaceName}" → Task: "${prompt}"`,
          isSuccess: true,
        },
      ],
    };
    setLocalWorkspaceTasks((prev) => ({
      ...prev,
      [currentWorkspaceId]: [newTask, ...(prev[currentWorkspaceId] || [])],
    }));
    setSelectedTaskId(newTask.id);

    // Prompt dispatches start or record a session (NOT a background task in TasksView.tsx)
    if (isChat) {
      const projKey = (currentWs?.project_id || currentWs?.name || `proj-${currentWorkspaceId}`) as string;
      try {
        const sess = await api.createChatSession(projKey, currentWorkspaceId, currentWorktree);
        api.renameChatSession(sess.id, prompt.slice(0, 40)).catch(() => { });
        await api.addChatMessage(
          sess.id,
          "user",
          prompt,
          activeConfig.provider || "google",
          activeConfig.model,
        );
        window.dispatchEvent(new CustomEvent("sessions-refresh"));

        // Fire AI call in background BEFORE navigating to chat view.
        // This ensures the assistant reply is in DB when MobileChatView loads,
        // so it doesn't depend on component lifecycle to trigger the AI call.
        const _sessId = sess.id;
        const _wsId = currentWorkspaceId;
        const _provider = activeConfig.provider || "google";
        const _model = activeConfig.model;
        const _msgs = [{ role: "user" as const, content: prompt }];
        const _baseHost = getTargetHostUrl().replace(/\/$/, "") || "http://192.168.29.159:1420";
        (async () => {
          try {
            const r = await fetch(`${_baseHost}/api/ipc`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                cmd: "chat_send",
                args: { requestId: `mobile-${Date.now()}`, workspaceId: _wsId, sessionId: _sessId, provider: _provider, model: _model, messages: _msgs },
              }),
            });
            const statusText = `[AI] status=${r.status} ok=${r.ok}`;
            if (r.ok) {
              const data = await r.json();
              const reply = data?.result?.reply || data?.reply;
              if (reply) {
                await api.addChatMessage(_sessId, "assistant", reply, _provider, _model);
                window.dispatchEvent(new CustomEvent("sessions-refresh"));
                // Store debug info in sessionStorage for inspection
                try { sessionStorage.setItem("last_ai_debug", `OK: ${reply.slice(0, 80)}`); } catch { }
              } else {
                try { sessionStorage.setItem("last_ai_debug", `${statusText} no reply in: ${JSON.stringify(data).slice(0, 100)}`); } catch { }
              }
            } else {
              const errText = await r.text().catch(() => "");
              try { sessionStorage.setItem("last_ai_debug", `FAIL: ${statusText} body: ${errText.slice(0, 100)}`); } catch { }
            }
          } catch (e: any) {
            console.warn("[MobileShell] Background AI call failed:", e);
            try { sessionStorage.setItem("last_ai_debug", `CATCH: ${e?.message || String(e)}`); } catch { }
          }
        })();

        setActiveChatSessionId(sess.id);
        setActiveTab("chat");

        // Sync to desktop Mac: open the new chat tab immediately on desktop!
        const tabId = `${currentWorkspaceId}:chat:${sess.id}`;
        onOpenDesktopTab?.(currentWorkspaceId, "chat", tabId, currentWorktree);
        api.openRemoteTab(currentWorkspaceId, "chat", tabId, currentWorktree, currentWs?.project_id || undefined, getTargetHostUrl()).catch(() => { });
      } catch (err) {
        console.warn("Failed to create chat session from mobile:", err);
        setSelectedTaskId(newTask.id);
        setActiveTab("inbox");
      }
    } else {
      const cliSessionId = `${currentWorkspaceId}:${activeConfig.runner}-${Date.now()}`;
      const cliModel = activeConfig.model || getDefaultModelForCli(activeConfig.runner) || "";
      const cliEffort = activeConfig.effort || "Medium";
      const cliDisplayName = activeConfig.runner === "claude" ? "Claude Code"
        : activeConfig.runner === "antigravity" ? "Antigravity"
          : activeConfig.runner === "codex" ? "Codex"
            : activeConfig.runner === "droid" ? "Droid"
              : activeConfig.runner === "cursor" ? "Cursor"
                : activeConfig.runner.toUpperCase();

      // 1. FIRST: Ensure CLI config on disk is set to the model & effort user selected before starting CLI
      try {
        await api.updateCliConfig(activeConfig.runner, cliModel, cliEffort);
      } catch (err) {
        console.warn("Failed to set CLI config before startSession:", err);
      }
      window.dispatchEvent(
        new CustomEvent("cli-config-changed", {
          detail: { cli: activeConfig.runner, model: cliModel, effort: cliEffort },
        })
      );

      // Open tab on desktop Mac in real time
      onOpenDesktopTab?.(currentWorkspaceId, activeConfig.runner, cliSessionId, currentWorktree, currentWs?.project_id || undefined, prompt);
      api.openRemoteTab(
        currentWorkspaceId,
        activeConfig.runner,
        cliSessionId,
        currentWorktree,
        currentWs?.project_id || undefined,
        getTargetHostUrl(),
        prompt
      ).catch(() => { });

      // Register session in DB, chat messages, and session log files
      try {
        await api.logSession(
          currentWorkspaceId,
          cliSessionId,
          activeConfig.runner,
          prompt.slice(0, 60),
          cliModel || undefined,
        );
        await api.addChatMessage(
          cliSessionId,
          "user",
          prompt,
          activeConfig.runner,
          cliModel || null,
        ).catch(() => { });
        window.dispatchEvent(new CustomEvent("sessions-refresh"));
      } catch (err) {
        console.warn("Failed to record cli session:", err);
      }

      // Add CLI terminal session
      const cliSessionName = `${cliDisplayName} (${currentWorkspaceName})`;
      setTerminalSessions((prev) => [
        ...prev.map((s) => ({ ...s, isActive: false })),
        { id: cliSessionId, name: cliSessionName, cli: activeConfig.runner, model: cliModel, type: "agent", isActive: true },
      ]);
      setActiveTerminalId(cliSessionId);
      updateSessionLogs(cliSessionId, [
        ...getCliStartupBanner(activeConfig.runner, currentWorkspaceName, getDisplayWorkspacePath(currentWs, currentWorktree, currentDevice)),
        `❯ Executing: ${prompt}`,
      ]);
      setActiveTab("terminal");

      const isDesktopTauri =
        typeof window !== "undefined" &&
        Boolean((window as any).__TAURI_INTERNALS__) &&
        !isMobileClient();

      if (currentDevice.isCurrentMachine && isDesktopTauri) {
        api.startSession(
          currentWorkspaceId,
          cliSessionId,
          activeConfig.runner,
          24,
          80,
          undefined,
          theme === "dark",
          currentWorktree,
          prompt
        ).catch((err) => {
          console.warn("Failed to spawn live pty for cli:", err);
        });
      } else {
        // Guarantee host spawns the PTY process even if desktop UI tab is still initializing
        api.startSession(
          currentWorkspaceId,
          cliSessionId,
          activeConfig.runner,
          24,
          80,
          undefined,
          theme === "dark",
          currentWorktree,
          prompt
        ).catch(() => { });

        const rawHost = getTargetHostUrl();
        if (rawHost) {
          const remoteHost = getActiveRemoteHost();
          let token = remoteHost?.token || "";
          if (!token && typeof window !== "undefined" && Boolean((window as any).__TAURI_INTERNALS__)) {
            token = await api.getApiToken().catch(() => "");
          }
          const sendInput = (targetUrl: string) => {
            fetch(`${targetUrl.replace(/\/$/, "")}/api/terminal/input`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(token ? { "x-superconsole-token": token, Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({ sessionId: cliSessionId, data: prompt + "\r" }),
            }).catch(() => { });
          };

          const urlsToTry = [rawHost];
          try {
            const p = new URL(rawHost);
            if (p.port === "1420") {
              p.port = "4665";
              urlsToTry.push(p.origin);
            }
          } catch { }

          // Progressive delivery — send once after PTY process is initialized
          const delays = [1200];
          delays.forEach((delay) => {
            setTimeout(() => {
              urlsToTry.forEach((u) => sendInput(u));
            }, delay);
          });
        }
      }
    }

    setTerminalLogs((prev) => [
      ...prev,
      `[Session Started] Dispatched ${isChat ? "Chat" : activeConfig.runner} (${modelLabel})`,
      `❯ ${prompt}`,
    ]);
  };

  const handleCloseTerminalSession = async (sessId: string) => {
    try {
      await api.stopSession(sessId).catch(() => { });
    } catch { }
    api.closeRemoteTab(currentWorkspaceId, sessId).catch(() => { });
    onCloseDesktopTab?.(currentWorkspaceId, sessId);
    window.dispatchEvent(new CustomEvent("sessions-refresh"));

    setTerminalSessions((prev) => {
      const next = prev.filter((s) => s.id !== sessId);
      if (next.length === 0) {
        const fallbackId = `term-default-${currentWorkspaceId}`;
        const fallback: TerminalSession = {
          id: fallbackId,
          name: `zsh (${currentWorkspaceName})`,
          type: "bash",
          isActive: true,
        };
        setActiveTerminalId(fallbackId);
        return [fallback];
      }
      if (activeTerminalId === sessId) {
        const nextActive = next[0];
        nextActive.isActive = true;
        setActiveTerminalId(nextActive.id);
      }
      return next;
    });
  };

  const handleKillTerminalProcess = async () => {
    const sessId = activeTerminalId;
    try {
      await api.stopSession(sessId).catch(() => { });
    } catch { }
    window.dispatchEvent(new CustomEvent("sessions-refresh"));
    updateSessionLogs(sessId, (prev) => [
      ...prev,
      `[Process ended at ${new Date().toLocaleTimeString()}]`,
    ]);
  };

  const handleRestartTerminalSession = async () => {
    const sessId = activeTerminalId;
    const sess = activeTerminalSession;
    try {
      await api.stopSession(sessId).catch(() => { });
    } catch { }
    window.dispatchEvent(new CustomEvent("sessions-refresh"));
    const runner = sess?.cli;
    const banner = runner
      ? getCliStartupBanner(runner, currentWorkspaceName, getDisplayWorkspacePath(currentWs, currentWorktree, currentDevice))
      : [
        "SuperConsole Pocket Terminal (Darwin arm64)",
        `Connected to host: ${currentDevice.name} (${currentDevice.ipAddress || "Loopback"})`,
        `❯ ${getDisplayWorkspacePath(currentWs, currentWorktree, currentDevice)}`,
        "❯ Session restarted.",
      ];
    updateSessionLogs(sessId, banner);
    if (typeof window !== "undefined" && (window as any).__TAURI_INTERNALS__) {
      api.startSession(
        currentWorkspaceId,
        sessId,
        runner || "shell",
        24,
        80,
        undefined,
        theme === "dark",
        currentWorktree
      ).catch(() => { });
    }
  };

  const handleTerminalCommand = async (cmd: string, overrideRunner?: string, targetSessionId?: string) => {
    const trimmed = cmd.trim();
    if (!trimmed) return;

    const sessId = targetSessionId || activeTerminalId;

    if (trimmed === "clear") {
      updateSessionLogs(sessId, []);
      setTerminalLogs([]);
      return;
    }

    const appendLog = (line: string) => {
      updateSessionLogs(sessId, (prev) => [...prev, line]);
      setTerminalLogs((prev) => [...prev, line]);
    };

    appendLog(`❯ ${trimmed}`);
    try {
      const currentRunner = overrideRunner || activeTerminalSession?.cli || (activeTerminalSession?.type === "agent" ? activeConfig.runner : "shell");

      // If a live PTY session is running for this session ID, write directly to the PTY
      try {
        const isLive = await api.sessionActive(sessId).catch(() => false);
        if (isLive) {
          await api.writeSession(sessId, trimmed + "\r");
          api.addChatMessage(sessId, "user", trimmed, currentRunner || null, activeTerminalSession?.model || null).catch(() => { });
          return;
        }
      } catch { }

      let commandToRun = trimmed;
      if (currentRunner === "antigravity") {
        commandToRun = trimmed.startsWith("agy ") ? trimmed : `agy -p ${JSON.stringify(trimmed)}`;
      } else if (currentRunner === "claude") {
        commandToRun = trimmed.startsWith("claude ") ? trimmed : `claude -p ${JSON.stringify(trimmed)}`;
      } else if (currentRunner === "codex") {
        commandToRun = trimmed.startsWith("codex ") ? trimmed : `codex ${JSON.stringify(trimmed)}`;
      } else if (currentRunner === "droid") {
        commandToRun = trimmed.startsWith("droid ") ? trimmed : `droid ${JSON.stringify(trimmed)}`;
      }

      if (currentRunner && currentRunner !== "shell" && currentRunner !== "bash" && currentRunner !== "zsh") {
        const cliCfg = workspaceCliConfigs[currentRunner];
        const cliModel = activeTerminalSession?.model || cliCfg?.model || getDefaultModelForCli(currentRunner);
        const cliEffort = cliCfg?.effort || "Medium";
        if (cliModel) {
          try {
            await api.updateCliConfig(currentRunner, cliModel, cliEffort);
          } catch { }
        }
      }

      const res = await api.execCommand(commandToRun, currentWs?.path);
      const outLines: string[] = [];
      if (res.stdout) {
        outLines.push(...res.stdout.trimEnd().split("\n"));
      }
      if (res.stderr) {
        outLines.push(...res.stderr.trimEnd().split("\n"));
      }
      if (outLines.length === 0 && res.exitCode === 0) {
        outLines.push(`[Process finished with exit code 0]`);
      }
      for (const line of outLines) {
        appendLog(line);
      }

      // Persist command and outputs into chat messages and session history
      api.addChatMessage(sessId, "user", trimmed, currentRunner || null, activeTerminalSession?.model || null).catch(() => { });
      if (outLines.length > 0) {
        api.addChatMessage(sessId, "assistant", outLines.join("\n"), currentRunner || null, activeTerminalSession?.model || null).catch(() => { });
      }
      if (currentRunner && currentRunner !== "shell") {
        api.logSession(currentWorkspaceId, sessId, currentRunner, trimmed.slice(0, 60), activeTerminalSession?.model).catch(() => { });
      }
    } catch (err: any) {
      appendLog(`[Error executing command] ${err?.message || String(err)}`);
    }
  };

  const handleNewTerminalSession = () => {
    const termCount = terminalSessions.length + 1;
    const newId = `${currentWorkspaceId}:shell-${Date.now()}`;
    onOpenDesktopTab?.(currentWorkspaceId, "shell", newId, currentWorktree);
    api.openRemoteTab(currentWorkspaceId, "shell", newId, currentWorktree, currentWs?.project_id || undefined, getTargetHostUrl()).catch(() => { });
    const newSession: TerminalSession = {
      id: newId,
      name: `zsh ${termCount} (${currentWorkspaceName})`,
      type: "bash",
      isActive: true,
    };

    setTerminalSessions((prev) => [
      ...prev.map((s) => ({ ...s, isActive: false })),
      newSession,
    ]);
    setActiveTerminalId(newId);

    const banner = [
      "SuperConsole Pocket Terminal (Darwin arm64)",
      `Connected to host: ${currentDevice.name} (${currentDevice.ipAddress || "Loopback"})`,
      `❯ ${getDisplayWorkspacePath(currentWs, currentWorktree, currentDevice)}`,
      "❯ Shell ready.",
    ];

    updateSessionLogs(newId, banner);
    setActiveTab("terminal");

    const isDesktopTauri =
      typeof window !== "undefined" &&
      Boolean((window as any).__TAURI_INTERNALS__) &&
      !isMobileClient();

    if (currentDevice.isCurrentMachine && isDesktopTauri) {
      api.startSession(
        currentWorkspaceId,
        newId,
        "shell",
        24,
        80,
        undefined,
        theme === "dark",
        currentWorktree
      ).catch(() => { });
    }
  };

  const handleNewSession = () => {
    setWorkspaceRunners((prev) => ({
      ...prev,
      [currentWorkspaceId]: "native-chat",
    }));
    setSelectedTaskId(null);
    setActiveTab("inbox");
    setFocusInputTrigger(Date.now());

    // Open a fresh new chat draft on desktop Mac
    const draftId = `${currentWorkspaceId}:chat:draft:${Date.now()}`;
    onOpenDesktopTab?.(currentWorkspaceId, "chat", draftId, currentWorktree);
    api.openRemoteTab(currentWorkspaceId, "chat", draftId, currentWorktree, currentWs?.project_id || undefined, getTargetHostUrl()).catch(() => { });
  };

  const handleNewChatSession = async () => {
    const projKey = (currentWs?.project_id || currentWs?.name || `proj-${currentWorkspaceId}`) as string;
    try {
      const newSess = await api.createChatSession(projKey, currentWorkspaceId, currentWorktree);
      window.dispatchEvent(new CustomEvent("sessions-refresh"));
      setActiveChatSessionId(newSess.id);
      setActiveTab("chat");

      // Sync to desktop Mac: open the new chat tab immediately on desktop!
      const tabId = `${currentWorkspaceId}:chat:${newSess.id}`;
      onOpenDesktopTab?.(currentWorkspaceId, "chat", tabId, currentWorktree);
      api.openRemoteTab(currentWorkspaceId, "chat", tabId, currentWorktree, currentWs?.project_id || undefined, getTargetHostUrl()).catch(() => { });
    } catch {
      setSelectedTaskId(null);
      setActiveTab("inbox");
      setFocusInputTrigger(Date.now());
    }
  };

  const handleNewCliSession = async (cli: string) => {
    const cliCfg = workspaceCliConfigs[cli];
    const cliModel = cliCfg?.model || (activeConfig.runner === cli && isModelValidForCli(cli, activeConfig.model) ? activeConfig.model : getDefaultModelForCli(cli));
    const cliEffort = cliCfg?.effort || "Medium";

    // Set model & effort in CLI config on disk first
    if (cliModel) {
      try {
        await api.updateCliConfig(cli, cliModel, cliEffort);
      } catch { }
    }
    window.dispatchEvent(
      new CustomEvent("cli-config-changed", {
        detail: { cli, model: cliModel, effort: cliEffort },
      })
    );

    const termId = `${currentWorkspaceId}:${cli}-${Date.now()}`;
    onOpenDesktopTab?.(currentWorkspaceId, cli, termId, currentWorktree);
    api.openRemoteTab(currentWorkspaceId, cli, termId, currentWorktree, currentWs?.project_id || undefined, getTargetHostUrl()).catch(() => { });

    setWorkspaceRunners((prev) => ({
      ...prev,
      [currentWorkspaceId]: cli,
    }));
    if (cliModel) {
      setWorkspaceCliConfigs((prev) => ({
        ...prev,
        [cli]: {
          model: cliModel,
          effort: cliEffort,
        },
      }));
    }

    const cliDisplayName = cli === "claude" ? "Claude Code"
      : cli === "antigravity" ? "Antigravity"
        : cli === "codex" ? "Codex"
          : cli === "droid" ? "Droid"
            : cli === "cursor" ? "Cursor"
              : cli.toUpperCase();
    const newSession: TerminalSession = {
      id: termId,
      name: `${cliDisplayName} (${currentWorkspaceName})`,
      cli,
      model: cliModel,
      type: "agent",
      isActive: true,
    };
    setTerminalSessions((prev) => [
      ...prev.map((s) => ({ ...s, isActive: false })),
      newSession,
    ]);
    setActiveTerminalId(termId);
    const banner = getCliStartupBanner(cli, currentWorkspaceName, getDisplayWorkspacePath(currentWs, currentWorktree, currentDevice));
    updateSessionLogs(termId, banner);
    setActiveTab("terminal");

    // Persist new session to SQLite DB and notify desktop SessionsView
    api.logSession(
      currentWorkspaceId,
      termId,
      cli,
      `${cliDisplayName} session`,
      cliModel,
    ).then(() => {
      window.dispatchEvent(new CustomEvent("sessions-refresh"));
    }).catch(() => {
      window.dispatchEvent(new CustomEvent("sessions-refresh"));
    });

    const isDesktopTauri =
      typeof window !== "undefined" &&
      Boolean((window as any).__TAURI_INTERNALS__) &&
      !isMobileClient();

    if (currentDevice.isCurrentMachine && isDesktopTauri) {
      api.startSession(
        currentWorkspaceId,
        termId,
        cli,
        24,
        80,
        undefined,
        theme === "dark",
        currentWorktree
      ).catch((err) => {
        console.warn("Failed to spawn live pty for cli:", err);
      });
    } else {
      api.startSession(
        currentWorkspaceId,
        termId,
        cli,
        24,
        80,
        undefined,
        theme === "dark",
        currentWorktree
      ).catch(() => { });
    }
  };

  const handleNewTerminal = () => {
    const newTermId = `${currentWorkspaceId}:shell-${Date.now()}`;
    onOpenDesktopTab?.(currentWorkspaceId, "shell", newTermId, currentWorktree);
    api.openRemoteTab(currentWorkspaceId, "shell", newTermId, currentWorktree, currentWs?.project_id || undefined, getTargetHostUrl()).catch(() => { });
    const newTermName = `zsh ${terminalSessions.length + 1} (${currentWorkspaceName})`;
    setTerminalSessions((prev) => [
      ...prev.map((s) => ({ ...s, isActive: false })),
      { id: newTermId, name: newTermName, type: "bash", isActive: true },
    ]);
    setActiveTerminalId(newTermId);
    updateSessionLogs(newTermId, [
      `[New Terminal] Session opened at ${new Date().toLocaleTimeString()}`,
      `❯ Workspace: ${currentWorkspaceName} (${getDisplayWorkspacePath(currentWs, currentWorktree, currentDevice)})`,
    ]);
    setActiveTab("terminal");

    const isDesktopTauri =
      typeof window !== "undefined" &&
      Boolean((window as any).__TAURI_INTERNALS__) &&
      !isMobileClient();

    if (currentDevice.isCurrentMachine && isDesktopTauri) {
      api.startSession(
        currentWorkspaceId,
        newTermId,
        "shell",
        24,
        80,
        undefined,
        theme === "dark",
        currentWorktree
      ).catch(() => { });
    } else {
      api.startSession(
        currentWorkspaceId,
        newTermId,
        "shell",
        24,
        80,
        undefined,
        theme === "dark",
        currentWorktree
      ).catch(() => { });
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={cn(
        "flex flex-col h-screen w-full max-w-md mx-auto bg-background text-foreground overflow-hidden relative shadow-2xl select-none",
        className
      )}
    >
      {/* Top Mobile Header (Sticky, with Org > Project breadcrumb and TopBar styling) */}
      <MobileHeader
        organizations={organizations}
        activeOrgId={activeOrgId}
        workspaces={availableWorkspaces}
        activeWorkspaceId={currentWorkspaceId}
        activeDevice={currentDevice}
        onOpenWorkspaceSheet={() => setShowWorkspaceSheet(true)}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setSelectedTaskId(null);
          if (tab !== "chat") setActiveChatSessionId(null);
          setActiveTab(tab);
        }}
        pendingApprovalsCount={pendingApprovalsCount}
        onToggleDesktopView={onToggleDesktopView}
        onOpenMenu={() => setShowMenuSheet(true)}
      />

      {/* Main Body Content */}
      <main className="flex-1 overflow-hidden relative">
        {(activeTab === "inbox" || activeTab === "approvals") && (
          <>
            {selectedTask ? (
              <MobileTaskDetailView
                task={selectedTask}
                onBack={() => setSelectedTaskId(null)}
                onOpenDiff={() => handleOpenDiffForTask(selectedTask)}
                onApproveAndMerge={() => {
                  handleQuickApprove(selectedTask.id);
                  setSelectedTaskId(null);
                  setActiveTab("inbox");
                }}
                onDeny={() => {
                  handleQuickDeny(selectedTask.id);
                  setSelectedTaskId(null);
                  setActiveTab("inbox");
                }}
                onSendMessage={(msg) => {
                  setLocalWorkspaceTasks((prev) => ({
                    ...prev,
                    [currentWorkspaceId]: (prev[currentWorkspaceId] || []).map((t) =>
                      t.id === selectedTask.id
                        ? {
                          ...t,
                          steps: [
                            ...t.steps,
                            {
                              id: `msg-${Date.now()}`,
                              type: "command" as const,
                              title: `User: ${msg}`,
                              isSuccess: true,
                            },
                          ],
                        }
                        : t
                    ),
                  }));
                }}
              />
            ) : (
              <MobileInboxView
                tasks={activeWorkspaceTasks.map((t) => ({
                  id: t.id,
                  title: t.title,
                  projectName: currentWorkspaceName,
                  branchName: t.branchName,
                  modelName: t.modelName,
                  status: t.status,
                  elapsedTime: t.elapsedTime,
                  changedFilesCount: t.changedFilesCount,
                  additions: t.additions,
                  deletions: t.deletions,
                  currentStepMessage:
                    t.status === "working" ? t.steps[t.steps.length - 1]?.title : undefined,
                  testsPassedCount: t.steps.filter((s) => s.isSuccess).length,
                  totalTestsCount: t.steps.length,
                  runner: t.runner,
                  provider: t.provider,
                }))}
                activeTab={activeTab}
                onSelectTask={(id) => {
                  setSelectedTaskId(id);
                  setActiveTab("inbox"); // Once opened, highlight inbox icon
                }}
                onQuickApprove={handleQuickApprove}
                onQuickReviewDiff={handleOpenDiffForTask}
                selectedRunner={activeConfig.runner}
                selectedRunnerLabel={runnerLabel}
                selectedModelName={modelLabel}
                selectedProvider={activeConfig.provider}
                onOpenModelPicker={() => setShowModelPicker(true)}
                onSubmitPrompt={handleNewTaskPrompt}
                onNewSession={handleNewSession}
                onNewChatSession={handleNewChatSession}
                onNewCliSession={handleNewCliSession}
                onNewTerminal={handleNewTerminal}
                activeDeviceName={currentDevice.name}
                onOpenEnvironments={() => setShowEnvironmentsSheet(true)}
                focusInputTrigger={focusInputTrigger}
                onOpenFiles={() => setShowFilesView(true)}
                workspaceId={currentWorkspaceId}
                onToggleDesktopView={onToggleDesktopView}
                onOpenGitSheet={(view = "menu") => {
                  if (view === "branches") {
                    setShowBranchesSheet(true);
                  } else {
                    setGitSheetInitialView(view);
                    setShowGitSheet(true);
                  }
                }}
                onOpenBranchesSheet={() => {
                  setShowBranchesSheet(true);
                }}
                onOpenWorktreeSheet={() => {
                  setShowWorktreeSheet(true);
                }}
                onOpenCommit={() => {
                  setGitSheetInitialView("commit");
                  setShowGitSheet(true);
                }}
                onOpenDiffSheet={() => setShowDiffSheet(true)}
              />
            )}
          </>
        )}

        {activeTab === "tasks" && (
          <MobileTasksView
            workspace={currentWs}
            onOpenCreateTask={() => {
              setEditingJob(null);
              setShowJobsDialog(true);
            }}
            onEditTask={(job) => {
              setEditingJob(job);
              setShowJobsDialog(true);
            }}
            onResumeSession={(_wsId, cli, sessionId) => {
              setActiveTab("terminal");
              setTerminalLogs((prev) => [
                ...prev,
                `[Task Attached] Attached to ${cli} (${sessionId})`,
              ]);
            }}
          />
        )}

        {activeTab === "sessions" && (
          <MobileSessionsView
            workspace={currentWs}
            currentDevice={currentDevice}
            devices={displayDevices}
            onResumeCliSession={async (sessionId, cli, sessionData) => {
              const cleanResumeId = extractCleanResumeId(sessionId) || sessionId;
              const termId = `cli-${cli}-${Date.now()}`;
              const cliDisplayName = cli === "claude" ? "Claude Code"
                : cli === "antigravity" ? "Antigravity"
                  : cli === "codex" ? "Codex"
                    : cli === "droid" ? "Droid"
                      : cli === "cursor" ? "Cursor"
                        : (cli || "CLI");
              const sessModel = sessionData?.model || (cli ? getDefaultModelForCli(cli, currentWs?.default_model) : undefined);

              setTerminalSessions((prev) => [
                ...prev.map((s) => ({ ...s, isActive: false })),
                { id: termId, name: `${cliDisplayName} (${currentWorkspaceName})`, cli, model: sessModel, type: "agent", isActive: true },
              ]);
              setActiveTerminalId(termId);

              // Open tab on desktop Mac in real time
              onOpenDesktopTab?.(currentWorkspaceId, cli, termId, currentWorktree);
              api.openRemoteTab(currentWorkspaceId, cli, termId, currentWorktree, currentWs?.project_id || undefined, getTargetHostUrl()).catch(() => { });

              // 1. Register active session in SQLite DB and notify desktop SessionsView
              api.logSession(
                currentWorkspaceId,
                cleanResumeId,
                cli,
                `${cliDisplayName} resumed: ${sessionData?.label || sessionId}`,
                sessModel,
              ).then(() => {
                window.dispatchEvent(new CustomEvent("sessions-refresh"));
              }).catch(() => { });

              // 2. Format startup logs
              const cleanModel = sessModel ? (sessModel.includes("/") ? sessModel.split("/").slice(1).join("/") : sessModel) : "";
              const titleText = (cliDisplayName + " (Resumed)").slice(0, 31);
              const initialLogs = [
                "╭──────────────────────────────────╮",
                `│ ✦ ${titleText.padEnd(31, " ")}│`,
                "╰──────────────────────────────────╯",
                `❯ ${getDisplayWorkspacePath(currentWs, currentWorktree, currentDevice)}`,
                `❯ Resumed from: ${sessionId}`,
                ...(cleanModel ? [`❯ Model: ${cleanModel}`] : []),
                ...(sessionData?.started_at ? [`❯ Started: ${new Date(sessionData.started_at).toLocaleString()}`] : []),
                ...(sessionData?.label ? [`❯ Previous Prompt: ${sessionData.label}`] : []),
              ];

              updateSessionLogs(termId, [
                ...initialLogs,
                "❯ Restoring session history...",
              ]);

              // 3. Fetch past conversation messages from SQLite chat_messages table
              let restoredMessages: string[] = [];
              try {
                const pastMessages = await api.listChatMessages(sessionId);
                if (pastMessages && pastMessages.length > 0) {
                  for (const m of pastMessages) {
                    if (m.role === "user") {
                      restoredMessages.push(`❯ ${m.content}`);
                    } else {
                      restoredMessages.push(...m.content.split("\n"));
                    }
                  }
                }
              } catch { }

              // 4. Fallback: fetch past conversation messages from native CLI sessions on disk (exact match only)
              if (restoredMessages.length === 0 && currentWs?.path) {
                try {
                  const cliList = await api.listCliSessions(currentWs.path, cli);
                  const match = cliList?.find(
                    (c) =>
                      c.id === sessionId ||
                      c.file_path?.includes(sessionId) ||
                      (cleanResumeId && (c.id === cleanResumeId || c.file_path?.includes(cleanResumeId)))
                  );

                  if (match) {
                    const targetPath = match.file_path || cleanResumeId || sessionId;
                    const msgs = await api.readCliSession(targetPath, cli);
                    if (msgs && msgs.length > 0) {
                      for (const m of msgs) {
                        if (m.role === "user") {
                          restoredMessages.push(`❯ ${m.content}`);
                        } else if (m.role === "assistant" || m.role === "model") {
                          restoredMessages.push(...m.content.split("\n"));
                        }
                      }
                    }
                  }
                } catch { }
              }

              // 4b. Ensure previous prompt/message from sessionData.label is included
              const prevPrompt = (sessionData?.label || "").trim();
              if (prevPrompt && !prevPrompt.toLowerCase().includes("resumed:") && !prevPrompt.toLowerCase().endsWith(" session")) {
                if (!restoredMessages.some((m) => m.includes(prevPrompt))) {
                  restoredMessages.unshift(`❯ ${prevPrompt}`);
                }
              }

              if (restoredMessages.length > 0) {
                updateSessionLogs(termId, [
                  ...initialLogs,
                  "❯ --- Previous Messages ---",
                  ...restoredMessages,
                  "───────────────────────────────────",
                  "❯ Session resumed. Ready for commands.",
                ]);
              } else {
                updateSessionLogs(termId, [
                  ...initialLogs,
                  "❯ Session resumed. Ready for commands.",
                ]);
              }

              // 5. Launch live PTY session with native or workspace resume ID (desktop machine only)
              const isDesktopTauri =
                typeof window !== "undefined" &&
                Boolean((window as any).__TAURI_INTERNALS__) &&
                !isMobileClient();

              if (currentDevice.isCurrentMachine && isDesktopTauri) {
                api.startSession(
                  currentWorkspaceId,
                  termId,
                  cli,
                  24,
                  80,
                  cleanResumeId || undefined,
                  theme === "dark",
                  currentWorktree
                ).catch((err) => {
                  console.warn("Failed to start live pty on resume:", err);
                });
              }

              setActiveTab("terminal");
            }}
            onSelectChatSession={(sessionId) => {
              setWorkspaceRunners((prev) => ({
                ...prev,
                [currentWorkspaceId]: "native-chat",
              }));
              setActiveChatSessionId(sessionId);
              setActiveTab("chat");

              // Sync to desktop Mac: open this chat session on desktop!
              const tabId = `${currentWorkspaceId}:chat:${sessionId}`;
              onOpenDesktopTab?.(currentWorkspaceId, "chat", tabId, currentWorktree);
              api.openRemoteTab(currentWorkspaceId, "chat", tabId, currentWorktree, currentWs?.project_id || undefined, getTargetHostUrl()).catch(() => { });
            }}
            onNewSession={handleNewSession}
            onNewChatSession={handleNewChatSession}
            onNewCliSession={handleNewCliSession}
            onNewTerminal={handleNewTerminal}
            onOpenFiles={() => setShowFilesView(true)}
          />
        )}

        {/* SuperBots list view */}
        {activeTab === "bots" && currentWs && (
          <MobileBotsView
            workspace={currentWs}
            onSelectBot={(_bot) => {
              // Navigate to sessions tab scoped to the selected bot
              // Full bot chat integration in Phase 4
              setActiveTab("sessions");
            }}
          />
        )}

        {/* Real Native Chat View with past messages */}
        {activeTab === "chat" && activeChatSessionId && currentWs && (
          <MobileChatView
            sessionId={activeChatSessionId}
            workspace={currentWs}
            onBack={() => {
              setActiveChatSessionId(null);
              setActiveTab("sessions");
            }}
            activeModelName={activeChatConfig.model}
            activeProviderName={activeChatConfig.provider}
            onOpenModelPicker={(sessModel, sessProvider) => {
              setChatPickerContext({ model: sessModel, provider: sessProvider });
              setShowModelPicker(true);
            }}
            onOpenTerminal={() => setActiveTab("terminal")}
            onOpenFiles={() => setShowFilesView(true)}
            onOpenGitSheet={() => setShowGitSheet(true)}
            onOpenDiffSheet={() => setShowDiffSheet(true)}
          />
        )}

        <div className={cn("h-full w-full", activeTab === "terminal" ? "block" : "hidden")}>
          <MobileTerminalView
            sessionId={activeTerminalId}
            sessionName={activeTerminalSession.name}
            sessionCli={activeTerminalSession.cli}
            sessionModel={activeTerminalSession.cli && activeTerminalSession.cli !== "shell" && activeTerminalSession.cli !== "bash" ? activeTerminalSession.model : undefined}
            workspaceDefaultModel={activeChatConfig.model}
            workspaceId={currentWorkspaceId}
            currentDevice={currentDevice}
            sessions={terminalSessions}
            onSelectSession={(id) => {
              setActiveTerminalId(id);
              setTerminalSessions((prev) =>
                prev.map((s) => ({ ...s, isActive: s.id === id }))
              );
            }}
            onModelChange={(newModel, newEffort) => {
              const currentCli = resolveRunnerCli(activeTerminalSession.cli, activeTerminalSession.name);
              if (!currentCli) return;
              setTerminalSessions((prev) =>
                prev.map((s) => (s.id === activeTerminalId ? { ...s, model: newModel } : s))
              );
              setWorkspaceCliConfigs((prev) => ({
                ...prev,
                [currentCli]: {
                  model: newModel,
                  effort: newEffort || prev[currentCli]?.effort || "Medium",
                },
              }));
            }}
            onCloseSession={handleCloseTerminalSession}
            onKillProcess={handleKillTerminalProcess}
            onRestartProcess={handleRestartTerminalSession}
            onNewSession={handleNewTerminalSession}
            onNewChatSession={handleNewChatSession}
            onNewCliSession={handleNewCliSession}
            onNewTerminal={handleNewTerminal}
            onOpenFiles={() => setShowFilesView(true)}
            outputLines={activeTerminalLogs}
            onSendCommand={(cmd) => handleTerminalCommand(cmd, activeTerminalSession.cli || currentWs?.default_cli || activeConfig.runner)}
            onClearOutput={() => {
              updateSessionLogs(activeTerminalId, []);
              setTerminalLogs([]);
            }}
          />
        </div>

        {activeTab === "environments" && (
          <div className="flex flex-col h-full bg-background p-4 space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Environments & Workstations</h2>
                <p className="text-xs text-muted-foreground">
                  Manage machines synced via SuperConsole CentralDB
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {displayDevices.map((device) => {
                const isSelected = device.id === currentDevice.id;
                const isCurrent = device.isCurrentMachine;
                return (
                  <div
                    key={device.id}
                    onClick={() => handleSelectDevice(device)}
                    className={cn(
                      "p-3.5 rounded-xl border transition-all cursor-pointer relative",
                      isSelected
                        ? "bg-neutral-900 border-primary ring-1 ring-primary/40 shadow-sm"
                        : "bg-neutral-950 border-neutral-900 hover:border-neutral-800"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "h-2 w-2 rounded-full shrink-0",
                            device.status === "online" ? "bg-emerald-400 animate-pulse" : "bg-neutral-600"
                          )}
                        />
                        <span className="text-xs font-semibold text-neutral-200">{device.name}</span>
                        {isCurrent && (
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-neutral-800 text-neutral-300 border border-neutral-700">
                            Current
                          </span>
                        )}
                        {isSelected && !isCurrent && (
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-primary/20 text-primary border border-primary/30 font-medium">
                            Active Host
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-neutral-500">{device.lastSeenAt}</span>
                    </div>
                    <div className="mt-2 text-[11px] font-mono text-neutral-500 flex items-center justify-between">
                      <span>{device.os}</span>
                      <span>{device.ipAddress || "Loopback"}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {currentDevice && !currentDevice.isCurrentMachine && (
              <div className="mt-4 p-3.5 rounded-xl bg-neutral-900/60 border border-neutral-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Radio className="h-4 w-4 text-primary animate-pulse" />
                    <span className="text-xs font-medium text-neutral-200">
                      Target: {currentDevice.name}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-400">
                    {currentDevice.status === "online" ? "Online" : "Offline"}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Companion terminal and sessions route to {currentDevice.name} ({currentDevice.ipAddress || "Loopback"}).
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab("terminal")}
                    className="flex-1 py-1.5 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    <span>Open Terminal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("inbox")}
                    className="py-1.5 px-3 rounded-lg bg-neutral-800 text-neutral-200 text-xs font-medium hover:bg-neutral-700 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Inbox className="h-3.5 w-3.5" />
                    <span>Inbox</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Subtle Dock Handle Indicator at the bottom middle (tap or swipe up in middle area to reveal dock) */}
      {!dockOpen && (
        <div className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none flex justify-center pb-1.5 pt-2">
          <button
            type="button"
            onClick={() => setDockOpen(true)}
            className="pointer-events-auto flex items-center justify-center px-8 py-2 cursor-pointer group focus:outline-none"
            title="App Dock"
            aria-label="Open App Dock"
          >
            <div className="w-12 h-1 rounded-full bg-muted-foreground/35 group-hover:bg-muted-foreground/70 transition-colors shadow-xs" />
          </button>
        </div>
      )}

      {/* Floating Icon-Only Navigation Dock (Appears on slide/swipe up) */}
      {dockOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] transition-opacity"
            onClick={() => setDockOpen(false)}
          />
          <div
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-bottom-4 duration-200 pointer-events-auto"
            onTouchStart={(e) => {
              touchDockStartY.current = e.touches[0].clientY;
            }}
            onTouchEnd={(e) => {
              if (touchDockStartY.current !== null) {
                const dy = e.changedTouches[0].clientY - touchDockStartY.current;
                if (dy > 30) {
                  setDockOpen(false);
                }
                touchDockStartY.current = null;
              }
            }}
          >
            <nav className="flex items-center gap-1.5 bg-[#1c1c1e] border border-[#2c2c2e] rounded-full p-1.5 shadow-2xl">
              {/* Inbox Tab */}
              <button
                type="button"
                onClick={() => {
                  setSelectedTaskId(null);
                  setActiveTab("inbox");
                  setDockOpen(false);
                }}
                className={cn(
                  "relative flex items-center justify-center h-10 w-10 rounded-full transition-colors cursor-pointer",
                  activeTab === "inbox" ? "bg-white text-black font-semibold shadow-sm" : "text-neutral-400 hover:text-white hover:bg-neutral-800"
                )}
                title="Inbox"
                aria-label="Inbox"
              >
                <Inbox className="h-4 w-4" />
              </button>

              {/* Notifications Tab */}
              <button
                type="button"
                onClick={() => {
                  setSelectedTaskId(null);
                  setActiveTab("approvals");
                  setDockOpen(false);
                }}
                className={cn(
                  "relative flex items-center justify-center h-10 w-10 rounded-full transition-colors cursor-pointer",
                  activeTab === "approvals" ? "bg-white text-black font-semibold shadow-sm" : "text-neutral-400 hover:text-white hover:bg-neutral-800"
                )}
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {pendingApprovalsCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 h-3.5 min-w-[14px] px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center shadow-xs">
                    {pendingApprovalsCount}
                  </span>
                )}
              </button>

              {/* Tasks Tab */}
              <button
                type="button"
                onClick={() => {
                  setSelectedTaskId(null);
                  setActiveTab("tasks");
                  setDockOpen(false);
                }}
                className={cn(
                  "flex items-center justify-center h-10 w-10 rounded-full transition-colors cursor-pointer",
                  activeTab === "tasks" ? "bg-white text-black font-semibold shadow-sm" : "text-neutral-400 hover:text-white hover:bg-neutral-800"
                )}
                title="Tasks"
                aria-label="Tasks"
              >
                <ListTodo className="h-4 w-4" />
              </button>

              {/* Sessions Tab */}
              <button
                type="button"
                onClick={() => {
                  setSelectedTaskId(null);
                  setActiveTab("sessions");
                  setDockOpen(false);
                }}
                className={cn(
                  "flex items-center justify-center h-10 w-10 rounded-full transition-colors cursor-pointer",
                  activeTab === "sessions" || activeTab === "chat" ? "bg-white text-black font-semibold shadow-sm" : "text-neutral-400 hover:text-white hover:bg-neutral-800"
                )}
                title="Sessions"
                aria-label="Sessions"
              >
                <History className="h-4 w-4" />
              </button>

              {/* Bots Tab */}
              <button
                type="button"
                id="mobile-nav-bots"
                onClick={() => {
                  setSelectedTaskId(null);
                  setActiveTab("bots");
                  setDockOpen(false);
                }}
                className={cn(
                  "flex items-center justify-center h-10 w-10 rounded-full transition-colors cursor-pointer",
                  activeTab === "bots" ? "bg-white text-black font-semibold shadow-sm" : "text-neutral-400 hover:text-white hover:bg-neutral-800"
                )}
                title="SuperBots"
                aria-label="SuperBots"
              >
                <Bot className="h-4 w-4" />
              </button>

              {/* Terminal Tab */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("terminal");
                  setDockOpen(false);
                }}
                className={cn(
                  "flex items-center justify-center h-10 w-10 rounded-full transition-colors cursor-pointer",
                  activeTab === "terminal" ? "bg-white text-black font-semibold shadow-sm" : "text-neutral-400 hover:text-white hover:bg-neutral-800"
                )}
                title="Terminal"
                aria-label="Terminal"
              >
                <Terminal className="h-4 w-4" />
              </button>

              {/* Machines Tab */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("environments");
                  setDockOpen(false);
                }}
                className={cn(
                  "flex items-center justify-center h-10 w-10 rounded-full transition-colors cursor-pointer",
                  activeTab === "environments" ? "bg-white text-black font-semibold shadow-sm" : "text-neutral-400 hover:text-white hover:bg-neutral-800"
                )}
                title="Machines"
                aria-label="Machines"
              >
                <Radio className="h-4 w-4" />
              </button>
            </nav>
          </div>
        </>
      )}

      {/* Workspace & Org Switcher Sheet */}
      <MobileWorkspaceSheet
        isOpen={showWorkspaceSheet}
        onClose={() => setShowWorkspaceSheet(false)}
        organizations={organizations}
        activeOrgId={activeOrgId}
        onSelectOrg={onSelectOrg}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        currentDevice={currentDevice}
        onSelectWorkspace={(wsId) => {
          onSelectWorkspace?.(wsId);
          setSelectedTaskId(null);
        }}
      />

      {/* Model & Runner Picker Drawer Sheet */}
      <MobileModelPickerSheet
        isOpen={showModelPicker}
        onClose={() => {
          setShowModelPicker(false);
          setChatPickerContext(null);
        }}
        selectedRunner={chatPickerContext ? "native-chat" : (activeTab === "chat" ? "native-chat" : activeConfig.runner)}
        selectedModel={chatPickerContext?.model || (activeTab === "chat" ? activeChatConfig.model : activeConfig.model)}
        selectedProvider={chatPickerContext?.provider || (activeTab === "chat" ? activeChatConfig.provider : activeConfig.provider)}
        currentEffort={activeTab === "chat" ? activeChatConfig.effort : activeConfig.effort}
        workspaceName={currentWorkspaceName}
        workspaceChatModel={activeChatConfig.model}
        workspaceChatProvider={activeChatConfig.provider}
        onSelectRunnerAndModel={(cfg) => {
          handleSelectRunnerAndModel(cfg);
          setShowModelPicker(false);
          setChatPickerContext(null);
        }}
      />

      {/* Settings & Options iOS-Glass Slideover Drawer */}
      <MobileMenuSheet
        isOpen={showMenuSheet}
        onClose={() => setShowMenuSheet(false)}
        onSelectTab={(tab) => {
          setSelectedTaskId(null);
          if (tab !== "chat") setActiveChatSessionId(null);
          setActiveTab(tab);
        }}
        onOpenEnvironments={() => setShowEnvironmentsSheet(true)}
        onOpenTerminal={() => {
          setSelectedTaskId(null);
          setActiveChatSessionId(null);
          setActiveTab("terminal");
        }}
        onOpenTasks={() => {
          setSelectedTaskId(null);
          setActiveChatSessionId(null);
          setActiveTab("tasks");
        }}
        onOpenSessions={() => {
          setSelectedTaskId(null);
          setActiveChatSessionId(null);
          setActiveTab("sessions");
        }}
        onOpenApprovals={() => {
          setSelectedTaskId(null);
          setActiveChatSessionId(null);
          setActiveTab("approvals");
        }}
        onOpenWorkspaceSheet={() => setShowWorkspaceSheet(true)}
        onToggleDesktopView={onToggleDesktopView}
        onOpenFiles={() => setShowFilesView(true)}
        onOpenGitSheet={() => {
          setGitSheetInitialView("menu");
          setShowGitSheet(true);
        }}
        onOpenBranchesSheet={() => {
          setShowBranchesSheet(true);
        }}
        onOpenDiffSheet={() => setShowDiffSheet(true)}
        activeDevice={currentDevice}
        pendingApprovalsCount={pendingApprovalsCount}
        currentWorkspaceName={currentWorkspaceName}
      />

      {/* Environments Drawer Sheet */}
      <MobileEnvironmentsSheet
        isOpen={showEnvironmentsSheet}
        onClose={() => setShowEnvironmentsSheet(false)}
        devices={displayDevices}
        activeDeviceId={currentDevice.id}
        onSelectDevice={(dev) => {
          handleSelectDevice(dev);
          setShowEnvironmentsSheet(false);
        }}
        onPairHost={handlePairHost}
        detectedHostIp={gatewayInfo?.localIp || (typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1" && window.location.hostname !== "tauri.localhost" ? window.location.hostname : "192.168.29.159")}
      />

      {/* Diff Review Sheet */}
      <MobileDiffSheet
        isOpen={showDiffSheet}
        onClose={() => setShowDiffSheet(false)}
        title={activeDiffTask?.title || "Review Changes"}
        branchName={activeDiffTask?.branchName || "feat/agent-branch"}
        files={EMPTY_DIFF_FILES}
        testsPassedCount={0}
        totalTestsCount={0}
        onApproveAndMerge={() => {
          if (activeDiffTask) {
            handleQuickApprove(activeDiffTask.id);
          }
          setShowDiffSheet(false);
        }}
      />

      {/* Mobile Files View Overlay */}
      {showFilesView && currentWs && (
        <div className="fixed inset-0 z-50 bg-background text-foreground animate-in fade-in duration-200">
          <MobileFilesView
            workspace={currentWs}
            onBack={() => setShowFilesView(false)}
            onOpenFile={(path) => {
              if (path) {
                onOpenFileTab?.(currentWs.id, path, currentWorktree);
                onOpenDesktopTab?.(currentWs.id, "file", `${currentWs.id}:file:${path}`, currentWorktree);
              }
            }}
            onAddToChat={async (path) => {
              if (path) {
                window.dispatchEvent(
                  new CustomEvent("add-to-chat", { detail: { path } }),
                );
                await copyToClipboard(`@${path}`);
              }
              setShowFilesView(false);
              if (activeTab !== "chat") {
                setActiveTab("chat");
              }
            }}
          />
        </div>
      )}

      {/* Mobile Git Sheet */}
      {currentWs && (
        <MobileGitSheet
          isOpen={showGitSheet}
          onClose={() => setShowGitSheet(false)}
          workspace={currentWs}
          initialView={gitSheetInitialView}
          onOpenDiffSheet={() => {
            setShowGitSheet(false);
            setShowDiffSheet(true);
          }}
          onCreatePR={() => {
            // trigger create PR
          }}
          onOpenFiles={() => {
            setShowGitSheet(false);
            setShowFilesView(true);
          }}
          onOpenBranchesSheet={() => {
            setShowGitSheet(false);
            setShowBranchesSheet(true);
          }}
          onOpenWorktreeSheet={() => {
            setShowGitSheet(false);
            setShowWorktreeSheet(true);
          }}
        />
      )}

      {/* Standalone Branches Sheet */}
      {currentWs && (
        <MobileBranchesSheet
          isOpen={showBranchesSheet}
          onClose={() => setShowBranchesSheet(false)}
          workspace={currentWs}
        />
      )}

      {/* Standalone Worktree Sheet */}
      {currentWs && (
        <MobileWorktreeSheet
          isOpen={showWorktreeSheet}
          onClose={() => setShowWorktreeSheet(false)}
          workspace={currentWs}
        />
      )}

      {/* Create / Edit Task Slideover via JobsDialog */}
      <JobsDialog
        workspaceId={currentWorkspaceId}
        open={showJobsDialog}
        onOpenChange={setShowJobsDialog}
        initialJob={editingJob || undefined}
        workspaces={availableWorkspaces}
        organizations={organizations}
        asSlideover={true}
      />
    </div>
  );
}
