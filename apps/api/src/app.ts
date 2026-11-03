import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import Fastify from "fastify";
import type { Db } from "./db/client.js";
import { HttpError } from "./lib/http.js";
import { authRoutes } from "./modules/auth/routes.js";
import { raceRoutes } from "./modules/races/routes.js";
import { registerAuth } from "./plugins/auth.js";

type BuildAppOptions = {
  db: Db;
  webOrigin: string;
  logger?: boolean;
};

// App factory: the server and the tests build the same app with different deps.
export async function buildApp({ db, webOrigin, logger = false }: BuildAppOptions) {
  const app = Fastify({ logger });

  await app.register(cookie);
  await app.register(cors, {
    origin: webOrigin.split(",").map((o) => o.trim()),
    credentials: true,
  });

  registerAuth(app, db);

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof HttpError) {
      return reply.status(err.statusCode).send({ error: err.message, details: err.details });
    }
    // Fastify's own errors (bad JSON, payload too large, ...) carry a 4xx status.
    const { statusCode, message } = err as { statusCode?: number; message?: string };
    if (statusCode && statusCode >= 400 && statusCode < 500) {
      return reply.status(statusCode).send({ error: message ?? "Bad request" });
    }
    req.log.error(err);
    return reply.status(500).send({ error: "Internal server error" });
  });

  app.get("/api/health", async () => ({ ok: true }));

  authRoutes(app, db);
  raceRoutes(app, db);

  return app;
}
