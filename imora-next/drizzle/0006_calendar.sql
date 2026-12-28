CREATE TABLE "closed_days" (
	"day" date PRIMARY KEY NOT NULL,
	"note" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "opening_hours" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"opens" integer NOT NULL,
	"closes" integer NOT NULL,
	CONSTRAINT "opening_hours_one_row" CHECK ("opening_hours"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "slots" (
	"id" serial PRIMARY KEY NOT NULL,
	"space" text NOT NULL,
	"day" date NOT NULL,
	"start_hour" integer NOT NULL,
	"end_hour" integer NOT NULL,
	"state" text NOT NULL,
	"customer_name" text DEFAULT '' NOT NULL,
	"phone" text,
	"note" text DEFAULT '' NOT NULL,
	CONSTRAINT "slots_hours" CHECK ("slots"."start_hour" >= 0 and "slots"."end_hour" > "slots"."start_hour" and "slots"."end_hour" <= 24)
);
--> statement-breakpoint
ALTER TABLE "slots" ADD CONSTRAINT "slots_space_spaces_slug_fk" FOREIGN KEY ("space") REFERENCES "public"."spaces"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- By hand from here on: Drizzle can't express these.
INSERT INTO "opening_hours" ("opens", "closes") VALUES (8, 20);--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
-- Nothing in the same Space may overlap.
ALTER TABLE "slots" ADD CONSTRAINT "slots_no_overlap" EXCLUDE USING gist ("space" WITH =, "day" WITH =, int4range("start_hour", "end_hour") WITH &&);--> statement-breakpoint
-- Customers also need 30 minutes in between. Hires start on the hour, so that is one more hour.
ALTER TABLE "slots" ADD CONSTRAINT "slots_customer_gap" EXCLUDE USING gist ("space" WITH =, "day" WITH =, int4range("start_hour", "end_hour" + 1) WITH &&) WHERE ("state" <> 'blocked');
