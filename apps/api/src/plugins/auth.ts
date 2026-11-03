import { and, eq, gt } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { PublicUser, Role } from "@medalhang/shared";
import type { Db } from "../db/client.js";
import { sessions, users } from "../db/schema.js";
import { HttpError } from "../lib/http.js";

export const SESSION_COOKIE = "mh_session";

declare module "fastify" {
  interface FastifyRequest {
    user: PublicUser | null;
  }
}

// Resolves the session cookie into request.user on every request.
export function registerAuth(app: FastifyInstance, db: Db) {
  app.decorateRequest("user", null);

  app.addHook("preHandler", async (req) => {
    const sessionId = req.cookies[SESSION_COOKIE];
    if (!sessionId) return;

    const [row] = await db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        role: users.role,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, new Date())))
      .limit(1);

    req.user = row ?? null;
  });
}

export function requireUser(req: FastifyRequest): PublicUser {
  if (!req.user) throw new HttpError(401, "Not authenticated");
  return req.user;
}

// Simple role check. Later: replace with capabilities (e.g. "race:create")
// if roles like "organizer" or "coach" appear.
export function requireRole(req: FastifyRequest, role: Role): PublicUser {
  const user = requireUser(req);
  if (user.role !== role) throw new HttpError(403, "Forbidden");
  return user;
}
