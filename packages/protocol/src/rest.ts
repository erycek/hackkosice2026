import { z } from "zod";
import {
  ActionItemSchema,
  DailyReportSchema,
  FlagSchema,
  SessionSchema,
  SprintSchema,
  TeamMemberSchema,
  TeamMemberWithUserSchema,
  TeamSchema,
  UserSchema,
  VocabularyConfigEntrySchema,
  VocabularySchema,
} from "./entities.js";
import {
  ActionItemStateSchema,
  FlagCategorySchema,
  SprintStateSchema,
  TeamRoleSchema,
  VocabularyModeSchema,
} from "./enums.js";

// =========================================================================
// Daily Reports
// =========================================================================

export const CreateDailyReportRequestSchema = z.object({
  team_id: z.string().uuid(),
  sprint_id: z.string().uuid().nullable().optional(),
  report_date: z.string().optional(), // YYYY-MM-DD, defaults to today server-side
  completed: z.string().min(1),
  planned: z.string().nullable().optional(),
  blockers: z.string().nullable().optional(),
});
export type CreateDailyReportRequest = z.infer<typeof CreateDailyReportRequestSchema>;

export const CreateDailyReportResponseSchema = z.object({
  daily_report: DailyReportSchema,
});
export type CreateDailyReportResponse = z.infer<typeof CreateDailyReportResponseSchema>;

export const ListDailyReportsRequestSchema = z.object({
  team_id: z.string().uuid(),
  sprint_id: z.string().uuid().optional(),
  date: z.string().optional(), // filter by YYYY-MM-DD
  limit: z.coerce.number().int().positive().max(200).default(50),
});
export type ListDailyReportsRequest = z.infer<typeof ListDailyReportsRequestSchema>;

export const ListDailyReportsResponseSchema = z.object({
  daily_reports: z.array(DailyReportSchema),
});
export type ListDailyReportsResponse = z.infer<typeof ListDailyReportsResponseSchema>;

// =========================================================================
// Auth
// =========================================================================

export const GoogleCodeExchangeRequestSchema = z.object({
  code: z.string(),
  code_verifier: z.string(),
  redirect_uri: z.string().url(),
});
export type GoogleCodeExchangeRequest = z.infer<
  typeof GoogleCodeExchangeRequestSchema
>;

export const DeviceFlowStartResponseSchema = z.object({
  device_code: z.string(),
  user_code: z.string(),
  verification_uri: z.string().url(),
  verification_uri_complete: z.string().url(),
  expires_in: z.number().int().positive(),
  interval: z.number().int().positive(),
});
export type DeviceFlowStartResponse = z.infer<
  typeof DeviceFlowStartResponseSchema
>;

export const DeviceFlowPollRequestSchema = z.object({
  device_code: z.string(),
});
export type DeviceFlowPollRequest = z.infer<typeof DeviceFlowPollRequestSchema>;

export const SessionResponseSchema = z.object({
  session: SessionSchema,
  user: UserSchema,
});
export type SessionResponse = z.infer<typeof SessionResponseSchema>;

// =========================================================================
// Teams
// =========================================================================

export const CreateTeamRequestSchema = z.object({
  name: z.string().min(1),
  sprint_cadence_days: z.number().int().positive().default(14),
  anonymity_level: z
    .enum(["identified", "team", "anonymous"])
    .default("identified"),
});
export type CreateTeamRequest = z.infer<typeof CreateTeamRequestSchema>;

export const CreateTeamResponseSchema = z.object({
  team: TeamSchema,
});
export type CreateTeamResponse = z.infer<typeof CreateTeamResponseSchema>;

export const ListTeamsRequestSchema = z.object({});
export type ListTeamsRequest = z.infer<typeof ListTeamsRequestSchema>;

export const ListTeamsResponseSchema = z.object({
  teams: z.array(TeamSchema),
});
export type ListTeamsResponse = z.infer<typeof ListTeamsResponseSchema>;

export const GetTeamRequestSchema = z.object({
  team_id: z.string().uuid(),
});
export type GetTeamRequest = z.infer<typeof GetTeamRequestSchema>;

export const GetTeamResponseSchema = z.object({
  team: TeamSchema,
  members: z.array(TeamMemberWithUserSchema),
});
export type GetTeamResponse = z.infer<typeof GetTeamResponseSchema>;

export const InviteTeamMemberRequestSchema = z.object({
  team_id: z.string().uuid(),
  email: z.string().email(),
  role: TeamRoleSchema,
});
export type InviteTeamMemberRequest = z.infer<
  typeof InviteTeamMemberRequestSchema
>;

export const InviteTeamMemberResponseSchema = z.object({
  member: TeamMemberSchema,
});
export type InviteTeamMemberResponse = z.infer<
  typeof InviteTeamMemberResponseSchema
>;

export const UpdateTeamRoleRequestSchema = z.object({
  team_id: z.string().uuid(),
  user_id: z.string().uuid(),
  role: TeamRoleSchema,
});
export type UpdateTeamRoleRequest = z.infer<typeof UpdateTeamRoleRequestSchema>;

export const UpdateTeamRoleResponseSchema = z.object({
  member: TeamMemberSchema,
});
export type UpdateTeamRoleResponse = z.infer<
  typeof UpdateTeamRoleResponseSchema
>;

// =========================================================================
// Sprints
// =========================================================================

export const CreateSprintRequestSchema = z.object({
  team_id: z.string().uuid(),
  name: z.string().min(1),
  starts_at: z.string().datetime(),
  ends_at: z.string().datetime(),
  state: SprintStateSchema.default("planning"),
});
export type CreateSprintRequest = z.infer<typeof CreateSprintRequestSchema>;

export const CreateSprintResponseSchema = z.object({
  sprint: SprintSchema,
});
export type CreateSprintResponse = z.infer<typeof CreateSprintResponseSchema>;

export const ListSprintsRequestSchema = z.object({
  team_id: z.string().uuid(),
  state: SprintStateSchema.nullable().optional(),
});
export type ListSprintsRequest = z.infer<typeof ListSprintsRequestSchema>;

export const ListSprintsResponseSchema = z.object({
  sprints: z.array(SprintSchema),
});
export type ListSprintsResponse = z.infer<typeof ListSprintsResponseSchema>;

export const CurrentSprintRequestSchema = z.object({
  team_id: z.string().uuid(),
});
export type CurrentSprintRequest = z.infer<typeof CurrentSprintRequestSchema>;

export const CurrentSprintResponseSchema = z.object({
  sprint: SprintSchema.nullable(),
});
export type CurrentSprintResponse = z.infer<typeof CurrentSprintResponseSchema>;

export const CloseSprintRequestSchema = z.object({
  sprint_id: z.string().uuid(),
});
export type CloseSprintRequest = z.infer<typeof CloseSprintRequestSchema>;

export const CloseSprintResponseSchema = z.object({
  sprint: SprintSchema,
});
export type CloseSprintResponse = z.infer<typeof CloseSprintResponseSchema>;

// =========================================================================
// Agenda (AI)
// =========================================================================

export const GenerateAgendaRequestSchema = z.object({
  sprint_id: z.string().uuid(),
});
export type GenerateAgendaRequest = z.infer<typeof GenerateAgendaRequestSchema>;

export const GenerateAgendaResponseSchema = z.object({
  agenda: z.array(z.string()),
});
export type GenerateAgendaResponse = z.infer<
  typeof GenerateAgendaResponseSchema
>;

// =========================================================================
// Flags
// =========================================================================

export const CreateFlagRequestSchema = z.object({
  sprint_id: z.string().uuid().nullable().optional(),
  team_id: z.string().uuid(),
  category: FlagCategorySchema,
  label: z.string().min(1),
  note: z.string().nullable().optional(),
  // .nullable().optional() — client may send undefined (omit), explicit null
  // (plugin's Dto uses nullable Kotlin fields that serialize as null), or a
  // real value. Plain .optional() would reject null with "Expected string,
  // received null".
  psi_path: z.string().nullable().optional(),
  file_path: z.string(),
  git_blob_sha: z.string().nullable().optional(),
  line_start: z.number().int().nonnegative().nullable().optional(),
  line_end: z.number().int().nonnegative().nullable().optional(),
});
export type CreateFlagRequest = z.infer<typeof CreateFlagRequestSchema>;

export const CreateFlagResponseSchema = z.object({
  flag: FlagSchema,
});
export type CreateFlagResponse = z.infer<typeof CreateFlagResponseSchema>;

export const UpdateFlagRequestSchema = z.object({
  flag_id: z.string().uuid(),
  category: FlagCategorySchema.optional(),
  label: z.string().min(1).optional(),
  note: z.string().nullable().optional(),
  resolved_at: z.string().datetime().nullable().optional(),
});
export type UpdateFlagRequest = z.infer<typeof UpdateFlagRequestSchema>;

export const UpdateFlagResponseSchema = z.object({
  flag: FlagSchema,
});
export type UpdateFlagResponse = z.infer<typeof UpdateFlagResponseSchema>;

export const DeleteFlagRequestSchema = z.object({
  flag_id: z.string().uuid(),
});
export type DeleteFlagRequest = z.infer<typeof DeleteFlagRequestSchema>;

export const DeleteFlagResponseSchema = z.object({
  flag_id: z.string().uuid(),
  deleted: z.literal(true),
});
export type DeleteFlagResponse = z.infer<typeof DeleteFlagResponseSchema>;

export const ListFlagsRequestSchema = z.object({
  team_id: z.string().uuid(),
  sprint_id: z.string().uuid().nullable().optional(),
  category: FlagCategorySchema.nullable().optional(),
  author_id: z.string().uuid().nullable().optional(),
});
export type ListFlagsRequest = z.infer<typeof ListFlagsRequestSchema>;

export const ListFlagsResponseSchema = z.object({
  flags: z.array(FlagSchema),
});
export type ListFlagsResponse = z.infer<typeof ListFlagsResponseSchema>;

// =========================================================================
// Action items
// =========================================================================

export const CreateActionItemRequestSchema = z.object({
  sprint_id: z.string().uuid(),
  team_id: z.string().uuid(),
  title: z.string().min(1),
  description: z.string().nullable(),
  target_flag_ids: z.array(z.string().uuid()).default([]),
  external_ref: z.string().nullable(),
});
export type CreateActionItemRequest = z.infer<
  typeof CreateActionItemRequestSchema
>;

export const CreateActionItemResponseSchema = z.object({
  action_item: ActionItemSchema,
});
export type CreateActionItemResponse = z.infer<
  typeof CreateActionItemResponseSchema
>;

export const UpdateActionItemRequestSchema = z.object({
  action_item_id: z.string().uuid(),
  title: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  target_flag_ids: z.array(z.string().uuid()).optional(),
  external_ref: z.string().nullable().optional(),
  state: ActionItemStateSchema.optional(),
  completed_at: z.string().datetime().nullable().optional(),
  resolved_by: z.string().uuid().nullable().optional(),
  resolution_note: z.string().nullable().optional(),
});
export type UpdateActionItemRequest = z.infer<
  typeof UpdateActionItemRequestSchema
>;

export const UpdateActionItemResponseSchema = z.object({
  action_item: ActionItemSchema,
});
export type UpdateActionItemResponse = z.infer<
  typeof UpdateActionItemResponseSchema
>;

export const ListActionItemsRequestSchema = z.object({
  team_id: z.string().uuid(),
  sprint_id: z.string().uuid().nullable().optional(),
  state: ActionItemStateSchema.nullable().optional(),
});
export type ListActionItemsRequest = z.infer<
  typeof ListActionItemsRequestSchema
>;

export const ListActionItemsResponseSchema = z.object({
  action_items: z.array(ActionItemSchema),
});
export type ListActionItemsResponse = z.infer<
  typeof ListActionItemsResponseSchema
>;

// =========================================================================
// Vocabularies
// =========================================================================

export const GetVocabularyRequestSchema = z.object({
  team_id: z.string().uuid(),
});
export type GetVocabularyRequest = z.infer<typeof GetVocabularyRequestSchema>;

export const GetVocabularyResponseSchema = z.object({
  vocabulary: VocabularySchema.nullable(),
});
export type GetVocabularyResponse = z.infer<typeof GetVocabularyResponseSchema>;

export const UpdateVocabularyRequestSchema = z.object({
  team_id: z.string().uuid(),
  name: z.string().min(1),
  mode: VocabularyModeSchema,
  config_json: z.record(z.string(), VocabularyConfigEntrySchema),
});
export type UpdateVocabularyRequest = z.infer<
  typeof UpdateVocabularyRequestSchema
>;

export const UpdateVocabularyResponseSchema = z.object({
  vocabulary: VocabularySchema,
});
export type UpdateVocabularyResponse = z.infer<
  typeof UpdateVocabularyResponseSchema
>;
