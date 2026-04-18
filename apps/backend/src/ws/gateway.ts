import type { FastifyInstance } from "fastify";
import websocketPlugin from "@fastify/websocket";
import type { WebSocket } from "ws";
import {
  parseClientMessage,
  parseServerMessage,
  type ServerMessage,
} from "@retroscope/protocol";
import { authenticateToken } from "../auth/middleware.js";
import { isMember } from "../services/team-service.js";
import * as hub from "./hub.js";
import * as presence from "./presence.js";
import { handleClientFlagCreate, handleClientFlagUpdate, handleClientFlagDelete } from "../services/flag-service.js";
import { handleClientActionItemCreate, handleClientActionItemUpdate } from "../services/action-item-service.js";

const HEARTBEAT_INTERVAL_MS = 25_000;
const HEARTBEAT_TIMEOUT_MS = 10_000;

function send(socket: WebSocket, msg: ServerMessage): void {
  try {
    socket.send(JSON.stringify(msg));
  } catch {
    // socket likely closed
  }
}

function sendError(
  socket: WebSocket,
  code: string,
  message: string,
  requestRef: string | null = null,
): void {
  const err: ServerMessage = {
    type: "error",
    ts: new Date().toISOString(),
    actor_id: null,
    payload: { code, message, request_ref: requestRef },
  };
  try {
    parseServerMessage(err);
  } catch {
    // fall-through — still send even if schema drift
  }
  send(socket, err);
}

export async function registerWsGateway(app: FastifyInstance): Promise<void> {
  await app.register(websocketPlugin, {
    options: { maxPayload: 1 << 20 }, // 1 MiB
  });

  app.get<{ Querystring: { token?: string } }>(
    "/ws",
    { websocket: true },
    async (socket, req) => {
      // @fastify/websocket v11 hands us the raw ws.WebSocket as first arg.
      // Typing: some signatures wrap it in { socket }. Normalize.
      const rawSocket: WebSocket =
        (socket as unknown as { socket?: WebSocket }).socket ??
        (socket as unknown as WebSocket);

      const token = (req.query as { token?: string } | undefined)?.token;
      if (!token) {
        rawSocket.close(4401, "missing token");
        return;
      }
      const user = await authenticateToken(token);
      if (!user) {
        rawSocket.close(4401, "invalid token");
        return;
      }

      const subscriptions = new Map<string, () => Promise<void>>(); // teamId -> unsubscribe
      let alive = true;
      let pongTimeout: ReturnType<typeof setTimeout> | null = null;

      const heartbeat = setInterval(() => {
        if (!alive) return;
        if (pongTimeout) {
          // previous ping never got a pong — kill the connection
          try { rawSocket.terminate(); } catch { /* ignore */ }
          return;
        }
        try {
          rawSocket.ping();
          pongTimeout = setTimeout(() => {
            pongTimeout = null;
            try { rawSocket.terminate(); } catch { /* ignore */ }
          }, HEARTBEAT_TIMEOUT_MS);
        } catch {
          /* ignore */
        }
      }, HEARTBEAT_INTERVAL_MS);

      rawSocket.on("pong", () => {
        if (pongTimeout) {
          clearTimeout(pongTimeout);
          pongTimeout = null;
        }
      });

      rawSocket.on("message", async (raw) => {
        let msg;
        try {
          const parsed = JSON.parse(raw.toString("utf8"));
          msg = parseClientMessage(parsed);
        } catch (err) {
          sendError(
            rawSocket,
            "bad_request",
            err instanceof Error ? err.message : "invalid message",
          );
          return;
        }

        try {
          switch (msg.type) {
            case "ping":
              // reply-free — heartbeat handles liveness
              return;

            case "subscribe": {
              const teamId = msg.payload.team_id;
              if (subscriptions.has(teamId)) return;
              const member = await isMember(teamId, user.id);
              if (!member) {
                sendError(rawSocket, "forbidden", "not a team member");
                return;
              }
              const entry = { userId: user.id, socket: rawSocket };
              presence.join(teamId, entry);
              const unsub = await hub.subscribe(hub.teamChannel(teamId), (m) =>
                send(rawSocket, m),
              );
              subscriptions.set(teamId, async () => {
                presence.leave(teamId, entry);
                await unsub();
              });
              // announce presence
              await hub.publish(hub.teamChannel(teamId), {
                type: "presence:join",
                ts: new Date().toISOString(),
                actor_id: user.id,
                payload: { team_id: teamId, user_id: user.id },
              });
              return;
            }

            case "unsubscribe": {
              const teamId = msg.payload.team_id;
              const clean = subscriptions.get(teamId);
              if (clean) {
                await clean();
                subscriptions.delete(teamId);
                await hub.publish(hub.teamChannel(teamId), {
                  type: "presence:leave",
                  ts: new Date().toISOString(),
                  actor_id: user.id,
                  payload: { team_id: teamId, user_id: user.id },
                });
              }
              return;
            }

            case "flag:create": {
              await handleClientFlagCreate(user.id, msg.payload);
              return;
            }
            case "flag:update": {
              await handleClientFlagUpdate(user.id, msg.payload);
              return;
            }
            case "flag:delete": {
              await handleClientFlagDelete(user.id, msg.payload);
              return;
            }
            case "action-item:create": {
              await handleClientActionItemCreate(user.id, msg.payload);
              return;
            }
            case "action-item:update": {
              await handleClientActionItemUpdate(user.id, msg.payload);
              return;
            }
          }
        } catch (err) {
          sendError(
            rawSocket,
            "internal_error",
            err instanceof Error ? err.message : "unknown error",
          );
        }
      });

      rawSocket.on("close", async () => {
        alive = false;
        clearInterval(heartbeat);
        if (pongTimeout) { clearTimeout(pongTimeout); pongTimeout = null; }
        for (const [teamId, clean] of subscriptions) {
          try {
            await clean();
          } catch {
            /* ignore */
          }
          try {
            await hub.publish(hub.teamChannel(teamId), {
              type: "presence:leave",
              ts: new Date().toISOString(),
              actor_id: user.id,
              payload: { team_id: teamId, user_id: user.id },
            });
          } catch {
            /* ignore */
          }
        }
        subscriptions.clear();
      });

      rawSocket.on("error", () => {
        // swallow — 'close' will fire and clean up
      });
    },
  );
}
