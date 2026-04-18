import { and, eq, inArray } from "drizzle-orm";
import type {
  CreateTeamRequest,
  InviteTeamMemberRequest,
  Team,
  TeamMember,
  TeamMemberWithUser,
  UpdateTeamRoleRequest,
} from "@retroscope/protocol";
import { getDb } from "../db/index.js";
import {
  teamMembers,
  teams,
  users,
  vocabularies,
  type TeamMemberRow,
  type TeamRow,
} from "../db/schema.js";
import { publish, teamChannel } from "../ws/hub.js";

/** Default vocabulary seeded with every new team. */
const DEFAULT_VOCAB_CONFIG = {
  friction: { label: "Friction", category: "attention" },
  learned: { label: "Learned", category: "learning" },
  win: { label: "Win", category: "positive" },
  discuss: { label: "Discuss", category: "discussion" },
} as const;

// The SQL check constraint uses ('public', 'anonymous', 'pseudonymous') but
// the protocol uses ('identified', 'team', 'anonymous'). We bridge the two
// here so that writes match the DB constraint but API stays protocol-true.
const protoToDbAnonymity: Record<Team["anonymity_level"], string> = {
  identified: "public",
  team: "pseudonymous",
  anonymous: "anonymous",
};
const dbToProtoAnonymity: Record<string, Team["anonymity_level"]> = {
  public: "identified",
  pseudonymous: "team",
  anonymous: "anonymous",
};

function rowToTeam(row: TeamRow): Team {
  const createdAt = row.createdAt.toISOString();
  return {
    id: row.id,
    name: row.name,
    vocabulary_id: row.vocabularyId,
    sprint_cadence_days: row.sprintCadenceDays,
    anonymity_level: dbToProtoAnonymity[row.anonymityLevel] ?? "anonymous",
    created_at: createdAt,
    updated_at: createdAt, // schema has no updated_at; mirror created_at
  };
}

function rowToMember(row: TeamMemberRow): TeamMember {
  const iso = row.joinedAt.toISOString();
  return {
    team_id: row.teamId,
    user_id: row.userId,
    role: row.role as TeamMember["role"],
    created_at: iso,
    updated_at: iso,
  };
}

export async function createTeam(
  creatorId: string,
  req: CreateTeamRequest,
): Promise<Team> {
  const db = getDb();
  // Default the anonymity_level to 'identified' per protocol default.
  const proto = req.anonymity_level;
  const dbLevel = protoToDbAnonymity[proto];

  return await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(teams)
      .values({
        name: req.name,
        sprintCadenceDays: req.sprint_cadence_days,
        anonymityLevel: dbLevel,
      })
      .returning();
    if (!inserted) throw new Error("failed to create team");
    // Creator becomes admin.
    await tx.insert(teamMembers).values({
      teamId: inserted.id,
      userId: creatorId,
      role: "admin",
    });
    // Seed a default vocabulary so the team has "Friction / Learned / Win /
    // Discuss" labels out of the box. The admin can edit these later via the
    // Vocabulary admin page; every team always has exactly one active vocab.
    const [vocab] = await tx
      .insert(vocabularies)
      .values({
        teamId: inserted.id,
        name: "Default",
        mode: "work-reflection",
        configJson: DEFAULT_VOCAB_CONFIG,
      })
      .returning();
    if (vocab) {
      await tx
        .update(teams)
        .set({ vocabularyId: vocab.id })
        .where(eq(teams.id, inserted.id));
    }
    return rowToTeam(inserted);
  });
}

export async function listTeamsForUser(userId: string): Promise<Team[]> {
  const db = getDb();
  const rows = await db
    .select({ team: teams })
    .from(teamMembers)
    .innerJoin(teams, eq(teamMembers.teamId, teams.id))
    .where(eq(teamMembers.userId, userId));
  return rows.map((r) => rowToTeam(r.team));
}

export async function getTeamWithMembers(teamId: string): Promise<{
  team: Team;
  members: TeamMemberWithUser[];
} | null> {
  const db = getDb();
  const [row] = await db.select().from(teams).where(eq(teams.id, teamId)).limit(1);
  if (!row) return null;
  // Join team_members with users so the web UI can render names + avatars
  // without needing a separate /users lookup per member.
  const memberRows = await db
    .select({
      member: teamMembers,
      user: users,
    })
    .from(teamMembers)
    .innerJoin(users, eq(teamMembers.userId, users.id))
    .where(eq(teamMembers.teamId, teamId));
  const members: TeamMemberWithUser[] = memberRows.map((r) => ({
    ...rowToMember(r.member),
    user: {
      id: r.user.id,
      name: r.user.name,
      email: r.user.email,
      avatar_url: r.user.avatarUrl,
    },
  }));
  return {
    team: rowToTeam(row),
    members,
  };
}

export async function isMember(teamId: string, userId: string): Promise<boolean> {
  const db = getDb();
  const rows = await db
    .select({ u: teamMembers.userId })
    .from(teamMembers)
    .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId)))
    .limit(1);
  return rows.length > 0;
}

export async function requireRole(
  teamId: string,
  userId: string,
  allowed: Array<TeamMember["role"]>,
): Promise<boolean> {
  const db = getDb();
  const rows = await db
    .select({ role: teamMembers.role })
    .from(teamMembers)
    .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId)))
    .limit(1);
  const role = rows[0]?.role as TeamMember["role"] | undefined;
  if (!role) return false;
  return (allowed as string[]).includes(role);
}

export async function inviteMember(
  req: InviteTeamMemberRequest,
): Promise<TeamMember> {
  const db = getDb();
  // Look up user by email; auto-create if they haven't signed in yet.
  let [u] = await db
    .select()
    .from(users)
    .where(eq(users.email, req.email))
    .limit(1);
  if (!u) {
    const [created] = await db
      .insert(users)
      .values({
        googleSub: `invited-${req.email}`,
        email: req.email,
        name: req.email.split("@")[0] ?? req.email,
        avatarUrl: null,
      })
      .returning();
    if (!created) {
      throw Object.assign(new Error("failed to create invited user"), {
        httpCode: 500,
        errorCode: "internal_error",
      });
    }
    u = created;
  }

  // Upsert into team_members
  const existing = await db
    .select()
    .from(teamMembers)
    .where(
      and(eq(teamMembers.teamId, req.team_id), eq(teamMembers.userId, u.id)),
    )
    .limit(1);

  let row: TeamMemberRow;
  if (existing.length > 0) {
    const [updated] = await db
      .update(teamMembers)
      .set({ role: req.role })
      .where(
        and(eq(teamMembers.teamId, req.team_id), eq(teamMembers.userId, u.id)),
      )
      .returning();
    row = updated!;
  } else {
    const [inserted] = await db
      .insert(teamMembers)
      .values({ teamId: req.team_id, userId: u.id, role: req.role })
      .returning();
    row = inserted!;
  }
  return rowToMember(row);
}

export async function updateRole(
  req: UpdateTeamRoleRequest,
): Promise<TeamMember> {
  const db = getDb();
  const [updated] = await db
    .update(teamMembers)
    .set({ role: req.role })
    .where(
      and(
        eq(teamMembers.teamId, req.team_id),
        eq(teamMembers.userId, req.user_id),
      ),
    )
    .returning();
  if (!updated) {
    throw Object.assign(new Error("membership not found"), {
      httpCode: 404,
      errorCode: "not_found",
    });
  }
  return rowToMember(updated);
}

export async function broadcastTeamUpdate(
  team: Team,
  actorId: string | null,
): Promise<void> {
  await publish(teamChannel(team.id), {
    type: "team:updated",
    ts: new Date().toISOString(),
    actor_id: actorId,
    payload: { team },
  });
}

export async function getTeamsForUsers(userIds: string[]): Promise<Map<string, string[]>> {
  if (userIds.length === 0) return new Map();
  const db = getDb();
  const rows = await db
    .select()
    .from(teamMembers)
    .where(inArray(teamMembers.userId, userIds));
  const out = new Map<string, string[]>();
  for (const r of rows) {
    const arr = out.get(r.userId) ?? [];
    arr.push(r.teamId);
    out.set(r.userId, arr);
  }
  return out;
}
