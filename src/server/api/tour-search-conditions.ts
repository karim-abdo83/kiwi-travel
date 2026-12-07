import { privateToursEnabled } from "@/lib/private-tours";
import { parseTourSearch, type TourSearchFormat } from "@/lib/tour-search";
import { country, destination, trip } from "@/server/db/schema";
import { and, eq, or, sql, type SQLWrapper } from "drizzle-orm";

// PostgreSQL's C locale folds ASCII only. Fold the catalog alphabets
// explicitly before lower() so previews and production match the same terms.
const upper = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯÄÖÜẞÇĞİŞ";
const lower = "абвгдеёжзийклмнопрстуфхцчшщъыьэюяäöüßçğiş";

export function matchesTourSearch(text: string, columns: SQLWrapper[]) {
  return or(...columns.map((column) =>
    sql`strpos(regexp_replace(lower(translate(coalesce(${column}, ''), ${upper}, ${lower})), '[[:space:]‐‑‒–—−-]+', '', 'g'), ${text}) > 0`
  ));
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
    format === "group" ? eq(trip.serviceFormat, "group")
      : format === "private-vip" ? or(eq(trip.serviceFormat, "private"), eq(trip.isVip, true))
      : undefined,
    parsed.text ? matchesTourSearch(parsed.text, columns) : undefined,
  );
}
