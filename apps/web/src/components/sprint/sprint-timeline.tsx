import type { Flag, Sprint } from "@retroscope/protocol";
import { CATEGORY_META } from "@/components/flags/flag-category-icon";
import { cn } from "@/lib/cn";
import { parseISO } from "date-fns";

export function SprintTimeline({
  sprint,
  flags,
}: {
  sprint: Sprint | null;
  flags: Flag[];
}) {
  if (!sprint) return null;
  const s = parseISO(sprint.starts_at).getTime();
  const e = parseISO(sprint.ends_at).getTime();
  const span = Math.max(1, e - s);

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Timeline
      </h3>
      <div className="relative mt-4 h-14">
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" />
        {flags.map((f) => {
          const t = parseISO(f.created_at).getTime();
          const pct = Math.max(0, Math.min(1, (t - s) / span));
          const meta = CATEGORY_META[f.category];
          return (
            <div
              key={f.id}
              className={cn(
                "absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-background",
                meta.bg.replace("/10", "/70"),
              )}
              style={{ left: `${pct * 100}%` }}
              title={f.label}
            />
          );
        })}
      </div>
    </div>
  );
}
