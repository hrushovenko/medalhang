import { entryStatusSchema, prioritySchema, visibilitySchema } from "@medalhang/shared";
import { sql } from "drizzle-orm";
import {
  check,
  date,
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
  (t) => [index("race_distances_race_id_idx").on(t.raceId)],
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
    raceDistanceId: uuid("race_distance_id")
      .notNull()
      .references(() => raceDistances.id, { onDelete: "cascade" }),
    priority: priorityEnum("priority").notNull(),
    targetTimeSec: integer("target_time_sec"),
    status: entryStatusEnum("status").notNull().default("planned"),
    visibility: visibilityEnum("visibility").notNull().default("private"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // One entry per user per distance. Enforced by the DB, so two concurrent requests
    // can't both insert (a SELECT-then-INSERT check in code would race).
    // Its leading column also serves "WHERE user_id = ?" lookups.
    unique("season_entries_user_distance_uq").on(t.userId, t.raceDistanceId),
    check("season_entries_target_time_positive", sql`${t.targetTimeSec} > 0`),
  ],
);

// Next tables (see docs/ROADMAP.md): results, follows, clubs, club_members
