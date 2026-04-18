import type { ActionItem } from "@retroscope/protocol";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowRight } from "lucide-react";

export function CarryOverPanel({ items }: { items: ActionItem[] }) {
  if (items.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Carry-over</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Nothing from last sprint to carry over.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          Carry-over from last sprint
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex items-center gap-3 rounded-lg border border-border px-3 py-2"
          >
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
            <span className="flex-1 text-sm">{item.title}</span>
            <Badge variant="outline" className="text-[10px]">
              {item.state}
            </Badge>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
