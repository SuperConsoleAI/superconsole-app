import { Laptop, GitFork, Check, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type WorkspaceCheckout = "worktree" | "local";

interface CheckoutPickerPillProps {
  checkout: WorkspaceCheckout;
  onSelectCheckout: (checkout: WorkspaceCheckout) => void;
  disabled?: boolean;
}

export function CheckoutPickerPill({
  checkout,
  onSelectCheckout,
  disabled = false,
}: CheckoutPickerPillProps) {
  const isWorktree = checkout === "worktree";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            "flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/30 px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-accent/60 select-none",
            disabled && "opacity-50 pointer-events-none"
          )}
        >
          {isWorktree ? (
            <GitFork className="h-3.5 w-3.5 text-primary shrink-0" />
          ) : (
            <Laptop className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          )}
          <span>{isWorktree ? "Worktree" : "Local"}</span>
          <ChevronDown className="h-3 w-3 opacity-60 shrink-0" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72 p-1.5">
        <DropdownMenuItem
          onSelect={() => onSelectCheckout("worktree")}
          className="flex items-start gap-2.5 p-2 rounded-md cursor-pointer"
        >
          <GitFork className="mt-0.5 h-4 w-4 text-primary shrink-0" />
          <div className="flex flex-col gap-0.5 flex-1 min-w-0">
            <span className="font-semibold text-xs text-foreground">Worktree</span>
            <span className="text-[11px] text-muted-foreground">
              Its own branch and copy of the files
            </span>
          </div>
          {isWorktree && <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />}
        </DropdownMenuItem>

        <DropdownMenuItem
          onSelect={() => onSelectCheckout("local")}
          className="flex items-start gap-2.5 p-2 rounded-md cursor-pointer"
        >
          <Laptop className="mt-0.5 h-4 w-4 text-muted-foreground shrink-0" />
          <div className="flex flex-col gap-0.5 flex-1 min-w-0">
            <span className="font-semibold text-xs text-foreground">Local</span>
            <span className="text-[11px] text-muted-foreground">
              The project's checkout as it is: files and branch are shared
            </span>
          </div>
          {!isWorktree && <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
