import { FileText, GitCompareArrows, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SidebarTabId } from "@/lib/changes-store";

interface SidebarHeaderProps {
  activeTab: SidebarTabId;
  onTabChange: (tab: SidebarTabId) => void;
  changesCount?: number;
  reviewCount?: number;
  compact?: boolean;
}

export function SidebarHeader({
  activeTab,
  onTabChange,
  changesCount = 0,
  reviewCount = 0,
  compact = false,
}: SidebarHeaderProps) {
  const tabs: Array<{
    id: SidebarTabId;
    label: string;
    icon: typeof FileText;
    badge?: number;
  }> = [
    { id: "files", label: "Files", icon: FileText },
    { id: "changes", label: "Changes", icon: GitCompareArrows, badge: changesCount },
    { id: "review", label: "Review", icon: MessageSquare, badge: reviewCount },
  ];

  return (
    <div className="flex h-9 shrink-0 items-stretch border-b border-border bg-muted/30 px-1 pt-1">
      <div className="flex min-w-0 flex-1 items-center gap-1">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          const showBadge = typeof tab.badge === "number" && tab.badge > 0;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={cn(
                "relative flex h-8 flex-1 min-w-0 items-center justify-center gap-1.5 rounded-t-md px-2 text-xs font-medium transition-all select-none",
                isActive
                  ? "bg-background text-foreground shadow-sm border-t border-x border-border -mb-px"
                  : "text-muted-foreground hover:bg-background/40 hover:text-foreground"
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
              {!compact && <span className="truncate">{tab.label}</span>}
              {showBadge && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.2 text-[10px] font-semibold tabular-nums leading-none",
                    isActive
                      ? "bg-primary/15 text-primary"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {tab.badge! > 99 ? "99+" : tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
