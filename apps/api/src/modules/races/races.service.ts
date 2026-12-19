import {
  and,
  asc,
  count,
  eq,
  exists,
  gte,
  ilike,
  inArray,
  like,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { Inject, Injectable } from "@nestjs/common";
import type {
  CreateRaceInput,
  Paginated,
  PublicUser,
  Race,
  RaceQuery,
  UpdateRaceInput,
} from "@medalhang/shared";
import type { Db } from "../../db/client.js";
import { DB } from "../../db/db.module.js";
import { raceDistances, races, seasonEntries } from "../../db/schema.js";
import { HttpError } from "../../lib/http.js";

export function slugify(name: string, year: string) {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return `${base}-${year}`;
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// A plain class: Nest injects it into the controller, and seed.ts creates it with
// `new RaceService(db)` outside Nest.
@Injectable()
export class RaceService {
  constructor(@Inject(DB) private readonly db: Db) {}

  private async attachDistances(rows: (typeof races.$inferSelect)[]): Promise<Race[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const dist = await this.db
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
      createdBy: r.createdBy,
      distances: dist
        .filter((d) => d.raceId === r.id)
        .map((d) => ({ id: d.id, label: d.label, distanceM: d.distanceM })),
    }));
  }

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
          this.db
            .select({ one: raceDistances.id })
            .from(raceDistances)
            .where(and(...distWhere)),
        ),
      );
    }

    const condition = where.length ? and(...where) : undefined;

    const [rows, totalRows] = await Promise.all([
      this.db
        .select()
        .from(races)
        .where(condition)
        .orderBy(asc(races.startDate), asc(races.name))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit),
      this.db.select({ value: count() }).from(races).where(condition),
    ]);

    return {
      items: await this.attachDistances(rows),
      total: totalRows[0]?.value ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async getBySlug(slug: string): Promise<Race> {
    const rows = await this.db.select().from(races).where(eq(races.slug, slug)).limit(1);
    const [race] = await this.attachDistances(rows);
    if (!race) throw new HttpError(404, "Race not found");
    return race;
  }

  private async getById(id: string): Promise<Race> {
    const rows = await this.db.select().from(races).where(eq(races.id, id)).limit(1);
    const [race] = await this.attachDistances(rows);
    if (!race) throw new HttpError(404, "Race not found");
    return race;
  }

  // A duplicate is the same name (case aside) in the same year. Not the slug: a race keeps
  // its slug when it is renamed or moved to another date, so slugs say nothing about
  // which names are taken now.
  private async assertNoTwin(tx: Tx, name: string, startDate: string, exceptId?: string) {
    const year = startDate.slice(0, 4);
    const where: SQL[] = [
      sql`lower(${races.name}) = lower(${name})`,
      gte(races.startDate, `${year}-01-01`),
      lte(races.startDate, `${year}-12-31`),
    ];
    if (exceptId) where.push(ne(races.id, exceptId));
    const [twin] = await tx
      .select({ id: races.id })
      .from(races)
      .where(and(...where))
      .limit(1);
    if (twin) throw new HttpError(409, "Race with this name and year already exists");
  }

  // The slug from name and year, or with -2, -3… when a renamed race still holds it.
  private async freeSlug(tx: Tx, name: string, year: string): Promise<string> {
    const base = slugify(name, year);
    const taken = new Set(
      (
        await tx
          .select({ slug: races.slug })
          .from(races)
          .where(or(eq(races.slug, base), like(races.slug, `${base}-%`)))
      ).map((r) => r.slug),
    );
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    return slug;
  }

  async create(input: CreateRaceInput, userId: string): Promise<Race> {
    try {
      return await this.insertRace(input, userId);
    } catch (e) {
      // Two requests picked the same free slug at once: the unique index refused one.
      if (pgCode(e) === "23505")
        throw new HttpError(409, "Race with this name and year already exists");
      throw e;
    }
  }

  private insertRace(input: CreateRaceInput, userId: string): Promise<Race> {
    return this.db.transaction(async (tx) => {
      await this.assertNoTwin(tx, input.name, input.startDate);
      const slug = await this.freeSlug(tx, input.name, input.startDate.slice(0, 4));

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
        createdBy: race.createdBy,
        distances: distances
          .sort((a, b) => a.distanceM - b.distanceM)
          .map((d) => ({ id: d.id, label: d.label, distanceM: d.distanceM })),
      };
    });
  }

  // Replaces the whole race in one transaction: if any step is refused, nothing changes.
  // The slug stays as it was, so links keep working after a rename or a new date.
  async update(id: string, input: UpdateRaceInput, user: PublicUser): Promise<Race> {
    await this.db.transaction(async (tx) => {
      // FOR UPDATE: two edits of the same race run one after the other.
      const [race] = await tx.select().from(races).where(eq(races.id, id)).for("update").limit(1);
      if (!race) throw new HttpError(404, "Race not found");
      // Races are public, so 403 (not 404) gives nothing away.
      if (user.role !== "admin" && race.createdBy !== user.id) {
        throw new HttpError(403, "Only the person who added this race can edit it");
      }
      // Only when the name or the year changes: a race that already shares its name and
      // year with another one (older data) must still be editable.
      const renamed = input.name.toLowerCase() !== race.name.toLowerCase();
      const movedYear = input.startDate.slice(0, 4) !== race.startDate.slice(0, 4);
      if (renamed || movedYear) await this.assertNoTwin(tx, input.name, input.startDate, id);

      const current = await tx
        .select({ id: raceDistances.id, label: raceDistances.label })
        .from(raceDistances)
        .where(eq(raceDistances.raceId, id));
      const currentIds = new Set(current.map((d) => d.id));
      if (input.distances.some((d) => d.id !== undefined && !currentIds.has(d.id))) {
        throw new HttpError(400, "A distance doesn't belong to this race");
      }

      const kept = new Set(input.distances.flatMap((d) => (d.id ? [d.id] : [])));
      const removedIds = current.filter((d) => !kept.has(d.id)).map((d) => d.id);
      if (removedIds.length > 0) {
        // A clear message first. The RESTRICT foreign key is the guarantee if an entry
        // appears between this check and the delete.
        const used = await tx
          .select({ label: raceDistances.label, runners: count() })
          .from(seasonEntries)
          .innerJoin(raceDistances, eq(raceDistances.id, seasonEntries.raceDistanceId))
          .where(inArray(seasonEntries.raceDistanceId, removedIds))
          .groupBy(raceDistances.id, raceDistances.label);
        const [first] = used;
        if (first) {
          const who =
            first.runners === 1 ? "1 runner's season" : `${first.runners} runners' seasons`;
          throw new HttpError(
            409,
            `${first.label} is in ${who}, so it can't be removed. You can rename it or change its length.`,
          );
        }
        try {
          await tx.delete(raceDistances).where(inArray(raceDistances.id, removedIds));
        } catch (e) {
          if (pgCode(e) === "23503") {
            throw new HttpError(
              409,
              "A distance was just added to someone's season, so it can't be removed",
            );
          }
          throw e;
        }
      }

      for (const d of input.distances) {
        if (d.id) {
          await tx
            .update(raceDistances)
            .set({ label: d.label, distanceM: d.distanceM })
            .where(and(eq(raceDistances.id, d.id), eq(raceDistances.raceId, id)));
        }
      }
      const added = input.distances.filter((d) => !d.id);
      if (added.length > 0) {
        await tx
          .insert(raceDistances)
          .values(added.map((d) => ({ label: d.label, distanceM: d.distanceM, raceId: id })));
      }

      await tx
        .update(races)
        .set({
          name: input.name,
          city: input.city,
          country: input.country,
          startDate: input.startDate,
          // PUT replaces the race: a field left out is cleared.
          website: input.website ?? null,
          description: input.description ?? null,
        })
        .where(eq(races.id, id));
    });
    return this.getById(id);
  }
}

// The Postgres error code (23503 foreign_key_violation, 23505 unique_violation).
// Drizzle wraps the driver error in `cause`.
function pgCode(e: unknown): unknown {
  return e instanceof Error ? (e.cause as { code?: unknown } | undefined)?.code : undefined;
}
