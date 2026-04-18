import type { Flag, FlagCategory, Sprint } from "@retroscope/protocol";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { CATEGORY_META } from "@/components/flags/flag-category-icon";
import { cn } from "@/lib/cn";
import { parseISO, format, startOfDay, addDays, isSameDay } from "date-fns";
import { BarChart3 } from "lucide-react";

type DayBucket = {
  date: Date;
  total: number;
  perCategory: Record<FlagCategory, number>;
  dominant: FlagCategory | null;
};

function bucketize(sprint: Sprint, flags: Flag[]): DayBucket[] {
  const start = startOfDay(parseISO(sprint.starts_at));
  const end = startOfDay(parseISO(sprint.ends_at));
  const days: DayBucket[] = [];
  // cap at 21 days to avoid silly wide charts
  for (let i = 0, cursor = start; cursor <= end && i < 21; cursor = addDays(cursor, 1), i++) {
    days.push({
      date: cursor,
      total: 0,
      perCategory: { attention: 0, learning: 0, positive: 0, discussion: 0 },
      dominant: null,
    });
  }
  for (const f of flags) {
    const d = startOfDay(parseISO(f.created_at));
    const bucket = days.find((b) => isSameDay(b.date, d));
    if (!bucket) continue;
    bucket.total += 1;
    bucket.perCategory[f.category] += 1;
  }
  for (const b of days) {
    let maxCount = -1;
    for (const c of Object.keys(b.perCategory) as FlagCategory[]) {
      if (b.perCategory[c] > maxCount) {
        maxCount = b.perCategory[c];
        b.dominant = b.perCategory[c] > 0 ? c : null;
      }
    }
  }
  return days;
}

export function FlagVelocityChart({
  sprint,
  flags,
}: {
  sprint: Sprint;
  flags: Flag[];
}) {
  const days = bucketize(sprint, flags);
  const maxTotal = Math.max(1, ...days.map((d) => d.total));
  const hasFlags = flags.length > 0;

  return (
    <Card className="p-5">
      <div className="flex items-center gap-2">
        <BarChart3 className="h-4 w-4 text-muted-foreground" />
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Flag velocity
        </h3>
      </div>

      {!hasFlags ? (
        <div className="mt-6 flex flex-col items-center justify-center py-6 text-center">
          <p className="text-sm text-muted-foreground">
            Flags will plot here as they arrive from the IDE.
          </p>
        </div>
      ) : (
        <div className="mt-5">
          <div className="flex items-end gap-1.5 h-32">
            {days.map((d, idx) => {
              const height = (d.total / maxTotal) * 100;
              const meta = d.dominant ? CATEGORY_META[d.dominant] : null;
              const barClass = meta
                ? meta.bg.replace("/10", "/70")
                : "bg-muted";
              return (
                <div
                  key={idx}
                  className="group relative flex flex-1 flex-col items-center justify-end"
                >
                  {d.total > 0 && (
                    <span className="absolute -top-5 text-[10px] font-semibold text-muted-foreground tabular-nums opacity-0 group-hover:opacity-100 transition-opacity">
                      {d.total}
                    </span>
                  )}
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: d.total === 0 ? "4px" : `${height}%` }}
                    transition={{ duration: 0.4, delay: idx * 0.02 }}
                    className={cn(
                      "w-full min-h-[4px] rounded-t-sm",
                      d.total === 0 ? "bg-muted/60" : barClass,
                    )}
                    title={
                      d.total === 0
                        ? format(d.date, "MMM d") + " — no flags"
                        : `${format(d.date, "MMM d")} — ${d.total} flag${d.total === 1 ? "" : "s"}`
                    }
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex gap-1.5">
            {days.map((d, idx) => (
              <div
                key={idx}
                className="flex-1 text-center text-[10px] text-muted-foreground tabular-nums"
              >
                {format(d.date, days.length > 10 ? "d" : "MMM d")}
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
