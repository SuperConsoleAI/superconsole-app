/**
 * FinderIdeDropdown Component
 * Dropdown next to the "Manage" button in TopBar.
 * Provides quick access to reveal in Finder, open in IDEs (Cursor, Antigravity, Devin,
 * Zed, Sublime Text, Xcode, VS Code, JetBrains), open in Terminals, and Copy Path.
 *
 * Split-Button UX:
 * - Direct click on the left icon immediately launches the last-used app (or Finder).
 * - Clicking the right chevron opens the dropdown menu to choose any app or copy path.
 * - Selecting any app updates the icon to that app and remembers it in localStorage.
 * - Uses real HQ vector brand icons from @ridemountainpig/svgl-react, @lobehub/icons,
 *   and official macOS icons.
 */
import { useState, useEffect } from "react";
import {
  ChevronDown,
  Copy,
  Check,
} from "lucide-react";
import {
  CursorDark,
  VisualStudioCode,
  SublimeText,
  ZedDark,
  JetBrainsColorful,
  IntelliJIDEA,
  JetBrainsWebStorm,
  JetBrainsPyCharm,
  JetBrainsFleet,
  Warp,
  Ghostty,
} from "@ridemountainpig/svgl-react";
import { Antigravity, Devin } from "@lobehub/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api, type Workspace } from "@/lib/api";
import { cn } from "@/lib/utils";
import macTerminalPng from "@/assets/macos-terminal.png";

// ─── High-Definition macOS Finder Icon ────────────────────────────────────────

export function FinderIcon({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 512 512" className={cn("shrink-0", className)}>
      <defs>
        <linearGradient id="finder-bg-grad" x2="0" y1="100%" y2="0%">
          <stop offset="0" stopColor="#1e73f2" />
          <stop offset="1" stopColor="#19d3fd" />
        </linearGradient>
        <linearGradient id="finder-face-grad" x2="0" y1="100%" y2="0%">
          <stop offset="0" stopColor="#dbe9f4" />
          <stop offset="1" stopColor="#f7f6f6" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="url(#finder-bg-grad)" />
      <path
        fill="url(#finder-face-grad)"
        d="M435.2 0H274.4c-21.2 49.2-59.2 129.6-60.8 283.4a9.9 9.9 0 0010 10.1h58.7a9.9 9.9 0 019.9 10.2A933.3 933.3 0 00311.3 512h123.9a76.8 76.8 0 0076.8-76.8V76.8A76.8 76.8 0 00435.2 0z"
      />
      <path
        fill="none"
        stroke="#1a202c"
        strokeLinecap="round"
        strokeWidth="24"
        d="M371 149v38m-229-38v38m263.4 147.2a215.2 215.2 0 01-298.8 0"
      />
      <path
        fill="none"
        stroke="#1a202c"
        strokeLinecap="round"
        strokeWidth="24"
        d="M256 102v166c-24 0-38-16-38-34"
      />
    </svg>
  );
}

// ─── High-Definition macOS Terminal Icon ──────────────────────────────────────

export function MacTerminalIcon({ className = "size-3.5" }: { className?: string }) {
  return (
    <img
      src={macTerminalPng}
      alt="Terminal"
      className={cn("shrink-0 object-contain rounded-[2px]", className)}
      draggable={false}
    />
  );
}

// ─── High-Definition Xcode Icon (from official Apple asset) ───────────────────

export function XcodeIcon({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg fill="#147EFB" role="img" viewBox="0 0 24 24" className={cn("shrink-0", className)}>
      <path d="M19.06 5.3327c.4517-.1936.7744-.2581 1.097-.1936.5163.1291.7744.5163.968.7098.1936.3872.9034.7744 1.2261.8389.2581.0645.7098-.6453 1.0325-1.2906.3227-.5808.5163-1.3552.4517-1.5488-.0645-.1936-.968-.5808-1.1616-.5808-.1291 0-.3872.1291-.8389.0645-.4517-.0645-.9034-.5808-1.1616-.968-.4517-.6453-1.097-1.0325-1.6778-1.3552-.6453-.3227-1.3552-.5163-2.065-.6453-1.0325-.2581-2.065-.4517-3.0975-.3227-.5808.0645-1.2906.1291-1.8069.3227-.0645 0-.1936.1936-.0645.1936s.5808.0645.5808.0645-.5807.1292-.5807.2583c0 .1291.0645.1291.1291.1291.0645 0 1.4842-.0645 2.065 0 .6453.1291 1.3552.4517 1.8069 1.2261.7744 1.4197.4517 2.7749.2581 3.2266-.968 2.1295-8.6472 15.2294-9.0344 16.1328-.3873.9034-.5163 1.4842.5807 2.065s1.6778.3227 2.0005-.0645c.3872-.5163 7.0339-17.1654 9.2925-18.2624zm-3.6138 8.7117h1.5488c1.0325 0 1.2261.5163 1.2261.7098.0645.5163-.1936 1.1616-1.2261 1.1616h-.968l.7744 1.2906c.4517.7744.2581 1.1616 0 1.4197-.3872.3872-1.2261.3872-1.6778-.4517l-.9034-1.5488c-.6453 1.4197-1.2906 2.9684-2.065 4.7753h4.0009c1.9359 0 3.5492-1.6133 3.5492-3.5492V6.5588c-.0645-.1291-.1936-.0645-.2581 0-.3872.4517-1.4842 2.0004-4.001 7.4856zm-9.8087 8.0019h-.3227c-2.3231 0-4.1945-1.8714-4.1945-4.1945V7.0105c0-2.3231 1.8714-4.1945 4.1945-4.1945h9.3571c-.1936-.1936-.968-.5163-1.7423-.4517-.3227 0-.968.1291-1.3552-.1291-.3872-.3227-.3227-.5163-.9034-.5163H4.9277c-2.6458 0-4.7753 2.1295-4.7753 4.7753v11.7447c0 2.6458 2.1295 4.7753 4.4527 4.7108.6452 0 .8388-.5162 1.0324-.9034zM20.4152 6.9459v10.9058c0 2.3231-1.8714 4.1945-4.1945 4.1945H11.897s-.3872 1.0325.8389 1.0325h3.8719c2.6458 0 4.7753-2.1295 4.7753-4.7753V8.8173c.0646-.9034-.7098-1.4842-.9679-1.8714zm-18.5851.0646v10.8413c0 1.9359 1.6133 3.5492 3.5492 3.5492h.5808c0-.0645.7744-1.4197 2.4522-4.2591.1936-.3872.4517-.7744.7098-1.2261H4.4114c-.5808 0-.9034-.3872-.968-.7098-.1291-.5163.1936-1.1616.9034-1.1616h2.3877l3.033-5.2916s-.7098-1.2906-.9034-1.6133c-.2582-.4517-.1291-.9034.129-1.1615.3872-.3872 1.0325-.5808 1.6778.4517l.2581.3872.2581-.3872c.5808-.8389.968-.7744 1.2906-.7098.5163.1291.8389.7098.3872 1.6133L8.864 14.0444h1.3552c.4517-.7744.9034-1.5488 1.3552-2.3877-.0645-.3227-.1291-.7098-.0645-1.0325.0645-.5163.3227-.968.6453-1.3552l.3872.6453c1.2261-2.1295 2.1295-3.9364 2.3877-4.6463.1291-.3872.3227-1.1616.1291-1.8069H5.3794c-2.0005.0001-3.5493 1.6134-3.5493 3.5494zM4.605 17.7872c0-.0645.7744-1.4197.7744-1.4197 1.2261-.3227 1.8069.4517 1.8714.5163 0 0-.8389 1.4842-1.097 1.7423s-.5808.3227-.9034.2581c-.5164-.129-.839-.6453-.6454-1.097z" />
    </svg>
  );
}

// ─── High-Definition iTerm2 Icon ──────────────────────────────────────────────

export function ITerm2Icon({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg fill="#10B981" role="img" viewBox="0 0 24 24" className={cn("shrink-0", className)}>
      <path d="M24 5.359v13.282A5.36 5.36 0 0 1 18.641 24H5.359A5.36 5.36 0 0 1 0 18.641V5.359A5.36 5.36 0 0 1 5.359 0h13.282A5.36 5.36 0 0 1 24 5.359m-.932-.233A4.196 4.196 0 0 0 18.874.932H5.126A4.196 4.196 0 0 0 .932 5.126v13.748a4.196 4.196 0 0 0 4.194 4.194h13.748a4.196 4.196 0 0 0 4.194-4.194zm-.816.233v13.282a3.613 3.613 0 0 1-3.611 3.611H5.359a3.613 3.613 0 0 1-3.611-3.611V5.359a3.613 3.613 0 0 1 3.611-3.611h13.282a3.613 3.613 0 0 1 3.611 3.611M8.854 4.194v6.495h.962V4.194zM5.483 9.493v1.085h.597V9.48q.283-.037.508-.133.373-.165.575-.448.208-.284.208-.649a.9.9 0 0 0-.171-.568 1.4 1.4 0 0 0-.426-.388 3 3 0 0 0-.544-.261 32 32 0 0 0-.545-.209 1.8 1.8 0 0 1-.426-.216q-.164-.12-.164-.284 0-.223.179-.351.18-.126.485-.127.344 0 .575.105.239.105.5.298l.433-.5a2.3 2.3 0 0 0-.605-.433 1.6 1.6 0 0 0-.582-.159v-.968h-.597v.978a2 2 0 0 0-.477.127 1.2 1.2 0 0 0-.545.411q-.194.268-.194.634 0 .335.164.56.164.224.418.38a4 4 0 0 0 .552.262q.291.104.545.209.261.104.425.238a.39.39 0 0 1 .165.321q0 .225-.187.359-.18.134-.537.134-.381 0-.717-.134a4.4 4.4 0 0 1-.649-.351l-.388.589q.209.173.477.306.276.135.575.217.191.046.373.064" />
    </svg>
  );
}

// ─── High-Definition Alacritty Icon ───────────────────────────────────────────

function AlacrittyIcon({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("shrink-0", className)} fill="none">
      <path
        d="M32 4L12 56h10l10-28 10 28h10L32 4z"
        fill="url(#alacritty-grad)"
      />
      <path
        d="M32 18L24 40h16L32 18z"
        fill="#000000"
        opacity="0.35"
      />
      <defs>
        <linearGradient id="alacritty-grad" x1="12" y1="56" x2="52" y2="4" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F97316" />
          <stop offset="0.5" stopColor="#EC4899" />
          <stop offset="1" stopColor="#3B82F6" />
        </linearGradient>
      </defs>
    </svg>
  );
}

// ─── High-Definition Kitty Icon ───────────────────────────────────────────────

function KittyIcon({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("shrink-0", className)} fill="currentColor">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 4.5c1.38 0 2.5 1.12 2.5 2.5s-1.12 2.5-2.5 2.5S8.5 10.38 8.5 9s1.12-2.5 2.5-2.5zm6 9.5c-.83 1.67-2.67 2.5-5 2.5s-4.17-.83-5-2.5c1.2-.5 2.8-.8 5-.8s3.8.3 5 .8z" fill="#F43F5E" />
    </svg>
  );
}

// ─── App Registry & Last Used Tracker ─────────────────────────────────────────

const LAST_APP_KEY = "superconsole:last_external_app";

export interface AppConfig {
  id: string;
  name: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}

export const APPS: Record<string, AppConfig> = {
  finder: { id: "finder", name: "Finder", label: "Finder", Icon: FinderIcon },
  cursor: { id: "cursor", name: "Cursor", label: "Cursor", Icon: CursorDark },
  antigravity: {
    id: "antigravity",
    name: "Antigravity",
    label: "Antigravity",
    Icon: (props) => <Antigravity size={14} {...props} />,
  },
  devin: {
    id: "devin",
    name: "Devin",
    label: "Devin",
    Icon: (props) => <Devin size={14} {...props} />,
  },
  vscode: { id: "vscode", name: "Visual Studio Code", label: "Visual Studio Code", Icon: VisualStudioCode },
  "vscode-insiders": { id: "vscode-insiders", name: "Visual Studio Code - Insiders", label: "VS Code Insiders", Icon: VisualStudioCode },
  vscodium: { id: "vscodium", name: "VSCodium", label: "VSCodium", Icon: VisualStudioCode },
  zed: { id: "zed", name: "Zed", label: "Zed", Icon: ZedDark },
  sublime: { id: "sublime", name: "Sublime Text", label: "Sublime Text", Icon: SublimeText },
  xcode: { id: "xcode", name: "Xcode", label: "Xcode", Icon: XcodeIcon },
  intellij: { id: "intellij", name: "IntelliJ IDEA", label: "IntelliJ IDEA", Icon: IntelliJIDEA },
  webstorm: { id: "webstorm", name: "WebStorm", label: "WebStorm", Icon: JetBrainsWebStorm },
  pycharm: { id: "pycharm", name: "PyCharm", label: "PyCharm", Icon: JetBrainsPyCharm },
  rustrover: { id: "rustrover", name: "RustRover", label: "RustRover", Icon: JetBrainsColorful },
  fleet: { id: "fleet", name: "Fleet", label: "Fleet", Icon: JetBrainsFleet },
  terminal: { id: "terminal", name: "Terminal", label: "Terminal", Icon: MacTerminalIcon },
  iterm: { id: "iterm", name: "iTerm", label: "iTerm2", Icon: ITerm2Icon },
  warp: { id: "warp", name: "Warp", label: "Warp", Icon: Warp },
  ghostty: { id: "ghostty", name: "Ghostty", label: "Ghostty", Icon: Ghostty },
  alacritty: { id: "alacritty", name: "Alacritty", label: "Alacritty", Icon: AlacrittyIcon },
  kitty: { id: "kitty", name: "kitty", label: "Kitty", Icon: KittyIcon },
};

interface FinderIdeDropdownProps {
  workspace: Workspace;
}

export function FinderIdeDropdown({ workspace }: FinderIdeDropdownProps) {
  const [copied, setCopied] = useState(false);
  const [lastAppId, setLastAppId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(LAST_APP_KEY);
      if (saved && APPS[saved]) return saved;
    } catch {}
    return "finder";
  });

  const activeApp = APPS[lastAppId] || APPS.finder;
  const ActiveIcon = activeApp.Icon;

  const handleLaunchApp = async (appId: string) => {
    const app = APPS[appId] || APPS.finder;
    setLastAppId(app.id);
    try {
      localStorage.setItem(LAST_APP_KEY, app.id);
    } catch {}

    if (app.id === "finder") {
      try {
        await api.openPathInApp(workspace.path);
      } catch {
        window.open(`file://${workspace.path}`);
      }
    } else {
      try {
        await api.openPathInApp(workspace.path, app.name);
      } catch (e) {
        console.warn(`Could not open in ${app.name}:`, e);
      }
    }
  };

  const handleCopyPath = () => {
    navigator.clipboard.writeText(workspace.path);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && !e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        handleLaunchApp(activeApp.id);
      } else if (isMod && e.shiftKey && e.key.toLowerCase() === "c") {
        e.preventDefault();
        handleCopyPath();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [workspace.path, activeApp.id]);

  return (
    <div className="inline-flex items-center h-6 overflow-hidden rounded-md border border-border/80 bg-background shadow-xs hover:border-border transition-colors shrink-0">
      {/* ── Left: Direct Launch Action ── */}
      <button
        type="button"
        onClick={() => handleLaunchApp(activeApp.id)}
        className="flex h-full items-center px-1.5 hover:bg-accent/80 transition-colors cursor-pointer select-none"
        title={`Open in ${activeApp.label}`}
      >
        <ActiveIcon className="size-3.5" />
      </button>

      {/* ── Divider ── */}
      <div className="h-full w-px bg-border/80 shrink-0" />

      {/* ── Right: Dropdown for Options ── */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex h-full items-center px-1 hover:bg-accent/80 transition-colors cursor-pointer select-none"
            title="Choose app or copy path"
          >
            <ChevronDown className="size-3 text-muted-foreground shrink-0" />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-52">
          {/* Finder */}
          <DropdownMenuItem
            onClick={() => handleLaunchApp("finder")}
            className="cursor-pointer gap-2.5 py-1.5"
          >
            <FinderIcon className="size-4" />
            <span className="font-medium text-xs">Finder</span>
            <DropdownMenuShortcut>⌘O</DropdownMenuShortcut>
          </DropdownMenuItem>

          {/* IDE Submenu */}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="cursor-pointer gap-2.5 py-1.5">
              <VisualStudioCode className="size-4 shrink-0" />
              <span className="font-medium text-xs">IDE</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-52" sideOffset={6}>
              <DropdownMenuItem onClick={() => handleLaunchApp("cursor")} className="cursor-pointer gap-2.5">
                <CursorDark className="size-4 shrink-0" />
                <span>Cursor</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleLaunchApp("antigravity")} className="cursor-pointer gap-2.5">
                <Antigravity size={16} className="shrink-0" />
                <span>Antigravity</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleLaunchApp("devin")} className="cursor-pointer gap-2.5">
                <Devin size={16} className="shrink-0" />
                <span>Devin</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleLaunchApp("zed")} className="cursor-pointer gap-2.5">
                <ZedDark className="size-4 shrink-0" />
                <span>Zed</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleLaunchApp("sublime")} className="cursor-pointer gap-2.5">
                <SublimeText className="size-4 shrink-0" />
                <span>Sublime Text</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleLaunchApp("xcode")} className="cursor-pointer gap-2.5">
                <XcodeIcon className="size-4" />
                <span>Xcode</span>
              </DropdownMenuItem>

              {/* VS Code Variant Submenu */}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="cursor-pointer gap-2.5">
                  <VisualStudioCode className="size-4 shrink-0" />
                  <span>VS Code Variants</span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-48" sideOffset={6}>
                  <DropdownMenuItem onClick={() => handleLaunchApp("vscode")} className="cursor-pointer gap-2.5">
                    <VisualStudioCode className="size-3.5 shrink-0" />
                    <span>Visual Studio Code</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleLaunchApp("vscode-insiders")} className="cursor-pointer gap-2.5">
                    <VisualStudioCode className="size-3.5 shrink-0" />
                    <span>VS Code Insiders</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleLaunchApp("vscodium")} className="cursor-pointer gap-2.5">
                    <VisualStudioCode className="size-3.5 shrink-0" />
                    <span>VSCodium</span>
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              {/* JetBrains Variant Submenu */}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="cursor-pointer gap-2.5">
                  <JetBrainsColorful className="size-4 shrink-0" />
                  <span>JetBrains</span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-44" sideOffset={6}>
                  <DropdownMenuItem onClick={() => handleLaunchApp("intellij")} className="cursor-pointer gap-2">
                    <IntelliJIDEA className="size-3.5 shrink-0" />
                    <span>IntelliJ IDEA</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleLaunchApp("webstorm")} className="cursor-pointer gap-2">
                    <JetBrainsWebStorm className="size-3.5 shrink-0" />
                    <span>WebStorm</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleLaunchApp("pycharm")} className="cursor-pointer gap-2">
                    <JetBrainsPyCharm className="size-3.5 shrink-0" />
                    <span>PyCharm</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleLaunchApp("rustrover")} className="cursor-pointer gap-2">
                    <JetBrainsColorful className="size-3.5 shrink-0" />
                    <span>RustRover</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleLaunchApp("fleet")} className="cursor-pointer gap-2">
                    <JetBrainsFleet className="size-3.5 shrink-0" />
                    <span>Fleet</span>
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          {/* Terminal Submenu */}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="cursor-pointer gap-2.5 py-1.5">
              <MacTerminalIcon className="size-4 shrink-0" />
              <span className="font-medium text-xs">Terminal</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-44" sideOffset={6}>
              <DropdownMenuItem onClick={() => handleLaunchApp("terminal")} className="cursor-pointer gap-2.5">
                <MacTerminalIcon className="size-3.5 shrink-0" />
                <span>Terminal</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleLaunchApp("iterm")} className="cursor-pointer gap-2.5">
                <ITerm2Icon className="size-3.5" />
                <span>iTerm2</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleLaunchApp("warp")} className="cursor-pointer gap-2.5">
                <Warp className="size-3.5 shrink-0" />
                <span>Warp</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleLaunchApp("ghostty")} className="cursor-pointer gap-2.5">
                <Ghostty className="size-3.5 shrink-0" />
                <span>Ghostty</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleLaunchApp("alacritty")} className="cursor-pointer gap-2.5">
                <AlacrittyIcon className="size-3.5" />
                <span>Alacritty</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleLaunchApp("kitty")} className="cursor-pointer gap-2.5">
                <KittyIcon className="size-3.5" />
                <span>Kitty</span>
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          <DropdownMenuSeparator />

          {/* Copy path */}
          <DropdownMenuItem onClick={handleCopyPath} className="cursor-pointer gap-2.5 py-1.5">
            {copied ? (
              <Check className="size-4 text-emerald-500 shrink-0" />
            ) : (
              <Copy className="size-4 text-muted-foreground shrink-0" />
            )}
            <span className="font-medium text-xs">{copied ? "Path copied!" : "Copy path"}</span>
            <DropdownMenuShortcut>⌘⇧C</DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
