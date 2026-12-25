CREATE TABLE "reward_levels" (
	"id" serial PRIMARY KEY NOT NULL,
	"points" integer NOT NULL,
	"percent" integer NOT NULL,
	"max_off" integer NOT NULL,
	CONSTRAINT "reward_levels_points_unique" UNIQUE("points")
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "reward" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "points_entries_one_per_reward" ON "points_entries" USING btree ("booking_id") WHERE "points_entries"."kind" = 'reward';--> statement-breakpoint
-- The starting Rewards (placeholders). The Shop owner changes them in /admin.
INSERT INTO "reward_levels" ("points", "percent", "max_off") VALUES (10, 15, 25000), (20, 25, 25000);
