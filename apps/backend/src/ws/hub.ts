// Redis pub/sub wrapper. Uses two connections: one for publishing, one for
// subscribing (ioredis requires subscriber sockets to be in subscribe mode).
import { Redis } from "ioredis";
import { getConfig } from "../config.js";
import type { ServerMessage } from "@retroscope/protocol";

type Handler = (msg: ServerMessage) => void;

let publisher: Redis | null = null;
let subscriber: Redis | null = null;
const handlers = new Map<string, Set<Handler>>();

function makeRedis(url: string, role: "publisher" | "subscriber"): Redis {
  const client = new Redis(url, {
    lazyConnect: false,
    maxRetriesPerRequest: null, // ioredis: retry indefinitely for pub/sub
    retryStrategy: (times) => Math.min(times * 200, 5_000),
  });
  client.on("error", (err) => {
    console.error(`[hub] Redis ${role} error:`, err.message);
  });
  client.on("reconnecting", () => {
    console.warn(`[hub] Redis ${role} reconnecting…`);
  });
  return client;
}

function ensureClients() {
  if (publisher && subscriber) return;
  const { REDIS_URL } = getConfig();
  publisher = makeRedis(REDIS_URL, "publisher");
  subscriber = makeRedis(REDIS_URL, "subscriber");
  subscriber.on("message", (channel: string, raw: string) => {
    const set = handlers.get(channel);
    if (!set || set.size === 0) return;
    let parsed: ServerMessage;
    try {
      parsed = JSON.parse(raw) as ServerMessage;
    } catch {
      return;
    }
    for (const h of set) {
      try {
        h(parsed);
      } catch {
        // isolate subscriber failures
      }
    }
  });
}

export function teamChannel(teamId: string): string {
  return `team:${teamId}`;
}

export async function publish(
  channel: string,
  message: ServerMessage,
): Promise<void> {
  ensureClients();
  await publisher!.publish(channel, JSON.stringify(message));
}

export async function subscribe(
  channel: string,
  handler: Handler,
): Promise<() => Promise<void>> {
  ensureClients();
  let set = handlers.get(channel);
  if (!set) {
    set = new Set();
    handlers.set(channel, set);
    await subscriber!.subscribe(channel);
  }
  set.add(handler);

  return async () => {
    const s = handlers.get(channel);
    if (!s) return;
    s.delete(handler);
    if (s.size === 0) {
      handlers.delete(channel);
      try {
        await subscriber!.unsubscribe(channel);
      } catch {
        // ignore
      }
    }
  };
}

export async function closeHub(): Promise<void> {
  handlers.clear();
  await Promise.all([publisher?.quit(), subscriber?.quit()]);
  publisher = null;
  subscriber = null;
}
