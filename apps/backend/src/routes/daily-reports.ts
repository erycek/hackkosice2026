import type { FastifyInstance } from "fastify";
import {
  CreateDailyReportRequestSchema,
  ListDailyReportsRequestSchema,
} from "@retroscope/protocol";
import { authPreHandler } from "../auth/middleware.js";
import { isMember } from "../services/team-service.js";
import {
  createDailyReport,
  listDailyReports,
} from "../services/daily-report-service.js";

export async function dailyReportRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", authPreHandler);

  // POST /daily-reports — submit today's standup report
  app.post("/daily-reports", async (req, reply) => {
    const parsed = CreateDailyReportRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      reply.code(400).send({
        error: {
          code: "bad_request",
          message: "invalid body",
          details: parsed.error.flatten(),
        },
      });
      return;
    }
    if (!(await isMember(parsed.data.team_id, req.user!.id))) {
      reply
        .code(403)
        .send({ error: { code: "forbidden", message: "not a team member" } });
      return;
    }
    const daily_report = await createDailyReport(req.user!.id, parsed.data);
    reply.code(201).send({ daily_report });
  });

  // GET /daily-reports — list reports for a team (with optional filters)
  app.get("/daily-reports", async (req, reply) => {
    const parsed = ListDailyReportsRequestSchema.safeParse(req.query);
    if (!parsed.success) {
      reply.code(400).send({
        error: {
          code: "bad_request",
          message: "invalid query",
          details: parsed.error.flatten(),
        },
      });
      return;
    }
    if (!(await isMember(parsed.data.team_id, req.user!.id))) {
      reply
        .code(403)
        .send({ error: { code: "forbidden", message: "not a team member" } });
      return;
    }
    const daily_reports = await listDailyReports(parsed.data);
    reply.send({ daily_reports });
  });
}
