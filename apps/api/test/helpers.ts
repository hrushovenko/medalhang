import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import { createDb } from "../src/db/client.js";
import { users } from "../src/db/schema.js";

export async function setupTestApp() {
  const { db, pool } = createDb(process.env.DATABASE_URL!);
  const app = await buildApp({ db, webOrigin: "http://localhost:5173" });

  async function reset() {
    await db.execute(sql`TRUNCATE users, sessions, races, race_distances CASCADE`);
  }

  async function close() {
    await app.close();
    await pool.end();
  }

  return { app, db, reset, close };
}

// Returns the session cookie header for a freshly created user.
export async function loginAs(
  app: FastifyInstance,
  db: ReturnType<typeof createDb>["db"],
  role: "user" | "admin" = "user",
) {
  const email = `${role}-${Math.random().toString(36).slice(2)}@test.dev`;
  const password = "password123";
  await db.insert(users).values({
    email,
    passwordHash: await bcrypt.hash(password, 4),
    displayName: role,
    role,
  });
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email, password },
  });
  const cookie = res.cookies.find((c) => c.name === "mh_session");
  if (!cookie) throw new Error("Login failed in test helper");
  return { cookie: `mh_session=${cookie.value}` };
}
