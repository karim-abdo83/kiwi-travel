import { privateToursEnabled } from "@/lib/private-tours";
import { parseTourSearch, type TourSearchFormat } from "@/lib/tour-search";
import { country, destination, trip, tripToTripType, tripType } from "@/server/db/schema";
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

export function destinationHasTours(format: TourSearchFormat) {
  return sql`exists (
    select 1 from ${trip}
    where ${trip.destinationId} = ${destination.id}
      and ${and(eq(trip.isAvailable, true), tourCategoryCondition(format))}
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
    parsed.text ? matchesTourSearch(parsed.text, columns) : undefined,
  );
}
