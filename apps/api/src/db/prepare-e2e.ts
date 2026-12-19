// Prepares a clean database for Playwright: create if missing → migrate → wipe → seed.
// Runs right before the e2e API server starts (see `e2e:serve` in package.json), so every
// e2e run starts from the same known state and never touches the dev database.
import pg from "pg";
import { runMigrations } from "./migrate.js";
import { runSeed } from "./seed.js";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const dbName = new URL(url).pathname.slice(1);
// This script deletes every row. Refuse to run against anything but a dedicated e2e DB,
// so a wrong env var can never wipe the dev database.
if (!/^[a-z0-9_]+_e2e$/.test(dbName)) {
  throw new Error(`Refusing to wipe "${dbName}": e2e database name must end with "_e2e"`);
}

async function createDatabaseIfMissing() {
  // CREATE DATABASE can't run inside the target DB, so connect to the server's default one.
  const adminUrl = new URL(url!);
  adminUrl.pathname = "/postgres";
  const client = new pg.Client({ connectionString: adminUrl.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [
      dbName,
    ]);
    // Identifiers can't be query parameters; dbName is safe, the regex above allows only [a-z0-9_].
    if (!rowCount) await client.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await client.end();
  }
}

async function truncateAllTables() {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    // Every app table in the public schema, so new tables are wiped without editing this file.
    // Drizzle's migration journal lives in the "drizzle" schema and is kept.
    const { rows } = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
    );
    if (rows.length) {
      const tables = rows.map((r) => `"public"."${r.tablename}"`).join(", ");
      await client.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
    }
  } finally {
    await client.end();
  }
}

await createDatabaseIfMissing();
await runMigrations(url);
await truncateAllTables();
await runSeed(url);
console.log(`e2e database "${dbName}" is ready`);
