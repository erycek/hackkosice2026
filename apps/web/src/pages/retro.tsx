import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTeamStore } from "@/stores/team-store";
import {
  useActionItems,
  useFlags,
  useGenerateAgenda,
  useSprints,
  useTeamActionItems,
} from "@/hooks/use-sprint";
import { useRealtimeStore } from "@/stores/realtime-store";
import { RetroBoard } from "@/components/retro/retro-board";
import { ActionItemList } from "@/components/retro/action-item-list";
import { CreateActionItemDialog } from "@/components/retro/create-action-item-dialog";
import { CarryOverPanel } from "@/components/retro/carry-over-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ArrowLeft,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";

export function Retro() {
  const { sprintId } = useParams<{ sprintId: string }>();
  const teamId = useTeamStore((s) => s.currentTeamId);
  const navigate = useNavigate();
  const sprintsQ = useSprints(teamId);
  const sprints = sprintsQ.data?.sprints ?? [];
  const sprint = sprints.find((s) => s.id === sprintId) ?? null;

  useFlags(teamId, sprintId);
  useActionItems(teamId, sprintId);
  const teamActionItemsQ = useTeamActionItems(teamId);
  const flags = useRealtimeStore((s) => s.flags);
  const actionItems = useRealtimeStore((s) => s.actionItems);
  const [creating, setCreating] = useState(false);

  const [agenda, setAgenda] = useState<string[] | null>(null);
  const [agendaError, setAgendaError] = useState<string | null>(null);
  const agendaMut = useGenerateAgenda();

  async function generateAgenda() {
    if (!sprintId) return;
    setAgendaError(null);
    try {
      const res = await agendaMut.mutateAsync(sprintId);
      if (!res.agenda || res.agenda.length === 0) {
        setAgenda([]);
        setAgendaError("The model returned an empty agenda.");
        return;
      }
      setAgenda(res.agenda);
      toast.success("Agenda generated");
    } catch (e) {
      const msg = (e as Error).message ?? "Unknown error";
      setAgendaError(msg);
      toast.error("Couldn't generate agenda", { description: msg });
    }
  }

  // Carry-over: open/in-progress action items from *closed* past sprints.
  // Fall back to the current sprint's unfinished items if we have no team-wide data yet.
  const closedSprintIds = new Set(
    sprints.filter((s) => s.state === "closed").map((s) => s.id),
  );
  const teamActionItems = teamActionItemsQ.data?.action_items ?? [];
  const carryOver = teamActionItems.filter(
    (i) =>
      (i.state === "open" || i.state === "in_progress") &&
      i.sprint_id &&
      i.sprint_id !== sprintId &&
      closedSprintIds.has(i.sprint_id),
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
      <Card className="border-primary/30 bg-gradient-to-br from-primary/5 via-background to-background">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <CardTitle className="text-base">
                  AI retrospective agenda
                </CardTitle>
                <p className="text-[11px] text-muted-foreground">
                  Generated from this sprint's flags and carry-over items.
                </p>
              </div>
            </div>
            <Button
              variant={agenda ? "ghost" : "outline"}
              size="sm"
              onClick={generateAgenda}
              disabled={agendaMut.isPending}
            >
              {agendaMut.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : agenda ? (
                <RefreshCw className="h-3.5 w-3.5" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              {agendaMut.isPending
                ? "Generating…"
                : agenda
                  ? "Regenerate"
                  : "Generate agenda"}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {agendaMut.isPending ? (
            <div className="space-y-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="flex items-start gap-3"
                  style={{ animationDelay: `${i * 60}ms` }}
                >
                  <div className="mt-0.5 h-5 w-5 shrink-0 animate-pulse rounded-full bg-primary/20" />
                  <div className="h-4 flex-1 animate-pulse rounded bg-muted" />
                </div>
              ))}
            </div>
          ) : agenda && agenda.length > 0 ? (
            <ol className="space-y-2.5">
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
          ) : agendaError ? (
            <div className="rounded-lg border border-dashed border-destructive/40 bg-destructive/5 p-3">
              <p className="text-sm font-medium text-destructive">
                Couldn't generate agenda
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {agendaError} — try again, or run the retro with your own
                talking points.
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Let Claude draft a 5-step agenda from this sprint's flags and
              last sprint's action items. Click <b>Generate agenda</b> to start.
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
            First-class entities tracked across sprints. Click to edit or add
            comments.
          </p>
          <ActionItemList items={actionItems} flags={flags} />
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
