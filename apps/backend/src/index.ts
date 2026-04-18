import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import { getConfig } from "./config.js";
import { authRoutes } from "./routes/auth.js";
import { teamRoutes } from "./routes/teams.js";
import { sprintRoutes } from "./routes/sprints.js";
import { flagRoutes } from "./routes/flags.js";
import { actionItemRoutes } from "./routes/action-items.js";
import { vocabularyRoutes } from "./routes/vocabularies.js";
import { registerWsGateway } from "./ws/gateway.js";
import { closeDb } from "./db/index.js";
import { closeHub } from "./ws/hub.js";

async function buildApp() {
  const cfg = getConfig();
  const app = Fastify({
    logger:
      cfg.NODE_ENV === "development"
        ? {
            level: "info",
            transport: {
              target: "pino-pretty",
              options: { colorize: true, translateTime: "HH:MM:ss.l" },
            },
          }
        : { level: "info" },
  });

  // Global JSON error shape
  app.setErrorHandler((err, req, reply) => {
    const e = err as { statusCode?: number; code?: string; message?: string };
    req.log.error({ err: e.message }, "request failed");
    const status = e.statusCode ?? 500;
    reply.code(status).send({
      error: {
        code: e.code ?? "internal_error",
        message: e.message ?? "internal error",
      },
    });
  });

  await app.register(cookie, {});
  await app.register(cors, {
    origin: cfg.WEB_ORIGIN,
    credentials: true,
  });

  // Health
  app.get("/health", async () => ({ status: "ok" }));

  // WebSocket gateway (registers /ws)
  await registerWsGateway(app);

  // REST routes
  await app.register(authRoutes);
  await app.register(teamRoutes);
  await app.register(sprintRoutes);
  await app.register(flagRoutes);
  await app.register(actionItemRoutes);
  await app.register(vocabularyRoutes);

  return app;
}

async function main() {
  const cfg = getConfig();
  const app = await buildApp();

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, "shutting down");
    try {
      await app.close();
      await closeHub();
      await closeDb();
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ port: cfg.PORT, host: "0.0.0.0" });
}

main().catch((err) => {
  console.error("Fatal startup error:", err);
  process.exit(1);
});
