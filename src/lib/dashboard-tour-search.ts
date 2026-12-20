import { findTripSlugTransition } from "@/lib/seo/slug-redirects";

type SearchableTour = {
  titleEn: string;
  titleRu: string;
  titleDe: string | null;
  slug: string;
};

export function matchesDashboardTour(tour: SearchableTour, input: string) {
  const trimmed = input.trim();
  let term = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      const segment = /(?:^|\/)trips\/([^/]+)\/?$/.exec(url.pathname)?.[1];
      if (!segment) return false;
      term = decodeURIComponent(segment);
    } catch {
      return false;
    }
  }
  const query = term.toLowerCase();
  const alias = findTripSlugTransition(tour.slug);
  return [tour.titleEn, tour.titleRu, tour.titleDe, tour.slug, alias?.oldSlug, alias?.newSlug]
    .some((value) => value?.toLowerCase().includes(query));
}
