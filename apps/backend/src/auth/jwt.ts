import { SignJWT, jwtVerify } from "jose";
import { getConfig } from "../config.js";

const ALG = "HS256";
const ISSUER = "retroscope-backend";
const AUDIENCE = "retroscope-clients";

// Session JWT lifetime — 30 days (hackathon-grade; real prod would rotate sooner).
const SESSION_TTL_SEC = 60 * 60 * 24 * 30;

export interface SessionClaims {
  sub: string; // user.id
  sid: string; // session.id (== jwt_id stored in DB)
}

function getKey(): Uint8Array {
  return new TextEncoder().encode(getConfig().JWT_SECRET);
}

export async function signSessionJwt(
  claims: SessionClaims,
): Promise<{ jwt: string; expiresAt: Date }> {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + SESSION_TTL_SEC;
  const jwt = await new SignJWT({ sid: claims.sid })
    .setProtectedHeader({ alg: ALG })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setSubject(claims.sub)
    .setIssuedAt(now)
    .setExpirationTime(exp)
    .sign(getKey());
  return { jwt, expiresAt: new Date(exp * 1000) };
}

export async function verifySessionJwt(token: string): Promise<SessionClaims> {
  const { payload } = await jwtVerify(token, getKey(), {
    issuer: ISSUER,
    audience: AUDIENCE,
    algorithms: [ALG],
  });
  const sub = payload.sub;
  const sid = payload.sid;
  if (typeof sub !== "string" || typeof sid !== "string") {
    throw new Error("malformed session JWT");
  }
  return { sub, sid };
}
