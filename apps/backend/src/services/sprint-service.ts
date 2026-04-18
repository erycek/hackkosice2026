import { and, desc, eq } from "drizzle-orm";
import type {
  CreateSprintRequest,
  Sprint,
  SprintState,
} from "@retroscope/protocol";
import { getDb } from "../db/index.js";
import { sprints, teams, type SprintRow } from "../db/schema.js";
import { publish, teamChannel } from "../ws/hub.js";

function rowToSprint(row: SprintRow): Sprint {
  const iso = row.createdAt.toISOString();
  return {
    id: row.id,
    team_id: row.teamId,
    name: row.name,
    starts_at: row.startsAt.toISOString(),
    ends_at: row.endsAt.toISOString(),
    state: row.state as SprintState,
    created_at: iso,
    updated_at: iso,
  };
}

export async function createSprint(req: CreateSprintRequest): Promise<Sprint> {
  const db = getDb();
  const [inserted] = await db
    .insert(sprints)
    .values({
      teamId: req.team_id,
      name: req.name,
      startsAt: new Date(req.starts_at),
      endsAt: new Date(req.ends_at),
      state: req.state,
    })
    .returning();
  if (!inserted) throw new Error("failed to create sprint");
  return rowToSprint(inserted);
}

export async function listSprints(
  teamId: string,
  state?: SprintState | null,
): Promise<Sprint[]> {
  const db = getDb();
  const conds = state
    ? and(eq(sprints.teamId, teamId), eq(sprints.state, state))
    : eq(sprints.teamId, teamId);
  const rows = await db
    .select()
    .from(sprints)
    .where(conds)
    .orderBy(desc(sprints.startsAt));
  return rows.map(rowToSprint);
}

export async function getCurrentSprint(teamId: string): Promise<Sprint | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(sprints)
    .where(and(eq(sprints.teamId, teamId), eq(sprints.state, "active")))
    .orderBy(desc(sprints.startsAt))
    .limit(1);
  return row ? rowToSprint(row) : null;
}

/**
 * Returns the team's active sprint, creating one on the fly if none exists.
 * Sprint length defaults to the team's configured `sprint_cadence_days`.
 * Naming: "Sprint N" where N = existing-sprint-count + 1.
 *
 * This powers the "sprints pick up automatically" UX: a developer can open
 * the dashboard the moment they join a team without a project manager having
 * to click "create sprint" first.
 */
export async function getOrCreateCurrentSprint(
  teamId: string,
): Promise<Sprint | null> {
  const existing = await getCurrentSprint(teamId);
  if (existing) return existing;

  const db = getDb();
  const [team] = await db
    .select({ cadence: teams.sprintCadenceDays })
    .from(teams)
    .where(eq(teams.id, teamId))
    .limit(1);
  if (!team) return null;

  const count = await db
    .select({ id: sprints.id })
    .from(sprints)
    .where(eq(sprints.teamId, teamId));
  const n = count.length + 1;

  const startsAt = new Date();
  const endsAt = new Date(
    startsAt.getTime() + team.cadence * 24 * 60 * 60 * 1000,
  );

  const [inserted] = await db
    .insert(sprints)
    .values({
      teamId,
      name: `Sprint ${n}`,
      startsAt,
      endsAt,
      state: "active",
    })
    .returning();
  if (!inserted) return null;

  const sprint = rowToSprint(inserted);
  // Tell every connected client a new sprint just appeared.
  await publish(teamChannel(teamId), {
    type: "sprint:updated",
    ts: new Date().toISOString(),
    actor_id: null,
    payload: { sprint },
  });
  return sprint;
}

export async function closeSprint(sprintId: string): Promise<Sprint> {
  const db = getDb();
  const [updated] = await db
    .update(sprints)
    .set({ state: "closed" })
    .where(eq(sprints.id, sprintId))
    .returning();
  if (!updated) {
    throw Object.assign(new Error("sprint not found"), {
      httpCode: 404,
      errorCode: "not_found",
    });
  }
  const s = rowToSprint(updated);
  await publish(teamChannel(s.team_id), {
    type: "sprint:updated",
    ts: new Date().toISOString(),
    actor_id: null,
    payload: { sprint: s },
  });
  return s;
}

export async function getSprint(id: string): Promise<Sprint | null> {
  const db = getDb();
  const [row] = await db.select().from(sprints).where(eq(sprints.id, id)).limit(1);
  return row ? rowToSprint(row) : null;
}

export async function broadcastSprint(
  sprint: Sprint,
  actorId: string | null,
): Promise<void> {
  await publish(teamChannel(sprint.team_id), {
    type: "sprint:updated",
    ts: new Date().toISOString(),
    actor_id: actorId,
    payload: { sprint },
  });
}
