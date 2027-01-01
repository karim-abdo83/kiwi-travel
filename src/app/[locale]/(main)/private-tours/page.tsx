import { ChevronDown } from "lucide-react";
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
    <main
      data-private-tours-page
      className="mx-auto w-full max-w-[1440px] px-4 pb-14 pt-24 sm:px-6 sm:pb-16 sm:pt-28 lg:px-8"
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="border-b pb-5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
            {labels.privateTours}
          </h1>
        </header>
        {!tours.length ? (
          <div className="rounded-xl border bg-card p-8 text-center text-muted-foreground shadow-sm">
            {labels.empty}
          </div>
        ) : (
          <div className="space-y-4">
            {Array.from(countries, ([country, countryTours]) => (
              <details
                key={country}
                className="group rounded-xl border bg-card shadow-sm transition-colors open:border-primary/30"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-lg font-semibold text-foreground transition-colors hover:bg-muted/40 sm:px-6 sm:py-5 sm:text-xl [&::-webkit-details-marker]:hidden">
                  <span>{countryTours[0]?.countryName}</span>
                  <ChevronDown
                    className="h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="space-y-4 border-t px-4 py-4 sm:px-6 sm:py-5">
                  {Array.from(groupTours(countryTours, "cityId"), ([city, cityTours]) => (
                    <details
                      key={city}
                      className="group/city rounded-lg border bg-background"
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3.5 text-base font-semibold text-foreground transition-colors hover:bg-muted/40 sm:px-5 [&::-webkit-details-marker]:hidden">
                        <span>{cityTours[0]?.city}</span>
                        <ChevronDown
                          className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open/city:rotate-180"
                          aria-hidden="true"
                        />
                      </summary>
                      <div className="border-t p-4 sm:p-5">
                        <PrivateTourCards tours={cityTours} locale={locale} />
                      </div>
                    </details>
                  ))}
                </div>
              </details>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
