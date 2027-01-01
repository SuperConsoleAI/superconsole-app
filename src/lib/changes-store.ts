import { useSyncExternalStore } from "react";

export type SidebarTabId = "files" | "changes" | "review";
export type ChangesViewMode = "tree" | "list";

export type ChangesFilter =
  | { kind: "all" }
  | { kind: "uncommitted" }
  | { kind: "commit"; sha: string; shortSha: string; message: string };

export interface ChangesStoreState {
  activeTabByWs: Record<number, SidebarTabId>;
  setActiveTab: (workspaceId: number, tab: SidebarTabId) => void;

  filterByWs: Record<number, ChangesFilter>;
  setFilter: (workspaceId: number, filter: ChangesFilter) => void;

  baseBranchByWs: Record<number, string | null>;
  setBaseBranch: (workspaceId: number, baseBranch: string | null) => void;

  viewMode: ChangesViewMode;
  setViewMode: (mode: ChangesViewMode) => void;

  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;

  searchQuery: string;
  setSearchQuery: (query: string) => void;

  selectedDiffFile: { path: string; staged?: boolean } | null;
  setSelectedDiffFile: (target: { path: string; staged?: boolean } | null) => void;
}

const STORAGE_KEY = "superconsole-changes-store";

function loadPersistedState(): Partial<ChangesStoreState> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function persistState(state: ChangesStoreState) {
  if (typeof window === "undefined") return;
  try {
    const toSave = {
      viewMode: state.viewMode,
      activeTabByWs: state.activeTabByWs,
      baseBranchByWs: state.baseBranchByWs,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
  } catch {
    // ignore
  }
}

const persisted = loadPersistedState();

let currentState: ChangesStoreState = {
  activeTabByWs: persisted.activeTabByWs ?? {},
  setActiveTab: (workspaceId: number, tab: SidebarTabId) => {
    updateState({
      activeTabByWs: { ...currentState.activeTabByWs, [workspaceId]: tab },
    });
  },

  filterByWs: {},
  setFilter: (workspaceId: number, filter: ChangesFilter) => {
    updateState({
      filterByWs: { ...currentState.filterByWs, [workspaceId]: filter },
    });
  },

  baseBranchByWs: persisted.baseBranchByWs ?? {},
  setBaseBranch: (workspaceId: number, baseBranch: string | null) => {
    updateState({
      baseBranchByWs: { ...currentState.baseBranchByWs, [workspaceId]: baseBranch },
    });
  },

  viewMode: (persisted.viewMode as ChangesViewMode) ?? "tree",
  setViewMode: (viewMode: ChangesViewMode) => {
    updateState({ viewMode });
  },

  searchOpen: false,
  setSearchOpen: (searchOpen: boolean) => {
    updateState({ searchOpen });
  },

  searchQuery: "",
  setSearchQuery: (searchQuery: string) => {
    updateState({ searchQuery });
  },

  selectedDiffFile: null,
  setSelectedDiffFile: (selectedDiffFile: { path: string; staged?: boolean } | null) => {
    updateState({ selectedDiffFile });
  },
};

const listeners = new Set<() => void>();

function updateState(partial: Partial<ChangesStoreState>) {
  currentState = { ...currentState, ...partial };
  persistState(currentState);
  listeners.forEach((listener) => listener());
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getSnapshot(): ChangesStoreState {
  return currentState;
}

export function useChangesStore(): ChangesStoreState;
export function useChangesStore<T>(selector: (state: ChangesStoreState) => T): T;
export function useChangesStore<T>(selector?: (state: ChangesStoreState) => T): T | ChangesStoreState {
  const store = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return selector ? selector(store) : store;
}
