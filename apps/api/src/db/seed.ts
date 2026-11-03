// Demo data for local development and e2e tests.
// Races here are placeholders, not a real calendar: replace with real data later.
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { createDb } from "./client.js";
import { users } from "./schema.js";
import { createRaceService } from "../modules/races/service.js";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const { db, pool } = createDb(url);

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

  const races = createRaceService(db);
  for (const race of demoRaces) {
    try {
      await races.create({ ...race, country: "UA" }, admin!.id);
    } catch {
      // Already seeded: slug conflict. Seeding stays idempotent.
    }
  }
  console.log(`Seeded. Admin login: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
} finally {
  await pool.end();
}
