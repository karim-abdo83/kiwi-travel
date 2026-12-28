import { findTripSlugTransition, isConsolidatedTripSlug } from "@/lib/seo/slug-redirects";
import { destinationHref } from "@/lib/destination-url";
import { privateTourIndexLocales } from "@/lib/seo/private-tour-eligibility";
import { MetadataRoute } from "next";
import { germanPlaceEligibility, germanStaticEligible } from "@/lib/seo/german-catalog";
import { germanBlogArticle, germanBlogIndex } from "@/lib/seo/german-content";
import { api } from "@/trpc/server";
import { BLOG_ARTICLE_SLUGS } from "@/lib/blog";
import {
  type AppLocale,
  availableLocales,
  buildAlternates,
  localizedUrl,
  withGermanLocale,
} from "@/lib/seo/alternates";
import { getCountrySlug } from "@/lib/country-slug";
import { privateToursEnabled } from "@/lib/private-tours";

type SitemapEntry = MetadataRoute.Sitemap[number];

/** URL slugs the sitemap accepts. Records with other slugs (spaces, typos like "--" or a leading "-") are left out. */
const VALID_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** One entry per available locale, each declaring the same hreflang set as the page. */
function localizedEntries(
  path: string,
  options: Omit<SitemapEntry, "url" | "alternates">,
  available: readonly AppLocale[] = ["en", "ru"],
): MetadataRoute.Sitemap {
  return available.map((locale) => ({
    url: localizedUrl(locale, path),
    ...options,
    alternates: {
      languages: buildAlternates(path, locale, available).languages,
    },
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const places = germanPlaceEligibility().catch(() => undefined);
  // One query shared by the trip and destination entries.
  const tripParams = api.trip.listStaticParams();
  tripParams.catch(() => undefined);
  const staticPages = [
    { path: "", changeFrequency: "daily", priority: 1 },
    { path: "/trips", changeFrequency: "daily", priority: 0.8 },
    { path: "/destinations", changeFrequency: "weekly", priority: 0.7 },
    { path: "/faqs", changeFrequency: "yearly", priority: 0.3 },
  ] as const;
  const staticLocalized = (await Promise.all(staticPages.map(async ({ path, ...options }) =>
    localizedEntries(path, { ...options, lastModified: now },
      withGermanLocale(["en", "ru"], await germanStaticEligible(path).catch(() => false))),
  ))).flat();

  const privateTours = privateToursEnabled ? localizedEntries(
    "/private-tours", { changeFrequency: "daily", priority: 0.8 },
    await privateTourIndexLocales().catch(() => []),
  ) : [];

  // Country pages
  let countryEntries: MetadataRoute.Sitemap = [];
  try {
    const countries = await api.country.list();
    const eligible = await places;
    countryEntries = countries.flatMap((country) =>
      localizedEntries(
        `/destinations/country/${getCountrySlug(country)}`,
        { lastModified: now, changeFrequency: "weekly", priority: 0.7 },
        withGermanLocale(availableLocales(country.nameTr), eligible?.country(getCountrySlug(country)) ?? false),
      ),
    );
  } catch {
    // no-op
  }

  // Dynamic: trips (only locales with real content)
  let tripEntries: MetadataRoute.Sitemap = [];
  try {
    const trips = await tripParams;
    tripEntries = trips.filter((t) => !isConsolidatedTripSlug(t.slug) && (VALID_SLUG.test(t.slug) || findTripSlugTransition(t.slug)?.id === t.id)).flatMap((t) =>
      localizedEntries(
        `/trips/${t.slug}`,
        {
          lastModified: t.updatedAt ?? now,
          changeFrequency: "weekly",
          priority: 0.7,
        },
        withGermanLocale(availableLocales(t.titleTr), t.german),
      ),
    );
  } catch {
    // no-op: keep sitemap working even if trips fetch fails
  }

  // Dynamic: destinations (only locales with real content)
  let destinationEntries: MetadataRoute.Sitemap = [];
  try {
    const destinations = await api.destination.list({});
    const eligible = await places;
    // Destinations without tours are noindex, so they stay out. If the check fails, nothing is filtered.
    const withTours = await Promise.all([
      tripParams,
      api.destination.list({ format: "private-vip" }),
    ]).then(([trips, mapped]) => new Set([...trips.map((t) => t.destinationId), ...mapped.map((d) => d.id)]))
      .catch(() => undefined);
    const uniqueDestinations = [...new Map(destinations.filter((d) => !withTours || withTours.has(d.id)).map((d) => [destinationHref(d.slug), d])).values()]
      .filter((d) => VALID_SLUG.test(destinationHref(d.slug).slice("/destinations/".length)));
    destinationEntries = uniqueDestinations.flatMap((d) =>
      localizedEntries(
        destinationHref(d.slug),
        { lastModified: now, changeFrequency: "weekly", priority: 0.6 },
        withGermanLocale(availableLocales(d.nameTr), eligible?.destination(d.slug) ?? false),
      ),
    );
  } catch {
    // no-op
  }

  // Blog index
  const contentLocales: AppLocale[] = ["en", "ru"];
  const blogLocalized = localizedEntries(
    "/blog",
    {
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    withGermanLocale(contentLocales, germanBlogIndex()),
  );

  // Blog articles
  const blogArticles = BLOG_ARTICLE_SLUGS.flatMap((slug) =>
    localizedEntries(
      `/blog/${slug}`,
      {
        lastModified: now,
        changeFrequency: "monthly",
        priority: 0.7,
      },
      withGermanLocale(contentLocales, germanBlogArticle(slug)),
    ),
  );

  return [
    ...privateTours,
    ...staticLocalized,
    ...blogLocalized,
    ...countryEntries,
    ...blogArticles,
    ...tripEntries,
    ...destinationEntries,
  ];
}
