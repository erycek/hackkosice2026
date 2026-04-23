import { z } from "zod";
import {
  ActionItemStateSchema,
  FlagCategorySchema,
  SprintStateSchema,
  TeamRoleSchema,
  VocabularyModeSchema,
} from "./enums.js";

// ----- User -----
export const UserSchema = z.object({
  id: z.string().uuid(),
  google_sub: z.string(),
  email: z.string().email(),
  name: z.string().nullable(),
  avatar_url: z.string().url().nullable(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});
export type User = z.infer<typeof UserSchema>;

// ----- Team -----
export const TeamSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  vocabulary_id: z.string().uuid().nullable(),
  sprint_cadence_days: z.number().int().positive(),
  anonymity_level: z.enum(["identified", "team", "anonymous"]),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});
export type Team = z.infer<typeof TeamSchema>;

// ----- TeamMember -----
export const TeamMemberSchema = z.object({
  team_id: z.string().uuid(),
  user_id: z.string().uuid(),
  role: TeamRoleSchema,
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});
export type TeamMember = z.infer<typeof TeamMemberSchema>;

// ----- TeamMemberWithUser -----
// A team member with embedded user info (id, name, email, avatar).
// Used by GET /teams/:team_id so the UI can render names and avatars
// without an extra /users round-trip.
export const TeamMemberUserSchema = z.object({
  id: z.string().uuid(),
  name: z.string().nullable(),
  email: z.string().email(),
  avatar_url: z.string().url().nullable(),
});
export type TeamMemberUser = z.infer<typeof TeamMemberUserSchema>;

export const TeamMemberWithUserSchema = TeamMemberSchema.extend({
  user: TeamMemberUserSchema.optional(),
});
export type TeamMemberWithUser = z.infer<typeof TeamMemberWithUserSchema>;

// ----- Sprint -----
export const SprintSchema = z.object({
  id: z.string().uuid(),
  team_id: z.string().uuid(),
  name: z.string().min(1),
  starts_at: z.string().datetime(),
  ends_at: z.string().datetime(),
  state: SprintStateSchema,
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});
export type Sprint = z.infer<typeof SprintSchema>;

// ----- Flag -----
export const FlagSchema = z.object({
  id: z.string().uuid(),
  sprint_id: z.string().uuid().nullable(),
  team_id: z.string().uuid(),
  author_id: z.string().uuid().nullable(),
  author_name: z.string().nullable().optional(),
  category: FlagCategorySchema,
  label: z.string().min(1),
  note: z.string().nullable(),
  psi_path: z.string().nullable(),
  file_path: z.string(),
  git_blob_sha: z.string().nullable(),
  line_start: z.number().int().nonnegative().nullable(),
  line_end: z.number().int().nonnegative().nullable(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  resolved_at: z.string().datetime().nullable(),
  orphaned_at: z.string().datetime().nullable(),
});
export type Flag = z.infer<typeof FlagSchema>;

// ----- ActionItem -----
export const ActionItemSchema = z.object({
  id: z.string().uuid(),
  sprint_id: z.string().uuid().nullable(),
  team_id: z.string().uuid(),
  title: z.string().min(1),
  description: z.string().nullable(),
  target_flag_ids: z.array(z.string().uuid()),
  external_ref: z.string().nullable(),
  state: ActionItemStateSchema,
  resolved_by: z.string().uuid().nullable().optional(),
  resolved_by_name: z.string().nullable().optional(),
  resolution_note: z.string().nullable().optional(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  completed_at: z.string().datetime().nullable(),
});
export type ActionItem = z.infer<typeof ActionItemSchema>;

// ----- Vocabulary -----
export const VocabularyConfigEntrySchema = z.object({
  label: z.string(),
  category: FlagCategorySchema,
});
export type VocabularyConfigEntry = z.infer<typeof VocabularyConfigEntrySchema>;

export const VocabularySchema = z.object({
  id: z.string().uuid(),
  team_id: z.string().uuid(),
  name: z.string().min(1),
  mode: VocabularyModeSchema,
  config_json: z.record(z.string(), VocabularyConfigEntrySchema),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});
export type Vocabulary = z.infer<typeof VocabularySchema>;

// ----- DailyReport -----
export const DailyReportSchema = z.object({
  id: z.string().uuid(),
  team_id: z.string().uuid(),
  author_id: z.string().uuid().nullable(),
  author_name: z.string().nullable().optional(),
  sprint_id: z.string().uuid().nullable(),
  report_date: z.string(), // YYYY-MM-DD
  completed: z.string().min(1),
  planned: z.string().nullable(),
  blockers: z.string().nullable(),
  created_at: z.string().datetime(),
});
export type DailyReport = z.infer<typeof DailyReportSchema>;

// ----- Session -----
export const SessionSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  jwt: z.string(),
  expires_at: z.string().datetime(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});
export type Session = z.infer<typeof SessionSchema>;
