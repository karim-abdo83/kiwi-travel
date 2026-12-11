import { privateTourIndexLocales } from "@/lib/seo/private-tour-eligibility";
import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { privateTourLabels, privateToursEnabled } from "@/lib/private-tours";
import { buildAlternates, type AppLocale } from "@/lib/seo/alternates";
import { api } from "@/trpc/server";
import { PrivateTourCards, type PrivateTour } from "../_components/private-tour-cards";

function groupTours(tours: PrivateTour[], key: "countryId" | "cityId") {
  const groups = new Map<number, PrivateTour[]>();
  for (const tour of tours) {
    const group = groups.get(tour[key]);
    if (group) group.push(tour);
    else groups.set(tour[key], [tour]);
  }
  return groups;
}

export async function generateMetadata() {
  const locale = (await getLocale()) as AppLocale;
  const available: AppLocale[] = await privateTourIndexLocales().catch(() => []);
  return {
    title: privateTourLabels(locale).privateTours,
    alternates: buildAlternates("/private-tours", locale, available),
    ...(available.includes(locale) ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function PrivateToursPage() {
  if (!privateToursEnabled) notFound();
  const locale = (await getLocale()) as AppLocale;
  const labels = privateTourLabels(locale);
  const tours = await api.trip.listPrivateTours({ locale, featured: false });
  const countries = groupTours(tours, "countryId");
  return (
    <main className="container mx-auto space-y-5 px-4 py-12">
      <h1 className="text-3xl font-bold">{labels.privateTours}</h1>
      {!tours.length && <p>{labels.empty}</p>}
      {Array.from(countries, ([country, countryTours]) => (
        <details key={country} className="space-y-3 rounded-lg border p-4">
          <summary className="cursor-pointer text-xl font-semibold">{countryTours[0]?.countryName}</summary>
          {Array.from(groupTours(countryTours, "cityId"), ([city, cityTours]) => (
            <details key={city} className="space-y-3 rounded-lg border p-4">
              <summary className="cursor-pointer font-semibold">{cityTours[0]?.city}</summary>
              <PrivateTourCards tours={cityTours} locale={locale} />
            </details>
          ))}
        </details>
      ))}
    </main>
  );
}
