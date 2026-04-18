import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import {
  CreateFlagRequestSchema,
  DeleteFlagRequestSchema,
  ListFlagsRequestSchema,
  UpdateFlagRequestSchema,
} from "@retroscope/protocol";
import { authPreHandler } from "../auth/middleware.js";
import { isMember } from "../services/team-service.js";
import {
  createFlag,
  deleteFlag,
  listFlags,
  updateFlag,
} from "../services/flag-service.js";
import { getDb } from "../db/index.js";
import { flags } from "../db/schema.js";

export async function flagRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", authPreHandler);

  app.post("/flags", async (req, reply) => {
    const parsed = CreateFlagRequestSchema.safeParse(req.body);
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
    const flag = await createFlag(req.user!.id, parsed.data);
    reply.send({ flag });
  });

  app.patch("/flags/:flag_id", async (req, reply) => {
    const parsed = UpdateFlagRequestSchema.safeParse({
      flag_id: (req.params as { flag_id: string }).flag_id,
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
      .select({ teamId: flags.teamId })
      .from(flags)
      .where(eq(flags.id, parsed.data.flag_id))
      .limit(1);
    if (!row) {
      reply.code(404).send({ error: { code: "not_found", message: "flag not found" } });
      return;
    }
    if (!(await isMember(row.teamId, req.user!.id))) {
      reply.code(403).send({ error: { code: "forbidden", message: "not a team member" } });
      return;
    }
    const flag = await updateFlag(req.user!.id, parsed.data);
    reply.send({ flag });
  });

  app.delete("/flags/:flag_id", async (req, reply) => {
    const parsed = DeleteFlagRequestSchema.safeParse({
      flag_id: (req.params as { flag_id: string }).flag_id,
    });
    if (!parsed.success) {
      reply.code(400).send({
        error: { code: "bad_request", message: "invalid flag_id" },
      });
      return;
    }
    const db = getDb();
    const [row] = await db
      .select({ teamId: flags.teamId })
      .from(flags)
      .where(eq(flags.id, parsed.data.flag_id))
      .limit(1);
    if (!row) {
      reply.code(404).send({ error: { code: "not_found", message: "flag not found" } });
      return;
    }
    if (!(await isMember(row.teamId, req.user!.id))) {
      reply.code(403).send({ error: { code: "forbidden", message: "not a team member" } });
      return;
    }
    const info = await deleteFlag(req.user!.id, parsed.data);
    reply.send({ flag_id: info.flag_id, deleted: true });
  });

  app.get("/flags", async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;

    // The plugin sends `sprint=current` instead of a UUID sprint_id.
    // Resolve it to the actual active sprint for this team.
    let sprintId = q.sprint_id ?? null;
    if (q.sprint === "current" && q.team_id) {
      const db = (await import("../db/index.js")).getDb();
      const { sprints } = await import("../db/schema.js");
      const { eq: eqOp, and: andOp } = await import("drizzle-orm");
      const [active] = await db
        .select({ id: sprints.id })
        .from(sprints)
        .where(andOp(eqOp(sprints.teamId, q.team_id), eqOp(sprints.state, "active")))
        .limit(1);
      sprintId = active?.id ?? null;
    }

    const parsed = ListFlagsRequestSchema.safeParse({
      team_id: q.team_id,
      sprint_id: sprintId,
      category: q.category,
      author_id: q.author_id,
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
    const flagsOut = await listFlags(parsed.data);
    reply.send({ flags: flagsOut });
  });
}
