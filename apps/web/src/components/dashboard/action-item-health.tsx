import type { ActionItem } from "@retroscope/protocol";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import {
  CircleDashed,
  Loader2,
  CheckCircle2,
  ArrowRightLeft,
  ArrowUp,
  ArrowDown,
  Minus,
} from "lucide-react";

type Stat = {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  bg: string;
  ring: string;
  trend?: "up" | "down" | "flat";
  trendLabel?: string;
};

export function ActionItemHealth({
  current,
  previous,
}: {
  current: ActionItem[];
  previous?: ActionItem[];
}) {
  const open = current.filter((a) => a.state === "open").length;
  const inProgress = current.filter((a) => a.state === "in_progress").length;
  const completed = current.filter((a) => a.state === "completed").length;

  // Carry-over: action items on this sprint that reference flags from a
  // previous sprint. We approximate with "items with 0 target_flag_ids
  // that were created before sprint start" — but without sprint start
  // context here we approximate via items whose state was "open" on
  // creation and are also non-completed. Better approximation: items
  // still open that were part of the previous sprint.
  const carryOver = (previous ?? []).filter(
    (a) => a.state === "open" || a.state === "in_progress",
  ).length;

  // Trend on "open": compare current open to previous sprint's open count
  let openTrend: "up" | "down" | "flat" = "flat";
  if (previous && previous.length > 0) {
    const prevOpen = previous.filter((a) => a.state === "open").length;
    if (open > prevOpen) openTrend = "up";
    else if (open < prevOpen) openTrend = "down";
  }

  const stats: Stat[] = [
    {
      label: "Open",
      value: open,
      icon: CircleDashed,
      tone: "text-attention",
      bg: "bg-attention/10",
      ring: "ring-attention/20",
      trend: openTrend,
      trendLabel:
        openTrend === "up"
          ? "more than last sprint"
          : openTrend === "down"
            ? "fewer than last sprint"
            : "same as last sprint",
    },
    {
      label: "In progress",
      value: inProgress,
      icon: Loader2,
      tone: "text-learning",
      bg: "bg-learning/10",
      ring: "ring-learning/20",
    },
    {
      label: "Completed",
      value: completed,
      icon: CheckCircle2,
      tone: "text-positive",
      bg: "bg-positive/10",
      ring: "ring-positive/20",
    },
    {
      label: "Carry-over",
      value: carryOver,
      icon: ArrowRightLeft,
      tone: "text-discussion",
      bg: "bg-discussion/10",
      ring: "ring-discussion/20",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {stats.map((s, i) => {
        const Icon = s.icon;
        const TrendIcon =
          s.trend === "up"
            ? ArrowUp
            : s.trend === "down"
              ? ArrowDown
              : s.trend === "flat"
                ? Minus
                : null;
        return (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: i * 0.04 }}
          >
            <Card className={cn("p-5 ring-1", s.ring)}>
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    "inline-flex h-8 w-8 items-center justify-center rounded-md",
                    s.bg,
                    s.tone,
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-3xl font-bold tabular-nums">
                  {s.value}
                </span>
              </div>
              <p className="mt-4 text-sm font-medium">{s.label}</p>
              {TrendIcon && s.trendLabel && (
                <div className="mt-1.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                  <TrendIcon className="h-3 w-3" />
                  <span className="truncate">{s.trendLabel}</span>
                </div>
              )}
            </Card>
          </motion.div>
        );
      })}
    </div>
  );
}
