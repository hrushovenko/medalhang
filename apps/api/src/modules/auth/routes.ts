import type { FastifyInstance, FastifyReply } from "fastify";
import { loginSchema, registerSchema } from "@medalhang/shared";
import type { Db } from "../../db/client.js";
import { parse } from "../../lib/http.js";
import { requireUser, SESSION_COOKIE } from "../../plugins/auth.js";
import { createAuthService } from "./service.js";

export function authRoutes(app: FastifyInstance, db: Db) {
  const service = createAuthService(db);
  const secure = process.env.NODE_ENV === "production";

  function setSessionCookie(reply: FastifyReply, session: { id: string; expiresAt: Date }) {
    reply.setCookie(SESSION_COOKIE, session.id, {
      httpOnly: true, // not readable from JS: protects against XSS token theft
      sameSite: "lax", // basic CSRF protection
      secure,
      path: "/",
      expires: session.expiresAt,
    });
  }

  app.post("/api/auth/register", async (req, reply) => {
    const input = parse(registerSchema, req.body);
    const { user, session } = await service.register(input);
    setSessionCookie(reply, session);
    return reply.status(201).send(user);
  });

  app.post("/api/auth/login", async (req, reply) => {
    const input = parse(loginSchema, req.body);
    const { user, session } = await service.login(input);
    setSessionCookie(reply, session);
    return user;
  });

  app.post("/api/auth/logout", async (req, reply) => {
    const sessionId = req.cookies[SESSION_COOKIE];
    if (sessionId) await service.logout(sessionId);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return reply.status(204).send();
  });

  app.get("/api/auth/me", async (req) => requireUser(req));
}
