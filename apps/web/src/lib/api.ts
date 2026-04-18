import { useAuthStore } from "@/stores/auth-store";

// In dev, leave empty to issue same-origin requests — Vite's proxy
// (vite.config.ts) forwards /auth, /teams, /flags, etc. to the backend.
// Same-origin means no CORS preflight, no port drift, no credentials-include
// complications. Override VITE_BACKEND_URL only in deployed builds where the
// API lives on a different host.
const BACKEND_URL =
  (import.meta.env.VITE_BACKEND_URL as string | undefined) ?? "";

export type ApiError = {
  status: number;
  code: string;
  message: string;
  details?: unknown;
};

export class HttpError extends Error implements ApiError {
  status: number;
  code: string;
  details?: unknown;
  constructor(opts: ApiError) {
    super(opts.message);
    this.status = opts.status;
    this.code = opts.code;
    this.details = opts.details;
  }
}

type ApiOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | undefined | null>;
  // If true, does not attach auth token
  anonymous?: boolean;
  signal?: AbortSignal;
};

function qs(params?: ApiOptions["query"]): string {
  if (!params) return "";
  const entries = Object.entries(params).filter(
    ([, v]) => v !== undefined && v !== null && v !== "",
  ) as [string, string | number][];
  if (entries.length === 0) return "";
  const sp = new URLSearchParams();
  for (const [k, v] of entries) sp.set(k, String(v));
  return `?${sp.toString()}`;
}

export async function api<T>(path: string, opts: ApiOptions = {}): Promise<T> {
  const url = `${BACKEND_URL}${path}${qs(opts.query)}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (!opts.anonymous) {
    const jwt = useAuthStore.getState().session?.jwt;
    if (jwt) headers["Authorization"] = `Bearer ${jwt}`;
  }

  const res = await fetch(url, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    credentials: "include",
    signal: opts.signal,
  });

  const text = await res.text();
  let parsed: unknown = undefined;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!res.ok) {
    const err =
      (parsed as { error?: { code?: string; message?: string; details?: unknown } })
        ?.error ?? {};
    throw new HttpError({
      status: res.status,
      code: err.code ?? `http_${res.status}`,
      message: err.message ?? res.statusText,
      details: err.details,
    });
  }

  return parsed as T;
}
