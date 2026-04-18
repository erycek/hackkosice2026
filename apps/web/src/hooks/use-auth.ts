import { useEffect, useState } from "react";
import { isAuthed, useAuthStore } from "@/stores/auth-store";
import { api } from "@/lib/api";
import { toast } from "sonner";

export function useAuth() {
  const session = useAuthStore((s) => s.session);
  const user = useAuthStore((s) => s.user);
  const logoutStore = useAuthStore((s) => s.logout);
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      /* still clear client state */
    } finally {
      logoutStore();
      setLoggingOut(false);
      toast.success("Signed out");
    }
  }

  useEffect(() => {
    // Auto-clear an expired session from storage.
    if (session && !isAuthed()) {
      logoutStore();
    }
  }, [session, logoutStore]);

  return {
    session,
    user,
    isAuthed: isAuthed(),
    logout,
    loggingOut,
  };
}
