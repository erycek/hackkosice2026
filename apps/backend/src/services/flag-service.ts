import { and, desc, eq } from "drizzle-orm";
import type {
  CreateFlagRequest,
  DeleteFlagRequest,
  Flag,
  FlagCategory,
  ListFlagsRequest,
  UpdateFlagRequest,
} from "@retroscope/protocol";
import { getDb } from "../db/index.js";
import { flags, users, type FlagRow } from "../db/schema.js";
import { isMember } from "./team-service.js";
import { publish, teamChannel } from "../ws/hub.js";

function rowToFlag(row: FlagRow, authorName?: string | null): Flag {
  const created = row.createdAt.toISOString();
  return {
    id: row.id,
    sprint_id: row.sprintId ?? null,
    team_id: row.teamId,
    author_id: row.authorId ?? null,
    author_name: authorName ?? null,
    category: row.category as FlagCategory,
    label: row.label,
    note: row.note,
    psi_path: row.psiPath ?? null,
    file_path: row.filePath,
    git_blob_sha: row.gitBlobSha ?? null,
    line_start: row.lineStart ?? null,
    line_end: row.lineEnd ?? null,
    created_at: created,
    updated_at: created,
    resolved_at: row.resolvedAt?.toISOString() ?? null,
    orphaned_at: row.orphanedAt?.toISOString() ?? null,
  };
}

export async function createFlag(
  authorId: string,
  req: CreateFlagRequest,
): Promise<Flag> {
  const db = getDb();
  const [inserted] = await db
    .insert(flags)
    .values({
      sprintId: req.sprint_id,
      teamId: req.team_id,
      authorId,
      category: req.category,
      label: req.label,
      note: req.note,
      psiPath: req.psi_path,
      filePath: req.file_path,
      gitBlobSha: req.git_blob_sha,
      lineStart: req.line_start,
      lineEnd: req.line_end,
    })
    .returning();
  if (!inserted) throw new Error("failed to create flag");
  const flag = rowToFlag(inserted);
  await publish(teamChannel(flag.team_id), {
    type: "flag:created",
    ts: new Date().toISOString(),
    actor_id: authorId,
    payload: { flag },
  });
  return flag;
}

export async function updateFlag(
  actorId: string,
  req: UpdateFlagRequest,
): Promise<Flag> {
  const db = getDb();
  const patch: Record<string, unknown> = {};
  if (req.category !== undefined) patch.category = req.category;
  if (req.label !== undefined) patch.label = req.label;
  if (req.note !== undefined) patch.note = req.note;
  if (req.resolved_at !== undefined) {
    patch.resolvedAt = req.resolved_at ? new Date(req.resolved_at) : null;
  }

  const [updated] = await db
    .update(flags)
    .set(patch)
    .where(eq(flags.id, req.flag_id))
    .returning();
  if (!updated) {
    throw Object.assign(new Error("flag not found"), {
      httpCode: 404,
      errorCode: "not_found",
    });
  }
  const flag = rowToFlag(updated);
  await publish(teamChannel(flag.team_id), {
    type: "flag:updated",
    ts: new Date().toISOString(),
    actor_id: actorId,
    payload: { flag },
  });
  return flag;
}

export async function deleteFlag(
  actorId: string,
  req: DeleteFlagRequest,
): Promise<{ flag_id: string; team_id: string; sprint_id: string | null }> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(flags)
    .where(eq(flags.id, req.flag_id))
    .limit(1);
  if (!row) {
    throw Object.assign(new Error("flag not found"), {
      httpCode: 404,
      errorCode: "not_found",
    });
  }
  await db.delete(flags).where(eq(flags.id, req.flag_id));
  const info = {
    flag_id: row.id,
    team_id: row.teamId,
    sprint_id: row.sprintId ?? null,
  };
  await publish(teamChannel(row.teamId), {
    type: "flag:deleted",
    ts: new Date().toISOString(),
    actor_id: actorId,
    payload: info,
  });
  return info;
}

export async function listFlags(req: ListFlagsRequest): Promise<Flag[]> {
  const db = getDb();
  const conds = [eq(flags.teamId, req.team_id)];
  if (req.sprint_id) conds.push(eq(flags.sprintId, req.sprint_id));
  if (req.category) conds.push(eq(flags.category, req.category));
  if (req.author_id) conds.push(eq(flags.authorId, req.author_id));
  const rows = await db
    .select({
      flag: flags,
      authorName: users.name,
    })
    .from(flags)
    .leftJoin(users, eq(flags.authorId, users.id))
    .where(and(...conds))
    .orderBy(desc(flags.createdAt));
  return rows.map((r) => rowToFlag(r.flag, r.authorName));
}

// ---- WS handlers (thin wrappers that verify team membership) ----
export async function handleClientFlagCreate(
  userId: string,
  payload: CreateFlagRequest,
): Promise<void> {
  if (!(await isMember(payload.team_id, userId))) {
    throw new Error("forbidden");
  }
  await createFlag(userId, payload);
}

export async function handleClientFlagUpdate(
  userId: string,
  payload: UpdateFlagRequest,
): Promise<void> {
  const db = getDb();
  const [row] = await db
    .select({ teamId: flags.teamId })
    .from(flags)
    .where(eq(flags.id, payload.flag_id))
    .limit(1);
  if (!row) throw new Error("flag not found");
  if (!(await isMember(row.teamId, userId))) throw new Error("forbidden");
  await updateFlag(userId, payload);
}

export async function handleClientFlagDelete(
  userId: string,
  payload: DeleteFlagRequest,
): Promise<void> {
  const db = getDb();
  const [row] = await db
    .select({ teamId: flags.teamId })
    .from(flags)
    .where(eq(flags.id, payload.flag_id))
    .limit(1);
  if (!row) throw new Error("flag not found");
  if (!(await isMember(row.teamId, userId))) throw new Error("forbidden");
  await deleteFlag(userId, payload);
}
