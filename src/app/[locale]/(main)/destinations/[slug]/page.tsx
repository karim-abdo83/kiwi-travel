import { destinationHref, destinationLookupSlug } from "@/lib/destination-url";
import { germanDestinationEligible } from "@/lib/seo/german-catalog";
import { destinationIndexing } from "@/lib/seo/destination-indexing";
import { Link } from "@/i18n/routing";
import { localeAttributeFactory } from "@/lib/utils";
import { privateToursEnabled } from "@/lib/private-tours";
import { filteredTourSearchFormat } from "@/lib/tour-search";
import { api } from "@/trpc/server";
import { PageParams } from "@/types/page-params";
import { CalendarCheck, ChevronRight, CircleCheck, Map as MapIcon, MessageCircle, Wallet } from "lucide-react";
import { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { notFound } from "next/navigation";
import {
  SITE_URL,
  availableLocales,
  localizedSeo,
} from "@/lib/seo/alternates";
import {
  getDestinationSeo,
  pickLocale,
  visibleTrips,
  withCurrentYear,
} from "@/lib/destination-seo";
import { sortRecommendedTours } from "@/lib/destination-seo/sort";
import { nearbyDestinations } from "@/lib/destination-seo/nearby";
import { getCountrySeoKey } from "@/lib/country-slug";
import { toPlainText } from "@/lib/destination-seo/rich-text";
import { RichText, RichTextBlocks } from "@/components/rich-text";
import { getSeoDescription } from "./helperDescription";
import {
  getPageExtraContent,
  getPageIntro,
  getFaqSchema,
  PageSlug,
} from "./introduction";
import {
  cleanSchema,
  generateBreadcrumb,
  generateDestinationSchema,
} from "../../lib/seo/schemas";
import { DestinationTrips } from "./destination-trips";

export async function generateMetadata({
  params,
}: PageParams<{ slug: string }>): Promise<Metadata> {
  const slug = destinationLookupSlug((await params).slug);
  const locale = await getLocale();

  const destination = await api.trip.listByDestination(slug);
  if (!destination) return {};

  const available = availableLocales(destination.nameTr);

  const url = `${SITE_URL}/${locale}${destinationHref(slug)}`;

  const localeAttribute = localeAttributeFactory(locale);
  const name = localeAttribute(destination, "name");
  const seo = getDestinationSeo(slug, locale);
  const customMeta = pickLocale(seo?.meta, locale);

  const title = customMeta ? withCurrentYear(customMeta.title) : `${name} | Best Trips & Tours`;
  const description =
    customMeta?.description ?? getSeoDescription({ locale, name });

  return {
    // Custom titles already carry the brand, so skip the layout's "| Karim Tour" template.
    title: customMeta ? { absolute: title } : title,
    description,
    ...localizedSeo(destinationHref(slug), locale, available, await germanDestinationEligible(slug).catch(() => false)),
    // No published tours: nothing to index. It comes back on its own with the first one. Same rule as the sitemap.
    ...(!(await destinationIndexing())(destination.slug) ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title,
      description,
      url,
      type: "website",
      images: [{ url: destination.imageUrl, alt: name }],
    },
  };
}

export default async function DestinationTripsPage({
  params,
  searchParams,
}: PageParams<{ slug: string }> & { searchParams: Promise<{ format?: string | string[] }> }) {
  const slug = destinationLookupSlug((await params).slug);
  const locale = await getLocale();
  const localeAttribute = localeAttributeFactory(locale);

  const format = privateToursEnabled ? filteredTourSearchFormat((await searchParams).format) : undefined;
  const destination = await api.trip.listByDestination(format || locale === "de" ? { slug, format, germanCards: locale === "de" } : slug);
  if (!destination) return notFound();

  const t = await getTranslations("DestinationTripsPage");
  const baseUrl = SITE_URL;

  // --- Per-destination SEO config (texts, order, season). Missing locale → generic template. ---
  const seo = getDestinationSeo(slug, locale);
  const customMeta = pickLocale(seo?.meta, locale);
  const customIntro = pickLocale(seo?.intro, locale);
  const customFaq = pickLocale(seo?.faq, locale);
  const seasonNotice = seo?.season?.lowSeason
    ? pickLocale(seo.season.notice, locale)
    : undefined;
  const seasonChips = seasonNotice
    ? (seo?.season?.chips ?? []).flatMap((chip) => {
        if (format && !destination.trips.some((trip) => trip.slug === chip.slug)) return [];
        const label = pickLocale(chip.label, locale);
        return label ? [{ slug: chip.slug, label }] : [];
      })
    : [];

  const name = localeAttribute(destination, "name");
  const h1 = customMeta?.h1 ?? name;
  const breadcrumbLabel = pickLocale(seo?.breadcrumbLabel, locale) ?? name;

  const trips = visibleTrips(destination.trips, seo);
  const priorityOptions = {
    priority: seo?.trips?.priority,
    off: seo?.trips?.off,
    last: seo?.trips?.last,
  };

  // --- Generic content (Egypt pages and general cancellation/refund FAQ) ---
  const intro = getPageIntro({ locale, slug });
  const content = getPageExtraContent({ locale, slug: slug as PageSlug });

  const nearby = nearbyDestinations(
    destination,
    await api.destination.list({}).catch(() => []),
  ).map((d) => ({ slug: d.slug, name: localeAttribute(d, "name") || d.nameEn }));

  // Country level in the breadcrumb (only countries with a country page: Egypt, Turkey).
  const country = (await api.country.list().catch(() => [])).find(
    (c) => c.id === destination.countryId,
  );
  const countryKey = country ? getCountrySeoKey(country) : null;
  const countryCrumb =
    country && countryKey
      ? {
          name: localeAttribute(country, "name") || country.nameEn,
          href: `/destinations/country/${countryKey}`,
        }
      : null;

  const pageUrl = `${baseUrl}/${locale}${destinationHref(slug)}`;
  const breadcrumbItems = [
    { name: t("breadcrumbHome"), url: `${baseUrl}/${locale}` },
    {
      name: t("breadcrumbDestinations"),
      url: `${baseUrl}/${locale}/destinations`,
    },
    ...(countryCrumb
      ? [{ name: countryCrumb.name, url: `${baseUrl}/${locale}${countryCrumb.href}` }]
      : []),
    { name: customMeta?.h1 ?? breadcrumbLabel, url: pageUrl },
  ];

  // Destinations with SEO config: one @graph (BreadcrumbList + ItemList + FAQPage) in the page language.
  // Others keep their previous structured data.
  const jsonLdScripts: object[] = seo
    ? [
        {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "BreadcrumbList",
              itemListElement: breadcrumbItems.map((item, index) => ({
                "@type": "ListItem",
                position: index + 1,
                name: item.name,
                item: item.url,
              })),
            },
            {
              "@type": "ItemList",
              name: h1,
              itemListOrder: "https://schema.org/ItemListOrderAscending",
              itemListElement: sortRecommendedTours(trips, priorityOptions).map(
                (trip, index) => ({
                  "@type": "ListItem",
                  position: index + 1,
                  url: `${baseUrl}/${locale}/trips/${trip.slug}`,
                  name: localeAttribute(trip, "title"),
                }),
              ),
            },
            ...(customFaq
              ? [
                  {
                    "@type": "FAQPage",
                    mainEntity: customFaq.items.map((item) => ({
                      "@type": "Question",
                      name: item.question,
                      acceptedAnswer: {
                        "@type": "Answer",
                        text: toPlainText(item.answer),
                      },
                    })),
                  },
                ]
              : getFaqSchema(content)
                ? [
                    {
                      "@type": "FAQPage",
                      mainEntity: getFaqSchema(content)!.mainEntity,
                    },
                  ]
                : []),
          ],
        },
      ]
    : [
        ...(getFaqSchema(content) ? [getFaqSchema(content)!] : []),
        cleanSchema(
          generateDestinationSchema({
            destination: {
              name,
              description: intro,
              image: destination.imageUrl,
              slug,
              trips: trips.map((trip) => ({
                title: localeAttribute(trip, "title"),
                slug: trip.slug,
              })),
            },
            locale,
            baseUrl,
          }),
        ),
        cleanSchema(generateBreadcrumb(breadcrumbItems)),
      ];

  // Títulos dinámicos para las FAQ según el idioma
  const faqTitles: Record<string, string> = {
    ru: "Часто задаваемые вопросы",
    tr: "Sıkça Sorulan Sorular",
    de: "Häufig gestellte Fragen",
    en: "Frequently Asked Questions",
  };

  return (
    <main className="container mx-auto mt-12 px-4 py-8 md:mt-20 lg:mt-20 lg:px-6">
      {locale === "de" && !destination.nameDe?.trim() && (
        <p className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
          Dieses Reiseziel ist noch nicht auf Deutsch verfügbar. Die Inhalte
          werden vorübergehend auf Englisch angezeigt.
        </p>
      )}
      {jsonLdScripts.map((schema, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(schema).replace(/</g, "\\u003c"),
          }}
        />
      ))}

      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-2 mt-2">
        <ol className="flex flex-wrap items-center gap-1 text-sm text-gray-500">
          <li>
            <Link href="/" className="hover:text-primary hover:underline">
              {t("breadcrumbHome")}
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="h-4 w-4" />
          </li>
          <li>
            <Link
              href="/destinations"
              className="hover:text-primary hover:underline"
            >
              {t("breadcrumbDestinations")}
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="h-4 w-4" />
          </li>
          {countryCrumb && (
            <>
              <li>
                <Link
                  href={countryCrumb.href}
                  className="hover:text-primary hover:underline"
                >
                  {countryCrumb.name}
                </Link>
              </li>
              <li aria-hidden="true">
                <ChevronRight className="h-4 w-4" />
              </li>
            </>
          )}
          <li aria-current="page" className="font-medium text-gray-700">
            {breadcrumbLabel}
          </li>
        </ol>
      </nav>

      {/* Banner */}
      <div className="relative mb-6 mt-2 h-64 w-full overflow-hidden rounded-xl">
        <Image
          src={destination.imageUrl}
          alt={name}
          fill
          className="object-cover"
          priority
        />
        <div className="absolute inset-0 flex items-end bg-black bg-opacity-40">
          <div className="p-6">
            <h1 className="text-4xl font-bold text-white">{h1}</h1>
            <p className="mt-2 text-white text-opacity-90">
              {t("tripsAvailable", { count: trips.length })}
            </p>
          </div>
        </div>
      </div>

      {/* Booking benefits (claims backed by the cancellation/refund FAQ) */}
      <ul className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: MapIcon, key: "usp1" },
          { icon: Wallet, key: "usp2" },
          { icon: CalendarCheck, key: "usp3" },
          { icon: MessageCircle, key: "usp4" },
        ].map(({ icon: Icon, key }) => (
          <li key={key} className="flex items-start gap-3 rounded-lg border border-gray-100 bg-gray-50 p-3">
            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <p className="font-semibold text-gray-900">{t(`${key}Title`)}</p>
              <p className="text-sm text-gray-600">{t(`${key}Text`)}</p>
            </div>
          </li>
        ))}
      </ul>

      {/* Season notice */}
      {seasonNotice && (
        <section className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="font-medium text-amber-900">{seasonNotice}</p>
          {seasonChips.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {seasonChips.map((chip) => (
                <li key={chip.slug}>
                  <Link
                    href={`/trips/${chip.slug}`}
                    className="inline-block rounded-full border border-amber-300 bg-white px-3 py-1 text-sm font-medium text-amber-900 hover:bg-amber-100"
                  >
                    {chip.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Intro */}
      {customIntro ? (
        <p className="mb-6 p-2 text-lg leading-relaxed text-gray-700">
          <RichText text={customIntro.lead} strongLinks />
        </p>
      ) : (
        // Generic intro: rich text (`[label](trip:<slug>)`), blank lines split paragraphs.
        <div className="mb-6 space-y-4 p-2 text-center text-lg leading-relaxed text-gray-700">
          {intro.split(/\n\s*\n/).map((paragraph, index) => (
            <p key={index}>
              <RichText text={paragraph.trim()} strongLinks />
            </p>
          ))}
        </div>
      )}

      {/* Available Trips */}
      <h2 className="mb-6 text-2xl font-semibold">{t("availableTrips")}</h2>
      <DestinationTrips
        trips={trips}
        locale={locale}
        priority={seo?.trips?.priority}
        offSlugs={seo?.trips?.off}
        lastSlugs={seo?.trips?.last}
        lastTripTypes={
          seo?.season?.lowSeason ? seo.season.lastTripTypes : undefined
        }
      />

      {/* Full intro text */}
      {customIntro && customIntro.body.length > 0 && (
        <section className="mb-12 space-y-4 text-lg leading-relaxed text-gray-700">
          {customIntro.body.map((paragraph, index) => (
            <p key={index}>
              <RichText text={paragraph} strongLinks />
            </p>
          ))}
        </section>
      )}

      {/* Destination FAQ: answers are in the server HTML (native <details>, no JS needed) */}
      {customFaq && customFaq.items.length > 0 && (
        <section className="mb-12 rounded-lg border border-primary/10 bg-white p-6 shadow-md">
          <h2 className="mb-6 text-2xl font-semibold">{customFaq.title}</h2>
          <div className="space-y-3">
            {customFaq.items.map((item) => (
              <details
                key={item.question}
                className="group rounded-lg border border-gray-100 bg-gray-50/50 p-4 shadow-sm"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold text-gray-800">
                  <h3>{item.question}</h3>
                  <ChevronRight className="h-5 w-5 shrink-0 transition-transform group-open:rotate-90" />
                </summary>
                <p className="mt-3 leading-relaxed text-gray-700">
                  <RichText text={item.answer} />
                </p>
              </details>
            ))}
          </div>
        </section>
      )}

      {/* Contenido Extra + FAQ genérico */}
      {content && (
        <div className="mb-12 space-y-12">
          {content.sections.map((section) => (
            <section
              key={section.title}
              className="rounded-lg border border-gray-100 bg-gray-50 p-6 shadow-sm"
            >
              <h2 className="mb-4 text-2xl font-semibold text-gray-900">
                {section.title}
              </h2>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {section.items.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-3 rounded-lg border border-gray-100 bg-white p-3 text-gray-700"
                  >
                    <CircleCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                    <span>
                      <RichText text={item} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          {content.faq.length > 0 && (
            <section className="rounded-lg border border-primary/10 bg-white p-6 shadow-md">
              <h2 className="mb-6 text-2xl font-semibold">
                {faqTitles[locale] || faqTitles.en}
              </h2>
              <div className="space-y-6">
                {content.faq.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-gray-100 bg-gray-50/50 p-4 shadow-sm transition-colors hover:bg-gray-50"
                  >
                    <h3 className="mb-2 text-lg font-semibold text-gray-800">
                      {item.question}
                    </h3>
                    <RichTextBlocks text={item.answer} />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Nearby destinations: internal links between destinations */}
      {nearby.length > 0 && (
        <section className="mb-12">
          <h2 className="mb-4 text-2xl font-semibold">{t("nearbyDestinations")}</h2>
          <ul className="flex flex-wrap items-center gap-y-2 text-lg">
            {nearby.map((d) => (
              <li
                key={d.slug}
                className="border-r border-gray-300 px-3 first:pl-0 last:border-r-0"
              >
                <Link
                  href={destinationHref(d.slug)}
                  className="text-primary underline underline-offset-4 hover:no-underline"
                >
                  {d.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
