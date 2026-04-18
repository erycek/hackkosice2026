import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  CreateTeamRequest,
  CreateTeamResponse,
  GetTeamResponse,
  InviteTeamMemberRequest,
  InviteTeamMemberResponse,
  ListTeamsResponse,
  UpdateTeamRoleRequest,
  UpdateTeamRoleResponse,
  GetVocabularyResponse,
  UpdateVocabularyRequest,
  UpdateVocabularyResponse,
} from "@retroscope/protocol";
import { useEffect } from "react";
import { useTeamStore } from "@/stores/team-store";

export function useTeams() {
  const setTeams = useTeamStore((s) => s.setTeams);
  const q = useQuery({
    queryKey: ["teams"],
    queryFn: () => api<ListTeamsResponse>("/teams"),
  });
  useEffect(() => {
    if (q.data) setTeams(q.data.teams);
  }, [q.data, setTeams]);
  return q;
}

export function useTeam(teamId: string | null | undefined) {
  const setMembers = useTeamStore((s) => s.setMembers);
  const q = useQuery({
    queryKey: ["team", teamId],
    enabled: !!teamId,
    queryFn: () => api<GetTeamResponse>(`/teams/${teamId}`),
  });
  useEffect(() => {
    if (q.data) setMembers(q.data.members);
  }, [q.data, setMembers]);
  return q;
}

export function useCreateTeam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateTeamRequest) =>
      api<CreateTeamResponse>("/teams", { method: "POST", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["teams"] }),
  });
}

export function useInviteMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: InviteTeamMemberRequest) =>
      api<InviteTeamMemberResponse>(`/teams/${body.team_id}/members`, {
        method: "POST",
        body,
      }),
    onSuccess: (_d, v) =>
      qc.invalidateQueries({ queryKey: ["team", v.team_id] }),
  });
}

export function useUpdateRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateTeamRoleRequest) =>
      api<UpdateTeamRoleResponse>(
        `/teams/${body.team_id}/members/${body.user_id}`,
        { method: "PATCH", body },
      ),
    onSuccess: (_d, v) =>
      qc.invalidateQueries({ queryKey: ["team", v.team_id] }),
  });
}

export function useVocabulary(teamId: string | null | undefined) {
  const setVocabulary = useTeamStore((s) => s.setVocabulary);
  const q = useQuery({
    queryKey: ["vocabulary", teamId],
    enabled: !!teamId,
    queryFn: () =>
      api<GetVocabularyResponse>(`/teams/${teamId}/vocabulary`),
  });
  useEffect(() => {
    if (q.data) setVocabulary(q.data.vocabulary);
  }, [q.data, setVocabulary]);
  return q;
}

export function useUpdateVocabulary() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateVocabularyRequest) =>
      api<UpdateVocabularyResponse>(`/teams/${body.team_id}/vocabulary`, {
        method: "PUT",
        body,
      }),
    onSuccess: (_d, v) =>
      qc.invalidateQueries({ queryKey: ["vocabulary", v.team_id] }),
  });
}
