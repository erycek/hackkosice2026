import type { Flag, Sprint } from "@retroscope/protocol";
import { CATEGORY_META } from "@/components/flags/flag-category-icon";
import { cn } from "@/lib/cn";
import { parseISO, format, differenceInDays } from "date-fns";

/**
 * Sprint timeline — a horizontal axis from sprint start to sprint end, with:
 *   - A "today" vertical marker when the current moment is inside the sprint
 *   - Faint vertical ticks at each day (or each week when sprint > 14 days)
 *   - Colored flag dots placed at their created-at time
 *   - Start / end date labels under the axis
 *   - A per-category legend with counts
 *
 * Design principles:
 *   - No dot-size encoding (size = 1 unit; count matters only via clustering)
 *   - "Today" is the most prominent vertical — it's the piece a PM looks for
 *   - Before-start / after-end flags are clamped to the axis edge and marked
 *     with a smaller opacity ring so they don't pretend to be "inside" the sprint
 */
export function SprintTimeline({
  sprint,
  flags,
}: {
  sprint: Sprint | null;
  flags: Flag[];
}) {
  if (!sprint) return null;
  const startMs = parseISO(sprint.starts_at).getTime();
  const endMs = parseISO(sprint.ends_at).getTime();
  const span = Math.max(1, endMs - startMs);
  const now = Date.now();
  const nowPct = ((now - startMs) / span) * 100;
  const nowInsideSprint = nowPct >= 0 && nowPct <= 100;

  const totalDays = Math.max(1, differenceInDays(endMs, startMs));
  // Tick every day for ≤14-day sprints, every 7 days otherwise — to keep the
  // axis readable at any cadence.
  const tickEveryDays = totalDays <= 14 ? 1 : 7;
  const ticks: number[] = [];
  for (let d = 0; d <= totalDays; d += tickEveryDays) {
    ticks.push((d / totalDays) * 100);
  }

  // Counts per category for the legend.
  const counts = {
    attention: 0,
    learning: 0,
    positive: 0,
    discussion: 0,
  } as Record<keyof typeof CATEGORY_META, number>;
  for (const f of flags) counts[f.category]++;

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Timeline
        </h3>
        <span className="text-xs text-muted-foreground tabular-nums">
          {totalDays} days
        </span>
      </div>

      {/* Axis */}
      <div className="relative mt-6 h-16">
        {/* Day/week ticks */}
        {ticks.map((pct, i) => (
          <div
            key={`tick-${i}`}
            className="absolute top-1/2 h-2 w-px -translate-x-1/2 -translate-y-1/2 bg-border/60"
            style={{ left: `${pct}%` }}
          />
        ))}

        {/* Main horizontal line */}
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" />

        {/* Today marker */}
        {nowInsideSprint && (
          <>
            <div
              className="absolute inset-y-0 w-px bg-primary"
              style={{ left: `${nowPct}%` }}
            />
            <div
              className="absolute -top-1 -translate-x-1/2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground shadow-sm"
              style={{ left: `${nowPct}%` }}
            >
              Today
            </div>
          </>
        )}

        {/* Flag dots */}
        {flags.map((f) => {
          const t = parseISO(f.created_at).getTime();
          const rawPct = ((t - startMs) / span) * 100;
          const pct = Math.max(0, Math.min(100, rawPct));
          const outside = rawPct < 0 || rawPct > 100;
          const meta = CATEGORY_META[f.category];
          return (
            <div
              key={f.id}
              className={cn(
                "absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-background",
                meta.bg.replace("/10", "/80"),
                outside && "opacity-40",
              )}
              style={{ left: `${pct}%` }}
              title={`${meta.label}: ${f.label} — ${format(parseISO(f.created_at), "MMM d HH:mm")}`}
            />
          );
        })}
      </div>

      {/* Date labels */}
      <div className="flex items-center justify-between pt-2 text-[11px] text-muted-foreground tabular-nums">
        <span>{format(startMs, "MMM d")}</span>
        {totalDays > 7 && (
          <span className="text-muted-foreground/60">
            {format(startMs + span / 2, "MMM d")}
          </span>
        )}
        <span>{format(endMs, "MMM d")}</span>
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-3">
        {(Object.keys(counts) as Array<keyof typeof counts>).map((cat) => {
          const meta = CATEGORY_META[cat];
          const n = counts[cat];
          return (
            <div
              key={cat}
              className={cn(
                "inline-flex items-center gap-1.5 text-xs",
                n === 0 && "opacity-40",
              )}
            >
              <span
                className={cn(
                  "h-2.5 w-2.5 rounded-full",
                  meta.bg.replace("/10", "/80"),
                )}
              />
              <span className="text-muted-foreground">{meta.label}</span>
              <span className="font-semibold tabular-nums">{n}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
