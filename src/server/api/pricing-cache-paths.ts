import { routing } from "@/i18n/routing";

const campaignPaths: Record<string, readonly string[]> = {
  "alanya-day-tours": ["alanya-excursions", "alanya-antalya-kemer-excursions"],
  "antalya-day-tours": [
    "antalya-excursions",
    "alanya-antalya-kemer-excursions",
  ],
  "kemer-day-tours": ["kemer-excursions", "alanya-antalya-kemer-excursions"],
  "belek-day-tours": ["belek-excursions"],
  "side-day-tours": ["side-excursions"],
};

export function pricingCachePaths(
  tripSlugs: string[],
  destinationSlugs: string[],
) {
  const campaigns = destinationSlugs.flatMap(
    (slug) => campaignPaths[slug] ?? [],
  );
  const localized = new Set([
    "",
    "/trips",
    "/private-tours",
    ...tripSlugs.map((slug) => `/trips/${slug}`),
    ...destinationSlugs.map((slug) => `/destinations/${slug}`),
    ...campaigns.map((slug) => `/google-ads/${slug}`),
  ]);
  return routing.locales.flatMap((locale) =>
    [...localized].map((pathname) => `/${locale}${pathname}`),
  );
}
