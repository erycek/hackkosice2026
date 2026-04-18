import type { FlagCategory } from "@retroscope/protocol";
import {
  AlertTriangle,
  BookOpen,
  MessageCircleQuestion,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/cn";

export const CATEGORY_META: Record<
  FlagCategory,
  {
    label: string;
    color: string;
    bg: string;
    border: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  attention: {
    label: "Attention",
    color: "text-attention",
    bg: "bg-attention/10",
    border: "border-l-attention",
    icon: AlertTriangle,
  },
  learning: {
    label: "Learning",
    color: "text-learning",
    bg: "bg-learning/10",
    border: "border-l-learning",
    icon: BookOpen,
  },
  positive: {
    label: "Positive",
    color: "text-positive",
    bg: "bg-positive/10",
    border: "border-l-positive",
    icon: Sparkles,
  },
  discussion: {
    label: "Discussion",
    color: "text-discussion",
    bg: "bg-discussion/10",
    border: "border-l-discussion",
    icon: MessageCircleQuestion,
  },
};

export function FlagCategoryIcon({
  category,
  className,
}: {
  category: FlagCategory;
  className?: string;
}) {
  const meta = CATEGORY_META[category];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex h-7 w-7 items-center justify-center rounded-md",
        meta.bg,
        meta.color,
        className,
      )}
      aria-label={meta.label}
    >
      <Icon className="h-4 w-4" />
    </span>
  );
}
