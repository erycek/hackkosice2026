import type { FastifyInstance } from "fastify";
import {
  CloseSprintRequestSchema,
  CreateSprintRequestSchema,
  CurrentSprintRequestSchema,
  GenerateAgendaRequestSchema,
  ListSprintsRequestSchema,
} from "@retroscope/protocol";
import { authPreHandler } from "../auth/middleware.js";
import { isMember } from "../services/team-service.js";
import {
  closeSprint,
  createSprint,
  getOrCreateCurrentSprint,
  getSprint,
  listSprints,
  broadcastSprint,
} from "../services/sprint-service.js";
import { generateAgendaForSprint } from "../ai/agenda.js";

export async function sprintRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", authPreHandler);

  app.post("/sprints", async (req, reply) => {
    const parsed = CreateSprintRequestSchema.safeParse(req.body);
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
    const sprint = await createSprint(parsed.data);
    await broadcastSprint(sprint, req.user!.id);
    reply.send({ sprint });
  });

  app.get("/sprints", async (req, reply) => {
    const q = req.query as { team_id?: string; state?: string };
    const parsed = ListSprintsRequestSchema.safeParse({
      team_id: q.team_id,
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
    const sprints = await listSprints(parsed.data.team_id, parsed.data.state ?? null);
    reply.send({ sprints });
  });

  app.get("/sprints/current", async (req, reply) => {
    const q = req.query as { team_id?: string };
    const parsed = CurrentSprintRequestSchema.safeParse({ team_id: q.team_id });
    if (!parsed.success) {
      reply.code(400).send({
        error: { code: "bad_request", message: "invalid query" },
      });
      return;
    }
    if (!(await isMember(parsed.data.team_id, req.user!.id))) {
      reply.code(403).send({ error: { code: "forbidden", message: "not a team member" } });
      return;
    }
    // Auto-create a sprint if one doesn't exist, so a fresh team never
    // hits a "no sprint yet" empty state just because an admin hasn't
    // clicked "create sprint" on the dashboard.
    const sprint = await getOrCreateCurrentSprint(parsed.data.team_id);
    reply.send({ sprint });
  });

  app.post("/sprints/:sprint_id/close", async (req, reply) => {
    const parsed = CloseSprintRequestSchema.safeParse({
      sprint_id: (req.params as { sprint_id: string }).sprint_id,
    });
    if (!parsed.success) {
      reply.code(400).send({
        error: { code: "bad_request", message: "invalid sprint_id" },
      });
      return;
    }
    const sprint = await getSprint(parsed.data.sprint_id);
    if (!sprint) {
      reply.code(404).send({ error: { code: "not_found", message: "sprint not found" } });
      return;
    }
    if (!(await isMember(sprint.team_id, req.user!.id))) {
      reply.code(403).send({ error: { code: "forbidden", message: "not a team member" } });
      return;
    }
    const closed = await closeSprint(parsed.data.sprint_id);
    reply.send({ sprint: closed });
  });

  app.post("/sprints/:sprint_id/agenda", async (req, reply) => {
    const parsed = GenerateAgendaRequestSchema.safeParse({
      sprint_id: (req.params as { sprint_id: string }).sprint_id,
    });
    if (!parsed.success) {
      reply.code(400).send({
        error: { code: "bad_request", message: "invalid sprint_id" },
      });
      return;
    }
    const sprint = await getSprint(parsed.data.sprint_id);
    if (!sprint) {
      reply.code(404).send({ error: { code: "not_found", message: "sprint not found" } });
      return;
    }
    if (!(await isMember(sprint.team_id, req.user!.id))) {
      reply.code(403).send({ error: { code: "forbidden", message: "not a team member" } });
      return;
    }
    const result = await generateAgendaForSprint(
      sprint.team_id,
      sprint.id,
      sprint.name,
    );
    reply.send(result);
  });
}
