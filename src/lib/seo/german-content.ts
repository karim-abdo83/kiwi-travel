import en from "../../../messages/en.json";
import de from "../../../messages/de.json";
import { BLOG_ARTICLE_SLUGS, type BlogArticleSlug } from "@/lib/blog";

type Text = string | null | undefined;

export function hasContent(value: Text) {
  return !!value?.replace(/<[^>]*>|&nbsp;|&#160;/gi, " ").trim();
}

export function translatedContent(source: unknown, german: unknown): boolean {
  if (typeof source === "string") {
    return !hasContent(source) || (typeof german === "string" &&
      hasContent(german) && german.trim() !== source.trim());
  }
  if (Array.isArray(source)) {
    return Array.isArray(german) && german.length >= source.length &&
      source.every((item, index) => translatedContent(item, german[index]));
  }
  if (source && typeof source === "object") {
    return !!german && typeof german === "object" && Object.entries(source).every(
      ([key, item]) => translatedContent(item, (german as Record<string, unknown>)[key]),
    );
  }
  return true;
}

export function germanBlogArticle(slug: BlogArticleSlug) {
  const source = en.Blog[slug];
  const german = de.Blog[slug];
  const prose = (article: typeof source) => ({
    title: article.title,
    intro: article.intro,
    sections: article.sections.map(({ title, ...section }) => ({
      title, text: "text" in section ? section.text : undefined,
    })),
  });
  return !!german && translatedContent(prose(source), prose(german)) &&
    translatedContent(en.Blog.cta, de.Blog.cta);
}

export function germanBlogIndex() {
  return hasContent(de.Blog.title) && translatedContent(en.Blog.subtitle, de.Blog.subtitle) &&
    BLOG_ARTICLE_SLUGS.every((slug) => {
      const { title, intro, readMore } = en.Blog[slug];
      return translatedContent({ title, intro, readMore }, de.Blog[slug]);
    });
}

type GermanTripCard = { titleDe?: Text; descriptionEn?: Text; descriptionDe?: Text };

export function germanTripCard(trip: GermanTripCard) {
  return hasContent(trip.titleDe) && translatedContent(trip.descriptionEn, trip.descriptionDe);
}

export function germanTripPage(trip: GermanTripCard & {
  longDescriptionEn: Text; longDescriptionDe: Text;
  pickupPointEn: Text; pickupPointDe: Text; placeOfReturnEn: Text; placeOfReturnDe: Text;
  destination: { nameDe: Text; country: { nameDe: Text } };
  features: { feature: { contentDe: Text } }[];
  tripTypes: { tripType: { nameDe: Text } }[];
}) {
  return germanTripCard(trip) && hasContent(trip.descriptionDe) && hasContent(trip.longDescriptionDe) &&
    translatedContent(trip.longDescriptionEn, trip.longDescriptionDe) &&
    translatedContent(trip.pickupPointEn, trip.pickupPointDe) &&
    translatedContent(trip.placeOfReturnEn, trip.placeOfReturnDe) &&
    hasContent(trip.destination.nameDe) && hasContent(trip.destination.country.nameDe) &&
    trip.features.every(({ feature }) => hasContent(feature.contentDe)) &&
    trip.tripTypes.every(({ tripType }) => hasContent(tripType.nameDe));
}

export function germanCountryCopy(key: "egypt" | "turkey" | null) {
  if (!key) return true;
  return Object.keys(en.DestinationsPage).filter((name) => name.startsWith(key)).every((name) =>
    translatedContent(en.DestinationsPage[name as keyof typeof en.DestinationsPage],
      de.DestinationsPage[name as keyof typeof de.DestinationsPage]));
}

export function germanStaticCopy(path: string) {
  switch (path) {
    case "":
      return Object.keys(en.HomePage).filter((key) => key !== "testimonials").every((key) =>
        translatedContent(en.HomePage[key as keyof typeof en.HomePage], de.HomePage[key as keyof typeof de.HomePage]));
    case "/destinations":
      return ["destinations", "exploreByCountry", "egypt", "turkey", "egyptDestinations", "turkeyDestinations", "viewEgyptDestinations", "viewTurkeyDestinations", "allDestinations"].every((key) =>
        translatedContent(en.DestinationsPage[key as keyof typeof en.DestinationsPage],
          de.DestinationsPage[key as keyof typeof de.DestinationsPage]));
    case "/trips":
      return translatedContent(en.TripsPage, de.TripsPage);
    case "/faqs":
      return hasContent(de.FAQsPage.title) && translatedContent(en.FAQsPage.description, de.FAQsPage.description);
    default:
      return path === "/private-tours";
  }
}
