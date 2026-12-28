CREATE TABLE "spaces" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"summary" text NOT NULL,
	"description" text NOT NULL,
	"photos" jsonb NOT NULL,
	"cover_focus" text DEFAULT 'center' NOT NULL,
	"inclusions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"hourly_price" integer NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio_packages" (
	"id" text PRIMARY KEY NOT NULL,
	"space" text NOT NULL,
	"name" text NOT NULL,
	"hours" integer NOT NULL,
	"inclusions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"price" integer NOT NULL,
	"visible" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
ALTER TABLE "studio_packages" ADD CONSTRAINT "studio_packages_space_spaces_slug_fk" FOREIGN KEY ("space") REFERENCES "public"."spaces"("slug") ON DELETE no action ON UPDATE no action;