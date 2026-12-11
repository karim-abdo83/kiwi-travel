ALTER TABLE "trips" ADD COLUMN "ticket_pricing" jsonb;
--> statement-breakpoint
ALTER TABLE "trip_bookings" ADD COLUMN "ticket_price_snapshot" jsonb;
