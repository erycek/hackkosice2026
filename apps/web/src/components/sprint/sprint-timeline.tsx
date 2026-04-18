import type { Flag, Sprint } from "@retroscope/protocol";
import { CATEGORY_META } from "@/components/flags/flag-category-icon";
import { cn } from "@/lib/cn";
import { parseISO, format, differenceInDays } from "date-fns";
import { useMemo } from "react";

/**
 * Sprint timeline — horizontal axis from sprint start to end with:
 *   - Stacked dots per day-bucket to avoid overlap
 *   - "Today" marker
 *   - Day ticks with labels
 *   - Per-category legend with counts
 */
export function SprintTimeline({
  sprint,
  flags,
}: {
  sprint: Sprint | null;
  flags: Flag[];
}) {
  if (!sprint) return null;

  const startDate = parseISO(sprint.starts_at);
  const endDate = parseISO(sprint.ends_at);
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();
  const span = Math.max(1, endMs - startMs);
  const now = Date.now();
  const nowPct = ((now - startMs) / span) * 100;
  const nowInsideSprint = nowPct >= 0 && nowPct <= 100;

  const totalDays = Math.max(1, differenceInDays(endDate, startDate));

  // Build tick marks — every day for short sprints, every few days for longer
  const tickInterval = totalDays <= 7 ? 1 : totalDays <= 14 ? 2 : 7;
  const ticks: { pct: number; label: string; isEdge: boolean }[] = [];
  for (let d = 0; d <= totalDays; d += tickInterval) {
    ticks.push({
      pct: (d / totalDays) * 100,
      label: format(new Date(startMs + (d / totalDays) * span), "MMM d"),
      isEdge: d === 0 || d >= totalDays - tickInterval,
    });
  }

  // Bucket flags by day so we can stack them vertically
  const buckets = useMemo(() => {
    const DOT_SIZE = 10; // px
    const map = new Map<number, Flag[]>();
    for (const f of flags) {
      const t = parseISO(f.created_at).getTime();
      // Bucket to nearest day
      const dayIdx = Math.floor((t - startMs) / (24 * 60 * 60 * 1000));
      const clamped = Math.max(0, Math.min(totalDays, dayIdx));
      if (!map.has(clamped)) map.set(clamped, []);
      map.get(clamped)!.push(f);
    }
    // Convert to positioned dots
    const dots: {
      flag: Flag;
      leftPct: number;
      bottomPx: number;
      outside: boolean;
    }[] = [];
    for (const [dayIdx, dayFlags] of map) {
      const leftPct = (dayIdx / totalDays) * 100;
      dayFlags.forEach((f, i) => {
        const t = parseISO(f.created_at).getTime();
        const rawPct = ((t - startMs) / span) * 100;
        dots.push({
          flag: f,
          leftPct: Math.max(0, Math.min(100, leftPct)),
          bottomPx: i * (DOT_SIZE + 2), // stack upward
          outside: rawPct < 0 || rawPct > 100,
        });
      });
    }
    return dots;
  }, [flags, startMs, totalDays, span]);

  // Find max stack height for sizing
  const maxStack = Math.max(1, ...buckets.map((d) => d.bottomPx)) + 14;
  const axisHeight = Math.max(48, maxStack + 24);

  // Counts per category for the legend
  const counts: Record<string, number> = {
    attention: 0,
    learning: 0,
    positive: 0,
    discussion: 0,
  };
  for (const f of flags) {
    if (f.category in counts) counts[f.category] = (counts[f.category] ?? 0) + 1;
  }

  const DOT_COLORS: Record<string, string> = {
    attention: "bg-attention/80",
    learning: "bg-learning/80",
    positive: "bg-positive/80",
    discussion: "bg-discussion/80",
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Sprint timeline
        </h3>
        <span className="text-xs text-muted-foreground tabular-nums">
          {totalDays} day{totalDays !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Axis area */}
      <div className="relative mt-4" style={{ height: `${axisHeight}px` }}>
        {/* Background grid bands (alternating days) */}
        {totalDays <= 14 &&
          Array.from({ length: totalDays }, (_, i) => (
            <div
              key={`band-${i}`}
              className={cn(
                "absolute bottom-0 top-0",
                i % 2 === 0 ? "bg-muted/30" : "bg-transparent",
              )}
              style={{
                left: `${(i / totalDays) * 100}%`,
                width: `${(1 / totalDays) * 100}%`,
              }}
            />
          ))}

        {/* Tick lines */}
        {ticks.map((tick, i) => (
          <div
            key={`tick-${i}`}
            className="absolute bottom-0 top-0 w-px bg-border/50"
            style={{ left: `${tick.pct}%` }}
          />
        ))}

        {/* Main horizontal axis line at the bottom */}
        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-border" />

        {/* Today marker */}
        {nowInsideSprint && (
          <>
            <div
              className="absolute bottom-0 top-0 w-0.5 bg-primary/70"
              style={{ left: `${nowPct}%` }}
            />
            <div
              className="absolute -top-0.5 z-10 -translate-x-1/2 rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground shadow-sm"
              style={{ left: `${nowPct}%` }}
            >
              Today
            </div>
          </>
        )}

        {/* Stacked flag dots */}
        {buckets.map(({ flag, leftPct, bottomPx, outside }) => {
          const meta = CATEGORY_META[flag.category];
          return (
            <div
              key={flag.id}
              className={cn(
                "absolute h-2.5 w-2.5 -translate-x-1/2 rounded-full ring-1 ring-background transition-transform hover:scale-150 hover:z-20",
                DOT_COLORS[flag.category],
                outside && "opacity-40",
              )}
              style={{
                left: `${leftPct}%`,
                bottom: `${bottomPx + 6}px`, // 6px above the axis line
              }}
              title={`${meta.label}: ${flag.label} — ${format(parseISO(flag.created_at), "MMM d HH:mm")}`}
            />
          );
        })}
      </div>

      {/* Tick labels */}
      <div className="relative mt-1.5 h-4">
        {ticks.map((tick, i) => (
          <span
            key={`label-${i}`}
            className="absolute -translate-x-1/2 text-[10px] text-muted-foreground tabular-nums"
            style={{ left: `${tick.pct}%` }}
          >
            {tick.label}
          </span>
        ))}
      </div>

      {/* Legend */}
      <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-border pt-3">
        {(Object.keys(counts) as Array<keyof typeof CATEGORY_META>).map(
          (cat) => {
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
                    DOT_COLORS[cat],
                  )}
                />
                <span className="text-muted-foreground">{meta.label}</span>
                <span className="font-semibold tabular-nums">{n}</span>
              </div>
            );
          },
        )}
        <span className="ml-auto text-[10px] text-muted-foreground/60">
          {format(startDate, "MMM d")} — {format(endDate, "MMM d")}
        </span>
      </div>
    </div>
  );
}
