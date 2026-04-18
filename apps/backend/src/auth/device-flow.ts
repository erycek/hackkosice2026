import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "../db/index.js";
import { deviceFlowRequests } from "../db/schema.js";

const DEVICE_CODE_BYTES = 32;
// User code alphabet: uppercase, no 0/O/1/I/L to avoid reading confusion.
const USER_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const USER_CODE_LEN = 8;
const TTL_MS = 10 * 60 * 1000; // 10 minutes
export const DEVICE_POLL_INTERVAL_SEC = 5;

function randomUserCode(): string {
  const bytes = randomBytes(USER_CODE_LEN);
  let out = "";
  for (let i = 0; i < USER_CODE_LEN; i++) {
    out += USER_CODE_ALPHABET[bytes[i]! % USER_CODE_ALPHABET.length];
  }
  return out;
}

function randomDeviceCode(): string {
  return randomBytes(DEVICE_CODE_BYTES).toString("base64url");
}

export interface DeviceFlowStartResult {
  device_code: string;
  user_code: string;
  expires_in: number;
  interval: number;
}

export async function startDeviceFlow(): Promise<DeviceFlowStartResult> {
  const db = getDb();
  // Retry a few times if user_code collides (very unlikely with 31^8 space).
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const deviceCode = randomDeviceCode();
      const userCode = randomUserCode();
      const expiresAt = new Date(Date.now() + TTL_MS);
      await db.insert(deviceFlowRequests).values({
        deviceCode,
        userCode,
        expiresAt,
      });
      return {
        device_code: deviceCode,
        user_code: userCode,
        expires_in: Math.floor(TTL_MS / 1000),
        interval: DEVICE_POLL_INTERVAL_SEC,
      };
    } catch (e) {
      if (attempt === 4) throw e;
    }
  }
  throw new Error("device flow start exhausted retries");
}

export async function findByDeviceCode(deviceCode: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(deviceFlowRequests)
    .where(eq(deviceFlowRequests.deviceCode, deviceCode))
    .limit(1);
  return rows[0] ?? null;
}

export async function findByUserCode(userCode: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(deviceFlowRequests)
    .where(eq(deviceFlowRequests.userCode, userCode))
    .limit(1);
  return rows[0] ?? null;
}

export async function approveRequest(params: {
  userCode: string;
  userId: string;
}): Promise<boolean> {
  const db = getDb();
  const res = await db
    .update(deviceFlowRequests)
    .set({ approved: true, userId: params.userId })
    .where(
      and(
        eq(deviceFlowRequests.userCode, params.userCode),
        eq(deviceFlowRequests.approved, false),
      ),
    )
    .returning({ id: deviceFlowRequests.id });
  return res.length > 0;
}

export async function consumeRequest(deviceCode: string): Promise<void> {
  const db = getDb();
  // Mark it used by deleting — simplest way to prevent re-use. The polling
  // plugin has already received the session JWT at this point.
  await db
    .delete(deviceFlowRequests)
    .where(eq(deviceFlowRequests.deviceCode, deviceCode));
}
