import {
  codeChallengeFromVerifier,
  generateCodeVerifier,
  generateState,
} from "./pkce";
import { api } from "./api";
import type {
  GoogleCodeExchangeRequest,
  SessionResponse,
} from "@retroscope/protocol";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const REDIRECT_URI =
  (import.meta.env.VITE_OAUTH_REDIRECT_URI as string | undefined) ??
  `${window.location.origin}/auth/callback`;

const STORAGE_PREFIX = "rs_pkce_";

type PkceStash = {
  verifier: string;
  next: string;
  created_at: number;
};

export async function startGoogleSignIn(nextPath: string = "/app"): Promise<void> {
  const verifier = generateCodeVerifier(64);
  const challenge = await codeChallengeFromVerifier(verifier);
  const state = generateState();
  const stash: PkceStash = {
    verifier,
    next: nextPath,
    created_at: Date.now(),
  };
  sessionStorage.setItem(STORAGE_PREFIX + state, JSON.stringify(stash));

  if (!CLIENT_ID) {
    // Dev-friendly: surface a helpful error rather than a blank Google page.
    throw new Error(
      "VITE_GOOGLE_CLIENT_ID is not set. Copy apps/web/.env.example to .env and fill it in.",
    );
  }

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: "openid email profile",
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
    access_type: "online",
    include_granted_scopes: "true",
    prompt: "select_account",
  });
  window.location.assign(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
  );
}

type CallbackResult = {
  session: SessionResponse;
  next: string;
};

export async function handleGoogleCallback(
  search: string,
): Promise<CallbackResult> {
  const params = new URLSearchParams(search);
  const code = params.get("code");
  const state = params.get("state");
  const errorParam = params.get("error");
  if (errorParam)
    throw new Error(`Google returned an error: ${errorParam}`);
  if (!code || !state)
    throw new Error("Missing code or state in callback URL.");

  const raw = sessionStorage.getItem(STORAGE_PREFIX + state);
  if (!raw) throw new Error("Sign-in session expired. Please start again.");
  const stash: PkceStash = JSON.parse(raw);
  sessionStorage.removeItem(STORAGE_PREFIX + state);

  const body: GoogleCodeExchangeRequest = {
    code,
    code_verifier: stash.verifier,
    redirect_uri: REDIRECT_URI,
  };
  const session = await api<SessionResponse>("/auth/google/exchange", {
    method: "POST",
    body,
    anonymous: true,
  });
  return { session, next: stash.next || "/app" };
}
