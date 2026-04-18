import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { handleGoogleCallback } from "@/lib/google-oauth";
import { useAuthStore } from "@/stores/auth-store";
import { toast } from "sonner";
import { Loader2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AuthCallback() {
  const location = useLocation();
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const [error, setError] = useState<string | null>(null);

  // React 18 Strict Mode mounts effects twice in dev. The OAuth exchange is
  // idempotent-unfriendly: handleGoogleCallback deletes the PKCE stash from
  // sessionStorage on the first run, so the second run throws "Sign-in session
  // expired". A cross-render ref guarantees we fire the exchange exactly once.
  const exchanged = useRef(false);

  useEffect(() => {
    if (exchanged.current) return;
    exchanged.current = true;
    (async () => {
      try {
        const { session, next } = await handleGoogleCallback(location.search);
        setSession(session);
        toast.success(`Welcome, ${session.user.name || session.user.email}`);
        navigate(next, { replace: true });
      } catch (e) {
        const msg = (e as Error).message;
        setError(msg);
        toast.error("Sign-in failed", { description: msg });
      }
    })();
    // Intentionally no deps — this runs once per mount sequence.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center p-6 grain-bg">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-lg text-center">
        {error ? (
          <>
            <AlertTriangle className="mx-auto h-10 w-10 text-destructive" />
            <h1 className="mt-4 text-xl font-semibold">
              Couldn't complete sign-in
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">{error}</p>
            <Button className="mt-6" onClick={() => navigate("/")}>
              Back to home
            </Button>
          </>
        ) : (
          <>
            <Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" />
            <h1 className="mt-4 text-xl font-semibold">Signing you in…</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Exchanging your Google authorization code for a session.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
