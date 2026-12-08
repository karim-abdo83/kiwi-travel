export function destinationHref(slug: string) {
  return `/destinations/${encodeURIComponent(slug)}`;
}

export function decodeDestinationSlug(slug: string) {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}
