import { and, desc, eq } from "drizzle-orm";
import type {
  ActionItem,
  ActionItemState,
  CreateActionItemRequest,
  ListActionItemsRequest,
  UpdateActionItemRequest,
} from "@retroscope/protocol";
import { getDb } from "../db/index.js";
import { actionItems, users, type ActionItemRow } from "../db/schema.js";
import { isMember } from "./team-service.js";
import { publish, teamChannel } from "../ws/hub.js";

function rowToActionItem(
  row: ActionItemRow,
  resolvedByName?: string | null,
): ActionItem {
  const iso = row.createdAt.toISOString();
  return {
    id: row.id,
    sprint_id: row.sprintId ?? null,
    team_id: row.teamId,
    title: row.title,
    description: row.description,
    target_flag_ids: row.targetFlagIds ?? [],
    external_ref: row.externalRef,
    state: row.state as ActionItemState,
    resolved_by: row.resolvedBy ?? null,
    resolved_by_name: resolvedByName ?? null,
    resolution_note: row.resolutionNote ?? null,
    created_at: iso,
    updated_at: iso,
    completed_at: row.completedAt?.toISOString() ?? null,
  };
}

export async function createActionItem(
  actorId: string,
  req: CreateActionItemRequest,
): Promise<ActionItem> {
  const db = getDb();
  const [inserted] = await db
    .insert(actionItems)
    .values({
      sprintId: req.sprint_id,
      teamId: req.team_id,
      title: req.title,
      description: req.description,
      targetFlagIds: req.target_flag_ids,
      externalRef: req.external_ref,
    })
    .returning();
  if (!inserted) throw new Error("failed to create action item");
  const item = rowToActionItem(inserted);
  await publish(teamChannel(item.team_id), {
    type: "action-item:created",
    ts: new Date().toISOString(),
    actor_id: actorId,
    payload: { action_item: item },
  });
  return item;
}

export async function updateActionItem(
  actorId: string,
  req: UpdateActionItemRequest,
): Promise<ActionItem> {
  const db = getDb();
  const patch: Record<string, unknown> = {};
  if (req.title !== undefined) patch.title = req.title;
  if (req.description !== undefined) patch.description = req.description;
  if (req.target_flag_ids !== undefined) patch.targetFlagIds = req.target_flag_ids;
  if (req.external_ref !== undefined) patch.externalRef = req.external_ref;
  if (req.state !== undefined) patch.state = req.state;
  if (req.completed_at !== undefined) {
    patch.completedAt = req.completed_at ? new Date(req.completed_at) : null;
  }
  if ((req as any).resolved_by !== undefined) patch.resolvedBy = (req as any).resolved_by;
  if ((req as any).resolution_note !== undefined) patch.resolutionNote = (req as any).resolution_note;

  const [updated] = await db
    .update(actionItems)
    .set(patch)
    .where(eq(actionItems.id, req.action_item_id))
    .returning();
  if (!updated) {
    throw Object.assign(new Error("action item not found"), {
      httpCode: 404,
      errorCode: "not_found",
    });
  }
  const item = rowToActionItem(updated);
  await publish(teamChannel(item.team_id), {
    type: "action-item:updated",
    ts: new Date().toISOString(),
    actor_id: actorId,
    payload: { action_item: item },
  });
  return item;
}

export async function listActionItems(
  req: ListActionItemsRequest,
): Promise<ActionItem[]> {
  const db = getDb();
  const conds = [eq(actionItems.teamId, req.team_id)];
  if (req.sprint_id) conds.push(eq(actionItems.sprintId, req.sprint_id));
  if (req.state) conds.push(eq(actionItems.state, req.state));
  const rows = await db
    .select({
      item: actionItems,
      resolverName: users.name,
    })
    .from(actionItems)
    .leftJoin(users, eq(actionItems.resolvedBy, users.id))
    .where(and(...conds))
    .orderBy(desc(actionItems.createdAt));
  return rows.map((r) => rowToActionItem(r.item, r.resolverName));
}

// ---- WS handlers ----
export async function handleClientActionItemCreate(
  userId: string,
  payload: CreateActionItemRequest,
): Promise<void> {
  if (!(await isMember(payload.team_id, userId))) throw new Error("forbidden");
  await createActionItem(userId, payload);
}

export async function handleClientActionItemUpdate(
  userId: string,
  payload: UpdateActionItemRequest,
): Promise<void> {
  const db = getDb();
  const [row] = await db
    .select({ teamId: actionItems.teamId })
    .from(actionItems)
    .where(eq(actionItems.id, payload.action_item_id))
    .limit(1);
  if (!row) throw new Error("action item not found");
  if (!(await isMember(row.teamId, userId))) throw new Error("forbidden");
  await updateActionItem(userId, payload);
}
