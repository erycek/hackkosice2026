import type { FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { getDb } from "../db/index.js";
import { sessions, users } from "../db/schema.js";
import { verifySessionJwt } from "./jwt.js";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  sessionId: string;
}

declare module "fastify" {
  interface FastifyRequest {
    user?: AuthenticatedUser;
  }
}

function extractToken(req: FastifyRequest): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    return header.slice("Bearer ".length).trim();
  }
  // Cookie fallback (web convenience)
  const cookieJar = (req as unknown as { cookies?: Record<string, string> })
    .cookies;
  if (cookieJar && cookieJar.rs_session) return cookieJar.rs_session;
  return null;
}

export async function authPreHandler(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    reply.code(401).send({
      error: { code: "unauthorized", message: "missing session token" },
    });
    return;
  }
  try {
    const claims = await verifySessionJwt(token);
    const db = getDb();
    const [sess] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.id, claims.sid))
      .limit(1);
    if (!sess || sess.revokedAt !== null || sess.expiresAt < new Date()) {
      reply.code(401).send({
        error: { code: "unauthorized", message: "session expired or revoked" },
      });
      return;
    }
    const [u] = await db
      .select()
      .from(users)
      .where(eq(users.id, claims.sub))
      .limit(1);
    if (!u) {
      reply
        .code(401)
        .send({ error: { code: "unauthorized", message: "user not found" } });
      return;
    }
    req.user = {
      id: u.id,
      email: u.email,
      name: u.name,
      avatarUrl: u.avatarUrl,
      sessionId: sess.id,
    };
  } catch {
    reply
      .code(401)
      .send({ error: { code: "unauthorized", message: "invalid token" } });
  }
}

/**
 * Variant used by WebSocket upgrade: returns user or null, doesn't write reply.
 */
export async function authenticateToken(
  token: string,
): Promise<AuthenticatedUser | null> {
  try {
    const claims = await verifySessionJwt(token);
    const db = getDb();
    const [sess] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.id, claims.sid))
      .limit(1);
    if (!sess || sess.revokedAt !== null || sess.expiresAt < new Date()) {
      return null;
    }
    const [u] = await db
      .select()
      .from(users)
      .where(eq(users.id, claims.sub))
      .limit(1);
    if (!u) return null;
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      avatarUrl: u.avatarUrl,
      sessionId: sess.id,
    };
  } catch {
    return null;
  }
}
