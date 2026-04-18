import { z } from "zod";

// ----- FlagCategory -----
export const FlagCategoryValues = [
  "attention",
  "learning",
  "positive",
  "discussion",
] as const;
export const FlagCategorySchema = z.enum(FlagCategoryValues);
export type FlagCategory = z.infer<typeof FlagCategorySchema>;

// ----- VocabularyMode -----
export const VocabularyModeValues = [
  "work-reflection",
  "feeling-based",
  "minimal",
  "sprint-health",
  "custom",
] as const;
export const VocabularyModeSchema = z.enum(VocabularyModeValues);
export type VocabularyMode = z.infer<typeof VocabularyModeSchema>;

// ----- TeamRole -----
export const TeamRoleValues = ["dev", "facilitator", "admin"] as const;
export const TeamRoleSchema = z.enum(TeamRoleValues);
export type TeamRole = z.infer<typeof TeamRoleSchema>;

// ----- SprintState -----
export const SprintStateValues = ["planning", "active", "closed"] as const;
export const SprintStateSchema = z.enum(SprintStateValues);
export type SprintState = z.infer<typeof SprintStateSchema>;

// ----- ActionItemState -----
export const ActionItemStateValues = [
  "open",
  "in_progress",
  "completed",
  "abandoned",
] as const;
export const ActionItemStateSchema = z.enum(ActionItemStateValues);
export type ActionItemState = z.infer<typeof ActionItemStateSchema>;
