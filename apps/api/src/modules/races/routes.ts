import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createRaceSchema, raceQuerySchema } from "@medalhang/shared";
import type { Db } from "../../db/client.js";
import { parse } from "../../lib/http.js";
import { requireRole } from "../../plugins/auth.js";
import { createRaceService } from "./service.js";

export function raceRoutes(app: FastifyInstance, db: Db) {
  const service = createRaceService(db);

  app.get("/api/races", async (req) => service.list(parse(raceQuerySchema, req.query)));

  app.get("/api/races/:slug", async (req) => {
    const { slug } = parse(z.object({ slug: z.string().min(1) }), req.params);
    return service.getBySlug(slug);
  });

  // For now only admins add races. Later: scrapers + "suggest a race" for users.
  app.post("/api/races", async (req, reply) => {
    const user = requireRole(req, "admin");
    const input = parse(createRaceSchema, req.body);
    const race = await service.create(input, user.id);
    return reply.status(201).send(race);
  });
}
