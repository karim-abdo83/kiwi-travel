import { dahabTrips } from "./dahab";
import { hurghadaTrips } from "./hurghada";
import { sharmTrips } from "./sharm";
import type { TripSeoContent, TripSeoMap } from "./types";

export type { TripSeoContent } from "./types";

/** RU only for now: the other locales keep the content of the database. */
const TRIP_SEO_RU: TripSeoMap = { ...sharmTrips, ...hurghadaTrips, ...dahabTrips };

/** `price`: advertised price, already formatted ("$45"). */
export function getTripSeo(slug: string, locale: string, price: string): TripSeoContent | undefined {
  const content = locale === "ru" ? TRIP_SEO_RU[slug] : undefined;
  if (!content) return undefined;
  return {
    ...content,
    title: content.title.replaceAll("{price}", price),
    description: content.description.replaceAll("{price}", price),
  };
}
