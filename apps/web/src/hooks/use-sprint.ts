import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  CurrentSprintResponse,
  ListSprintsResponse,
  ListFlagsResponse,
  ListActionItemsResponse,
  CreateFlagRequest,
  CreateFlagResponse,
  CreateActionItemRequest,
  CreateActionItemResponse,
  CreateSprintRequest,
  CreateSprintResponse,
  CloseSprintResponse,
  Sprint,
  UpdateActionItemRequest,
  UpdateActionItemResponse,
  GenerateAgendaResponse,
  CreateDailyReportRequest,
  CreateDailyReportResponse,
  ListDailyReportsResponse,
} from "@retroscope/protocol";
import { useRealtimeStore } from "@/stores/realtime-store";
import { useEffect } from "react";

export function useCurrentSprint(teamId: string | null | undefined) {
  const setSprint = useRealtimeStore((s) => s.setSprint);
  const q = useQuery({
    queryKey: ["sprint", "current", teamId],
    enabled: !!teamId,
    queryFn: () =>
      api<CurrentSprintResponse>("/sprints/current", {
        query: { team_id: teamId! },
      }),
  });
  useEffect(() => {
    if (q.data) setSprint(q.data.sprint);
  }, [q.data, setSprint]);
  return q;
}

export function useSprints(teamId: string | null | undefined) {
  return useQuery({
    queryKey: ["sprints", teamId],
    enabled: !!teamId,
    queryFn: () =>
      api<ListSprintsResponse>("/sprints", {
        query: { team_id: teamId! },
      }),
  });
}

export function useFlags(
  teamId: string | null | undefined,
  sprintId: string | null | undefined,
) {
  const setFlags = useRealtimeStore((s) => s.setFlags);
  const q = useQuery({
    queryKey: ["flags", teamId, sprintId],
    enabled: !!teamId && !!sprintId,
    queryFn: () =>
      api<ListFlagsResponse>("/flags", {
        query: { team_id: teamId!, sprint_id: sprintId! },
      }),
  });
  useEffect(() => {
    if (q.data) setFlags(q.data.flags);
  }, [q.data, setFlags]);
  return q;
}

export function useActionItems(
  teamId: string | null | undefined,
  sprintId: string | null | undefined,
) {
  const setActionItems = useRealtimeStore((s) => s.setActionItems);
  const q = useQuery({
    queryKey: ["action-items", teamId, sprintId],
    enabled: !!teamId && !!sprintId,
    queryFn: () =>
      api<ListActionItemsResponse>("/action-items", {
        query: { team_id: teamId!, sprint_id: sprintId! },
      }),
  });
  useEffect(() => {
    if (q.data) setActionItems(q.data.action_items);
  }, [q.data, setActionItems]);
  return q;
}

export function useCreateFlag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateFlagRequest) =>
      api<CreateFlagResponse>("/flags", { method: "POST", body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["flags"] });
    },
  });
}

export function useCreateActionItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateActionItemRequest) =>
      api<CreateActionItemResponse>("/action-items", { method: "POST", body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["action-items"] });
    },
  });
}

export function useUpdateActionItemState() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: {
      id: string;
      state: "open" | "in_progress" | "completed" | "abandoned";
      resolved_by?: string | null;
      resolution_note?: string | null;
    }) =>
      api("/action-items/" + args.id, {
        method: "PATCH",
        body: {
          state: args.state,
          completed_at: args.state === "completed" ? new Date().toISOString() : null,
          resolved_by: args.resolved_by ?? null,
          resolution_note: args.resolution_note ?? null,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["action-items"] });
    },
  });
}

export function useUpdateActionItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: UpdateActionItemRequest) => {
      const { action_item_id, ...rest } = args;
      return api<UpdateActionItemResponse>(`/action-items/${action_item_id}`, {
        method: "PATCH",
        body: rest,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["action-items"] });
    },
  });
}

export function useGenerateAgenda() {
  return useMutation({
    mutationFn: (sprintId: string) =>
      api<GenerateAgendaResponse>(`/sprints/${sprintId}/agenda`, {
        method: "POST",
        body: {},
      }),
  });
}

export function useTeamActionItems(teamId: string | null | undefined) {
  return useQuery({
    queryKey: ["action-items", "team", teamId],
    enabled: !!teamId,
    queryFn: () =>
      api<ListActionItemsResponse>("/action-items", {
        query: { team_id: teamId! },
      }),
  });
}

export function useCreateSprint() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateSprintRequest) =>
      api<CreateSprintResponse>("/sprints", { method: "POST", body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sprints"] });
      qc.invalidateQueries({ queryKey: ["sprint", "current"] });
    },
  });
}

export function useCloseSprint() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sprintId: string) =>
      api<CloseSprintResponse>(`/sprints/${sprintId}/close`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sprints"] });
      qc.invalidateQueries({ queryKey: ["sprint", "current"] });
    },
  });
}

export function useDailyReports(
  teamId: string | null | undefined,
  opts?: { sprintId?: string; date?: string },
) {
  const setDailyReports = useRealtimeStore((s) => s.setDailyReports);
  const q = useQuery({
    queryKey: ["daily-reports", teamId, opts?.sprintId, opts?.date],
    enabled: !!teamId,
    queryFn: () =>
      api<ListDailyReportsResponse>("/daily-reports", {
        query: {
          team_id: teamId!,
          sprint_id: opts?.sprintId,
          date: opts?.date,
        },
      }),
  });
  useEffect(() => {
    if (q.data) setDailyReports(q.data.daily_reports);
  }, [q.data, setDailyReports]);
  return q;
}

export function useSubmitDailyReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateDailyReportRequest) =>
      api<CreateDailyReportResponse>("/daily-reports", {
        method: "POST",
        body,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["daily-reports"] });
    },
  });
}

export type { Sprint };
