import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import {
  CreateActionItemRequestSchema,
  ListActionItemsRequestSchema,
  UpdateActionItemRequestSchema,
} from "@retroscope/protocol";
import { authPreHandler } from "../auth/middleware.js";
import { isMember } from "../services/team-service.js";
import {
  createActionItem,
  listActionItems,
  updateActionItem,
} from "../services/action-item-service.js";
import { getDb } from "../db/index.js";
import { actionItems } from "../db/schema.js";

export async function actionItemRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", authPreHandler);

  app.post("/action-items", async (req, reply) => {
    const parsed = CreateActionItemRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      reply.code(400).send({
        error: { code: "bad_request", message: "invalid body", details: parsed.error.flatten() },
      });
      return;
    }
    if (!(await isMember(parsed.data.team_id, req.user!.id))) {
      reply.code(403).send({ error: { code: "forbidden", message: "not a team member" } });
      return;
    }
    const item = await createActionItem(req.user!.id, parsed.data);
    reply.send({ action_item: item });
  });

  app.patch("/action-items/:action_item_id", async (req, reply) => {
    const parsed = UpdateActionItemRequestSchema.safeParse({
      action_item_id: (req.params as { action_item_id: string }).action_item_id,
      ...(req.body as object),
    });
    if (!parsed.success) {
      reply.code(400).send({
        error: { code: "bad_request", message: "invalid body", details: parsed.error.flatten() },
      });
      return;
    }
    const db = getDb();
    const [row] = await db
      .select({ teamId: actionItems.teamId })
      .from(actionItems)
      .where(eq(actionItems.id, parsed.data.action_item_id))
      .limit(1);
    if (!row) {
      reply.code(404).send({ error: { code: "not_found", message: "action item not found" } });
      return;
    }
    if (!(await isMember(row.teamId, req.user!.id))) {
      reply.code(403).send({ error: { code: "forbidden", message: "not a team member" } });
      return;
    }
    const item = await updateActionItem(req.user!.id, parsed.data);
    reply.send({ action_item: item });
  });

  app.get("/action-items", async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    const parsed = ListActionItemsRequestSchema.safeParse({
      team_id: q.team_id,
      sprint_id: q.sprint_id,
      state: q.state,
    });
    if (!parsed.success) {
      reply.code(400).send({
        error: { code: "bad_request", message: "invalid query", details: parsed.error.flatten() },
      });
      return;
    }
    if (!(await isMember(parsed.data.team_id, req.user!.id))) {
      reply.code(403).send({ error: { code: "forbidden", message: "not a team member" } });
      return;
    }
    const items = await listActionItems(parsed.data);
    reply.send({ action_items: items });
  });
}
