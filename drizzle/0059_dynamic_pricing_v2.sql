ALTER TABLE "trips"
  ADD COLUMN "pricing_system" text DEFAULT 'legacy' NOT NULL,
  ADD COLUMN "dynamic_pricing" jsonb,
  ADD COLUMN "dynamic_pricing_draft" jsonb,
  ADD COLUMN "dynamic_advertised" jsonb,
  ADD COLUMN "pricing_revision" uuid,
  ADD CONSTRAINT "trips_pricing_system_check" CHECK ("pricing_system" IN ('legacy', 'dynamic_v2'));
