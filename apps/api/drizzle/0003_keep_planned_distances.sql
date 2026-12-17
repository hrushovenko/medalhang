ALTER TABLE "season_entries" DROP CONSTRAINT "season_entries_distance_race_fk";
--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_distance_race_fk" FOREIGN KEY ("race_distance_id","race_id") REFERENCES "public"."race_distances"("id","race_id") ON DELETE restrict ON UPDATE no action;