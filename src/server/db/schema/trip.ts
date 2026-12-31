import { sql, relations } from "drizzle-orm";
import { check, index, pgTable, primaryKey } from "drizzle-orm/pg-core";
import { destination } from "./destination";
import { days, tripBadges } from "@/validators/trip-schema";
import { tripBooking } from "./trip-booking";
import { review } from "./review";
import type { DynamicAdvertised, DynamicPricing } from "@/lib/dynamic-pricing";
import type { TicketPricing } from "@/lib/ticket-pricing";

export const trip = pgTable("trips", (c) => ({
  id: c.integer("id").primaryKey().generatedByDefaultAsIdentity(),
  slug: c.text("slug").notNull(),
  titleEn: c.text("title_en").notNull(),
  titleRu: c.text("title_ru").notNull(),
  titleTr: c.text("title_tr").notNull().default(""),
  titleDe: c.text("title_de"),
  descriptionEn: c.text("description_en").notNull(),
  descriptionRu: c.text("description_ru").notNull(),
  descriptionTr: c.text("description_tr").notNull().default(""),
  descriptionDe: c.text("description_de"),
  longDescriptionEn: c.text("long_description_en").notNull(),
  longDescriptionRu: c.text("long_description_ru").notNull(),
  longDescriptionTr: c.text("long_description_tr").notNull().default(""),
  longDescriptionDe: c.text("long_description_de"),
  /**
   * each asset consists of this format:
   * `{url}?type=video` if video
   * `{url}?type=image` if image
   */
  assetsUrls: c.text("assets_urls").array().notNull(),
  travelTime: c.time("travel_time").notNull(),
  destinationId: c
    .integer("destination_id")
    .notNull()
    .references(() => destination.id, { onDelete: "restrict" }),
  adultTripPriceInCents: c.integer("adult_trip_price_in_cents").notNull(),
  englishAdultTripPriceInCents: c.integer("english_adult_trip_price_in_cents"),
  originalAdultTripPriceInCents: c.integer(
    "original_adult_trip_price_in_cents",
  ),
  childTripPriceInCents: c
    .integer("child_trip_price_in_cents")
    .notNull()
    .default(0),
  childAge: c.text("child_age").notNull().default(""),
  infantAge: c.text("infant_age").notNull().default(""),
  isAvailable: c.boolean("is_available").notNull(),
  isFeatured: c.boolean("is_featured").notNull(),
  serviceFormat: c.text("service_format", { enum: ["group", "private"] }),
  isVip: c.boolean("is_vip").notNull().default(false),
  featuredOnHomepage: c.boolean("featured_on_homepage").notNull().default(false),
  isRecommended: c.boolean("is_recommended").notNull().default(false),
  partyPricesInCents: c.integer("party_prices_in_cents").array().notNull().default(sql`'{}'`),
  manualQuote: c.boolean("manual_quote").notNull().default(false),
  ticketPricing: c.jsonb("ticket_pricing").$type<TicketPricing>(),
  pricingSystem: c.text("pricing_system", { enum: ["legacy", "dynamic_v2"] }).notNull().default("legacy"),
  legacyPricingSaved: c.boolean("legacy_pricing_saved").notNull().default(true),
  dynamicPricing: c.jsonb("dynamic_pricing").$type<DynamicPricing>(),
  dynamicPricingDraft: c.jsonb("dynamic_pricing_draft").$type<DynamicPricing>(),
  dynamicAdvertised: c.jsonb("dynamic_advertised").$type<NonNullable<DynamicAdvertised>>(),
  pricingRevision: c.uuid("pricing_revision"),
  badge: c.text("badge", { enum: tripBadges }),
  isConfirmationRequired: c
    .boolean("is_confirmation_required")
    .notNull()
    .default(false),
  duration: c.text("duration").notNull(),
  sizeOfTrip: c.text("size_of_trip").notNull().default(""),
  // tour information
  pickupPointEn: c.text("pickup_point_en"),
  pickupPointRu: c.text("pickup_point_ru"),
  pickupPointTr: c.text("pickup_point_tr"),
  pickupPointDe: c.text("pickup_point_de"),
  placeOfReturnEn: c.text("place_of_return_en"),
  placeOfReturnRu: c.text("place_of_return_ru"),
  placeOfReturnTr: c.text("place_of_return_tr"),
  placeOfReturnDe: c.text("place_of_return_de"),
  //
  availableDays: c
    .text("available_days", {
      enum: days,
    })
    .array()
    .notNull(),
  createdAt: c
    .timestamp("created_at", { withTimezone: true })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  updatedAt: c
    .timestamp("updated_at", { withTimezone: true })
    .$onUpdate(() => new Date()),
}), (t) => [
  check("trips_pricing_system_check", sql`${t.pricingSystem} in ('legacy', 'dynamic_v2')`),
]);

export const tripPickupArea = pgTable("trip_pickup_areas", (c) => ({
  tripId: c.integer("trip_id").notNull().references(() => trip.id, { onDelete: "cascade" }),
  destinationId: c.integer("destination_id").notNull().references(() => destination.id, { onDelete: "cascade" }),
  usdCents: c.integer("usd_cents").notNull(),
  eurCents: c.integer("eur_cents").notNull(),
}), (t) => [
  primaryKey({ columns: [t.tripId, t.destinationId] }),
  index("trip_pickup_dest_idx").on(t.destinationId, t.tripId),
  check("trip_pickup_areas_usd_cents_check", sql`${t.usdCents} between 0 and 1000000`),
  check("trip_pickup_areas_eur_cents_check", sql`${t.eurCents} between 0 and 1000000`),
]);

export const tripPickupAreaRelations = relations(tripPickupArea, ({ one }) => ({
  trip: one(trip, { fields: [tripPickupArea.tripId], references: [trip.id] }),
  destination: one(destination, { fields: [tripPickupArea.destinationId], references: [destination.id] }),
}));

export const tripFeature = pgTable("trip_features", (c) => ({
  id: c.integer("id").primaryKey().generatedByDefaultAsIdentity(),
  contentEn: c.text("content_en").notNull(),
  contentRu: c.text("content_ru").notNull(),
  contentDe: c.text("content_de"),
}));

export const tripToFeature = pgTable(
  "trip_to_feature",
  (c) => ({
    tripId: c
      .integer("trip_id")
      .notNull()
      .references(() => trip.id, { onDelete: "cascade" }),
    featureId: c
      .integer("feature_id")
      .notNull()
      .references(() => tripFeature.id, { onDelete: "cascade" }),
  }),
  (t) => [primaryKey({ columns: [t.tripId, t.featureId] })],
);

export const tripType = pgTable("trip_type", (c) => ({
  id: c.integer("id").primaryKey().generatedByDefaultAsIdentity(),
  nameEn: c.text("name_en").notNull(),
  nameRu: c.text("name_ru").notNull(),
  nameDe: c.text("name_de"),
}));

export const tripToTripType = pgTable(
  "trip_to_trip_type",
  (c) => ({
    tripId: c
      .integer("trip_id")
      .notNull()
      .references(() => trip.id, { onDelete: "cascade" }),
    tripTypeId: c
      .integer("trip_type_id")
      .notNull()
      .references(() => tripType.id, { onDelete: "cascade" }),
  }),
  (t) => [primaryKey({ columns: [t.tripId, t.tripTypeId] })],
);

// ======================== relations ========================
export const tripRelations = relations(trip, ({ many, one }) => ({
  bookings: many(tripBooking),
  features: many(tripToFeature),
  tripTypes: many(tripToTripType),
  reviews: many(review),
  pickupAreas: many(tripPickupArea),
  destination: one(destination, {
    fields: [trip.destinationId],
    references: [destination.id],
  }),
}));

export const tripToFeatureRelations = relations(tripToFeature, ({ one }) => ({
  feature: one(tripFeature, {
    fields: [tripToFeature.featureId],
    references: [tripFeature.id],
  }),
  trip: one(trip, {
    fields: [tripToFeature.tripId],
    references: [trip.id],
  }),
}));

export const tripToTripTypeRelations = relations(tripToTripType, ({ one }) => ({
  tripType: one(tripType, {
    fields: [tripToTripType.tripTypeId],
    references: [tripType.id],
  }),
  trip: one(trip, {
    fields: [tripToTripType.tripId],
    references: [trip.id],
  }),
}));
