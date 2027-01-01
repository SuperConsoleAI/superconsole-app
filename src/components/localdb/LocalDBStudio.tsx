import React, { useState, useEffect, useCallback } from "react";
import {
  Database,
  Table as TableIcon,
  Layers,
  X,
  Terminal,
  CloudDownload,
  Zap,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import {
  api,
  type LocalDbTableSummary,
  type LocalDbTableSchema,
  type LocalDbTableDataResult,
} from "@/lib/api";
import { LocalDBTables } from "./LocalDBTables";
import { LocalDBData } from "./LocalDBData";
import { LocalDBSchema } from "./LocalDBSchema";
import { LocalDBSQLEditor } from "./LocalDBSQLEditor";
import { cn } from "@/lib/utils";

interface LocalDBStudioProps {
  onClose?: () => void;
  isModal?: boolean;
}

type StudioTab = "data" | "structure" | "sql";

export const LocalDBStudio: React.FC<LocalDBStudioProps> = ({ onClose, isModal = false }) => {
  const [tables, setTables] = useState<LocalDbTableSummary[]>([]);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<StudioTab>("data");
  const [tablesLoading, setTablesLoading] = useState(false);
  const [showSqlModal, setShowSqlModal] = useState(false);
  const [cdbSyncing, setCdbSyncing] = useState(false);
  const [cdbResult, setCdbResult] = useState<string | null>(null);
  const [usageProbing, setUsageProbing] = useState(false);
  const [usageResult, setUsageResult] = useState<string | null>(null);

  // Data view state
  const [tableData, setTableData] = useState<LocalDbTableDataResult | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(50);
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDesc, setSortDesc] = useState(false);
  const [onlyCurrentUser, setOnlyCurrentUser] = useState(true);

  // Schema view state
  const [schema, setSchema] = useState<LocalDbTableSchema | null>(null);
  const [schemaLoading, setSchemaLoading] = useState(false);

  const fetchTables = useCallback(async () => {
    setTablesLoading(true);
    try {
      const list = await api.listLocalDbTables();
      setTables(list);
      if (list.length > 0 && !selectedTable) {
        setSelectedTable(list[0].name);
      }
    } catch (e) {
      console.error("Failed to list tables:", e);
    } finally {
      setTablesLoading(false);
    }
  }, [selectedTable]);

  useEffect(() => {
    fetchTables();
  }, [fetchTables]);

  const handleCdbSync = useCallback(async () => {
    setCdbSyncing(true);
    setCdbResult(null);
    try {
      const result = await invoke<string>("debug_force_sync");
      setCdbResult(result);
      // Refresh table list + data after sync
      await fetchTables();
    } catch (e: any) {
      setCdbResult(`ERR: ${e}`);
    } finally {
      setCdbSyncing(false);
    }
  }, [fetchTables]);

  const handleUsageProbe = useCallback(async () => {
    setUsageProbing(true);
    setUsageResult(null);
    try {
      const result = await invoke<string>("debug_probe_usage");
      setUsageResult(result);
    } catch (e: any) {
      setUsageResult(`ERR: ${e}`);
    } finally {
      setUsageProbing(false);
    }
  }, []);

  const fetchData = useCallback(async () => {
    if (!selectedTable) return;
    setDataLoading(true);
    try {
      const res = await api.getLocalDbTableData({
        tableName: selectedTable,
        page,
        pageSize,
        search: search.trim() || undefined,
        sortCol: sortCol || undefined,
        sortDesc,
        onlyCurrentUser,
      });
      setTableData(res);
    } catch (e) {
      console.error(`Failed to fetch data for ${selectedTable}:`, e);
      setTableData(null);
    } finally {
      setDataLoading(false);
    }
  }, [selectedTable, page, pageSize, search, sortCol, sortDesc, onlyCurrentUser]);

  const fetchSchema = useCallback(async () => {
    if (!selectedTable) return;
    setSchemaLoading(true);
    try {
      const res = await api.getLocalDbTableSchema(selectedTable);
      setSchema(res);
    } catch (e) {
      console.error(`Failed to fetch schema for ${selectedTable}:`, e);
      setSchema(null);
    } finally {
      setSchemaLoading(false);
    }
  }, [selectedTable]);

  useEffect(() => {
    if (selectedTable) {
      setPage(1);
      setSearch("");
      setSortCol(null);
      setSortDesc(false);
      if (activeTab === "data") {
        fetchData();
      } else {
        fetchSchema();
      }
    }
  }, [selectedTable, activeTab]);

  useEffect(() => {
    if (activeTab === "data" && selectedTable) {
      fetchData();
    }
  }, [fetchData, activeTab, selectedTable]);

  useEffect(() => {
    if (activeTab === "structure" && selectedTable) {
      fetchSchema();
    }
  }, [fetchSchema, activeTab, selectedTable]);

  const currentTableSummary = tables.find((t) => t.name === selectedTable);

  const handleSortChange = (col: string) => {
    if (sortCol === col) {
      if (sortDesc) {
        setSortCol(null);
        setSortDesc(false);
      } else {
        setSortDesc(true);
      }
    } else {
      setSortCol(col);
      setSortDesc(false);
    }
  };

  return (
    <div
      className={cn(
        "flex flex-col bg-background text-foreground font-sans select-none overflow-hidden",
        isModal
          ? "fixed inset-4 z-50 rounded-xl border border-border shadow-2xl animate-in fade-in zoom-in-95 duration-200"
          : "h-full w-full border border-border rounded-lg",
      )}
    >
      {/* Top Header Bar — 3rem (48px) height */}
      <div className="h-12 border-b border-border flex items-center justify-between px-4 bg-card shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 font-mono text-sm font-semibold text-primary">
            <Database className="w-4 h-4" />
            <span>LocalDB Studio</span>
          </div>
          <span className="text-muted-foreground/50">/</span>
          <span className="font-mono text-xs text-muted-foreground">
            {activeTab === "sql" ? "SQL Editor" : (selectedTable ?? "No table selected")}
          </span>
        </div>

        {/* Tab Switcher: [Data] vs [Structure] vs [SQL Editor] */}
        <div className="flex items-center gap-1 bg-muted/60 border border-border rounded-lg p-0.5">
          <button
            onClick={() => setActiveTab("data")}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all",
              activeTab === "data"
                ? "bg-background text-foreground shadow-sm font-semibold"
                : "text-muted-foreground hover:text-foreground hover:bg-background/50",
            )}
          >
            <TableIcon className="w-3.5 h-3.5" />
            <span>Data</span>
          </button>
          <button
            onClick={() => setActiveTab("structure")}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all",
              activeTab === "structure"
                ? "bg-background text-foreground shadow-sm font-semibold"
                : "text-muted-foreground hover:text-foreground hover:bg-background/50",
            )}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Structure</span>
          </button>
          <button
            onClick={() => setActiveTab("sql")}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all",
              activeTab === "sql"
                ? "bg-background text-foreground shadow-sm font-semibold"
                : "text-muted-foreground hover:text-foreground hover:bg-background/50",
            )}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>SQL Editor</span>
          </button>
        </div>

        {/* Right Action Icons: Sync CDB, SQL Window Button & Close */}
        <div className="flex items-center gap-2">
          {/* CDB Sync button */}
          <button
            type="button"
            onClick={handleCdbSync}
            disabled={cdbSyncing}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 transition-all shadow-2xs disabled:opacity-50"
            title="Pull all tables from CentralDB (debug_force_sync)"
          >
            <CloudDownload className={`w-3.5 h-3.5 ${cdbSyncing ? "animate-pulse" : ""}`} />
            <span>{cdbSyncing ? "Syncing…" : "Sync CDB"}</span>
          </button>

          {/* UsageDB RAM probe button */}
          <button
            type="button"
            onClick={handleUsageProbe}
            disabled={usageProbing}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 transition-all shadow-2xs disabled:opacity-50"
            title="Probe UsageDB via RAM token (TURSO_USAGE_AUTH_TOKEN) — shows src=RAM or src=env"
          >
            <Zap className={`w-3.5 h-3.5 ${usageProbing ? "animate-pulse" : ""}`} />
            <span>{usageProbing ? "Probing…" : "Usage DB"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSqlModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-border/80 bg-background/50 hover:bg-muted text-foreground transition-all shadow-2xs"
            title="Open floating SQL Editor window"
          >
            <Terminal className="w-3.5 h-3.5 text-primary" />
            <span className="hidden sm:inline">SQL Window</span>
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              title="Close LocalDB Studio"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* CDB Sync result — full-width banner, tappable to dismiss */}
      {cdbResult && (
        <div
          className={`shrink-0 px-4 py-2 border-b border-border text-xs font-mono break-all cursor-pointer select-text ${
            cdbResult.startsWith("FAIL") || cdbResult.includes("err=")
              ? "bg-red-500/10 text-red-400 border-red-500/20"
              : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
          }`}
          onClick={() => setCdbResult(null)}
          title="Tap to dismiss"
        >
          <span className="text-muted-foreground mr-1">[CDB sync]</span>
          {cdbResult}
          <span className="ml-2 opacity-40 text-[10px]">tap to dismiss</span>
        </div>
      )}

      {/* UsageDB probe result banner */}
      {usageResult && (
        <div
          className={`shrink-0 px-4 py-2 border-b border-border text-xs font-mono break-all cursor-pointer select-text ${
            usageResult.includes("ERR")
              ? "bg-red-500/10 text-red-400 border-red-500/20"
              : "bg-amber-500/10 text-amber-400 border-amber-500/20"
          }`}
          onClick={() => setUsageResult(null)}
          title="Tap to dismiss"
        >
          <span className="text-muted-foreground mr-1">[Usage DB]</span>
          {usageResult}
          <span className="ml-2 opacity-40 text-[10px]">tap to dismiss</span>
        </div>
      )}

      {/* Main Split Body: Sidebar on left, Content on right */}
      <div className="flex-1 flex overflow-hidden">
        <LocalDBTables
          tables={tables}
          selectedTable={selectedTable}
          onSelectTable={(tbl) => setSelectedTable(tbl)}
          loading={tablesLoading}
          onRefresh={fetchTables}
          onlyCurrentUser={onlyCurrentUser}
        />

        <div className="flex-1 flex flex-col overflow-hidden">
          {activeTab === "data" ? (
            <LocalDBData
              data={tableData}
              loading={dataLoading}
              onRefresh={fetchData}
              search={search}
              onSearchChange={setSearch}
              page={page}
              onPageChange={setPage}
              pageSize={pageSize}
              sortCol={sortCol}
              sortDesc={sortDesc}
              onSortChange={handleSortChange}
              hasUserId={currentTableSummary?.hasUserId ?? false}
              onlyCurrentUser={onlyCurrentUser}
              onToggleCurrentUser={() => setOnlyCurrentUser(!onlyCurrentUser)}
            />
          ) : activeTab === "structure" ? (
            <LocalDBSchema schema={schema} loading={schemaLoading} />
          ) : (
            <LocalDBSQLEditor
              isModal={false}
              defaultTarget="localdb"
              defaultQuery={
                selectedTable
                  ? `SELECT * FROM "${selectedTable}" LIMIT 20;`
                  : "PRAGMA table_info(_schema_migrations);"
              }
            />
          )}
        </div>
      </div>

      {/* Floating Modal SQL Editor (Screenshot matching window) */}
      {showSqlModal && (
        <LocalDBSQLEditor
          isModal={true}
          defaultTarget="localdb"
          defaultQuery={
            selectedTable
              ? `SELECT * FROM "${selectedTable}" LIMIT 20;`
              : "PRAGMA table_info(_schema_migrations);"
          }
          onClose={() => setShowSqlModal(false)}
        />
      )}
    </div>
  );
};
