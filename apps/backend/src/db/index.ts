import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { getConfig } from "../config.js";
import * as schema from "./schema.js";

const { Pool } = pg;

let pool: pg.Pool | null = null;
let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getPool(): pg.Pool {
  if (pool) return pool;
  const { DATABASE_URL } = getConfig();
  pool = new Pool({ connectionString: DATABASE_URL });
  return pool;
}

export function getDb() {
  if (dbInstance) return dbInstance;
  dbInstance = drizzle(getPool(), { schema });
  return dbInstance;
}

export async function closeDb(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    dbInstance = null;
  }
}

export { schema };
