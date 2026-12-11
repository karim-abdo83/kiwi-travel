const legacySlugs = new Map([
  ["batumi-day-tours", "batumi-day-tours "],
  ["phuket-day-tours", "phuket day tours"],
]);

const publicSlugs = new Map<string, string>(
  [...legacySlugs].map(([path, stored]) => [stored, path]),
);

export function destinationHref(slug: string) {
  return `/destinations/${encodeURIComponent(publicSlugs.get(slug) ?? slug)}`;
}

export function decodeDestinationSlug(slug: string) {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

export function destinationLookupSlug(pathSlug: string) {
  const slug = decodeDestinationSlug(pathSlug);
  return legacySlugs.get(slug) ?? slug;
}

export function legacyDestinationRedirect(pathname: string) {
  const match = /^\/(en|ru|tr|de)\/destinations\/([^/]+)$/.exec(pathname);
  if (!match) return undefined;
  const [, locale, segment] = match;
  if (!segment) return undefined;
  const slug = decodeDestinationSlug(segment);
  return publicSlugs.has(slug) ? `/${locale}${destinationHref(slug)}` : undefined;
}
