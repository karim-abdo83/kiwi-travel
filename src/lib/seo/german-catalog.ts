import "server-only";
import { cache } from "react";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/server/db";
import { trip } from "@/server/db/schema";
import { privateToursEnabled } from "@/lib/private-tours";
import { findCountryBySlug, getCountrySeoKey } from "@/lib/country-slug";
import { getDestinationSeo, pickLocale, visibleTrips } from "@/lib/destination-seo";
import { getPageExtraContent, getPageIntro, type PageSlug } from "@/app/[locale]/(main)/destinations/[slug]/introduction";
import { germanCountryCopy, germanStaticCopy, germanTripCard, hasContent, translatedContent } from "./german-content";

const places = cache(() => db.query.destination.findMany({
  columns: { id: true, slug: true, countryId: true, nameDe: true, isFeatured: true },
}));
const countries = cache(() => db.query.country.findMany());

export const germanStaticEligible = cache(async (path: string) => {
  if (!germanStaticCopy(path)) return false;
  if (path === "/destinations") return (await places()).every(({ nameDe }) => hasContent(nameDe));
  if (path === "") {
    if (!(await places()).every(({ isFeatured, nameDe }) => !isFeatured || hasContent(nameDe))) return false;
    if (privateToursEnabled) return true;
    const featured = await db.query.trip.findMany({
      where: eq(trip.isFeatured, true),
      columns: { titleDe: true },
    });
    return featured.every(({ titleDe }) => hasContent(titleDe));
  }
  if (path === "/faqs") {
    const faqs = await db.query.faq.findMany({
      columns: { questionEn: true, questionDe: true, answerEn: true, answerDe: true },
    });
    return faqs.every((faq) => hasContent(faq.questionDe) && hasContent(faq.answerDe) &&
      translatedContent(faq.questionEn, faq.questionDe) && translatedContent(faq.answerEn, faq.answerDe));
  }

  const trips = await db.query.trip.findMany({
    where: eq(trip.isAvailable, true),
    columns: { titleDe: true, serviceFormat: true, isVip: true },
    with: { destination: { columns: { nameDe: true }, with: { country: { columns: { nameDe: true } } } } },
  });
  const translatedCard = (item: typeof trips[number]) =>
    hasContent(item.titleDe) && hasContent(item.destination.nameDe) && hasContent(item.destination.country.nameDe);
  return path === "/private-tours"
    ? privateToursEnabled && trips.some((item) => (item.serviceFormat === "private" || item.isVip) && translatedCard(item))
    : trips.every(translatedCard);
});

function destinationCopyEligible(slug: string) {
  const seo = getDestinationSeo(slug);
  const germanIntro = pickLocale(seo?.intro, "de");
  if (!germanIntro && !translatedContent(getPageIntro({ locale: "en", slug }), getPageIntro({ locale: "de", slug }))) return false;
  const content = (locale: string) => getPageExtraContent({ locale, slug: slug as PageSlug });
  return translatedContent(content("en"), content("de"));
}

export const germanPlaceEligibility = cache(async () => {
  const [allCountries, allPlaces] = await Promise.all([countries(), places()]);
  const translatedPlaces = allPlaces.filter(({ nameDe, slug }) => hasContent(nameDe) && destinationCopyEligible(slug));
  const allCards = translatedPlaces.length ? await db.query.trip.findMany({
    where: inArray(trip.destinationId, translatedPlaces.map(({ id }) => id)),
    columns: { slug: true, destinationId: true, titleDe: true, descriptionEn: true, descriptionDe: true },
  }) : [];
  const placesWithGermanCopy = new Map(translatedPlaces.map((item) => [item.slug, item.id]));
  return {
    country(slug: string) {
      const selected = findCountryBySlug(allCountries, slug);
      return !!selected && hasContent(selected.nameDe) && germanCountryCopy(getCountrySeoKey(selected)) &&
        allPlaces.every(({ countryId, nameDe }) => countryId !== selected.id || hasContent(nameDe));
    },
    destination(slug: string) {
      const id = placesWithGermanCopy.get(slug);
      return id !== undefined && visibleTrips(allCards.filter((item) => item.destinationId === id),
        getDestinationSeo(slug)).every(germanTripCard);
    },
  };
});

export async function germanCountryEligible(slug: string) {
  return (await germanPlaceEligibility()).country(slug);
}

export async function germanDestinationEligible(slug: string) {
  return (await germanPlaceEligibility()).destination(slug);
}
