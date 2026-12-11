/**
 * "Nearby destinations" block under the destination FAQ (internal linking between destinations).
 * Always the same country as the current destination. A listed order wins (entries from another
 * country are dropped); destinations without an entry show the other destinations of their country.
 */
export const NEARBY_DESTINATIONS: Record<string, string[]> = {
  "hurghada-day-tours": [
    "el-gouna-day-tours",
    "makadi-day-tours",
    "sahl-hasheesh-day-tours",
    "safaga-day-tours",
    "luxor-day-tours",
    "cairo-day-tours",
    "marsa-alam-day-tours",
    "sharm-el-sheikh-day-tours",
    "dahab-day-tours",
  ],
  "sharm-el-sheikh-day-tours": [
    "dahab-day-tours",
    "hurghada-day-tours",
    "cairo-day-tours",
    "luxor-day-tours",
    "marsa-alam-day-tours",
    "el-gouna-day-tours",
    "safaga-day-tours",
    "makadi-day-tours",
    "sahl-hasheesh-day-tours",
  ],
};

export function nearbyDestinations<T extends { slug: string; countryId: number }>(
  current: { slug: string; countryId: number },
  all: readonly T[],
): T[] {
  const configured = NEARBY_DESTINATIONS[current.slug];
  if (configured) {
    const bySlug = new Map(all.map((d) => [d.slug, d]));
    return configured.flatMap((slug) => {
      const d = bySlug.get(slug);
      return d && d.countryId === current.countryId ? [d] : [];
    });
  }
  return all.filter((d) => d.countryId === current.countryId && d.slug !== current.slug);
}
