-- Existing production trips predate V2 and retain their original pricing fields.
-- V2-only creation explicitly writes false.
ALTER TABLE "trips" ADD COLUMN "legacy_pricing_saved" boolean DEFAULT true NOT NULL;
