import type { Flag, FlagCategory } from "@retroscope/protocol";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CATEGORY_META } from "@/components/flags/flag-category-icon";
import { cn } from "@/lib/cn";
import { useTeamStore } from "@/stores/team-store";
import { FileCode2, Flame, ExternalLink, X } from "lucide-react";

type HotspotRow = {
  filePath: string;
  total: number;
  perCategory: Record<FlagCategory, number>;
  dominant: FlagCategory;
};

function aggregate(flags: Flag[]): HotspotRow[] {
  const map = new Map<string, HotspotRow>();
  for (const f of flags) {
    const key = f.file_path?.trim();
    if (!key) continue;
    let row = map.get(key);
    if (!row) {
      row = {
        filePath: key,
        total: 0,
        perCategory: { attention: 0, learning: 0, positive: 0, discussion: 0 },
        dominant: "attention",
      };
      map.set(key, row);
    }
    row.total += 1;
    row.perCategory[f.category] += 1;
  }
  for (const row of map.values()) {
    let max = -1;
    for (const c of Object.keys(row.perCategory) as FlagCategory[]) {
      if (row.perCategory[c] > max) {
        max = row.perCategory[c];
        row.dominant = c;
      }
    }
  }
  return [...map.values()].sort((a, b) => b.total - a.total).slice(0, 5);
}

function jetBrainsUrl(projectName: string | null, filePath: string): string {
  const params = new URLSearchParams();
  if (projectName) params.set("project", projectName);
  params.set("path", filePath);
  return `jetbrains://idea/navigate/reference?${params.toString()}`;
}

function shorten(path: string): string {
  const parts = path.split("/").filter(Boolean);
  if (parts.length <= 3) return path;
  return ".../" + parts.slice(-3).join("/");
}

export function HotspotHeatmap({
  flags,
  selectedFile = null,
  onSelect,
}: {
  flags: Flag[];
  selectedFile?: string | null;
  onSelect?: (file: string | null) => void;
}) {
  const teamName = useTeamStore(
    (s) => s.teams.find((t) => t.id === s.currentTeamId)?.name ?? null,
  );
  const rows = aggregate(flags);
  const max = rows[0]?.total ?? 1;

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-attention" />
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Hotspot heatmap
          </h3>
        </div>
        {selectedFile && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() => onSelect?.(null)}
          >
            <X className="h-3 w-3" />
            Clear filter
          </Button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="mt-6 flex flex-col items-center justify-center py-8 text-center">
          <FileCode2 className="h-8 w-8 text-muted-foreground/40" />
          <p className="mt-3 text-sm text-muted-foreground">
            No code-linked flags yet. Flags from the IDE will show up here.
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {rows.map((row, idx) => {
            const meta = CATEGORY_META[row.dominant];
            const width = (row.total / max) * 100;
            const isSelected = selectedFile === row.filePath;
            return (
              <motion.li
                key={row.filePath}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: idx * 0.03 }}
              >
                <button
                  onClick={() =>
                    onSelect?.(isSelected ? null : row.filePath)
                  }
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-lg border border-transparent px-2 py-2 text-left transition-colors",
                    isSelected
                      ? "border-border bg-muted/40"
                      : "hover:bg-muted/30",
                  )}
                >
                  <FileCode2
                    className={cn("h-4 w-4 shrink-0", meta.color)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="truncate font-mono text-xs"
                        title={row.filePath}
                      >
                        {shorten(row.filePath)}
                      </span>
                      <span className="shrink-0 text-xs font-semibold tabular-nums">
                        {row.total}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${width}%` }}
                        transition={{ duration: 0.4, ease: "easeOut" }}
                        className={cn(
                          "h-full rounded-full",
                          meta.bg.replace("/10", "/60"),
                        )}
                      />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      {(Object.keys(row.perCategory) as FlagCategory[])
                        .filter((c) => row.perCategory[c] > 0)
                        .map((c) => {
                          const cm = CATEGORY_META[c];
                          return (
                            <span
                              key={c}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                                cm.bg,
                                cm.color,
                              )}
                            >
                              {cm.label} {row.perCategory[c]}
                            </span>
                          );
                        })}
                    </div>
                  </div>
                  <a
                    href={jetBrainsUrl(teamName, row.filePath)}
                    onClick={(e) => e.stopPropagation()}
                    className="shrink-0 rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground group-hover:opacity-100"
                    title="Open in IntelliJ"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </button>
              </motion.li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
