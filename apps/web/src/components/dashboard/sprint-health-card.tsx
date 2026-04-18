import type { ActionItem, Flag, Sprint } from "@retroscope/protocol";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { parseISO } from "date-fns";
import { Activity, TrendingDown, TrendingUp, Minus } from "lucide-react";

type HealthFactor = {
  text: string;
  kind: "good" | "neutral" | "bad";
};

export type SprintHealth = {
  score: number;
  tier: "green" | "yellow" | "red";
  factors: HealthFactor[];
  trend: "up" | "down" | "flat";
};

export function computeSprintHealth(
  flags: Flag[],
  actionItems: ActionItem[],
  sprint: Sprint | null,
): SprintHealth {
  const total = flags.length;
  const attention = flags.filter((f) => f.category === "attention").length;
  const positive = flags.filter((f) => f.category === "positive").length;

  const openAI = actionItems.filter((a) => a.state === "open").length;
  const inProgAI = actionItems.filter((a) => a.state === "in_progress").length;
  const completedAI = actionItems.filter((a) => a.state === "completed").length;
  const totalAI = actionItems.length;

  let score = 100;
  if (total > 0) {
    score -= (attention / total) * 50;
    score += (positive / total) * 20;
  }
  if (totalAI > 0) {
    score -= ((openAI + inProgAI) / totalAI) * 20;
    score += (completedAI / totalAI) * 30;
  }
  score = Math.max(0, Math.min(100, Math.round(score)));

  // Trend: compare attention flag density in first vs second half of sprint
  let trend: "up" | "down" | "flat" = "flat";
  if (sprint && flags.length > 2) {
    const s = parseISO(sprint.starts_at).getTime();
    const e = parseISO(sprint.ends_at).getTime();
    const mid = s + (e - s) / 2;
    const firstHalf = flags.filter(
      (f) => f.category === "attention" && parseISO(f.created_at).getTime() < mid,
    ).length;
    const secondHalf = flags.filter(
      (f) => f.category === "attention" && parseISO(f.created_at).getTime() >= mid,
    ).length;
    if (secondHalf > firstHalf * 1.25) trend = "up";
    else if (secondHalf * 1.25 < firstHalf) trend = "down";
  }

  const factors: HealthFactor[] = [];
  if (total === 0) {
    factors.push({
      text: "No flags captured yet — score is a placeholder.",
      kind: "neutral",
    });
  } else {
    const attentionShare = Math.round((attention / total) * 100);
    const positiveShare = Math.round((positive / total) * 100);
    if (attention / total > 0.5) {
      factors.push({
        text: `Attention flags dominate (${attentionShare}% of total) — friction is out of balance.`,
        kind: "bad",
      });
    } else if (positive / total > 0.3) {
      factors.push({
        text: `Healthy positive share (${positiveShare}%) — team is surfacing wins.`,
        kind: "good",
      });
    } else {
      factors.push({
        text: `${attentionShare}% attention / ${positiveShare}% positive — distribution looks balanced.`,
        kind: "neutral",
      });
    }
  }

  if (totalAI === 0) {
    factors.push({
      text: "No action items tracked yet for this sprint.",
      kind: "neutral",
    });
  } else {
    const completedPct = Math.round((completedAI / totalAI) * 100);
    if (completedPct >= 60) {
      factors.push({
        text: `${completedPct}% of action items completed — carry-over risk is low.`,
        kind: "good",
      });
    } else if (openAI + inProgAI > completedAI * 2) {
      factors.push({
        text: `${openAI + inProgAI} open / ${completedAI} completed — action backlog growing.`,
        kind: "bad",
      });
    } else {
      factors.push({
        text: `${completedPct}% of action items completed — progress is steady.`,
        kind: "neutral",
      });
    }
  }

  if (trend === "up") {
    factors.push({
      text: "Attention flags growing in the back half of the sprint.",
      kind: "bad",
    });
  } else if (trend === "down") {
    factors.push({
      text: "Attention flags falling — fixes are landing.",
      kind: "good",
    });
  } else {
    factors.push({
      text: "Flag velocity is flat across the sprint.",
      kind: "neutral",
    });
  }

  const tier: SprintHealth["tier"] =
    score >= 70 ? "green" : score >= 40 ? "yellow" : "red";

  return { score, tier, factors, trend };
}

const TIER_META: Record<SprintHealth["tier"], { label: string; text: string; bg: string; ring: string }> = {
  green: {
    label: "Healthy",
    text: "text-positive",
    bg: "bg-positive/10",
    ring: "ring-positive/30",
  },
  yellow: {
    label: "Watch",
    text: "text-learning",
    bg: "bg-learning/10",
    ring: "ring-learning/30",
  },
  red: {
    label: "At risk",
    text: "text-attention",
    bg: "bg-attention/10",
    ring: "ring-attention/30",
  },
};

export function SprintHealthCard({
  flags,
  actionItems,
  sprint,
}: {
  flags: Flag[];
  actionItems: ActionItem[];
  sprint: Sprint | null;
}) {
  const health = computeSprintHealth(flags, actionItems, sprint);
  const meta = TIER_META[health.tier];
  const TrendIcon =
    health.trend === "up" ? TrendingUp : health.trend === "down" ? TrendingDown : Minus;
  const trendLabel =
    health.trend === "up"
      ? "attention rising"
      : health.trend === "down"
        ? "attention falling"
        : "attention flat";

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
    >
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="flex items-start gap-5 min-w-0">
            <div
              className={cn(
                "flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl ring-4",
                meta.bg,
                meta.ring,
              )}
            >
              <Activity className={cn("h-8 w-8", meta.text)} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <span>Sprint health score</span>
                <Badge variant="outline" className="text-[10px]">
                  indicative
                </Badge>
              </div>
              <div className="mt-1 flex items-baseline gap-3">
                <motion.span
                  key={health.score}
                  initial={{ scale: 0.96, opacity: 0.6 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.25 }}
                  className={cn("text-6xl font-bold tabular-nums", meta.text)}
                >
                  {health.score}
                </motion.span>
                <span className="text-2xl font-medium text-muted-foreground">/100</span>
                <Badge
                  className={cn("ml-2", meta.bg, meta.text, "border-transparent")}
                >
                  {meta.label}
                </Badge>
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <TrendIcon className="h-3.5 w-3.5" />
                <span>{trendLabel}</span>
              </div>
            </div>
          </div>
          <div className="min-w-[260px] max-w-md flex-1 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Why this score
            </p>
            <ul className="space-y-1.5">
              {health.factors.map((f, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 text-sm leading-snug"
                >
                  <span
                    className={cn(
                      "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                      f.kind === "good" && "bg-positive",
                      f.kind === "bad" && "bg-attention",
                      f.kind === "neutral" && "bg-muted-foreground/50",
                    )}
                  />
                  <span className="text-foreground/80">{f.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}
