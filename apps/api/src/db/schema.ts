import { entryStatusSchema, prioritySchema, visibilitySchema } from "@medalhang/shared";
import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["user", "admin"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  displayName: text("display_name").notNull(),
  role: roleEnum("role").notNull().default("user"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Server-side sessions: the cookie holds only a random id.
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

export const races = pgTable(
  "races",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    city: text("city").notNull(),
    country: text("country").notNull().default("UA"),
    startDate: date("start_date").notNull(),
    website: text("website"),
    description: text("description"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("races_start_date_idx").on(t.startDate), index("races_city_idx").on(t.city)],
);

export const raceDistances = pgTable(
  "race_distances",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    raceId: uuid("race_id")
      .notNull()
      .references(() => races.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    distanceM: integer("distance_m").notNull(),
  },
  (t) => [
    index("race_distances_race_id_idx").on(t.raceId),
    // id alone is unique already; the pair is the target of season_entries' composite
    // foreign key, which Postgres only allows on a unique (or primary key) column set.
    unique("race_distances_id_race_uq").on(t.id, t.raceId),
  ],
);

// Values come from @medalhang/shared, so the DB, the Zod schemas and the types can't drift.
export const priorityEnum = pgEnum("priority", prioritySchema.options);
export const entryStatusEnum = pgEnum("entry_status", entryStatusSchema.options);
export const visibilityEnum = pgEnum("visibility", visibilitySchema.options);

// A runner's plan for one race distance. The race is reached through the distance:
// storing race_id too would allow a row whose race and distance disagree.
export const seasonEntries = pgTable(
  "season_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Both columns, tied together by the composite foreign key below: race_id is needed
    // for the one-race-one-distance rule, and the key makes it impossible for it to point
    // at a different race than the distance does.
    raceId: uuid("race_id").notNull(),
    raceDistanceId: uuid("race_distance_id").notNull(),
    priority: priorityEnum("priority").notNull(),
    targetTimeSec: integer("target_time_sec"),
    status: entryStatusEnum("status").notNull().default("planned"),
    visibility: visibilityEnum("visibility").notNull().default("private"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "season_entries_distance_race_fk",
      columns: [t.raceDistanceId, t.raceId],
      foreignColumns: [raceDistances.id, raceDistances.raceId],
    })
      // A distance in someone's season can't be deleted: editing a race must not wipe
      // runners' plans. The API checks first for a clear 409; this is the guarantee.
      .onDelete("restrict"),
    // A runner enters a race at one distance only: one entry per user per race.
    // Enforced by the DB, so two concurrent requests can't both insert (a
    // SELECT-then-INSERT check in code would race). Its leading column also serves
    // "WHERE user_id = ?" lookups.
    unique("season_entries_user_race_uq").on(t.userId, t.raceId),
    check("season_entries_target_time_positive", sql`${t.targetTimeSec} > 0`),
  ],
);

// Next tables (see docs/ROADMAP.md): results, follows, clubs, club_members
