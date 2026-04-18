import type { Sprint } from "@retroscope/protocol";
import { fmtDate, sprintProgress } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { CalendarRange, Flag } from "lucide-react";
import { motion } from "framer-motion";

export function SprintHeader({
  sprint,
  onClose,
  onCreate,
}: {
  sprint: Sprint | null;
  onClose?: () => void;
  onCreate?: () => void;
}) {
  if (!sprint) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card/40 p-6 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <p className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
            No active sprint
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-1">
            Start a sprint to begin capturing moments
          </h2>
        </div>
        {onCreate && <Button onClick={onCreate}>Create sprint</Button>}
      </div>
    );
  }

  const progress = sprintProgress(sprint.starts_at, sprint.ends_at);

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium uppercase tracking-wide text-primary">
            Current sprint
          </p>
          <h2 className="mt-1 text-3xl font-bold tracking-tight">
            {sprint.name}
          </h2>
          <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarRange className="h-4 w-4" />
            <span>
              {fmtDate(sprint.starts_at)} — {fmtDate(sprint.ends_at)}
            </span>
            <span className="mx-1">·</span>
            <span className="uppercase tracking-wide text-xs font-medium">
              {sprint.state}
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          {onCreate && (
            <Button variant="ghost" onClick={onCreate}>
              New sprint
            </Button>
          )}
          {onClose && sprint.state === "active" && (
            <Button variant="outline" onClick={onClose}>
              <Flag className="h-4 w-4" />
              Close sprint
            </Button>
          )}
        </div>
      </div>

      <div className="mt-6">
        <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums mb-2">
          <span>Progress</span>
          <span>{Math.round(progress * 100)}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progress * 100}%` }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            className="h-full rounded-full bg-primary"
          />
        </div>
      </div>
    </div>
  );
}
