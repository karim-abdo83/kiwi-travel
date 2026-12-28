import { formatPrice, resolveCardPrice, type CardPricing } from "@/lib/group-card-price";
import { dahabTrips } from "./dahab";
import { hurghadaTrips } from "./hurghada";
import { sharmTrips } from "./sharm";
import type { TripSeoContent, TripSeoMap } from "./types";

export type { TripSeoContent } from "./types";

/** RU only for now: the other locales keep the content of the database. */
const TRIP_SEO_RU: TripSeoMap = { ...sharmTrips, ...hurghadaTrips, ...dahabTrips };

/** Optional "from {price}" of a text, removed whole when the card shows no price. */
const PRICE_PHRASE = / (?:Цена от|От|от) \{price\}\.?/g;

/** SEO content of the trip in this language. The price is the one on the tour card. */
export function getTripSeo(trip: CardPricing & { slug: string }, locale: string): TripSeoContent | undefined {
  const content = locale === "ru" ? TRIP_SEO_RU[trip.slug] : undefined;
  if (!content) return undefined;

  const price = resolveCardPrice(trip, locale);
  const label = price.kind === "price" && price.cents > 0
    ? `${price.currency === "EUR" ? "€" : "$"}${formatPrice(price.cents / 100)}${price.perGroup ? " за группу" : ""}`
    : undefined;
  const fill = (text: string) =>
    label ? text.replaceAll("{price}", label) : text.replace(PRICE_PHRASE, "");
  return { ...content, title: fill(content.title), description: fill(content.description) };
}
