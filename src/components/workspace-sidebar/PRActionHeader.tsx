import { Play, ChevronDown, CheckCircle, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface PRActionHeaderProps {
  workspaceId: number;
  onRunCommand?: (cmd: string) => void;
}

export function PRActionHeader({ workspaceId: _workspaceId, onRunCommand }: PRActionHeaderProps) {
  const handleRun = (cmd: string) => {
    if (onRunCommand) {
      onRunCommand(cmd);
    }
  };

  return (
    <div className="flex h-10 shrink-0 items-center justify-between border-b border-border/70 bg-muted/40 px-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <span>Workspace</span>
      </div>

      <div className="flex items-center gap-1">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 bg-background/80 px-2.5 text-xs font-medium text-foreground hover:bg-accent"
            >
              <Play className="h-3 w-3 fill-current text-primary" />
              <span>Run</span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
              Run Scripts
            </DropdownMenuLabel>
            <DropdownMenuItem onClick={() => handleRun("npm run dev")}>
              <Play className="mr-2 h-3.5 w-3.5 text-primary" />
              <span>Dev Server</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleRun("npm test")}>
              <CheckCircle className="mr-2 h-3.5 w-3.5 text-emerald-400" />
              <span>Run Tests</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleRun("npm run build")}>
              <Terminal className="mr-2 h-3.5 w-3.5 text-sky-400" />
              <span>Build Project</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => handleRun("cargo check")}>
              <Terminal className="mr-2 h-3.5 w-3.5 text-amber-400" />
              <span>Cargo Check</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
