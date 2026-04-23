import { z } from "zod";
import {
  ActionItemSchema,
  DailyReportSchema,
  FlagSchema,
  SprintSchema,
  TeamSchema,
} from "./entities.js";
import {
  CreateActionItemRequestSchema,
  CreateFlagRequestSchema,
  DeleteFlagRequestSchema,
  UpdateActionItemRequestSchema,
  UpdateFlagRequestSchema,
} from "./rest.js";

// =========================================================================
// Common shapes
// =========================================================================

const IsoTs = z.string().datetime();

const withTs = <T extends z.ZodRawShape>(shape: T) =>
  z.object({ ts: IsoTs, ...shape });

const withTsActor = <T extends z.ZodRawShape>(shape: T) =>
  z.object({
    ts: IsoTs,
    actor_id: z.string().uuid().nullable(),
    ...shape,
  });

// =========================================================================
// Server -> client messages
// =========================================================================

export const ServerFlagCreatedSchema = withTsActor({
  type: z.literal("flag:created"),
  payload: z.object({ flag: FlagSchema }),
});
export type ServerFlagCreated = z.infer<typeof ServerFlagCreatedSchema>;

export const ServerFlagUpdatedSchema = withTsActor({
  type: z.literal("flag:updated"),
  payload: z.object({ flag: FlagSchema }),
});
export type ServerFlagUpdated = z.infer<typeof ServerFlagUpdatedSchema>;

export const ServerFlagDeletedSchema = withTsActor({
  type: z.literal("flag:deleted"),
  payload: z.object({
    flag_id: z.string().uuid(),
    team_id: z.string().uuid(),
    // Nullable: a flag can live without a sprint (DB allows null), so a
    // deleted-flag event must be able to report null sprint_id without
    // the backend having to lie about it.
    sprint_id: z.string().uuid().nullable(),
  }),
});
export type ServerFlagDeleted = z.infer<typeof ServerFlagDeletedSchema>;

export const ServerActionItemCreatedSchema = withTsActor({
  type: z.literal("action-item:created"),
  payload: z.object({ action_item: ActionItemSchema }),
});
export type ServerActionItemCreated = z.infer<
  typeof ServerActionItemCreatedSchema
>;

export const ServerActionItemUpdatedSchema = withTsActor({
  type: z.literal("action-item:updated"),
  payload: z.object({ action_item: ActionItemSchema }),
});
export type ServerActionItemUpdated = z.infer<
  typeof ServerActionItemUpdatedSchema
>;

export const ServerSprintUpdatedSchema = withTsActor({
  type: z.literal("sprint:updated"),
  payload: z.object({ sprint: SprintSchema }),
});
export type ServerSprintUpdated = z.infer<typeof ServerSprintUpdatedSchema>;

export const ServerDailyReportCreatedSchema = withTsActor({
  type: z.literal("daily-report:created"),
  payload: z.object({ daily_report: DailyReportSchema }),
});
export type ServerDailyReportCreated = z.infer<typeof ServerDailyReportCreatedSchema>;

export const ServerTeamUpdatedSchema = withTsActor({
  type: z.literal("team:updated"),
  payload: z.object({ team: TeamSchema }),
});
export type ServerTeamUpdated = z.infer<typeof ServerTeamUpdatedSchema>;

export const ServerPresenceJoinSchema = withTsActor({
  type: z.literal("presence:join"),
  payload: z.object({
    team_id: z.string().uuid(),
    user_id: z.string().uuid(),
  }),
});
export type ServerPresenceJoin = z.infer<typeof ServerPresenceJoinSchema>;

export const ServerPresenceLeaveSchema = withTsActor({
  type: z.literal("presence:leave"),
  payload: z.object({
    team_id: z.string().uuid(),
    user_id: z.string().uuid(),
  }),
});
export type ServerPresenceLeave = z.infer<typeof ServerPresenceLeaveSchema>;

export const ServerErrorSchema = withTsActor({
  type: z.literal("error"),
  payload: z.object({
    code: z.string(),
    message: z.string(),
    request_ref: z.string().nullable(),
  }),
});
export type ServerError = z.infer<typeof ServerErrorSchema>;

export const ServerMessageSchema = z.discriminatedUnion("type", [
  ServerFlagCreatedSchema,
  ServerFlagUpdatedSchema,
  ServerFlagDeletedSchema,
  ServerActionItemCreatedSchema,
  ServerActionItemUpdatedSchema,
  ServerDailyReportCreatedSchema,
  ServerSprintUpdatedSchema,
  ServerTeamUpdatedSchema,
  ServerPresenceJoinSchema,
  ServerPresenceLeaveSchema,
  ServerErrorSchema,
]);
export type ServerMessage = z.infer<typeof ServerMessageSchema>;

// =========================================================================
// Client -> server messages
// =========================================================================

export const ClientSubscribeSchema = withTs({
  type: z.literal("subscribe"),
  payload: z.object({ team_id: z.string().uuid() }),
});
export type ClientSubscribe = z.infer<typeof ClientSubscribeSchema>;

export const ClientUnsubscribeSchema = withTs({
  type: z.literal("unsubscribe"),
  payload: z.object({ team_id: z.string().uuid() }),
});
export type ClientUnsubscribe = z.infer<typeof ClientUnsubscribeSchema>;

export const ClientPingSchema = withTs({
  type: z.literal("ping"),
  payload: z.object({}),
});
export type ClientPing = z.infer<typeof ClientPingSchema>;

export const ClientFlagCreateSchema = withTs({
  type: z.literal("flag:create"),
  payload: CreateFlagRequestSchema,
});
export type ClientFlagCreate = z.infer<typeof ClientFlagCreateSchema>;

export const ClientFlagUpdateSchema = withTs({
  type: z.literal("flag:update"),
  payload: UpdateFlagRequestSchema,
});
export type ClientFlagUpdate = z.infer<typeof ClientFlagUpdateSchema>;

export const ClientFlagDeleteSchema = withTs({
  type: z.literal("flag:delete"),
  payload: DeleteFlagRequestSchema,
});
export type ClientFlagDelete = z.infer<typeof ClientFlagDeleteSchema>;

export const ClientActionItemCreateSchema = withTs({
  type: z.literal("action-item:create"),
  payload: CreateActionItemRequestSchema,
});
export type ClientActionItemCreate = z.infer<
  typeof ClientActionItemCreateSchema
>;

export const ClientActionItemUpdateSchema = withTs({
  type: z.literal("action-item:update"),
  payload: UpdateActionItemRequestSchema,
});
export type ClientActionItemUpdate = z.infer<
  typeof ClientActionItemUpdateSchema
>;

export const ClientMessageSchema = z.discriminatedUnion("type", [
  ClientSubscribeSchema,
  ClientUnsubscribeSchema,
  ClientPingSchema,
  ClientFlagCreateSchema,
  ClientFlagUpdateSchema,
  ClientFlagDeleteSchema,
  ClientActionItemCreateSchema,
  ClientActionItemUpdateSchema,
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;

// =========================================================================
// Parse helpers — throw on invalid input
// =========================================================================

export function parseServerMessage(raw: unknown): ServerMessage {
  return ServerMessageSchema.parse(raw);
}

export function parseClientMessage(raw: unknown): ClientMessage {
  return ClientMessageSchema.parse(raw);
}
