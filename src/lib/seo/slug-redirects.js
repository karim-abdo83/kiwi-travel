// @ts-check
/**
 * Verified Egyptian tour slug transitions. The four high-traffic changes
 * deferred in the SEO proposal are intentionally outside this map.
 */
export const tripSlugTransitions = [
  { id: 167, oldSlug: "cairo-by-bus-0verday-from-hurghada", newSlug: "cairo-by-bus-overday-from-hurghada" },
  { id: 496, oldSlug: "cairo-pyramids-grand-egyptian-museum-mini-group-hurghada-copy", newSlug: "cairo-pyramids-grand-egyptian-museum-mini-group-hurghada" },
  { id: 498, oldSlug: "hurghada-luxor-dendera-2-day-tour-copy", newSlug: "hurghada-luxor-dendera-2-day-tour" },
  { id: 322, oldSlug: "all-in-one-adventure-from-sharm-elsheiakh", newSlug: "all-in-one-adventure-from-sharm-el-sheikh" },
  { id: 202, oldSlug: "nationa-park-ras-mohamed-from-sharm", newSlug: "national-park-ras-mohamed-from-sharm" },
  { id: 499, oldSlug: "sharm-sea-rush-vip-speedboat-water-sports-copy", newSlug: "sharm-sea-rush-vip-speedboat-water-sports" },
  { id: 368, oldSlug: "jeep-safari-adventure-in-marsa-alam-", newSlug: "jeep-safari-adventure-in-marsa-alam" },
  { id: 172, oldSlug: "cairo-by-bus-0verday-from-marsa-alam", newSlug: "cairo-by-bus-overday-from-marsa-alam" },
  { id: 297, oldSlug: "cairo-day-tour-pyramids-sphainx-egyaptian-museum", newSlug: "cairo-day-tour-pyramids-sphinx-egyptian-museum" },
  { id: 203, oldSlug: "nationa-park-ras-mohamed-from-dahab", newSlug: "national-park-ras-mohamed-from-dahab" },
  { id: 191, oldSlug: "2-day-cairo--alexandria-tour-by-bus-from-dahab", newSlug: "2-day-cairo-alexandria-tour-by-bus-from-dahab" },
  { id: 170, oldSlug: "cairo-by-bus-0verday-from-safaga", newSlug: "cairo-by-bus-overday-from-safaga" },
  { id: 400, oldSlug: "-nemo-island-sea-trip-from-safaga", newSlug: "nemo-island-sea-trip-from-safaga" },
  { id: 328, oldSlug: "eden-island-day-trip-from-sahl-hashish", newSlug: "eden-island-day-trip-from-sahl-hasheesh" },
  { id: 338, oldSlug: "all-in-one-excursion-from-sal-hasheesh", newSlug: "all-in-one-excursion-from-sahl-hasheesh" },
  { id: 397, oldSlug: "nemo-island-sea-trip-from-sal-hasheesh", newSlug: "nemo-island-sea-trip-from-sahl-hasheesh" },
  { id: 431, oldSlug: "swimming-with-dolphins-in-hurghada-from-sah-hasheesh", newSlug: "swimming-with-dolphins-in-hurghada-from-sahl-hasheesh" },
  { id: 188, oldSlug: "luxordendara-day-trip-from-sahl-hasheesh", newSlug: "luxor-dendara-day-trip-from-sahl-hasheesh" },
  { id: 171, oldSlug: "cairo-by-bus-0verday-from-sahl-hasheesh", newSlug: "cairo-by-bus-overday-from-sahl-hasheesh" },
  { id: 517, oldSlug: "sahl-hasheesh-luxor-dendera-2-day-tour-copy", newSlug: "sahl-hasheesh-luxor-dendera-2-day-tour" },
  { id: 422, oldSlug: "family-safari-tour-from-makdi", newSlug: "family-safari-tour-from-makadi" },
  { id: 168, oldSlug: "cairo-by-bus-0verday-from-makadi", newSlug: "cairo-by-bus-overday-from-makadi" },
  { id: 423, oldSlug: "family-safari-tour-from-elgoun", newSlug: "family-safari-tour-from-elgouna" },
  { id: 169, oldSlug: "cairo-by-bus-0verday-from-elgouna", newSlug: "cairo-by-bus-overday-from-elgouna" },
  { id: 518, oldSlug: "el-gouna-luxor-dendera-2-day-tour-copy", newSlug: "el-gouna-luxor-dendera-2-day-tour" },
];

/** @param {string} slug */
export function findTripSlugTransition(slug) {
  return tripSlugTransitions.find(({ oldSlug, newSlug }) => slug === oldSlug || slug === newSlug);
}

// Consolidations point to a separate retained tour and survive deletion of the source.
const tripConsolidations = [
  {
    oldSlug: "st-catherines-monastery-and-dahab-city-tour",
    newSlug: "the-monastery-of-st-catherine-and-the-city-of-dahab-from-dahab",
  },
];

/** @param {string} slug */
export function isConsolidatedTripSlug(slug) {
  return tripConsolidations.some(({ oldSlug }) => oldSlug === slug);
}

/**
 * Leave trip redirects off until the compatible deployment is live and all
 * published replacements have been verified. Keep the compatible deployment
 * available for rollback even after the stored slugs have changed.
 */
export function buildRedirects(enableTripRedirects = false) {
  const redirects = enableTripRedirects ? [...tripConsolidations, ...tripSlugTransitions] : tripConsolidations;
  const slugRules = redirects.flatMap(({ oldSlug, newSlug }) => [
    {
      source: `/:locale(en|ru|de)/trips/${oldSlug}`,
      destination: `/:locale/trips/${newSlug}`,
      statusCode: 301,
    },
    {
      source: `/tr/trips/${oldSlug}`,
      destination: `/en/trips/${newSlug}`,
      statusCode: 301,
    },
    {
      source: `/trips/${oldSlug}`,
      destination: `/en/trips/${newSlug}`,
      statusCode: 301,
    },
  ]);
  return [
    ...slugRules,
    { source: "/tr", destination: "/en", statusCode: 301 },
    // Dashboard routes remain localized and protected by Clerk.
    { source: "/tr/:path((?!dashboard(?:/|$)).+)", destination: "/en/:path", statusCode: 301 },
  ];
}
