import { runMigrations } from "../src/db/migrate.js";

export default async function setup() {
  const url =
    process.env.TEST_DATABASE_URL ?? "postgres://medalhang:medalhang@localhost:5432/medalhang_test";
  await runMigrations(url);
}
