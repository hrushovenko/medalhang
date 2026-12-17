-- One distance per race: a runner enters a race at one distance only.
-- Edited by hand after drizzle-kit generate: existing rows need race_id filled in before
-- NOT NULL, and the unique (id, race_id) on race_distances must exist before the
-- composite foreign key that points at it.

-- 1. Target of the composite foreign key.
ALTER TABLE "race_distances" ADD CONSTRAINT "race_distances_id_race_uq" UNIQUE("id","race_id");--> statement-breakpoint

-- 2. race_id, filled in from each entry's distance.
ALTER TABLE "season_entries" ADD COLUMN "race_id" uuid;--> statement-breakpoint
UPDATE "season_entries" AS s SET "race_id" = d."race_id" FROM "race_distances" AS d WHERE d."id" = s."race_distance_id";--> statement-breakpoint

-- 3. Before the season planner shipped, a user could hold several distances of one race.
--    Keep the oldest entry per user and race (ties broken by id), drop the rest.
DELETE FROM "season_entries" AS s USING "season_entries" AS o
  WHERE s."user_id" = o."user_id" AND s."race_id" = o."race_id"
    AND (o."created_at", o."id") < (s."created_at", s."id");--> statement-breakpoint

ALTER TABLE "season_entries" ALTER COLUMN "race_id" SET NOT NULL;--> statement-breakpoint

-- 4. Swap the constraints: per-distance rule and plain FK out, per-race rule and composite FK in.
ALTER TABLE "season_entries" DROP CONSTRAINT "season_entries_user_distance_uq";--> statement-breakpoint
ALTER TABLE "season_entries" DROP CONSTRAINT "season_entries_race_distance_id_race_distances_id_fk";--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_distance_race_fk" FOREIGN KEY ("race_distance_id","race_id") REFERENCES "public"."race_distances"("id","race_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_user_race_uq" UNIQUE("user_id","race_id");
