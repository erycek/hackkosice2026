import { useState } from "react";
import { useTeamStore } from "@/stores/team-store";
import {
  useCreateTeam,
  useInviteMember,
  useTeam,
  useTeams,
  useUpdateRole,
} from "@/hooks/use-team";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { TeamRole } from "@retroscope/protocol";
import { toast } from "sonner";
import { Plus, UserPlus } from "lucide-react";

export function AdminTeam() {
  useTeams();
  const teams = useTeamStore((s) => s.teams);
  const currentTeamId = useTeamStore((s) => s.currentTeamId);
  const setCurrentTeam = useTeamStore((s) => s.setCurrentTeam);
  const { data } = useTeam(currentTeamId);
  const members = data?.members ?? [];

  const [newTeamName, setNewTeamName] = useState("");
  const createTeam = useCreateTeam();
  const invite = useInviteMember();
  const updateRole = useUpdateRole();

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<TeamRole>("dev");

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-6 lg:p-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Team</h1>
        <p className="text-sm text-muted-foreground">
          Manage your teams and teammates.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Your teams</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {teams.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              You're not on any team yet. Create one below to get started.
            </p>
          ) : (
            teams.map((t) => (
              <button
                key={t.id}
                onClick={() => setCurrentTeam(t.id)}
                className={`flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors ${
                  currentTeamId === t.id
                    ? "border-primary bg-primary/10"
                    : "border-border hover:bg-muted"
                }`}
              >
                <div>
                  <p className="font-medium">{t.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.sprint_cadence_days}-day sprints · {t.anonymity_level}
                  </p>
                </div>
                {currentTeamId === t.id && (
                  <Badge variant="default">Current</Badge>
                )}
              </button>
            ))
          )}

          <form
            className="flex gap-2 pt-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newTeamName.trim()) return;
              try {
                const r = await createTeam.mutateAsync({
                  name: newTeamName.trim(),
                  sprint_cadence_days: 14,
                  anonymity_level: "identified",
                });
                setCurrentTeam(r.team.id);
                setNewTeamName("");
                toast.success(`Created ${r.team.name}`);
              } catch (err) {
                toast.error((err as Error).message);
              }
            }}
          >
            <Input
              placeholder="New team name"
              value={newTeamName}
              onChange={(e) => setNewTeamName(e.target.value)}
            />
            <Button type="submit" disabled={createTeam.isPending}>
              <Plus className="h-4 w-4" />
              Create
            </Button>
          </form>
        </CardContent>
      </Card>

      {currentTeamId && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Members</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {members.length === 0 ? (
              <p className="text-sm text-muted-foreground">No members yet.</p>
            ) : (
              members.map((m) => {
                const displayName =
                  m.user?.name ?? m.user?.email ?? "Unknown user";
                const email = m.user?.email;
                const avatarUrl = m.user?.avatar_url;
                const initials =
                  (m.user?.name ?? m.user?.email ?? "?")
                    .split(/\s+|@/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() ?? "")
                    .join("") || "?";
                return (
                  <div
                    key={m.user_id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={displayName}
                          className="h-9 w-9 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
                          {initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {displayName}
                        </p>
                        {email ? (
                          <p className="truncate text-xs text-muted-foreground">
                            {email}
                          </p>
                        ) : (
                          <p className="truncate font-mono text-[11px] text-muted-foreground">
                            {m.user_id}
                          </p>
                        )}
                      </div>
                    </div>
                    <Select
                      value={m.role}
                      onValueChange={async (v) => {
                        try {
                          await updateRole.mutateAsync({
                            team_id: currentTeamId,
                            user_id: m.user_id,
                            role: v as TeamRole,
                          });
                          toast.success("Role updated");
                        } catch (err) {
                          toast.error((err as Error).message);
                        }
                      }}
                    >
                      <SelectTrigger className="h-8 w-36 shrink-0">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="dev">Dev</SelectItem>
                        <SelectItem value="facilitator">
                          Facilitator
                        </SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                );
              })
            )}

            <form
              className="grid grid-cols-1 gap-2 pt-3 md:grid-cols-[1fr,160px,auto]"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!inviteEmail.trim()) return;
                try {
                  await invite.mutateAsync({
                    team_id: currentTeamId,
                    email: inviteEmail.trim(),
                    role: inviteRole,
                  });
                  setInviteEmail("");
                  toast.success(`Invited ${inviteEmail}`);
                } catch (err) {
                  toast.error((err as Error).message);
                }
              }}
            >
              <div>
                <Label htmlFor="email" className="sr-only">
                  Email
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="teammate@example.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                />
              </div>
              <Select
                value={inviteRole}
                onValueChange={(v) => setInviteRole(v as TeamRole)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="dev">Dev</SelectItem>
                  <SelectItem value="facilitator">Facilitator</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
              <Button type="submit" disabled={invite.isPending}>
                <UserPlus className="h-4 w-4" />
                Invite
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
