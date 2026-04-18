import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import {
  GoogleCodeExchangeRequestSchema,
  DeviceFlowPollRequestSchema,
  type SessionResponse,
} from "@retroscope/protocol";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { sessions, teamMembers, teams, users } from "../db/schema.js";
import { exchangeCodeForTokens, verifyGoogleIdToken } from "../auth/google.js";
import { signSessionJwt } from "../auth/jwt.js";
import {
  approveRequest,
  consumeRequest,
  findByDeviceCode,
  findByUserCode,
  startDeviceFlow,
} from "../auth/device-flow.js";
import { authPreHandler } from "../auth/middleware.js";
import { getConfig } from "../config.js";

/**
 * Build a SessionResponse (user + session) after a user is authenticated.
 * Also creates the session row and signs the JWT.
 */
async function issueSession(userId: string): Promise<SessionResponse> {
  const db = getDb();
  const [sessionRow] = await db
    .insert(sessions)
    .values({
      userId,
      jwtId: "pending", // placeholder — updated below
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
    })
    .returning();
  if (!sessionRow) throw new Error("failed to create session");
  const { jwt, expiresAt } = await signSessionJwt({
    sub: userId,
    sid: sessionRow.id,
  });
  // The jwt_id is the session row id by design (keeps things simple).
  await db
    .update(sessions)
    .set({ jwtId: sessionRow.id, expiresAt })
    .where(eq(sessions.id, sessionRow.id));

  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u) throw new Error("user vanished");

  const createdIso = sessionRow.createdAt.toISOString();
  const userIso = u.createdAt.toISOString();
  return {
    session: {
      id: sessionRow.id,
      user_id: userId,
      jwt,
      expires_at: expiresAt.toISOString(),
      created_at: createdIso,
      updated_at: createdIso,
    },
    user: {
      id: u.id,
      google_sub: u.googleSub,
      email: u.email,
      name: u.name ?? "",
      avatar_url: u.avatarUrl,
      created_at: userIso,
      updated_at: userIso,
    },
  };
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  // POST /auth/google/exchange
  app.post("/auth/google/exchange", async (req, reply) => {
    const parsed = GoogleCodeExchangeRequestSchema.safeParse(req.body);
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
    try {
      const tokens = await exchangeCodeForTokens({
        code: parsed.data.code,
        codeVerifier: parsed.data.code_verifier,
        redirectUri: parsed.data.redirect_uri,
      });
      const claims = await verifyGoogleIdToken(tokens.id_token);

      const db = getDb();
      // Upsert by google_sub
      const existing = await db
        .select()
        .from(users)
        .where(eq(users.googleSub, claims.sub))
        .limit(1);

      let userId: string;
      if (existing.length > 0) {
        const [updated] = await db
          .update(users)
          .set({
            email: claims.email,
            name: claims.name ?? existing[0]!.name,
            avatarUrl: claims.picture ?? existing[0]!.avatarUrl,
          })
          .where(eq(users.googleSub, claims.sub))
          .returning({ id: users.id });
        userId = updated!.id;
      } else {
        const [inserted] = await db
          .insert(users)
          .values({
            googleSub: claims.sub,
            email: claims.email,
            name: claims.name ?? null,
            avatarUrl: claims.picture ?? null,
          })
          .returning({ id: users.id });
        userId = inserted!.id;
      }

      const session = await issueSession(userId);
      // Also set a cookie for web convenience.
      const cfg = getConfig();
      reply
        .setCookie("rs_session", session.session.jwt, {
          path: "/",
          httpOnly: true,
          sameSite: "lax",
          secure: cfg.NODE_ENV === "production",
          maxAge: 60 * 60 * 24 * 30,
        })
        .send(session);
    } catch (err) {
      req.log.error({ err: (err as Error).message }, "google exchange failed");
      reply.code(401).send({
        error: {
          code: "auth_failed",
          message: "google oauth exchange failed",
        },
      });
    }
  });

  // POST /auth/device/start
  app.post("/auth/device/start", async (_req, reply) => {
    const cfg = getConfig();
    const r = await startDeviceFlow();
    const verificationUri = `${cfg.WEB_ORIGIN}/device`;
    reply.send({
      device_code: r.device_code,
      user_code: r.user_code,
      verification_uri: verificationUri,
      verification_uri_complete: `${verificationUri}?user_code=${r.user_code}`,
      expires_in: r.expires_in,
      interval: r.interval,
    });
  });

  // GET /auth/device/poll?device_code=...
  app.get("/auth/device/poll", async (req, reply) => {
    const q = (req.query ?? {}) as Record<string, string>;
    const parsed = DeviceFlowPollRequestSchema.safeParse({
      device_code: q.device_code,
    });
    if (!parsed.success) {
      reply.code(400).send({
        error: { code: "bad_request", message: "missing device_code" },
      });
      return;
    }
    const row = await findByDeviceCode(parsed.data.device_code);
    if (!row) {
      reply
        .code(404)
        .send({ error: { code: "not_found", message: "unknown device_code" } });
      return;
    }
    if (row.expiresAt < new Date()) {
      reply
        .code(410)
        .send({ error: { code: "expired", message: "device code expired" } });
      return;
    }
    if (!row.approved || !row.userId) {
      reply.send({ status: "pending" });
      return;
    }
    const session = await issueSession(row.userId);
    await consumeRequest(parsed.data.device_code);
    reply.send({ status: "approved", ...session });
  });

  // POST /auth/device/approve  (authenticated)
  app.post(
    "/auth/device/approve",
    { preHandler: authPreHandler },
    async (req, reply) => {
      const BodySchema = z.object({ user_code: z.string().min(1) });
      const parsed = BodySchema.safeParse(req.body);
      if (!parsed.success) {
        reply.code(400).send({
          error: { code: "bad_request", message: "missing user_code" },
        });
        return;
      }
      const row = await findByUserCode(parsed.data.user_code);
      if (!row) {
        reply.code(404).send({
          error: { code: "not_found", message: "unknown user_code" },
        });
        return;
      }
      if (row.expiresAt < new Date()) {
        reply.code(410).send({
          error: { code: "expired", message: "user code expired" },
        });
        return;
      }
      const ok = await approveRequest({
        userCode: parsed.data.user_code,
        userId: req.user!.id,
      });
      if (!ok) {
        reply.code(409).send({
          error: { code: "already_used", message: "request already handled" },
        });
        return;
      }
      reply.send({ approved: true });
    },
  );

  // POST /auth/quick-login  (hackathon demo — email + password, no OAuth)
  // Default password for all accounts is "password".
  app.post("/auth/quick-login", async (req, reply) => {
    const QuickLoginSchema = z.object({
      email: z.string().email(),
      password: z.string().min(1),
    });
    const parsed = QuickLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      reply.code(400).send({
        error: {
          code: "bad_request",
          message: "email and password are required",
          details: parsed.error.flatten(),
        },
      });
      return;
    }

    // Universal demo password
    if (parsed.data.password !== "password") {
      reply.code(401).send({
        error: {
          code: "invalid_credentials",
          message: "Invalid email or password",
        },
      });
      return;
    }

    const db = getDb();

    // Find user by email — works for Google SSO users, quick-login users, and invited users
    const byEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, parsed.data.email))
      .limit(1);

    let userId: string;
    if (byEmail.length > 0) {
      userId = byEmail[0]!.id;
    } else {
      // Auto-create user from email
      const namePart = parsed.data.email.split("@")[0] ?? "User";
      const displayName = namePart
        .replace(/[._-]/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
      const [inserted] = await db
        .insert(users)
        .values({
          googleSub: `quick-login-${parsed.data.email}`,
          email: parsed.data.email,
          name: displayName,
          avatarUrl: null,
        })
        .returning({ id: users.id });
      userId = inserted!.id;
    }

    // Auto-join: add user to all teams they're not already in (hackathon convenience)
    const allTeams = await db.select({ id: teams.id }).from(teams);
    const memberships = await db
      .select({ teamId: teamMembers.teamId })
      .from(teamMembers)
      .where(eq(teamMembers.userId, userId));
    const memberOf = new Set(memberships.map((m) => m.teamId));
    for (const t of allTeams) {
      if (!memberOf.has(t.id)) {
        await db.insert(teamMembers).values({
          teamId: t.id,
          userId,
          role: "dev",
        });
      }
    }

    const cfg = getConfig();
    const session = await issueSession(userId);
    reply
      .setCookie("rs_session", session.session.jwt, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: cfg.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 30,
      })
      .send(session);
  });

  // POST /auth/logout
  app.post(
    "/auth/logout",
    { preHandler: authPreHandler },
    async (req, reply) => {
      const db = getDb();
      await db
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(eq(sessions.id, req.user!.sessionId));
      reply.clearCookie("rs_session", { path: "/" }).send({ ok: true });
    },
  );

  // GET /auth/me
  app.get("/auth/me", { preHandler: authPreHandler }, async (req, reply) => {
    const db = getDb();
    const [u] = await db
      .select()
      .from(users)
      .where(eq(users.id, req.user!.id))
      .limit(1);
    if (!u) {
      reply.code(404).send({ error: { code: "not_found", message: "user missing" } });
      return;
    }
    const iso = u.createdAt.toISOString();
    reply.send({
      user: {
        id: u.id,
        google_sub: u.googleSub,
        email: u.email,
        name: u.name ?? "",
        avatar_url: u.avatarUrl,
        created_at: iso,
        updated_at: iso,
      },
    });
  });
}
