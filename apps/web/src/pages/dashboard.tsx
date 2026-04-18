import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useTeamStore } from "@/stores/team-store";
import {
  useCurrentSprint,
  useFlags,
  useCloseSprint,
  useActionItems,
  useSprints,
} from "@/hooks/use-sprint";
import { useRealtimeStore } from "@/stores/realtime-store";
import { SprintHeader } from "@/components/sprint/sprint-header";
import { SprintTimeline } from "@/components/sprint/sprint-timeline";
import { SprintHealthCard } from "@/components/dashboard/sprint-health-card";
import { HotspotHeatmap } from "@/components/dashboard/hotspot-heatmap";
import { ActionItemHealth } from "@/components/dashboard/action-item-health";
import { ActionItemList } from "@/components/retro/action-item-list";
import { Button } from "@/components/ui/button";
import { Sparkles, CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { parseISO } from "date-fns";

export function Dashboard() {
  const teamId = useTeamStore((s) => s.currentTeamId);
  const navigate = useNavigate();
  const sprintQ = useCurrentSprint(teamId);
  const sprint = sprintQ.data?.sprint ?? null;
  useFlags(teamId, sprint?.id);
  const flags = useRealtimeStore((s) => s.flags);
  const actionItems = useRealtimeStore((s) => s.actionItems);
  useActionItems(teamId, sprint?.id);

  // Previous sprint (most recent closed) for baseline stats
  const sprintsQ = useSprints(teamId);
  const previousSprint = useMemo(() => {
    const all = sprintsQ.data?.sprints ?? [];
    const closed = all
      .filter((s) => s.state === "closed")
      .sort(
        (a, b) =>
          parseISO(b.ends_at).getTime() - parseISO(a.ends_at).getTime(),
      );
    return closed[0] ?? null;
  }, [sprintsQ.data]);
  const prevActionItemsQ = useActionItems(teamId, previousSprint?.id);
  const previousActionItems = prevActionItemsQ.data?.action_items ?? [];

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
    <div className="w-full space-y-8 p-6 lg:p-8">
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

      {!sprint ? (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="rounded-2xl border border-dashed border-border bg-card/40 p-10 text-center"
        >
          <CalendarClock className="mx-auto h-10 w-10 text-muted-foreground/40" />
          <h3 className="mt-4 text-lg font-semibold tracking-tight">
            Waiting for an active sprint
          </h3>
          <p className="mt-2 mx-auto max-w-md text-sm text-muted-foreground">
            Health scores and hotspots will appear here once a sprint is
            active. Create one in the admin area to get started.
          </p>
          <Button
            className="mt-5"
            variant="outline"
            onClick={() => navigate("/app/admin/sprints")}
          >
            Go to sprints
          </Button>
        </motion.div>
      ) : (
        <>
          {/* Sprint timeline */}
          <SprintTimeline sprint={sprint} flags={flags} />

          {/* Sprint health score */}
          <SprintHealthCard
            flags={flags}
            actionItems={actionItems}
            sprint={sprint}
          />

          {/* Hotspots */}
          <HotspotHeatmap flags={flags} />

          {/* Action item health */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold tracking-tight">
                  Action item health
                </h3>
                <p className="text-sm text-muted-foreground">
                  Progress this sprint, with last sprint as baseline.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/app/retro/${sprint.id}`)}
              >
                <Sparkles className="h-4 w-4" />
                Open retro board
              </Button>
            </div>
            <ActionItemHealth
              current={actionItems}
              previous={previousActionItems}
            />
          </section>

          {/* Action items from previous retro — closeable from dashboard */}
          {previousActionItems.length > 0 && (
            <section>
              <div className="mb-3">
                <h3 className="text-lg font-semibold tracking-tight">
                  Action items from last retro
                </h3>
                <p className="text-sm text-muted-foreground">
                  Commitments from {previousSprint?.name ?? "the previous sprint"}. Close them as you go.
                </p>
              </div>
              <ActionItemList items={previousActionItems} flags={flags} />
            </section>
          )}

        </>
      )}
    </div>
  );
}
