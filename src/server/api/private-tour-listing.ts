import { country, destination, trip } from "@/server/db/schema";
import type { AppLocale } from "@/lib/seo/alternates";
import { and, eq, or, sql } from "drizzle-orm";

export function privateTourListingColumns(locale: AppLocale) {
  return {
    title: { en: trip.titleEn, ru: trip.titleRu, de: trip.titleDe, tr: trip.titleTr }[locale],
    city: { en: destination.nameEn, ru: destination.nameRu, de: destination.nameDe, tr: destination.nameTr }[locale],
    countryName: { en: country.nameEn, ru: country.nameRu, de: country.nameDe, tr: country.nameTr }[locale],
  };
}

export function privateTourListingCondition(locale: AppLocale, featured = false) {
  const { title, city, countryName } = privateTourListingColumns(locale);
  return and(
    eq(trip.isAvailable, true),
    or(eq(trip.serviceFormat, "private"), eq(trip.isVip, true)),
    featured ? eq(trip.featuredOnHomepage, true) : undefined,
    sql`trim(${title}) <> ''`,
    sql`trim(${city}) <> ''`,
    sql`trim(${countryName}) <> ''`,
  );
}
