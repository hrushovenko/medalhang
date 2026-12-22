import { and, asc, eq, gte, lte, type SQL } from "drizzle-orm";
import { Inject, Injectable } from "@nestjs/common";
import type {
  CreateSeasonEntryInput,
  SeasonEntry,
  UpdateSeasonEntryInput,
} from "@medalhang/shared";
import type { Db } from "../../db/client.js";
import { DB } from "../../db/db.module.js";
import { raceDistances, races, seasonEntries } from "../../db/schema.js";
import { HttpError } from "../../lib/http.js";

// Every query is scoped to the user: another user's entry is "not found" (404), not
// "forbidden" (403), so ids can't be probed to learn that someone else's entry exists.
@Injectable()
export class SeasonService {
  constructor(@Inject(DB) private readonly db: Db) {}

  // Entry + its distance + its race, already in the API shape (Drizzle nests the objects).
  private selectEntries() {
    return this.db
      .select({
        id: seasonEntries.id,
        priority: seasonEntries.priority,
        targetTimeSec: seasonEntries.targetTimeSec,
        status: seasonEntries.status,
        visibility: seasonEntries.visibility,
        race: {
          id: races.id,
          slug: races.slug,
          name: races.name,
          city: races.city,
          startDate: races.startDate,
        },
        distance: {
          id: raceDistances.id,
          label: raceDistances.label,
          distanceM: raceDistances.distanceM,
        },
      })
      .from(seasonEntries)
      .innerJoin(raceDistances, eq(raceDistances.id, seasonEntries.raceDistanceId))
      .innerJoin(races, eq(races.id, raceDistances.raceId));
  }

  private async getOwn(userId: string, id: string): Promise<SeasonEntry> {
    const [entry] = await this.selectEntries()
      .where(and(eq(seasonEntries.id, id), eq(seasonEntries.userId, userId)))
      .limit(1);
    if (!entry) throw new HttpError(404, "Season entry not found");
    return entry;
  }

  async list(userId: string, year?: number): Promise<SeasonEntry[]> {
    const where: SQL[] = [eq(seasonEntries.userId, userId)];
    if (year !== undefined) {
      // Dates are YYYY-MM-DD, so a range on the indexed start_date is the year.
      where.push(gte(races.startDate, `${year}-01-01`), lte(races.startDate, `${year}-12-31`));
    }
    return this.selectEntries()
      .where(and(...where))
      .orderBy(asc(races.startDate), asc(races.name), asc(raceDistances.distanceM));
  }

  async create(userId: string, input: CreateSeasonEntryInput): Promise<SeasonEntry> {
    const [distance] = await this.db
      .select({ raceId: raceDistances.raceId })
      .from(raceDistances)
      .where(eq(raceDistances.id, input.raceDistanceId))
      .limit(1);
    if (!distance) throw new HttpError(404, "Race distance not found");

    // One distance per race. The unique (user_id, race_id) constraint decides, atomically:
    // no row back means this race (at this or another distance) is already in the season.
    const [created] = await this.db
      .insert(seasonEntries)
      .values({
        userId,
        raceId: distance.raceId,
        raceDistanceId: input.raceDistanceId,
        priority: input.priority,
        targetTimeSec: input.targetTimeSec,
        status: input.status,
        visibility: input.visibility,
      })
      .onConflictDoNothing({ target: [seasonEntries.userId, seasonEntries.raceId] })
      .returning({ id: seasonEntries.id });
    if (!created) {
      throw new HttpError(
        409,
        "This race is already in your season: you can run one distance per race",
      );
    }

    return this.getOwn(userId, created.id);
  }

  async update(userId: string, id: string, input: UpdateSeasonEntryInput): Promise<SeasonEntry> {
    // Ownership is part of the WHERE: there is no load-then-compare step to get wrong.
    const [updated] = await this.db
      .update(seasonEntries)
      .set(input)
      .where(and(eq(seasonEntries.id, id), eq(seasonEntries.userId, userId)))
      .returning({ id: seasonEntries.id });
    if (!updated) throw new HttpError(404, "Season entry not found");
    return this.getOwn(userId, id);
  }

  async remove(userId: string, id: string): Promise<void> {
    const [deleted] = await this.db
      .delete(seasonEntries)
      .where(and(eq(seasonEntries.id, id), eq(seasonEntries.userId, userId)))
      .returning({ id: seasonEntries.id });
    if (!deleted) throw new HttpError(404, "Season entry not found");
  }
}
