import type { FastifyInstance } from "fastify";
import {
  CreateTeamRequestSchema,
  GetTeamRequestSchema,
  InviteTeamMemberRequestSchema,
  UpdateTeamRoleRequestSchema,
} from "@retroscope/protocol";
import { authPreHandler } from "../auth/middleware.js";
import {
  broadcastTeamUpdate,
  createTeam,
  getTeamWithMembers,
  inviteMember,
  isMember,
  listTeamsForUser,
  requireRole,
  updateRole,
} from "../services/team-service.js";

export async function teamRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", authPreHandler);

  app.post("/teams", async (req, reply) => {
    const parsed = CreateTeamRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      reply.code(400).send({
        error: { code: "bad_request", message: "invalid body", details: parsed.error.flatten() },
      });
      return;
    }
    const team = await createTeam(req.user!.id, parsed.data);
    reply.send({ team });
  });

  app.get("/teams", async (req, reply) => {
    const teams = await listTeamsForUser(req.user!.id);
    reply.send({ teams });
  });

  app.get("/teams/:team_id", async (req, reply) => {
    const parsed = GetTeamRequestSchema.safeParse(req.params);
    if (!parsed.success) {
      reply.code(400).send({
        error: { code: "bad_request", message: "invalid team_id" },
      });
      return;
    }
    if (!(await isMember(parsed.data.team_id, req.user!.id))) {
      reply.code(403).send({ error: { code: "forbidden", message: "not a member" } });
      return;
    }
    const got = await getTeamWithMembers(parsed.data.team_id);
    if (!got) {
      reply.code(404).send({ error: { code: "not_found", message: "team not found" } });
      return;
    }
    reply.send(got);
  });

  app.post("/teams/:team_id/members", async (req, reply) => {
    const body = InviteTeamMemberRequestSchema.safeParse({
      ...(req.body as object),
      team_id: (req.params as { team_id: string }).team_id,
    });
    if (!body.success) {
      reply.code(400).send({
        error: { code: "bad_request", message: "invalid body", details: body.error.flatten() },
      });
      return;
    }
    if (!(await requireRole(body.data.team_id, req.user!.id, ["admin", "facilitator"]))) {
      reply.code(403).send({ error: { code: "forbidden", message: "admin or facilitator role required" } });
      return;
    }
    try {
      const member = await inviteMember(body.data);
      reply.send({ member });
    } catch (err) {
      const e = err as { httpCode?: number; errorCode?: string; message?: string };
      reply.code(e.httpCode ?? 500).send({
        error: { code: e.errorCode ?? "internal_error", message: e.message ?? "error" },
      });
    }
  });

  app.patch("/teams/:team_id/members/:user_id", async (req, reply) => {
    const p = req.params as { team_id: string; user_id: string };
    const body = UpdateTeamRoleRequestSchema.safeParse({
      team_id: p.team_id,
      user_id: p.user_id,
      role: (req.body as { role?: string } | undefined)?.role,
    });
    if (!body.success) {
      reply.code(400).send({
        error: { code: "bad_request", message: "invalid body", details: body.error.flatten() },
      });
      return;
    }
    if (!(await requireRole(body.data.team_id, req.user!.id, ["admin"]))) {
      reply.code(403).send({ error: { code: "forbidden", message: "admin role required" } });
      return;
    }
    try {
      const member = await updateRole(body.data);
      reply.send({ member });
    } catch (err) {
      const e = err as { httpCode?: number; errorCode?: string; message?: string };
      reply.code(e.httpCode ?? 500).send({
        error: { code: e.errorCode ?? "internal_error", message: e.message ?? "error" },
      });
    }
  });
}
