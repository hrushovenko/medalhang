CREATE TYPE "public"."entry_status" AS ENUM('planned', 'registered', 'done', 'dns');--> statement-breakpoint
CREATE TYPE "public"."priority" AS ENUM('A', 'B', 'C');--> statement-breakpoint
CREATE TYPE "public"."visibility" AS ENUM('public', 'friends', 'private');--> statement-breakpoint
CREATE TABLE "season_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"race_distance_id" uuid NOT NULL,
	"priority" "priority" NOT NULL,
	"target_time_sec" integer,
	"status" "entry_status" DEFAULT 'planned' NOT NULL,
	"visibility" "visibility" DEFAULT 'private' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "season_entries_user_distance_uq" UNIQUE("user_id","race_distance_id"),
	CONSTRAINT "season_entries_target_time_positive" CHECK ("season_entries"."target_time_sec" > 0)
);
--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_race_distance_id_race_distances_id_fk" FOREIGN KEY ("race_distance_id") REFERENCES "public"."race_distances"("id") ON DELETE cascade ON UPDATE no action;