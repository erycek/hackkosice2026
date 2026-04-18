import { useState } from "react";
import { useTeamStore } from "@/stores/team-store";
import {
  useCloseSprint,
  useCreateSprint,
  useSprints,
} from "@/hooks/use-sprint";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { fmtDate } from "@/lib/format";

function toIsoDay(d: Date): string {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
    .toISOString();
}

export function AdminSprints() {
  const teamId = useTeamStore((s) => s.currentTeamId);
  const { data } = useSprints(teamId);
  const sprints = data?.sprints ?? [];
  const createSprint = useCreateSprint();
  const closeSprint = useCloseSprint();

  const today = new Date();
  const twoWeeksLater = new Date(today.getTime() + 14 * 86_400_000);

  const [name, setName] = useState("Sprint " + (sprints.length + 1));
  const [startsAt, setStartsAt] = useState(
    toIsoDay(today).slice(0, 10),
  );
  const [endsAt, setEndsAt] = useState(toIsoDay(twoWeeksLater).slice(0, 10));

  if (!teamId) {
    return (
      <div className="p-10 text-center">
        <p className="text-muted-foreground">Select a team first.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-6 lg:p-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Sprints</h1>
        <p className="text-sm text-muted-foreground">
          Create and close sprints for this team.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">New sprint</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid grid-cols-1 gap-3 md:grid-cols-[1fr,160px,160px,auto]"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await createSprint.mutateAsync({
                  team_id: teamId,
                  name,
                  starts_at: new Date(startsAt).toISOString(),
                  ends_at: new Date(endsAt).toISOString(),
                  state: "active",
                });
                toast.success("Sprint created");
                setName("Sprint " + (sprints.length + 2));
              } catch (err) {
                toast.error((err as Error).message);
              }
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="sn" className="text-xs">
                Name
              </Label>
              <Input
                id="sn"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ss" className="text-xs">
                Starts
              </Label>
              <Input
                id="ss"
                type="date"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="se" className="text-xs">
                Ends
              </Label>
              <Input
                id="se"
                type="date"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={createSprint.isPending}>
                Create
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">All sprints</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {sprints.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sprints yet.</p>
          ) : (
            sprints.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-lg border border-border px-4 py-3"
              >
                <div>
                  <p className="font-medium">{s.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {fmtDate(s.starts_at)} — {fmtDate(s.ends_at)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge
                    variant={s.state === "active" ? "positive" : "secondary"}
                  >
                    {s.state}
                  </Badge>
                  {s.state === "active" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        try {
                          await closeSprint.mutateAsync(s.id);
                          toast.success("Sprint closed");
                        } catch (err) {
                          toast.error((err as Error).message);
                        }
                      }}
                    >
                      Close
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
