import { germanStaticEligible } from "@/lib/seo/german-catalog";
import { getLocale } from "next-intl/server";
import { Search } from "./_components/search";
import { SearchProvider } from "./_components/search-provider";
import { TripResults } from "./_components/trip-results";
import { Metadata } from "next";
import { localizedSeo } from "@/lib/seo/alternates";
import { privateToursEnabled } from "@/lib/private-tours";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();

  const title =
    locale === "en"
      ? "Explore Trips & Tours Worldwide with Local Experts"
      : locale === "ru"
        ? "Туры и экскурсии по всему миру с местными гидами"
        : locale === "tr"
          ? "Dünya Çapında Turlar ve Geziler – Yerel Rehberlerle"
          : "Ausflüge und Touren weltweit mit lokalen Experten";

  const description =
    locale === "en"
      ? "Browse all available trips and tours by destination, duration and price. Book unforgettable experiences with Karim Tour."
      : locale === "ru"
        ? "Выберите туры и экскурсии по направлениям, длительности и цене. Онлайн-бронирование с Karim Tour."
        : locale === "tr"
          ? "Destinasyona, süreye ve fiyata göre tüm turları keşfedin. Karim Tour ile kolay rezervasyon."
          : "Entdecken Sie verfügbare Ausflüge nach Reiseziel, Dauer und Preis. Buchen Sie besondere Erlebnisse mit Karim Tour.";

  return {
    title,
    description,
    ...localizedSeo("/trips", locale, ["en", "ru", "tr"], await germanStaticEligible("/trips").catch(() => false)),
  };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const awaitedSearchParams = await searchParams;
  const format = privateToursEnabled &&
    (awaitedSearchParams.format === "group" || awaitedSearchParams.format === "private-vip")
    ? awaitedSearchParams.format
    : undefined;

  const initialSearchValue =
    typeof awaitedSearchParams.search === "string"
      ? awaitedSearchParams.search
      : awaitedSearchParams.search instanceof Array
        ? awaitedSearchParams.search[0]
        : undefined;
  const countryParam =
    typeof awaitedSearchParams.country === "string"
      ? awaitedSearchParams.country
      : awaitedSearchParams.country instanceof Array
        ? awaitedSearchParams.country[0]
        : undefined;
  const parsedCountryId = Number(countryParam);
  const initialCountryIds =
    Number.isInteger(parsedCountryId) && parsedCountryId > 0
      ? [parsedCountryId]
      : [];

  return (
    <main className="container mx-auto mt-14 flex grid-cols-3 flex-col-reverse gap-4 px-4 py-8 lg:grid lg:px-0">
      <SearchProvider
        key={JSON.stringify([initialCountryIds, initialSearchValue, format])}
        initialSearchValue={{ countries: initialCountryIds, search: privateToursEnabled ? initialSearchValue : undefined, format }}
      >
        <TripResults />
        <Search
          initialValue={initialSearchValue}
          initialCountryIds={initialCountryIds}
          initialFormat={format}
        />
      </SearchProvider>
    </main>
  );
}
