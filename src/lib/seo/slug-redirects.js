// @ts-check
/**
 * 301 redirects for Egypt trip slugs with typos.
 * One slug per trip, shared by all locales: each entry covers /en, /ru and /tr.
 *
 * DEPLOY ORDER: these redirects point to the NEW slug. Rename the slugs in the
 * dashboard right after this deploy goes live; until then the new URLs 404.
 *
 * Before renaming "-copy" trips, check in the dashboard that the target slug
 * is not already taken by another trip.
 *
 * DEFERRED to Egypt low season (real Yandex traffic, Nov 16-29: 30+ impressions
 * each; a slug change resets them while Yandex reprocesses the move):
 *   jerusalem-from-sharm-elsheiakh  -> jerusalem-from-sharm-el-sheikh   (459 impr., 18 clicks)
 *   eden-island-day-trip-from-hurghad -> eden-island-day-trip-from-hurghada (64 impr.)
 *   mosess-mount-from-dahab         -> moses-mount-from-dahab           (38 impr., 5 clicks)
 *   mosess-mount-from-sharm         -> moses-mount-from-sharm           (31 impr.)
 */

/** @type {Record<string, string>} old slug -> new slug */
export const tripSlugRedirects = {
  // Hurghada
  "cairo-by-bus-0verday-from-hurghada": "cairo-by-bus-overday-from-hurghada",
  "cairo-pyramids-grand-egyptian-museum-mini-group-hurghada-copy":
    "cairo-pyramids-grand-egyptian-museum-mini-group-hurghada",
  "hurghada-luxor-dendera-2-day-tour-copy": "hurghada-luxor-dendera-2-day-tour",

  // Sharm El Sheikh
  "all-in-one-adventure-from-sharm-elsheiakh": "all-in-one-adventure-from-sharm-el-sheikh",
  "nationa-park-ras-mohamed-from-sharm": "national-park-ras-mohamed-from-sharm",
  "sharm-sea-rush-vip-speedboat-water-sports-copy": "sharm-sea-rush-vip-speedboat-water-sports",

  // Marsa Alam
  "jeep-safari-adventure-in-marsa-alam-": "jeep-safari-adventure-in-marsa-alam",
  "cairo-by-bus-0verday-from-marsa-alam": "cairo-by-bus-overday-from-marsa-alam",

  // Cairo
  "cairo-day-tour-pyramids-sphainx-egyaptian-museum": "cairo-day-tour-pyramids-sphinx-egyptian-museum",

  // Dahab
  "nationa-park-ras-mohamed-from-dahab": "national-park-ras-mohamed-from-dahab",
  "2-day-cairo--alexandria-tour-by-bus-from-dahab": "2-day-cairo-alexandria-tour-by-bus-from-dahab",

  // Safaga
  "cairo-by-bus-0verday-from-safaga": "cairo-by-bus-overday-from-safaga",
  "-nemo-island-sea-trip-from-safaga": "nemo-island-sea-trip-from-safaga",

  // Sahl Hasheesh
  "eden-island-day-trip-from-sahl-hashish": "eden-island-day-trip-from-sahl-hasheesh",
  "all-in-one-excursion-from-sal-hasheesh": "all-in-one-excursion-from-sahl-hasheesh",
  "nemo-island-sea-trip-from-sal-hasheesh": "nemo-island-sea-trip-from-sahl-hasheesh",
  "swimming-with-dolphins-in-hurghada-from-sah-hasheesh":
    "swimming-with-dolphins-in-hurghada-from-sahl-hasheesh",
  "luxordendara-day-trip-from-sahl-hasheesh": "luxor-dendara-day-trip-from-sahl-hasheesh",
  "cairo-by-bus-0verday-from-sahl-hasheesh": "cairo-by-bus-overday-from-sahl-hasheesh",
  "sahl-hasheesh-luxor-dendera-2-day-tour-copy": "sahl-hasheesh-luxor-dendera-2-day-tour",

  // Makadi
  "family-safari-tour-from-makdi": "family-safari-tour-from-makadi",
  "cairo-by-bus-0verday-from-makadi": "cairo-by-bus-overday-from-makadi",

  // El Gouna
  "family-safari-tour-from-elgoun": "family-safari-tour-from-elgouna",
  "cairo-by-bus-0verday-from-elgouna": "cairo-by-bus-overday-from-elgouna",
  "el-gouna-luxor-dendera-2-day-tour-copy": "el-gouna-luxor-dendera-2-day-tour",
};

/**
 * Locales served by the site. Keep in sync with `routing.locales` in src/i18n/routing.ts
 * (this file is plain JS for next.config.js and cannot import the TS routing).
 */
export const LIVE_LOCALES = ["en", "ru", "de"];

/** Locales removed from the site, and the locale they redirect to (301). */
export const REMOVED_LOCALES = { tr: "en" };

/**
 * Next.js redirects, in order:
 * 1. Old trip slug in a live locale -> same locale, new slug.
 * 2. Old trip slug in a removed locale -> target locale, new slug (one hop, no chain).
 * 3. Old trip slug without locale -> /en, new slug.
 * 4. Any other URL of a removed locale -> same path in the target locale.
 */
export function buildRedirects() {
  const live = LIVE_LOCALES.join("|");
  const slugRules = Object.entries(tripSlugRedirects).flatMap(([from, to]) => [
    {
      source: `/:locale(${live})/trips/${from}`,
      destination: `/:locale/trips/${to}`,
      statusCode: 301,
    },
    ...Object.entries(REMOVED_LOCALES).map(([removed, target]) => ({
      source: `/${removed}/trips/${from}`,
      destination: `/${target}/trips/${to}`,
      statusCode: 301,
    })),
    {
      source: `/trips/${from}`,
      destination: `/en/trips/${to}`,
      statusCode: 301,
    },
  ]);
  const localeRules = Object.entries(REMOVED_LOCALES).flatMap(([removed, target]) => [
    { source: `/${removed}`, destination: `/${target}`, statusCode: 301 },
    { source: `/${removed}/:path*`, destination: `/${target}/:path*`, statusCode: 301 },
  ]);
  return [...slugRules, ...localeRules];
}
