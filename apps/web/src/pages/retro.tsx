import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTeamStore } from "@/stores/team-store";
import {
  useActionItems,
  useFlags,
  useSprints,
} from "@/hooks/use-sprint";
import { useRealtimeStore } from "@/stores/realtime-store";
import { RetroBoard } from "@/components/retro/retro-board";
import { ActionItemList } from "@/components/retro/action-item-list";
import { CreateActionItemDialog } from "@/components/retro/create-action-item-dialog";
import { CarryOverPanel } from "@/components/retro/carry-over-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Plus, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";

const MOCK_AGENDA = [
  "Review the three highest-flagged files (hotspots)",
  "Discuss the two \"Attention\" flags nobody has claimed",
  "Celebrate the wins (Positive flags)",
  "Vote on the carry-over items — still relevant?",
  "Turn top discussion flag into a concrete action item",
];

export function Retro() {
  const { sprintId } = useParams<{ sprintId: string }>();
  const teamId = useTeamStore((s) => s.currentTeamId);
  const navigate = useNavigate();
  const sprintsQ = useSprints(teamId);
  const sprints = sprintsQ.data?.sprints ?? [];
  const sprint = sprints.find((s) => s.id === sprintId) ?? null;

  useFlags(teamId, sprintId);
  useActionItems(teamId, sprintId);
  const flags = useRealtimeStore((s) => s.flags);
  const actionItems = useRealtimeStore((s) => s.actionItems);
  const [creating, setCreating] = useState(false);

  const [agenda, setAgenda] = useState<string[] | null>(null);

  function generateAgenda() {
    // Placeholder — backend agenda endpoint is a stub; show mock.
    setAgenda(MOCK_AGENDA);
    toast.success("Agenda generated");
  }

  // Previous sprint for carry-over (simple heuristic)
  const carryOver = actionItems.filter(
    (i) => i.state === "open" || i.state === "in_progress",
  );

  if (!teamId || !sprintId) {
    return (
      <div className="p-10">
        <Button variant="ghost" onClick={() => navigate("/app")}>
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-6 lg:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <button
            onClick={() => navigate("/app")}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3 w-3" />
            Dashboard
          </button>
          <h1 className="text-3xl font-bold tracking-tight">
            {sprint?.name ?? "Retrospective"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Facilitate live · {flags.length} flag{flags.length === 1 ? "" : "s"} ·{" "}
            {actionItems.length} action item{actionItems.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" />
            New action item
          </Button>
        </div>
      </div>

      {/* Agenda */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">AI retrospective agenda</CardTitle>
            </div>
            {!agenda && (
              <Button variant="outline" size="sm" onClick={generateAgenda}>
                <Wand2 className="h-3.5 w-3.5" />
                Generate agenda
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {agenda ? (
            <ol className="space-y-2">
              {agenda.map((t, i) => (
                <li
                  key={i}
                  className="flex items-start gap-3 text-sm leading-relaxed"
                >
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[11px] font-semibold text-primary">
                    {i + 1}
                  </span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">
              Let Claude draft a 5-step agenda from this sprint's flags and
              last sprint's action items. You'll always see the prompt and can
              edit before running the retro.
            </p>
          )}
        </CardContent>
      </Card>

      <RetroBoard flags={flags} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <h3 className="text-lg font-semibold tracking-tight">
            Action items
          </h3>
          <p className="mb-3 text-sm text-muted-foreground">
            First-class entities tracked across sprints.
          </p>
          <ActionItemList items={actionItems} />
        </div>
        <div className="lg:col-span-2">
          <CarryOverPanel items={carryOver} />
        </div>
      </div>

      <CreateActionItemDialog
        open={creating}
        onOpenChange={setCreating}
        teamId={teamId}
        sprintId={sprintId}
        flags={flags}
      />
    </div>
  );
}
