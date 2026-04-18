import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { SessionResponse, Session, User } from "@retroscope/protocol";

type AuthState = {
  session: Session | null;
  user: User | null;
  setSession: (r: SessionResponse) => void;
  logout: () => void;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      user: null,
      setSession: (r) => set({ session: r.session, user: r.user }),
      logout: () => set({ session: null, user: null }),
    }),
    {
      name: "rs_auth",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ session: s.session, user: s.user }),
    },
  ),
);

export function isAuthed(): boolean {
  const s = useAuthStore.getState().session;
  if (!s) return false;
  return new Date(s.expires_at).getTime() > Date.now();
}
