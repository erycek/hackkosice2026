import type { ActionItem, ActionItemState } from "@retroscope/protocol";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Check, Circle, CircleDashed, X } from "lucide-react";
import { useUpdateActionItemState } from "@/hooks/use-sprint";
import { cn } from "@/lib/cn";
import { fmtRelative } from "@/lib/format";

const STATE_META: Record<
  ActionItemState,
  { label: string; icon: React.ComponentType<{ className?: string }>; color: string }
> = {
  open: { label: "Open", icon: Circle, color: "text-muted-foreground" },
  in_progress: {
    label: "In progress",
    icon: CircleDashed,
    color: "text-learning",
  },
  completed: { label: "Completed", icon: Check, color: "text-positive" },
  abandoned: { label: "Abandoned", icon: X, color: "text-destructive" },
};

export function ActionItemList({ items }: { items: ActionItem[] }) {
  const update = useUpdateActionItemState();

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-10 text-center">
        <h4 className="font-semibold">No action items yet</h4>
        <p className="mt-1 text-sm text-muted-foreground">
          Turn the discussion into concrete next steps.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const meta = STATE_META[item.state];
        const Icon = meta.icon;
        const next: ActionItemState =
          item.state === "open"
            ? "in_progress"
            : item.state === "in_progress"
              ? "completed"
              : "open";
        return (
          <Card
            key={item.id}
            className="flex items-start gap-3 p-4"
          >
            <button
              onClick={() => update.mutate({ id: item.id, state: next })}
              className={cn(
                "mt-0.5 rounded-full p-1 transition-colors hover:bg-muted",
                meta.color,
              )}
              aria-label={`Set ${next}`}
            >
              <Icon className="h-5 w-5" />
            </button>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4
                  className={cn(
                    "font-medium",
                    item.state === "completed" &&
                      "line-through text-muted-foreground",
                  )}
                >
                  {item.title}
                </h4>
                <Badge variant="outline" className="text-[10px]">
                  {meta.label}
                </Badge>
              </div>
              {item.description && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {item.description}
                </p>
              )}
              <p className="mt-1 text-xs text-muted-foreground/80">
                Created {fmtRelative(item.created_at)}
                {item.target_flag_ids.length > 0 &&
                  ` · ${item.target_flag_ids.length} linked flag${item.target_flag_ids.length === 1 ? "" : "s"}`}
              </p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                update.mutate({
                  id: item.id,
                  state: item.state === "abandoned" ? "open" : "abandoned",
                })
              }
            >
              {item.state === "abandoned" ? "Restore" : "Abandon"}
            </Button>
          </Card>
        );
      })}
    </div>
  );
}
