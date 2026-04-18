import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import { api, HttpError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Check, KeyRound } from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { toast } from "sonner";

export function DeviceApprove() {
  const { isAuthed, user } = useAuth();
  const [params] = useSearchParams();
  const [userCode, setUserCode] = useState(
    params.get("user_code")?.toUpperCase() ?? "",
  );
  const [submitting, setSubmitting] = useState(false);
  const [approved, setApproved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoApproveTried = useRef(false);

  useEffect(() => {
    // If user just logged in and landed here with `next=/device`, keep the code.
    const c = params.get("user_code");
    if (c) setUserCode(c.toUpperCase());
  }, [params]);

  async function submit(codeArg?: string) {
    const code = (codeArg ?? userCode).trim();
    if (!code) return;
    setError(null);
    setSubmitting(true);
    try {
      await api("/auth/device/approve", {
        method: "POST",
        body: { user_code: code },
      });
      setApproved(true);
      toast.success("Approved. You can close this tab.");
    } catch (e) {
      if (e instanceof HttpError) {
        if (e.status === 410) setError("That code has expired — try again from the IDE.");
        else if (e.status === 404) setError("No device is waiting for this code.");
        else if (e.status === 409) setError("That code was already used.");
        else setError(e.message);
      } else setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  // Auto-approve as soon as we have an authenticated user AND a pre-filled
  // code (the plugin's verification_uri_complete includes ?user_code=…).
  // The whole point of the device flow UX is zero-click completion when
  // nothing is ambiguous.
  useEffect(() => {
    if (autoApproveTried.current) return;
    if (!isAuthed) return;
    if (!userCode || userCode.length < 4) return;
    if (approved || submitting) return;
    autoApproveTried.current = true;
    void submit(userCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthed, userCode]);

  if (!isAuthed) {
    return (
      <div className="flex min-h-screen items-center justify-center grain-bg p-6">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-xl text-center">
          <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Sign in to approve your IDE
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            You need a RetroScope account before you can approve the plugin.
          </p>
          <div className="mt-6">
            <GoogleSignInButton
              size="lg"
              next={`/device${userCode ? `?user_code=${userCode}` : ""}`}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col grain-bg">
      <nav className="flex items-center justify-end p-6">
        <ThemeToggle />
      </nav>
      <div className="flex flex-1 items-center justify-center px-6 pb-20">
        <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-10 shadow-xl">
          {approved ? (
            <div className="text-center">
              <div className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-full bg-positive/15 text-positive">
                <Check className="h-8 w-8" />
              </div>
              <h1 className="mt-5 text-3xl font-bold tracking-tight">
                Connected — return to your IDE
              </h1>
              <p className="mt-3 text-muted-foreground">
                The RetroScope plugin in IntelliJ will pick up the signed-in
                state automatically within a few seconds. You can safely
                close this tab.
              </p>
              <Button
                variant="ghost"
                className="mt-6"
                onClick={() => window.close()}
              >
                Close tab
              </Button>
            </div>
          ) : (
            <>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <KeyRound className="h-6 w-6" />
              </div>
              <h1 className="mt-5 text-3xl font-bold tracking-tight">
                Approve your IDE
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Signed in as{" "}
                <span className="font-medium text-foreground">
                  {user?.email}
                </span>
                . Enter the code shown in IntelliJ.
              </p>

              <div className="mt-8 space-y-2">
                <Label htmlFor="code">Device code</Label>
                <Input
                  id="code"
                  autoFocus
                  value={userCode}
                  onChange={(e) => setUserCode(e.target.value.toUpperCase())}
                  placeholder="ABCD-1234"
                  className="h-14 text-center text-xl font-mono tracking-widest"
                />
                {error && (
                  <p className="text-sm text-destructive">{error}</p>
                )}
              </div>

              <Button
                size="lg"
                className="mt-6 w-full"
                onClick={() => submit()}
                disabled={submitting || userCode.trim().length < 4}
              >
                {submitting ? "Approving…" : "Approve IDE"}
              </Button>
              {autoApproveTried.current && submitting && (
                <p className="mt-2 text-center text-xs text-muted-foreground">
                  Approving automatically — no action needed.
                </p>
              )}

              <p className="mt-6 text-xs text-muted-foreground">
                Only approve codes that you started from your own IntelliJ
                instance. If you didn't start this, ignore it.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
