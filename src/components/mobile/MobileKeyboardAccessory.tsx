import { cn } from "@/lib/utils";

interface MobileKeyboardAccessoryProps {
  onInsertKey?: (key: string) => void;
  className?: string;
}

export function MobileKeyboardAccessory({
  onInsertKey,
  className,
}: MobileKeyboardAccessoryProps) {
  const keys = [
    { label: "esc", value: "Escape" },
    { label: "↵", value: "\n" },
    { label: "tab", value: "\t" },
    { label: "ctrl", value: "Control" },
    { label: "↑", value: "ArrowUp" },
    { label: "↓", value: "ArrowDown" },
    { label: "^C", value: "\u0003" },
  ];

  return (
    <div
      className={cn(
        "flex items-center justify-between w-full gap-1 bg-background border border-input rounded-md px-2 py-1 select-none shadow-xs transition-all",
        className
      )}
    >
      <div className="flex items-center justify-between w-full overflow-x-auto no-scrollbar gap-1">
        {keys.map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => onInsertKey?.(k.value)}
            className="flex-1 h-6 min-w-[32px] rounded-sm bg-transparent hover:bg-accent active:bg-accent/80 text-foreground font-mono text-xs font-medium border-0 shadow-none transition-colors flex items-center justify-center cursor-pointer"
          >
            {k.label}
          </button>
        ))}
      </div>
    </div>
  );
}
