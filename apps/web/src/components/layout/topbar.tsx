import { useTeamStore } from "@/stores/team-store";
import { useTeams } from "@/hooks/use-team";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { UserMenu } from "@/components/auth/user-menu";
import { cn } from "@/lib/cn";
import type { WsStatus } from "@/lib/ws";
import { Menu, X } from "lucide-react";

export function Topbar({
  wsStatus,
  onMobileMenuToggle,
  mobileMenuOpen,
}: {
  wsStatus: WsStatus;
  onMobileMenuToggle?: () => void;
  mobileMenuOpen?: boolean;
}) {
  useTeams();
  const teams = useTeamStore((s) => s.teams);
  const currentTeamId = useTeamStore((s) => s.currentTeamId);
  const setCurrentTeam = useTeamStore((s) => s.setCurrentTeam);

  const live = wsStatus === "open";

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-4 border-b border-border bg-background/80 px-4 backdrop-blur-lg">
      {/* Mobile hamburger */}
      {onMobileMenuToggle && (
        <button
          className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted lg:hidden"
          onClick={onMobileMenuToggle}
          aria-label="Toggle menu"
        >
          {mobileMenuOpen ? (
            <X className="h-5 w-5" />
          ) : (
            <Menu className="h-5 w-5" />
          )}
        </button>
      )}
      <div className="flex items-center gap-3 min-w-0">
        {teams.length > 0 ? (
          <Select
            value={currentTeamId ?? undefined}
            onValueChange={(v) => setCurrentTeam(v)}
          >
            <SelectTrigger className="h-9 w-52 border-transparent bg-muted/40 focus:border-border">
              <SelectValue placeholder="Select a team" />
            </SelectTrigger>
            <SelectContent>
              {teams.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="text-sm text-muted-foreground">No teams yet</span>
        )}

        <div
          className={cn(
            "hidden items-center gap-2 rounded-full border border-border px-2.5 py-1 text-xs sm:flex",
            live ? "text-positive" : "text-muted-foreground",
          )}
          title={`WebSocket: ${wsStatus}`}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              live
                ? "bg-positive animate-pulse"
                : "bg-muted-foreground",
            )}
          />
          {live ? "Live" : "Offline"}
        </div>
      </div>

      <div className="ml-auto flex items-center gap-1">
        <UserMenu />
      </div>
    </header>
  );
}
