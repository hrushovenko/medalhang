import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import type { LoginInput, PublicUser, RegisterInput } from "@medalhang/shared";
import type { Db } from "../../db/client.js";
import { sessions, users } from "../../db/schema.js";
import { HttpError } from "../../lib/http.js";

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function toPublic(u: typeof users.$inferSelect): PublicUser {
  return { id: u.id, email: u.email, displayName: u.displayName, role: u.role };
}

export function createAuthService(db: Db) {
  async function createSession(userId: string) {
    const id = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await db.insert(sessions).values({ id, userId, expiresAt });
    return { id, expiresAt };
  }

  return {
    async register(input: RegisterInput) {
      const existing = await db.query.users.findFirst({ where: eq(users.email, input.email) });
      if (existing) throw new HttpError(409, "Email already registered");

      const passwordHash = await bcrypt.hash(input.password, 10);
      const [user] = await db
        .insert(users)
        .values({ email: input.email, passwordHash, displayName: input.displayName })
        .returning();
      if (!user) throw new HttpError(500, "Failed to create user");

      return { user: toPublic(user), session: await createSession(user.id) };
    },

    async login(input: LoginInput) {
      const user = await db.query.users.findFirst({ where: eq(users.email, input.email) });
      // Same error for unknown email and wrong password: no account enumeration.
      const ok = user && (await bcrypt.compare(input.password, user.passwordHash));
      if (!user || !ok) throw new HttpError(401, "Invalid email or password");

      return { user: toPublic(user), session: await createSession(user.id) };
    },

    async logout(sessionId: string) {
      await db.delete(sessions).where(eq(sessions.id, sessionId));
    },
  };
}
