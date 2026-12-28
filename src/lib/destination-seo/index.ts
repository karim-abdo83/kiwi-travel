import { antalya } from "./antalya";
import { sharm } from "./sharm";
import { hurghada } from "./hurghada";
import { dahab } from "./dahab";
import type { DestinationSeoConfig, Localized, SeoLocale } from "./types";

export type { DestinationSeoConfig, Localized, SeoLocale } from "./types";

/** Destinations with their own SEO content. Add Kemer, Alanya, Belek, Side… here. */
const DESTINATION_SEO: Record<string, DestinationSeoConfig> = {
  [antalya.slug]: antalya,
  [sharm.slug]: sharm,
  [hurghada.slug]: hurghada,
  [dahab.slug]: dahab,
};

/** Pass `locale` to skip configs that don't apply to that language (see `locales` and `trips.locales`). */
export function getDestinationSeo(slug: string, locale?: string): DestinationSeoConfig | undefined {
  const config = DESTINATION_SEO[slug];
  if (locale && config?.locales && !config.locales.some((l) => l === locale)) return undefined;
  if (locale && config?.trips?.locales && !config.trips.locales.some((l) => l === locale)) {
    return { ...config, trips: undefined };
  }
  return config;
}

/** Value for the locale, or undefined when that locale has no custom content yet (no fallback to another language). */
export function pickLocale<T>(value: Localized<T> | undefined, locale: string): T | undefined {
  return value?.[locale as SeoLocale];
}

/** Replaces `{year}` in config texts (titles) with the current year, so they don't go stale on 1 January. */
export function withCurrentYear(text: string): string {
  return text.replaceAll("{year}", String(new Date().getFullYear()));
}

/** Trips that stay in the destination grid (config `hidden` removed). */
export function visibleTrips<T extends { slug: string }>(
  trips: readonly T[],
  config: DestinationSeoConfig | undefined,
): T[] {
  const hidden = new Set(config?.trips?.hidden ?? []);
  return trips.filter((trip) => !hidden.has(trip.slug));
}

/** Off-season info for a trip page, or null when the trip is active or its destination has no season config. */
export function getTripSeason(destinationSlug: string, tripSlug: string) {
  const config = getDestinationSeo(destinationSlug);
  if (!config?.season?.lowSeason || !config.trips?.off?.includes(tripSlug)) return null;
  return config;
}
