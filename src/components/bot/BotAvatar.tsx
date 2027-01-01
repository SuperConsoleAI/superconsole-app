/**
 * BotAvatar — coloured circle with initials, matching the screenshot aesthetic.
 * Accepts a color string from the avatarColor field or generates one from the name.
 */
import { cn } from "@/lib/utils";

const PALETTE = [
  "#6366f1", // indigo
  "#8b5cf6", // violet
  "#ec4899", // pink
  "#f97316", // orange
  "#10b981", // emerald
  "#06b6d4", // cyan
  "#f59e0b", // amber
  "#ef4444", // red
  "#3b82f6", // blue
  "#84cc16", // lime
];

function colorFor(name: string | null | undefined): string {
  if (!name) return PALETTE[0];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

function initials(displayName: string | null | undefined, slug: string | null | undefined): string {
  const src = displayName?.trim() || slug?.trim() || "?";
  const words = src.split(/[\s_-]+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

interface BotAvatarProps {
  slug?: string | null;
  displayName?: string | null;
  avatarColor?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
  /** Pulsing amber ring = working, red ring = needs approval, grey = paused */
  status?: "working" | "approval" | "paused" | "idle";
}

export function BotAvatar({
  slug,
  displayName,
  avatarColor,
  size = "md",
  className,
  status,
}: BotAvatarProps) {
  const bg = avatarColor || colorFor(slug);
  const text = initials(displayName, slug);

  const sizeClass = {
    sm: "h-7 w-7 text-[10px]",
    md: "h-8 w-8 text-xs",
    lg: "h-10 w-10 text-sm",
  }[size];

  const dotColor = {
    working: "bg-amber-400",
    approval: "bg-red-500",
    paused: "bg-zinc-500",
    idle: "bg-emerald-500",
  }[status ?? "idle"];

  return (
    <div className={cn("relative flex-shrink-0", className)}>
      <div
        className={cn(
          "rounded-full flex items-center justify-center font-semibold text-white select-none",
          sizeClass,
        )}
        style={{ background: bg }}
      >
        {text}
      </div>
      {status && (
        <span
          className={cn(
            "absolute bottom-0 right-0 h-2 w-2 rounded-full ring-2 ring-background",
            dotColor,
            status === "working" && "animate-pulse",
          )}
        />
      )}
    </div>
  );
}
