ALTER TABLE "slots" ADD COLUMN "booking_id" integer;--> statement-breakpoint
ALTER TABLE "slots" ADD COLUMN "slot_no" integer;--> statement-breakpoint
ALTER TABLE "slots" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "slots" ADD CONSTRAINT "slots_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "slots_booking" ON "slots" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "slots_day" ON "slots" USING btree ("day");--> statement-breakpoint
-- By hand from here on, as in 0006: a freed Slot no longer takes any time.
ALTER TABLE "slots" DROP CONSTRAINT "slots_no_overlap";--> statement-breakpoint
ALTER TABLE "slots" DROP CONSTRAINT "slots_customer_gap";--> statement-breakpoint
ALTER TABLE "slots" ADD CONSTRAINT "slots_no_overlap" EXCLUDE USING gist ("space" WITH =, "day" WITH =, int4range("start_hour", "end_hour") WITH &&) WHERE ("state" <> 'freed');--> statement-breakpoint
ALTER TABLE "slots" ADD CONSTRAINT "slots_customer_gap" EXCLUDE USING gist ("space" WITH =, "day" WITH =, int4range("start_hour", "end_hour" + 1) WITH &&) WHERE ("state" NOT IN ('blocked', 'freed'));
