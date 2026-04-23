// Drizzle schema mirroring /infra/migrations/0001_init.sql.
// NOTE: The SQL migration is the source of truth for the database shape.
// This file is a Drizzle reflection of it for type-safe queries — DO NOT
// rely on drizzle-kit to generate migrations from this file.
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  googleSub: text("google_sub").notNull().unique(),
  email: text("email").notNull(),
  name: text("name"),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
});

export const teams = pgTable("teams", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  vocabularyId: uuid("vocabulary_id"),
  sprintCadenceDays: integer("sprint_cadence_days").notNull().default(14),
  // CHECK constraint in SQL: ('public', 'anonymous', 'pseudonymous')
  anonymityLevel: text("anonymity_level").notNull().default("anonymous"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
});

export const teamMembers = pgTable(
  "team_members",
  {
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // 'dev' | 'facilitator' | 'admin'
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.teamId, t.userId] }),
    userIdIdx: index("team_members_user_id_idx").on(t.userId),
  }),
);

export const sprints = pgTable("sprints", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: uuid("team_id")
    .notNull()
    .references(() => teams.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  state: text("state").notNull().default("planning"), // planning|active|closed
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
});

export const vocabularies = pgTable("vocabularies", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: uuid("team_id")
    .notNull()
    .references(() => teams.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  mode: text("mode").notNull(), // work-reflection|feeling-based|minimal|custom
  configJson: jsonb("config_json").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
});

export const flags = pgTable(
  "flags",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    sprintId: uuid("sprint_id").references(() => sprints.id, {
      onDelete: "cascade",
    }),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, {
      onDelete: "set null",
    }),
    category: text("category").notNull(),
    label: text("label").notNull(),
    note: text("note"),
    psiPath: text("psi_path"),
    filePath: text("file_path").notNull(),
    gitBlobSha: text("git_blob_sha"),
    lineStart: integer("line_start"),
    lineEnd: integer("line_end"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    orphanedAt: timestamp("orphaned_at", { withTimezone: true }),
  },
  (t) => ({
    sprintIdx: index("flags_sprint_id_idx").on(t.sprintId),
    teamCreatedIdx: index("flags_team_id_created_at_idx").on(
      t.teamId,
      t.createdAt,
    ),
  }),
);

export const actionItems = pgTable(
  "action_items",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    sprintId: uuid("sprint_id").references(() => sprints.id, {
      onDelete: "cascade",
    }),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    state: text("state").notNull().default("open"),
    // UUID[] — stored as JSONB-ish in Drizzle with sql default.
    // We read/write it with explicit SQL casts in queries.
    targetFlagIds: uuid("target_flag_ids")
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    externalRef: text("external_ref"),
    resolvedBy: uuid("resolved_by").references(() => users.id, {
      onDelete: "set null",
    }),
    resolutionNote: text("resolution_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => ({
    sprintIdx: index("action_items_sprint_id_idx").on(t.sprintId),
  }),
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    jwtId: text("jwt_id").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => ({
    userIdx: index("sessions_user_id_idx").on(t.userId),
  }),
);

export const deviceFlowRequests = pgTable(
  "device_flow_requests",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    deviceCode: text("device_code").notNull().unique(),
    userCode: text("user_code").notNull().unique(),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    approved: boolean("approved").notNull().default(false),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => ({
    userCodeIdx: index("device_flow_requests_user_code_idx").on(t.userCode),
    deviceCodeIdx: index("device_flow_requests_device_code_idx").on(
      t.deviceCode,
    ),
  }),
);

export const dailyReports = pgTable(
  "daily_reports",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, {
      onDelete: "set null",
    }),
    sprintId: uuid("sprint_id").references(() => sprints.id, {
      onDelete: "set null",
    }),
    reportDate: text("report_date").notNull(), // stored as YYYY-MM-DD text
    completed: text("completed").notNull(),
    planned: text("planned"),
    blockers: text("blockers"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => ({
    teamDateIdx: index("daily_reports_team_date_idx").on(t.teamId, t.reportDate),
    authorIdx: index("daily_reports_author_idx").on(t.authorId),
  }),
);

// Selected row type aliases
export type UserRow = typeof users.$inferSelect;
export type TeamRow = typeof teams.$inferSelect;
export type TeamMemberRow = typeof teamMembers.$inferSelect;
export type SprintRow = typeof sprints.$inferSelect;
export type VocabularyRow = typeof vocabularies.$inferSelect;
export type FlagRow = typeof flags.$inferSelect;
export type ActionItemRow = typeof actionItems.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type DeviceFlowRequestRow = typeof deviceFlowRequests.$inferSelect;
export type DailyReportRow = typeof dailyReports.$inferSelect;
