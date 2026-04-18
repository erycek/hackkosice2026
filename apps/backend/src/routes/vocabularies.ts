import type { FastifyInstance } from "fastify";
import {
  GetVocabularyRequestSchema,
  UpdateVocabularyRequestSchema,
} from "@retroscope/protocol";
import { authPreHandler } from "../auth/middleware.js";
import { isMember, requireRole } from "../services/team-service.js";
import {
  getVocabulary,
  upsertVocabulary,
} from "../services/vocabulary-service.js";

export async function vocabularyRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", authPreHandler);

  app.get("/teams/:team_id/vocabulary", async (req, reply) => {
    const parsed = GetVocabularyRequestSchema.safeParse(req.params);
    if (!parsed.success) {
      reply.code(400).send({
        error: { code: "bad_request", message: "invalid team_id" },
      });
      return;
    }
    if (!(await isMember(parsed.data.team_id, req.user!.id))) {
      reply.code(403).send({ error: { code: "forbidden", message: "not a team member" } });
      return;
    }
    const vocabulary = await getVocabulary(parsed.data.team_id);
    reply.send({ vocabulary });
  });

  app.put("/teams/:team_id/vocabulary", async (req, reply) => {
    const parsed = UpdateVocabularyRequestSchema.safeParse({
      team_id: (req.params as { team_id: string }).team_id,
      ...(req.body as object),
    });
    if (!parsed.success) {
      reply.code(400).send({
        error: { code: "bad_request", message: "invalid body", details: parsed.error.flatten() },
      });
      return;
    }
    if (!(await requireRole(parsed.data.team_id, req.user!.id, ["admin", "facilitator"]))) {
      reply.code(403).send({ error: { code: "forbidden", message: "admin/facilitator required" } });
      return;
    }
    const vocabulary = await upsertVocabulary(parsed.data);
    reply.send({ vocabulary });
  });
}
