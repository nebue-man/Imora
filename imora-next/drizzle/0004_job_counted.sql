ALTER TABLE "bookings" ADD COLUMN "job_counted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Bookings done before this column existed: attaching a Member afterwards moved updated_at past done_at.
UPDATE "bookings" SET "job_counted" = true WHERE "state" = 'done' AND "member_id" IS NOT NULL AND "updated_at" <= "done_at";
