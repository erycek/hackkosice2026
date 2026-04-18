import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTeamStore } from "@/stores/team-store";
import {
  useCurrentSprint,
  useFlags,
  useCloseSprint,
} from "@/hooks/use-sprint";
import { useRealtimeStore } from "@/stores/realtime-store";
import { SprintHeader } from "@/components/sprint/sprint-header";
import { SprintStats } from "@/components/sprint/sprint-stats";
import { SprintTimeline } from "@/components/sprint/sprint-timeline";
import { FlagGrid, FlagGridSkeleton } from "@/components/flags/flag-grid";
import { Button } from "@/components/ui/button";
import { CreateFlagDialog } from "@/components/flags/create-flag-dialog";
import { Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";

export function Dashboard() {
  const teamId = useTeamStore((s) => s.currentTeamId);
  const navigate = useNavigate();
  const sprintQ = useCurrentSprint(teamId);
  const sprint = sprintQ.data?.sprint ?? null;
  const flagsQ = useFlags(teamId, sprint?.id);
  const flags = useRealtimeStore((s) => s.flags);
  const [creating, setCreating] = useState(false);
  const closeSprint = useCloseSprint();

  if (!teamId) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center p-10 text-center">
        <h2 className="text-2xl font-bold tracking-tight">
          Pick or create a team to get started
        </h2>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          RetroScope is organized around teams. Once you have one, your flags,
          sprints, and retrospectives live inside it.
        </p>
        <Button className="mt-6" onClick={() => navigate("/app/admin/team")}>
          Manage teams
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-6 lg:p-8">
      <SprintHeader
        sprint={sprint}
        onCreate={() => navigate("/app/admin/sprints")}
        onClose={
          sprint
            ? async () => {
                try {
                  await closeSprint.mutateAsync(sprint.id);
                  toast.success("Sprint closed");
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }
            : undefined
        }
      />

      {sprint && (
        <>
          <SprintStats flags={flags} />
          <SprintTimeline sprint={sprint} flags={flags} />

          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold tracking-tight">
                Flag stream
              </h3>
              <p className="text-sm text-muted-foreground">
                {flags.length === 0
                  ? "Nothing yet — flags from your IDE will show up here live."
                  : `${flags.length} flag${flags.length === 1 ? "" : "s"} this sprint`}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => navigate(`/app/retro/${sprint.id}`)}
              >
                <Sparkles className="h-4 w-4" />
                Open retro board
              </Button>
              <Button onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" />
                New flag
              </Button>
            </div>
          </div>

          {flagsQ.isLoading ? (
            <FlagGridSkeleton />
          ) : (
            <FlagGrid flags={flags} onCreate={() => setCreating(true)} />
          )}

          <CreateFlagDialog
            open={creating}
            onOpenChange={setCreating}
            teamId={teamId}
            sprintId={sprint.id}
          />
        </>
      )}
    </div>
  );
}
