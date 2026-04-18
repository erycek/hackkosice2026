import { createRemoteJWKSet, jwtVerify } from "jose";
import { getConfig } from "../config.js";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

// Cache the JWKS client — jose handles rotation internally.
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;
function getJwks() {
  if (!jwks) jwks = createRemoteJWKSet(new URL(GOOGLE_JWKS_URL));
  return jwks;
}

export interface GoogleIdTokenClaims {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

interface GoogleTokenResponse {
  access_token: string;
  expires_in: number;
  id_token: string;
  scope: string;
  token_type: string;
  refresh_token?: string;
}

/**
 * Exchange a PKCE authorization code for Google tokens. Server-side only —
 * includes the client_secret which the browser must never see.
 */
export async function exchangeCodeForTokens(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<GoogleTokenResponse> {
  const cfg = getConfig();
  if (!cfg.GOOGLE_OAUTH_CLIENT_ID || !cfg.GOOGLE_OAUTH_CLIENT_SECRET) {
    throw new Error("Google OAuth client credentials are not configured");
  }

  const body = new URLSearchParams({
    code: params.code,
    client_id: cfg.GOOGLE_OAUTH_CLIENT_ID,
    client_secret: cfg.GOOGLE_OAUTH_CLIENT_SECRET,
    redirect_uri: params.redirectUri,
    grant_type: "authorization_code",
    code_verifier: params.codeVerifier,
  });

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google token exchange failed: ${res.status} ${text}`);
  }
  return (await res.json()) as GoogleTokenResponse;
}

/**
 * Verify a Google ID token using Google's JWK set. Returns validated claims.
 */
export async function verifyGoogleIdToken(
  idToken: string,
): Promise<GoogleIdTokenClaims> {
  const cfg = getConfig();
  if (!cfg.GOOGLE_OAUTH_CLIENT_ID) {
    throw new Error("GOOGLE_OAUTH_CLIENT_ID not configured");
  }
  const { payload } = await jwtVerify(idToken, getJwks(), {
    issuer: GOOGLE_ISSUERS,
    audience: cfg.GOOGLE_OAUTH_CLIENT_ID,
  });

  const sub = payload.sub;
  const email = (payload as Record<string, unknown>).email;
  if (typeof sub !== "string" || typeof email !== "string") {
    throw new Error("Google ID token missing sub/email");
  }

  return {
    sub,
    email,
    email_verified: (payload as Record<string, unknown>).email_verified as
      | boolean
      | undefined,
    name: (payload as Record<string, unknown>).name as string | undefined,
    picture: (payload as Record<string, unknown>).picture as string | undefined,
  };
}
