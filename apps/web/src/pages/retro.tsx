import { useState, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTeamStore } from "@/stores/team-store";
import {
  useActionItems,
  useFlags,
  useSprints,
  useTeamActionItems,
  useUpdateActionItem,
} from "@/hooks/use-sprint";
import { useRealtimeStore } from "@/stores/realtime-store";
import { RetroBoard } from "@/components/retro/retro-board";
import { ActionItemList } from "@/components/retro/action-item-list";
import { CreateActionItemDialog } from "@/components/retro/create-action-item-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { ActionItem } from "@retroscope/protocol";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ListChecks,
  LayoutGrid,
  Plus,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const STEPS = [
  {
    key: "evaluate",
    label: "Evaluate",
    icon: LayoutGrid,
    description: "Review all flags from this sprint as a board.",
  },
  {
    key: "actions",
    label: "Action Items",
    icon: ListChecks,
    description:
      "Review carry-over from previous sprints, create and close action items.",
  },
] as const;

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
  const [step, setStep] = useState(0);

  // All open/in-progress action items across all sprints
  const teamActionItems = teamActionItemsQ.data?.action_items ?? [];
  const openTeamItems = teamActionItems.filter(
    (i) => (i.state === "open" || i.state === "in_progress") && i.sprint_id !== sprintId,
  );
  const currentIds = new Set(actionItems.map((i) => i.id));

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

  const totalSteps = STEPS.length;
  const canPrev = step > 0;
  const canNext = step < totalSteps - 1;

  return (
    <div className="w-full space-y-6 p-6 lg:p-8">
      {/* Header */}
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
            {flags.length} flag{flags.length === 1 ? "" : "s"} ·{" "}
            {actionItems.length + openTeamItems.filter((i) => !currentIds.has(i.id)).length} action item{actionItems.length === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      {/* Stepper tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {STEPS.map((s, i) => {
          const Icon = s.icon;
          const isDone = i < step;
          const isActive = i === step;
          return (
            <button
              key={s.key}
              onClick={() => setStep(i)}
              className={cn(
                "flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-all whitespace-nowrap",
                isActive
                  ? "border-primary bg-primary/10 text-primary shadow-sm"
                  : isDone
                    ? "border-primary/30 bg-primary/5 text-primary/80"
                    : "border-border text-muted-foreground hover:bg-muted",
              )}
            >
              {isDone ? (
                <Check className="h-4 w-4" />
              ) : (
                <Icon className="h-4 w-4" />
              )}
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Step description */}
      <p className="text-sm text-muted-foreground">
        {STEPS[step]!.description}
      </p>

      {/* Step content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.15 }}
        >
          {step === 0 && (
            <RetroBoard flags={flags} />
          )}
          {step === 1 && (
            <StepActions
              previousItems={openTeamItems.filter((i) => !currentIds.has(i.id))}
              currentItems={actionItems}
              flags={flags}
              onCreate={() => setCreating(true)}
            />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Navigation */}
      <div className="flex items-center justify-between border-t border-border pt-4">
        <Button
          variant="outline"
          onClick={() => setStep((s) => s - 1)}
          disabled={!canPrev}
        >
          <ChevronLeft className="h-4 w-4" />
          {canPrev ? STEPS[step - 1]!.label : "Previous"}
        </Button>
        <Button
          onClick={() => setStep((s) => s + 1)}
          disabled={!canNext}
        >
          {canNext ? STEPS[step + 1]!.label : "Done"}
          {canNext && <ArrowRight className="h-4 w-4" />}
        </Button>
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

// ─── Step: Action Items (carry-over + current sprint) ───────────────────────

function StepActions({
  previousItems,
  currentItems,
  flags,
  onCreate,
}: {
  previousItems: ActionItem[];
  currentItems: ActionItem[];
  flags: Parameters<typeof ActionItemList>[0]["flags"];
  onCreate: () => void;
}) {
  return (
    <div className="space-y-6">
      {/* Previous sprint action items */}
      {previousItems.length > 0 && (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold">
                From previous retro
              </h3>
              <p className="text-xs text-muted-foreground">
                {previousItems.length} open — close them or carry forward
              </p>
            </div>
          </div>
          <ActionItemList items={previousItems} flags={flags} />
        </div>
      )}

      {/* Current sprint action items */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">
              This sprint
            </h3>
            <p className="text-xs text-muted-foreground">
              {currentItems.length} action item{currentItems.length === 1 ? "" : "s"}
            </p>
          </div>
          <Button size="sm" onClick={onCreate}>
            <Plus className="h-4 w-4" />
            New action item
          </Button>
        </div>
        <ActionItemList items={currentItems} flags={flags} />
      </div>
    </div>
  );
}

