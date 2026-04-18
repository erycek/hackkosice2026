import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { Team, TeamMember, Vocabulary } from "@retroscope/protocol";

type TeamState = {
  teams: Team[];
  currentTeamId: string | null;
  members: TeamMember[];
  vocabulary: Vocabulary | null;
  setTeams: (t: Team[]) => void;
  setCurrentTeam: (id: string | null) => void;
  setMembers: (m: TeamMember[]) => void;
  setVocabulary: (v: Vocabulary | null) => void;
};

export const useTeamStore = create<TeamState>()(
  persist(
    (set) => ({
      teams: [],
      currentTeamId: null,
      members: [],
      vocabulary: null,
      setTeams: (teams) =>
        set((s) => ({
          teams,
          currentTeamId:
            s.currentTeamId && teams.some((t) => t.id === s.currentTeamId)
              ? s.currentTeamId
              : (teams[0]?.id ?? null),
        })),
      setCurrentTeam: (currentTeamId) => set({ currentTeamId }),
      setMembers: (members) => set({ members }),
      setVocabulary: (vocabulary) => set({ vocabulary }),
    }),
    {
      name: "rs_team",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ currentTeamId: s.currentTeamId }),
    },
  ),
);
