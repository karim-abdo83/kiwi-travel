import { ContentProtection } from "@/components/content-protection";
import { destinationHref } from "@/lib/destination-url";
import { api } from "@/trpc/server";
import { getCountrySlug } from "@/lib/country-slug";
import { searchDisplayName } from "@/lib/tour-search";
import { privateTourCounts } from "@/lib/seo/private-tour-eligibility";
import type { AppLocale } from "@/lib/seo/alternates";
import { routing } from "@/i18n/routing";
import Header from "./_components/header";
import Footer from "./_components/footer";
import ReviewFeedback from "./_components/review-feedback";
import ConfirmFeedback from "./_components/confirm-feedback";
import ContactsSidebar from "./_components/contacts-sidebar";
import { PageParams } from "@/types/page-params";
import { getLocale, getTranslations } from "next-intl/server";
import { Metadata } from "next";
import { env } from "@/env";
import { auth } from "@clerk/nextjs/server";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: PageParams<{ locale: string }>): Promise<Metadata> {
  const t = await getTranslations("Metadata");

  return {
    metadataBase: new URL(env.NEXT_PUBLIC_APP_URL || "https://karimtor.com"),
    title: {
      default: t("title"),
      template: "%s | Karim Tour",
    },
    description: t("description"),
    keywords: t("keywords"),
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      title: "Karim Tour",
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}



export default async function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [{ userId }, locale, countries, destinations, counts] = await Promise.all([
    auth(),
    getLocale() as Promise<AppLocale>,
    api.country.list().catch(() => []),
    api.destination.list({}).catch(() => []),
    privateTourCounts().catch(() => undefined),
  ]);
  const displayName = ({ nameEn, nameRu, nameTr, nameDe }: {
    nameEn: string; nameRu: string; nameTr: string; nameDe: string | null;
  }) => searchDisplayName(locale, { en: nameEn, ru: nameRu, tr: nameTr, de: nameDe });
  const groups = countries.map((country) => ({
    id: country.id,
    name: displayName(country),
    href: `/destinations/country/${getCountrySlug(country)}`,
    destinations: destinations.filter((destination) => destination.countryId === country.id).map((destination) => ({
      id: destination.id,
      name: displayName(destination),
      href: destinationHref(destination.slug),
    })),
  }));

  return (
    <>
      <Header groups={groups} showPrivateTours={(counts?.[locale] ?? 0) > 0} />
      {children}
      <Footer />
      {
        userId !== null && (
          <>
            <ReviewFeedback />
            <ConfirmFeedback />
          </>
        )
      }
      <ContactsSidebar />
      <ContentProtection />
    </>
  );
}
