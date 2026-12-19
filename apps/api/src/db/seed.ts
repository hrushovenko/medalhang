// Demo data for local development and e2e tests.
// Races here are placeholders, not a real calendar: replace with real data later.
import bcrypt from "bcryptjs";
import { and, asc, eq, inArray } from "drizzle-orm";
import { fileURLToPath } from "node:url";
import { createDb } from "./client.js";
import { races, seasonEntries, users } from "./schema.js";
import { RaceService } from "../modules/races/races.service.js";

export const ADMIN_EMAIL = "admin@medalhang.local";
export const ADMIN_PASSWORD = "admin12345";

function inDays(days: number) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

const demoRaces = [
  {
    name: "Demo Kyiv Half Marathon",
    city: "Kyiv",
    startDate: inDays(30),
    distances: [
      { label: "5K", distanceM: 5000 },
      { label: "10K", distanceM: 10000 },
      { label: "Half marathon", distanceM: 21097 },
    ],
  },
  {
    name: "Demo Lviv Marathon",
    city: "Lviv",
    startDate: inDays(75),
    distances: [
      { label: "10K", distanceM: 10000 },
      { label: "Marathon", distanceM: 42195 },
    ],
  },
  {
    name: "Demo Carpathian Trail",
    city: "Yaremche",
    startDate: inDays(120),
    distances: [
      { label: "Trail 25K", distanceM: 25000 },
      { label: "Trail 50K", distanceM: 50000 },
    ],
  },
  {
    name: "Demo Odesa Night Run",
    city: "Odesa",
    startDate: inDays(45),
    distances: [{ label: "10K", distanceM: 10000 }],
  },
];

export async function runSeed(databaseUrl: string) {
  const { db, pool } = createDb(databaseUrl);
  try {
    let admin = await db.query.users.findFirst({ where: eq(users.email, ADMIN_EMAIL) });
    if (!admin) {
      [admin] = await db
        .insert(users)
        .values({
          email: ADMIN_EMAIL,
          passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10),
          displayName: "Admin",
          role: "admin",
        })
        .returning();
    }

    // Idempotency is keyed by name, not slug: dates are relative to today and the slug
    // contains the year, so a re-seed after the year rolls over would create a new slug
    // and duplicate every demo race. One demo race per name, whatever its date.
    // Only races created by the seed admin count: never touch races added through the app.
    const existing = await db
      .select({ id: races.id, name: races.name })
      .from(races)
      .where(
        and(
          eq(races.createdBy, admin!.id),
          inArray(
            races.name,
            demoRaces.map((r) => r.name),
          ),
        ),
      )
      .orderBy(asc(races.createdAt));

    const raceService = new RaceService(db);
    for (const race of demoRaces) {
      const [keep, ...duplicates] = existing.filter((r) => r.name === race.name);
      if (!keep) {
        await raceService.create({ ...race, country: "UA" }, admin!.id);
        continue;
      }
      // Clean up duplicates left by older versions of this seed (their distances cascade).
      // A duplicate that a runner has in their season stays: the season entry's foreign
      // key is ON DELETE RESTRICT, and nobody's plan should vanish because of a re-seed.
      if (duplicates.length) {
        const planned = new Set(
          (
            await db
              .selectDistinct({ raceId: seasonEntries.raceId })
              .from(seasonEntries)
              .where(
                inArray(
                  seasonEntries.raceId,
                  duplicates.map((r) => r.id),
                ),
              )
          ).map((e) => e.raceId),
        );
        const removable = duplicates.filter((r) => !planned.has(r.id));
        if (removable.length) {
          await db.delete(races).where(
            inArray(
              races.id,
              removable.map((r) => r.id),
            ),
          );
          console.log(`Removed ${removable.length} duplicate(s) of "${race.name}"`);
        }
        if (planned.size) {
          console.log(`Kept ${planned.size} duplicate(s) of "${race.name}": in runners' seasons`);
        }
      }
      // Keep demo races upcoming: move the date forward on every seed.
      // The slug keeps its original year; it is only an identifier.
      await db.update(races).set({ startDate: race.startDate }).where(eq(races.id, keep.id));
    }
  } finally {
    await pool.end();
  }
}

// Run directly: pnpm db:seed
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  await runSeed(url);
  console.log(`Seeded. Admin login: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
}
