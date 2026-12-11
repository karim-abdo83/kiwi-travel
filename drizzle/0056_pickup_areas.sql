CREATE TABLE "trip_pickup_areas" (
  "trip_id" integer NOT NULL REFERENCES "trips" ("id") ON DELETE CASCADE,
  "destination_id" integer NOT NULL REFERENCES "destinations" ("id") ON DELETE CASCADE,
  "usd_cents" integer NOT NULL CHECK ("usd_cents" BETWEEN 0 AND 1000000),
  "eur_cents" integer NOT NULL CHECK ("eur_cents" BETWEEN 0 AND 1000000),
  PRIMARY KEY ("trip_id", "destination_id")
);
--> statement-breakpoint
CREATE INDEX "trip_pickup_dest_idx" ON "trip_pickup_areas" ("destination_id", "trip_id");
--> statement-breakpoint
ALTER TABLE "trip_bookings" ADD COLUMN "pickup_snapshot" jsonb;
