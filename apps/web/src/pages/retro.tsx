import { useState, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTeamStore } from "@/stores/team-store";
import {
  useActionItems,
  useFlags,
  useSprints,
  useTeamActionItems,
} from "@/hooks/use-sprint";
import { useRealtimeStore } from "@/stores/realtime-store";
import { RetroBoard } from "@/components/retro/retro-board";
import { ActionItemList } from "@/components/retro/action-item-list";
import { CreateActionItemDialog } from "@/components/retro/create-action-item-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import type { ActionItem } from "@retroscope/protocol";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ListChecks,
  LayoutGrid,
  RotateCcw,
  Plus,
  Trophy,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const STEPS = [
  {
    key: "carry-over",
    label: "Carry-over",
    icon: RotateCcw,
    description: "Review unfinished action items from previous sprints.",
  },
  {
    key: "evaluate",
    label: "Evaluate",
    icon: LayoutGrid,
    description: "Review all flags from this sprint as a board.",
  },
  {
    key: "discuss",
    label: "Discuss & Act",
    icon: ListChecks,
    description:
      "Create action items, add comments, and link them to flags.",
  },
  {
    key: "commit",
    label: "Commit",
    icon: Trophy,
    description: "Review commitments and wrap up the retrospective.",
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

  // Carry-over: open/in-progress items from *closed* past sprints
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

  // Stats for wrap-up
  const completed = actionItems.filter((i) => i.state === "completed").length;
  const inProgress = actionItems.filter(
    (i) => i.state === "in_progress",
  ).length;
  const open = actionItems.filter((i) => i.state === "open").length;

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
            {actionItems.length} action item
            {actionItems.length === 1 ? "" : "s"} ·{" "}
            {carryOver.length} carry-over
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
            <StepCarryOver items={carryOver} />
          )}
          {step === 1 && (
            <RetroBoard flags={flags} />
          )}
          {step === 2 && (
            <StepDiscuss
              items={actionItems}
              flags={flags}
              onCreate={() => setCreating(true)}
            />
          )}
          {step === 3 && (
            <StepCommit
              actionItems={actionItems}
              carryOverCount={carryOver.length}
              flagCount={flags.length}
              completed={completed}
              inProgress={inProgress}
              open={open}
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

// ─── Step: Carry-over ───────────────────────────────────────────────────────

function StepCarryOver({
  items,
}: {
  items: ActionItem[];
}) {
  if (items.length === 0) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <Check className="h-10 w-10 text-positive/60" />
          <h3 className="mt-4 text-lg font-semibold">All caught up</h3>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            No unfinished action items from previous sprints. Great job!
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="divide-y divide-border p-0">
        {items.map((item) => (
          <div key={item.id} className="flex items-center gap-3 px-5 py-3.5">
            <div
              className={cn(
                "h-2.5 w-2.5 shrink-0 rounded-full",
                item.state === "in_progress"
                  ? "bg-learning"
                  : "bg-muted-foreground/40",
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{item.title}</p>
              {item.description && (
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {item.description}
                </p>
              )}
            </div>
            {item.external_ref && (
              <span className="shrink-0 text-xs font-mono text-muted-foreground">
                {item.external_ref}
              </span>
            )}
            <Badge
              variant="outline"
              className={cn(
                "shrink-0 text-[10px]",
                item.state === "in_progress" && "border-learning/40 text-learning",
              )}
            >
              {item.state.replace("_", " ")}
            </Badge>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

// ─── Step: Discuss & Act ────────────────────────────────────────────────────

function StepDiscuss({
  items,
  flags,
  onCreate,
}: {
  items: ActionItem[];
  flags: Parameters<typeof ActionItemList>[0]["flags"];
  onCreate: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {items.length} action item{items.length === 1 ? "" : "s"} — click
          any item to edit, add comments, or link flags.
        </p>
        <Button onClick={onCreate}>
          <Plus className="h-4 w-4" />
          New action item
        </Button>
      </div>
      <ActionItemList items={items} flags={flags} />
    </div>
  );
}

// ─── Step: Commit ───────────────────────────────────────────────────────────

function StepCommit({
  actionItems,
  carryOverCount,
  flagCount,
  completed,
  inProgress,
  open,
}: {
  actionItems: ActionItem[];
  carryOverCount: number;
  flagCount: number;
  completed: number;
  inProgress: number;
  open: number;
}) {
  const stats = [
    { label: "Flags reviewed", value: flagCount, color: "text-foreground" },
    {
      label: "Carried over",
      value: carryOverCount,
      color: "text-muted-foreground",
    },
    { label: "Action items", value: actionItems.length, color: "text-foreground" },
    { label: "Completed", value: completed, color: "text-positive" },
    { label: "In progress", value: inProgress, color: "text-learning" },
    { label: "Open", value: open, color: "text-attention" },
  ];

  return (
    <div className="space-y-6">
      {/* Summary stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardContent className="flex flex-col items-center py-5 text-center">
              <span className={cn("text-2xl font-bold tabular-nums", s.color)}>
                {s.value}
              </span>
              <span className="mt-1 text-xs text-muted-foreground">
                {s.label}
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Action items final list */}
      {actionItems.length > 0 ? (
        <Card>
          <CardContent className="divide-y divide-border p-0">
            {actionItems.map((item) => (
              <div key={item.id} className="flex items-center gap-3 px-5 py-3">
                <div
                  className={cn(
                    "h-2.5 w-2.5 shrink-0 rounded-full",
                    item.state === "completed"
                      ? "bg-positive"
                      : item.state === "in_progress"
                        ? "bg-learning"
                        : item.state === "abandoned"
                          ? "bg-muted-foreground/30"
                          : "bg-attention/60",
                  )}
                />
                <span className="flex-1 text-sm font-medium truncate">
                  {item.title}
                </span>
                {item.external_ref && (
                  <span className="text-xs font-mono text-muted-foreground">
                    {item.external_ref}
                  </span>
                )}
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[10px]",
                    item.state === "completed" && "border-positive/40 text-positive",
                    item.state === "in_progress" && "border-learning/40 text-learning",
                    item.state === "open" && "border-attention/40 text-attention",
                  )}
                >
                  {item.state.replace("_", " ")}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center py-12 text-center">
            <ListChecks className="h-10 w-10 text-muted-foreground/40" />
            <h3 className="mt-4 text-lg font-semibold">No action items yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Go back to "Discuss & Act" to create action items before wrapping
              up.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
