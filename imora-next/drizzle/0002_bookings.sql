CREATE TABLE "bookings" (
	"id" serial PRIMARY KEY NOT NULL,
	"ref" text NOT NULL,
	"source" text NOT NULL,
	"state" text DEFAULT 'requested' NOT NULL,
	"member_id" text,
	"phone" text,
	"customer_name" text DEFAULT '' NOT NULL,
	"items" jsonb NOT NULL,
	"total" integer NOT NULL,
	"closed_automatically" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"done_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "bookings_ref_unique" UNIQUE("ref")
);
--> statement-breakpoint
ALTER TABLE "points_entries" ADD COLUMN "booking_id" integer;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bookings_state" ON "bookings" USING btree ("state","updated_at");--> statement-breakpoint
CREATE INDEX "bookings_member" ON "bookings" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "bookings_phone" ON "bookings" USING btree ("phone");--> statement-breakpoint
ALTER TABLE "points_entries" ADD CONSTRAINT "points_entries_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "points_entries_one_per_job" ON "points_entries" USING btree ("booking_id") WHERE "points_entries"."kind" = 'job';