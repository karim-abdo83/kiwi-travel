"use client";

import { marketForLocale } from "@/lib/dynamic-pricing";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { TripCardBadge } from "@/components/trip-card-badge";
import { TripCardInfo } from "@/components/trip-card-info";
import { PublicTourCardFooter } from "@/components/public-tour-card-footer";
import { PublicTourCardLink } from "@/components/public-tour-card-link";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Link } from "@/i18n/routing";
import {
  cn,
  localeAttributeFactory,
  mainImage,
} from "@/lib/utils";
import type { RouterOutputs } from "@/trpc/react";
import { CalendarCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useMemo, useState } from "react";
import { sortRecommendedTours } from "@/lib/destination-seo/sort";

type Destination = NonNullable<RouterOutputs["trip"]["listByDestination"]>;
type SortOption = "recommended" | "rating" | "price-asc" | "price-desc" | "private-vip" | "group";

interface DestinationTripsProps {
  trips: Destination["trips"];
  locale: string;
  /** "Default / Recommended" order (trip slugs). Without it, featured trips go first. */
  priority?: readonly string[];
  /** Out-of-season trips: badge on the card, sorted last in "Default / Recommended". */
  offSlugs?: readonly string[];
  /** Trips moved to the end of "Default / Recommended" (before off-season trips), without a badge. */
  lastSlugs?: readonly string[];
  /** Trip-type chips moved to the end of the filter row (English names). */
  lastTripTypes?: readonly string[];
}

export function DestinationTrips({
  trips,
  locale,
  priority,
  offSlugs,
  lastSlugs,
  lastTripTypes,
}: DestinationTripsProps) {
  const t = useTranslations("DestinationTripsPage");
  const localeAttribute = localeAttributeFactory(locale);
  const [selectedTypeId, setSelectedTypeId] = useState<number | null>(null);
  const [sortOption, setSortOption] = useState<SortOption>("recommended");

  const tripTypes = useMemo(() => {
    const typesById = new Map<
      number,
      Destination["trips"][number]["tripTypes"][number]["tripType"]
    >();

    trips.forEach((trip) => {
      trip.tripTypes.forEach(({ tripType }) => {
        typesById.set(tripType.id, tripType);
      });
    });

    const types = Array.from(typesById.values());
    const last = (lastTripTypes ?? []).map((name) => name.trim().toLowerCase());
    if (last.length === 0) return types;
    const lastIndex = (type: (typeof types)[number]) =>
      last.indexOf(type.nameEn.trim().toLowerCase());
    // Keep the original order, but move the configured types to the end (in config order).
    return [
      ...types.filter((type) => lastIndex(type) === -1),
      ...types
        .filter((type) => lastIndex(type) !== -1)
        .sort((a, b) => lastIndex(a) - lastIndex(b)),
    ];
  }, [trips, lastTripTypes]);

  const offSet = useMemo(() => new Set(offSlugs ?? []), [offSlugs]);

  const visibleTrips = useMemo(() => {
    const originalOrder = new Map(trips.map((trip, index) => [trip.id, index]));
    const filteredTrips =
      selectedTypeId === null
        ? trips
        : trips.filter((trip) =>
            trip.tripTypes.some(
              ({ tripType }) => tripType.id === selectedTypeId,
            ),
          );

    if (sortOption === "private-vip" || sortOption === "group") {
      return sortRecommendedTours(filteredTrips.filter((trip) =>
        sortOption === "private-vip" ? trip.eligiblePrivateVip : trip.eligibleGroup,
      ), { priority, off: offSlugs, last: lastSlugs });
    }

    if (sortOption === "recommended") {
      return sortRecommendedTours(filteredTrips, { priority, off: offSlugs, last: lastSlugs });
    }

    const market = marketForLocale(locale);
    const sortPrice = (trip: (typeof filteredTrips)[number]) => trip.pricingSystem === "dynamic_v2"
      ? market && trip.dynamicAdvertised?.[market]?.cents || null
      : locale === "en" || locale === "de" ? trip.englishAdultTripPriceInCents ?? trip.adultTripPriceInCents : trip.adultTripPriceInCents;
    return [...filteredTrips].sort((a, b) => {
      switch (sortOption) {
        case "rating":
          return (
            b.reviewsValue - a.reviewsValue ||
            (originalOrder.get(a.id) ?? 0) - (originalOrder.get(b.id) ?? 0)
          );
        case "price-asc":
        case "price-desc": {
          const first = sortPrice(a);
          const second = sortPrice(b);
          if (first === null || second === null) return Number(first === null) - Number(second === null);
          return (sortOption === "price-asc" ? first - second : second - first) ||
            (originalOrder.get(a.id) ?? 0) - (originalOrder.get(b.id) ?? 0);
        }
        default:
          return (
            (originalOrder.get(a.id) ?? 0) - (originalOrder.get(b.id) ?? 0)
          );
      }
    });
  }, [selectedTypeId, sortOption, trips, priority, offSlugs, lastSlugs, locale]);

  if (trips.length === 0) {
    return <p className="text-gray-500">{t("noTripsAvailable")}</p>;
  }

  return (
    <>
      <div className="mb-6 flex flex-col items-center gap-4">
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={selectedTypeId === null}
            onClick={() => setSelectedTypeId(null)}
            className={cn(
              "border-blue-600 bg-white text-blue-600 hover:border-blue-700 hover:bg-blue-50 hover:text-blue-700",
              selectedTypeId === null &&
                "bg-blue-600 text-white hover:bg-blue-700 hover:text-white",
            )}
          >
            {t("allTripTypes")}
          </Button>
          {tripTypes.map((tripType) => (
            <Button
              key={tripType.id}
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={selectedTypeId === tripType.id}
              onClick={() => setSelectedTypeId(tripType.id)}
              className={cn(
                "border-blue-600 bg-white text-blue-600 hover:border-blue-700 hover:bg-blue-50 hover:text-blue-700",
                selectedTypeId === tripType.id &&
                  "bg-blue-600 text-white hover:bg-blue-700 hover:text-white",
              )}
            >
              {localeAttribute(tripType, "name")}
            </Button>
          ))}
        </div>

        <div className="w-full md:w-auto md:min-w-56">
          <Select
            value={sortOption}
            onValueChange={(value) => setSortOption(value as SortOption)}
          >
            <SelectTrigger aria-label={t("sortBy")} className="h-auto min-h-9 gap-2 whitespace-normal text-left [&>span]:line-clamp-none [&>svg]:shrink-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="private-vip">{t("filterPrivateVip")}</SelectItem>
              <SelectItem value="group">{t("filterGroupEconomy")}</SelectItem>
              <SelectItem value="recommended">
                {t("sortRecommended")}
              </SelectItem>
              <SelectItem value="rating">{t("sortHighestRating")}</SelectItem>
              <SelectItem value="price-asc">{t("sortLowestPrice")}</SelectItem>
              <SelectItem value="price-desc">
                {t("sortHighestPrice")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {visibleTrips.length === 0 ? (
        <p className="mb-12 text-gray-500">{t("noMatchingTrips")}</p>
      ) : (
        <div className="mb-12 public-tour-grid grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {visibleTrips.map((trip) => (
            <div
              key={trip.slug}
              className="public-tour-item min-w-0 overflow-hidden rounded-lg transition-all duration-300 ease-in-out hover:-translate-y-1 hover:shadow-xl hover:shadow-gray-200 dark:hover:shadow-gray-800"
            >
              <Card className="public-tour-card public-tour-card-clickable">
                <CardHeader className="relative h-48 w-full shrink-0 p-0">
                  <TripCardBadge badge={trip.badge} />
                  {offSet.has(trip.slug) && (
                    <span className="absolute right-3 top-3 z-10 rounded-md bg-gray-800/90 px-2.5 py-1 text-xs font-semibold text-white shadow-sm">
                      {t("outOfSeason")}
                    </span>
                  )}
                  <Image
                    src={mainImage(trip.assetsUrls)}
                    alt={localeAttribute(trip, "title")}
                    fill
                    className="object-cover"
                  />
                </CardHeader>
                <CardContent className="public-tour-body">
                  <h3
                    className="public-tour-title"
                    title={localeAttribute(trip, "title")}
                  >
                    {localeAttribute(trip, "title")}
                  </h3>
                  <TripCardInfo trip={trip} />
                  <p
                    className="mt-2 flex w-fit cursor-help items-center gap-1 text-sm font-medium text-green-700"
                    title={t("usp3Text")}
                  >
                    <CalendarCheck className="size-4" aria-hidden="true" />
                    {t("usp3Title")}
                  </p>
                </CardContent>
                <PublicTourCardFooter trip={trip} locale={locale}
                  action={<Button asChild><Link href={`/trips/${trip.slug}`}>{t("bookNow")}</Link></Button>}
                />
                <PublicTourCardLink href={`/trips/${trip.slug}`} label={localeAttribute(trip, "title")} />
              </Card>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
