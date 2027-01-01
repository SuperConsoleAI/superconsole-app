import { Globe } from "lucide-react";
import { getPresetIcon } from "@/assets/icons/preset-icons";
import { ProviderIcon, isKnownProviderOrAgent } from "@/components/ProviderIcon";
import { useTheme } from "@/components/theme-provider";
import { cn } from "@/lib/utils";

interface PresetIconProps {
  preset: string;
  className?: string;
}

export function PresetIcon({ preset, className }: PresetIconProps) {
  const { theme } = useTheme();
  const normalized = (preset || "").toLowerCase().trim();

  if (normalized === "browser") {
    return <Globe className={className} />;
  }

  // 1. Check local bundled SVG assets first (e.g. claudecode.svg for Claude Code sessions)
  const src = getPresetIcon(normalized, theme === "dark");
  if (src) {
    return (
      <img
        src={src}
        alt={preset}
        draggable={false}
        className={cn("select-none object-contain", className)}
      />
    );
  }

  // 2. If @lobehub/icons has a dedicated vector component for this agent/provider, use it
  if (isKnownProviderOrAgent(normalized)) {
    return <ProviderIcon provider={normalized} className={className} />;
  }

  // 3. Fallback to ProviderIcon's heuristic brand matcher
  return <ProviderIcon provider={normalized} className={className} />;
}
