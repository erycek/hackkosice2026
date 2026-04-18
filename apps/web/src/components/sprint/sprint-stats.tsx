import type { Flag, FlagCategory } from "@retroscope/protocol";
import { FlagCategoryValues } from "@retroscope/protocol";
import { CATEGORY_META } from "@/components/flags/flag-category-icon";
import { cn } from "@/lib/cn";

export function SprintStats({ flags }: { flags: Flag[] }) {
  const counts: Record<FlagCategory, number> = {
    attention: 0,
    learning: 0,
    positive: 0,
    discussion: 0,
  };
  for (const f of flags) counts[f.category] += 1;
  const total = flags.length;

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {FlagCategoryValues.map((c) => {
        const meta = CATEGORY_META[c];
        const Icon = meta.icon;
        const pct = total === 0 ? 0 : counts[c] / total;
        return (
          <div
            key={c}
            className="rounded-2xl border border-border bg-card p-5"
          >
            <div className="flex items-center justify-between">
              <span
                className={cn(
                  "inline-flex h-8 w-8 items-center justify-center rounded-md",
                  meta.bg,
                  meta.color,
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="text-3xl font-bold tabular-nums">
                {counts[c]}
              </span>
            </div>
            <p className="mt-4 text-sm font-medium">{meta.label}</p>
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full", meta.bg.replace("/10", "/60"))}
                style={{ width: `${pct * 100}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
