import "server-only";
import { cache } from "react";
import { eq, sql } from "drizzle-orm";
import { publicLocales } from "@/i18n/routing";
import { privateToursEnabled } from "@/lib/private-tours";
import { privateTourListingCondition } from "@/server/api/private-tour-listing";
import { db } from "@/server/db";
import { country, destination, trip } from "@/server/db/schema";
import { germanStaticCopy } from "./german-content";

export const privateTourCounts = cache(async () => {
  const empty = { en: 0, ru: 0, tr: 0, de: 0 };
  if (!privateToursEnabled) return empty;
  const count = (locale: keyof typeof empty) =>
    sql<number>`count(*) filter (where ${privateTourListingCondition(locale)})`.mapWith(Number);
  const [counts] = await db.select({
    en: count("en"), ru: count("ru"), tr: count("tr"), de: count("de"),
  }).from(trip)
    .innerJoin(destination, eq(trip.destinationId, destination.id))
    .innerJoin(country, eq(destination.countryId, country.id));
  return counts ?? empty;
});

export async function privateTourIndexLocales() {
  const counts = await privateTourCounts();
  return publicLocales.filter((locale) =>
    counts[locale] >= 3 && (locale !== "de" || germanStaticCopy("/private-tours")),
  );
}
