/**
 * BotsView — Full-page SuperBots experience.
 *
 * Layout (matching the screenshot):
 *   [SuperBotsSidebar 300px] | [BotChatView flex-1] | [BotInspectPanel 340px optional]
 *
 * Step 12: This is the page-level component wired into the nav.
 */
import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { api, type AgentRow, type Workspace } from "@/lib/api";
import { SuperBotsSidebar } from "./SuperBotsSidebar";
import { BotChatView } from "./BotChatView";
import { BotInspectPanel } from "./BotInspectPanel";
import { BotActivityView } from "./BotActivityView";
import { TeamHandoffView } from "./TeamHandoffView";

interface BotsViewProps {
  workspace: Workspace;
  /** Pre-selected bot slug from URL search params */
  initialBotSlug?: string | null;
  /** Pre-selected session id from URL search params */
  initialSessionId?: string | null;
  /** Called when the user selects a bot or session so the URL can update */
  onBotChange?: (slug: string, sessionId?: string) => void;
}

export function BotsView({
  workspace,
  initialBotSlug,
  initialSessionId,
  onBotChange,
}: BotsViewProps) {
  const [tab, setTab] = useState<"bots" | "activity" | "handoffs">("bots");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(initialBotSlug ?? null);
  const [selectedBot, setSelectedBot] = useState<AgentRow | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(initialSessionId ?? null);
  const [sessionType, setSessionType] = useState<"chat" | "cli" | undefined>(undefined);
  const [cliName, setCliName] = useState<string | undefined>(undefined);
  const [inspectOpen, setInspectOpen] = useState(false);

  // Sync tab with BotNavbar
  useEffect(() => {
    const onTab = (e: any) => {
      if (e.detail === "bots" || e.detail === "activity" || e.detail === "handoffs") {
        setTab(e.detail);
      }
    };
    window.addEventListener("bots-tab-change", onTab);
    return () => {
      window.removeEventListener("bots-tab-change", onTab);
    };
  }, []);

  // Sync initialBotSlug from URL
  useEffect(() => {
    if (initialBotSlug && initialBotSlug !== selectedSlug) {
      setSelectedSlug(initialBotSlug);
    }
  }, [initialBotSlug]);

  // Load the AgentRow for the selected slug
  useEffect(() => {
    if (!selectedSlug) {
      setSelectedBot(null);
      return;
    }
    api.listBots(workspace.id)
      .then((bots) => {
        const list = Array.isArray(bots) ? bots : [];
        const found = list.find((b) => b.name === selectedSlug) ?? null;
        setSelectedBot(found);
      })
      .catch(() => setSelectedBot(null));
  }, [selectedSlug, workspace.id]);

  const [botSessionMap, setBotSessionMap] = useState<
    Record<string, { sessionId: string | null; sessionType?: "chat" | "cli"; cliName?: string }>
  >({});

  const handleSelectBot = useCallback((slug: string) => {
    setSelectedSlug(slug);
    const prev = botSessionMap[slug];
    setSessionId(prev?.sessionId ?? null);
    setSessionType(prev?.sessionType);
    setCliName(prev?.cliName);
    setInspectOpen(false);
    onBotChange?.(slug, prev?.sessionId ?? undefined);
  }, [onBotChange, botSessionMap]);

  const handleSessionChange = useCallback((sid: string) => {
    setSessionId(sid);
    if (selectedSlug) {
      setBotSessionMap((prev) => ({
        ...prev,
        [selectedSlug]: {
          sessionId: sid,
          sessionType,
          cliName,
        },
      }));
      onBotChange?.(selectedSlug, sid);
    }
  }, [selectedSlug, sessionType, cliName, onBotChange]);

  const handleOpenBotFromActivity = useCallback((slug: string, sid: string, type: "chat" | "cli" = "chat", cli?: string) => {
    setSelectedSlug(slug);
    setSessionId(sid);
    setSessionType(type);
    if (cli) setCliName(cli);
    setTab("bots");
    setBotSessionMap((prev) => ({
      ...prev,
      [slug]: {
        sessionId: sid,
        sessionType: type,
        cliName: cli,
      },
    }));
    window.dispatchEvent(new CustomEvent("bots-tab-sync", { detail: "bots" }));
    onBotChange?.(slug, sid);
  }, [onBotChange]);

  return (
    <div className="h-full w-full p-0 md:p-2 overflow-hidden bg-background">
      <div className="flex h-full w-full overflow-hidden rounded-none md:rounded-xl border-0 md:border border-border/70 bg-card/40 shadow-xs">
        {tab === "activity" ? (
          <div className="flex-1 min-w-0 min-h-0 h-full">
            <BotActivityView
              workspace={workspace}
              onOpenBotChat={handleOpenBotFromActivity}
            />
          </div>
        ) : tab === "handoffs" ? (
          <div className="flex-1 min-w-0 min-h-0 h-full">
            <TeamHandoffView workspace={workspace} />
          </div>
        ) : (
          <>
            {/* Left: bot list sidebar (hidden on mobile when a bot is selected) */}
            <div className={cn("h-full w-full md:w-auto shrink-0", selectedBot ? "hidden md:flex" : "flex")}>
              <SuperBotsSidebar
                workspace={workspace}
                selectedBotSlug={selectedSlug}
                onSelectBot={handleSelectBot}
                onOpenInspect={(slug) => {
                  if (slug === selectedSlug) setInspectOpen((v) => !v);
                  else { setSelectedSlug(slug); setInspectOpen(true); }
                }}
              />
            </div>

            {/* Center: chat (shown on mobile only when a bot is selected and inspect is closed) */}
            <div
              className={cn(
                "flex-1 min-w-0 min-h-0 flex-col bg-background",
                !selectedBot || inspectOpen ? "hidden md:flex" : "flex"
              )}
            >
              {selectedBot ? (
                <BotChatView
                  key={selectedBot.name}
                  workspace={workspace}
                  bot={selectedBot}
                  initialSessionId={sessionId}
                  initialSessionType={sessionType}
                  initialCli={cliName}
                  onSessionChange={handleSessionChange}
                  onToggleInspect={() => setInspectOpen((v) => !v)}
                  onBack={() => {
                    setSelectedSlug(null);
                    setInspectOpen(false);
                  }}
                />
              ) : (
                <EmptyState />
              )}
            </div>

            {/* Right: inspect panel (slide in) */}
            {inspectOpen && selectedBot && (
              <BotInspectPanel
                workspace={workspace}
                bot={selectedBot}
                onClose={() => setInspectOpen(false)}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 text-center px-8">
      <div className="h-12 w-12 rounded-full bg-muted/50 flex items-center justify-center">
        <span className="text-xl">🤖</span>
      </div>
      <div>
        <p className="text-sm font-medium text-foreground/80">Select a bot to open its chat</p>
        <p className="text-xs text-muted-foreground mt-1">
          Or create your first bot using the + button in the sidebar.
        </p>
      </div>
    </div>
  );
}
