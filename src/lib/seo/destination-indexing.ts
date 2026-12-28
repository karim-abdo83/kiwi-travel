import "server-only";
import { cache } from "react";
import { db } from "@/server/db";
import { destination } from "@/server/db/schema";
import { destinationHasPublishedTours } from "@/server/api/tour-search-conditions";

/**
 * Single rule for the robots tag of destination pages and for the sitemap: only destinations with published tours.
 * By slug, like the page itself. If the query fails, nothing is excluded.
 */
export const destinationIndexing = cache(async () => {
  const slugs = await db.select({ slug: destination.slug }).from(destination)
    .where(destinationHasPublishedTours())
    .then((rows) => new Set(rows.map(({ slug }) => slug)))
    .catch(() => undefined);
  return (slug: string) => !slugs || slugs.has(slug);
});
