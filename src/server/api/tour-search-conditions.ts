import { alias } from "drizzle-orm/pg-core";
import { privateToursEnabled } from "@/lib/private-tours";
import { parseTourSearch, type TourSearchFormat } from "@/lib/tour-search";
import { country, destination, trip, tripToTripType, tripType, tripPickupArea } from "@/server/db/schema";
import { and, eq, isNull, or, sql, type SQLWrapper } from "drizzle-orm";

// PostgreSQL's C locale folds ASCII only. Fold the catalog alphabets
// explicitly before lower() so previews and production match the same terms.
const upper = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯÄÖÜẞÇĞİŞ";
const lower = "абвгдеёжзийклмнопрстуфхцчшщъыьэюяäöüßçğiş";

// Match common spellings even when the catalog translation is missing or declined.
const placeAliases: ReadonlyMap<string, string> = new Map([
  ["шармэльшейх", "sharmelsheikh"],
  ["scharm", "sharm"],
  ["scharmelscheich", "sharmelsheikh"],
  ["анталия", "antalya"],
  ["ägypten", "egypt"],
  ["türkei", "türkiye"],
]);

export function matchesTourSearch(text: string, columns: SQLWrapper[]) {
  const alias = placeAliases.get(text);
  return or(...columns.map((column) => {
    const normalized = sql`regexp_replace(lower(translate(coalesce(${column}, ''), ${upper}, ${lower})), '[[:space:]‐‑‒–—−-]+', '', 'g')`;
    return or(
      sql`strpos(${normalized}, ${text}) > 0`,
      alias ? sql`strpos(${normalized}, ${alias}) > 0` : undefined,
    );
  }));
}

export function tourCategoryCondition(format: TourSearchFormat) {
  if (format === "group") {
    return or(
      eq(trip.serviceFormat, "group"),
      and(isNull(trip.serviceFormat), sql`exists (
        select 1 from ${tripToTripType}
        join ${tripType} on ${tripType.id} = ${tripToTripType.tripTypeId}
        where ${tripToTripType.tripId} = ${trip.id}
          and lower(trim(${tripType.nameEn})) = 'group'
      )`),
    );
  }
  if (format === "private-vip") {
    return or(eq(trip.serviceFormat, "private"), eq(trip.isVip, true));
  }
}

export function matchesPickupDestination(destinationId: SQLWrapper | number) {
  return and(tourCategoryCondition("private-vip"), eq(trip.isAvailable, true), sql`exists (
    select 1 from ${tripPickupArea}
    where ${tripPickupArea.tripId} = ${trip.id} and ${tripPickupArea.destinationId} = ${destinationId}
  )`);
}

const pickupDestination = alias(destination, "pickup_destination");
const pickupCountry = alias(country, "pickup_country");

function matchesPickupSearch(text: string) {
  return and(tourCategoryCondition("private-vip"), sql`exists (
    select 1 from ${tripPickupArea}
    join ${destination} as "pickup_destination" on ${pickupDestination.id} = ${tripPickupArea.destinationId}
    join ${country} as "pickup_country" on ${pickupCountry.id} = ${pickupDestination.countryId}
    where ${tripPickupArea.tripId} = ${trip.id}
      and ${matchesTourSearch(text, [
        pickupDestination.nameEn, pickupDestination.nameRu, pickupDestination.nameDe, pickupDestination.nameTr,
        pickupDestination.slug, pickupCountry.nameEn, pickupCountry.nameRu, pickupCountry.nameDe, pickupCountry.nameTr,
      ])}
  )`);
}

export function destinationHasTours(format: TourSearchFormat) {
  return sql`exists (
    select 1 from ${trip}
    where ${or(eq(trip.destinationId, destination.id),
      privateToursEnabled && format === "private-vip" ? matchesPickupDestination(destination.id) : undefined)}
      and ${and(eq(trip.isAvailable, true), tourCategoryCondition(format))}
  )`;
}

/** The destination has at least one published tour, its own or through Additional Pickup Areas. */
export function destinationHasPublishedTours() {
  return sql`exists (
    select 1 from ${trip}
    where ${and(eq(trip.isAvailable, true), or(eq(trip.destinationId, destination.id),
      privateToursEnabled ? matchesPickupDestination(destination.id) : undefined))}
  )`;
}

export function tourSearchConditions(search = "", selected?: TourSearchFormat) {
  const parsed = parseTourSearch(search, selected);
  const format = privateToursEnabled ? parsed.format : "all";
  const columns = [
    trip.titleEn, trip.titleRu, trip.titleDe, trip.titleTr,
    destination.nameEn, destination.nameRu, destination.nameDe, destination.nameTr,
    country.nameEn, country.nameRu, country.nameDe, country.nameTr,
    trip.slug, destination.slug,
  ];
  return and(
    eq(trip.isAvailable, true),
    tourCategoryCondition(format),
    parsed.text ? or(matchesTourSearch(parsed.text, columns),
      privateToursEnabled && format !== "group" ? matchesPickupSearch(parsed.text) : undefined) : undefined,
  );
}
