// Migration runner: reads /infra/migrations/*.sql lexicographically and
// applies any not yet recorded in the _migrations table. Each file runs
// in a transaction. Exits 0 on success.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { getConfig } from "../config.js";

const { Client } = pg;

const __dirname = dirname(fileURLToPath(import.meta.url));
// Resolve /infra/migrations relative to this file: apps/backend/src/db -> ../../../infra/migrations
const MIGRATIONS_DIR = resolve(__dirname, "../../../../infra/migrations");

async function ensureMigrationsTable(client: pg.Client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      name        TEXT PRIMARY KEY,
      applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

async function appliedSet(client: pg.Client): Promise<Set<string>> {
  const res = await client.query<{ name: string }>(
    "SELECT name FROM _migrations",
  );
  return new Set(res.rows.map((r) => r.name));
}

async function main() {
  const { DATABASE_URL } = getConfig();
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    await ensureMigrationsTable(client);
    const already = await appliedSet(client);

    const files = readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    if (files.length === 0) {
      console.log(`[migrate] no SQL files in ${MIGRATIONS_DIR}`);
      return;
    }

    for (const file of files) {
      if (already.has(file)) {
        console.log(`[migrate] skip  ${file}  (already applied)`);
        continue;
      }
      const sqlText = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
      console.log(`[migrate] apply ${file} ...`);

      // The SQL file itself may contain BEGIN/COMMIT. To avoid nesting,
      // we strip them and wrap ourselves.
      const stripped = sqlText
        .replace(/^\s*BEGIN\s*;?\s*$/gim, "")
        .replace(/^\s*COMMIT\s*;?\s*$/gim, "");

      await client.query("BEGIN");
      try {
        await client.query(stripped);
        await client.query("INSERT INTO _migrations (name) VALUES ($1)", [
          file,
        ]);
        await client.query("COMMIT");
        console.log(`[migrate] done  ${file}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }

    console.log("[migrate] all migrations applied");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("[migrate] FAILED:", err);
  process.exit(1);
});
