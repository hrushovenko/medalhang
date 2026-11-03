import { and, asc, count, eq, exists, gte, ilike, inArray, lte, or, type SQL } from "drizzle-orm";
import type { CreateRaceInput, Paginated, Race, RaceQuery } from "@medalhang/shared";
import type { Db } from "../../db/client.js";
import { raceDistances, races } from "../../db/schema.js";
import { HttpError } from "../../lib/http.js";

export function slugify(name: string, year: string) {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return `${base}-${year}`;
}

export function createRaceService(db: Db) {
  async function attachDistances(rows: (typeof races.$inferSelect)[]): Promise<Race[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const dist = await db
      .select()
      .from(raceDistances)
      .where(inArray(raceDistances.raceId, ids))
      .orderBy(asc(raceDistances.distanceM));

    return rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      city: r.city,
      country: r.country,
      startDate: r.startDate,
      website: r.website,
      description: r.description,
      distances: dist
        .filter((d) => d.raceId === r.id)
        .map((d) => ({ id: d.id, label: d.label, distanceM: d.distanceM })),
    }));
  }

  return {
    async list(query: RaceQuery): Promise<Paginated<Race>> {
      const where: SQL[] = [];
      if (query.q) {
        const pattern = `%${query.q}%`;
        where.push(or(ilike(races.name, pattern), ilike(races.city, pattern))!);
      }
      if (query.city) where.push(ilike(races.city, query.city));
      if (query.from) where.push(gte(races.startDate, query.from));
      if (query.to) where.push(lte(races.startDate, query.to));

      // Race matches if at least one of its distances is within the range.
      if (query.minKm !== undefined || query.maxKm !== undefined) {
        const distWhere: SQL[] = [eq(raceDistances.raceId, races.id)];
        if (query.minKm !== undefined)
          distWhere.push(gte(raceDistances.distanceM, Math.round(query.minKm * 1000)));
        if (query.maxKm !== undefined)
          distWhere.push(lte(raceDistances.distanceM, Math.round(query.maxKm * 1000)));
        where.push(
          exists(
            db
              .select({ one: raceDistances.id })
              .from(raceDistances)
              .where(and(...distWhere)),
          ),
        );
      }

      const condition = where.length ? and(...where) : undefined;

      const [rows, totalRows] = await Promise.all([
        db
          .select()
          .from(races)
          .where(condition)
          .orderBy(asc(races.startDate), asc(races.name))
          .limit(query.limit)
          .offset((query.page - 1) * query.limit),
        db.select({ value: count() }).from(races).where(condition),
      ]);

      return {
        items: await attachDistances(rows),
        total: totalRows[0]?.value ?? 0,
        page: query.page,
        limit: query.limit,
      };
    },

    async getBySlug(slug: string): Promise<Race> {
      const rows = await db.select().from(races).where(eq(races.slug, slug)).limit(1);
      const [race] = await attachDistances(rows);
      if (!race) throw new HttpError(404, "Race not found");
      return race;
    },

    async create(input: CreateRaceInput, userId: string): Promise<Race> {
      const slug = slugify(input.name, input.startDate.slice(0, 4));

      return db.transaction(async (tx) => {
        const taken = await tx.select({ id: races.id }).from(races).where(eq(races.slug, slug));
        if (taken.length) throw new HttpError(409, "Race with this name and year already exists");

        const [race] = await tx
          .insert(races)
          .values({
            slug,
            name: input.name,
            city: input.city,
            country: input.country,
            startDate: input.startDate,
            website: input.website,
            description: input.description,
            createdBy: userId,
          })
          .returning();
        if (!race) throw new HttpError(500, "Failed to create race");

        const distances = await tx
          .insert(raceDistances)
          .values(input.distances.map((d) => ({ ...d, raceId: race.id })))
          .returning();

        return {
          id: race.id,
          slug: race.slug,
          name: race.name,
          city: race.city,
          country: race.country,
          startDate: race.startDate,
          website: race.website,
          description: race.description,
          distances: distances
            .sort((a, b) => a.distanceM - b.distanceM)
            .map((d) => ({ id: d.id, label: d.label, distanceM: d.distanceM })),
        };
      });
    },
  };
}
