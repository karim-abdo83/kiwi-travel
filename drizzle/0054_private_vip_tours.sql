ALTER TABLE "trips"
  ADD COLUMN "service_format" text CHECK ("service_format" IN ('group', 'private')),
  ADD COLUMN "is_vip" boolean DEFAULT false NOT NULL,
  ADD COLUMN "featured_on_homepage" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "trips"
  ADD COLUMN "party_prices_in_cents" integer[] DEFAULT '{}' NOT NULL,
  ADD COLUMN "manual_quote" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "trip_bookings" ADD COLUMN "total_price_in_cents" integer;
