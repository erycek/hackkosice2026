import { Navigate, Link } from "react-router-dom";
import { useTeamStore } from "@/stores/team-store";
import { useCurrentSprint } from "@/hooks/use-sprint";
import { Button } from "@/components/ui/button";
import { Loader2, CalendarRange } from "lucide-react";

/**
 * Smart entry for the "Retrospective" nav item.
 *
 *  - No team → send them to the dashboard (which prompts them to pick one).
 *  - Loading → spinner.
 *  - Current sprint exists → redirect to /app/retro/:sprintId so the retro
 *    board opens immediately.
 *  - No current sprint → empty-state CTA pointing at sprint admin.
 */
export function RetroRedirect() {
  const teamId = useTeamStore((s) => s.currentTeamId);
  const sprintQ = useCurrentSprint(teamId);

  if (!teamId) return <Navigate to="/app" replace />;

  if (sprintQ.isLoading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Loading sprint data…</p>
      </div>
    );
  }

  const sprint = sprintQ.data?.sprint ?? null;
  if (sprint) {
    return <Navigate to={`/app/retro/${sprint.id}`} replace />;
  }

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-10 text-center">
      <div className="rounded-full bg-muted p-4">
        <CalendarRange className="h-8 w-8 text-muted-foreground" />
      </div>
      <h2 className="mt-6 text-2xl font-bold tracking-tight">
        No active sprint yet
      </h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        A sprint is created automatically on first dashboard visit, using the
        cadence you set in team admin. Open the dashboard or manage sprints.
      </p>
      <div className="mt-6 flex gap-2">
        <Button asChild>
          <Link to="/app">Open dashboard</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/app/admin/sprints">Manage sprints</Link>
        </Button>
      </div>
    </div>
  );
}
