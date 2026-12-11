import { TripCardInfo } from "@/components/trip-card-info";
import { TripCardPrice } from "@/components/trip-card-price";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Link } from "@/i18n/routing";
import { mainImage } from "@/lib/utils";
import type { RouterOutputs } from "@/trpc/react";
import Image from "next/image";
import type { CleanTripDefinition } from "../_data/western-turkey-excursions";

type Destination = NonNullable<RouterOutputs["trip"]["listByDestination"]>;

interface CleanExcursionCardsProps {
  destination: Destination;
  trips: readonly CleanTripDefinition[];
  originLabel: string;
  heading: string;
  headingId: string;
}

export function CleanExcursionCards({
  destination,
  trips,
  originLabel,
  heading,
  headingId,
}: CleanExcursionCardsProps) {
  const tripsBySlug = new Map(
    destination.trips.map((trip) => [trip.slug, trip]),
  );
  const allowedTrips = trips
    .map(({ slug, title }) => {
      const trip = tripsBySlug.get(slug);
      return trip ? { ...trip, displayTitle: title } : null;
    })
    .filter((trip): trip is NonNullable<typeof trip> => trip !== null);

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-6 text-2xl font-semibold">
        {heading}
      </h2>

      <div className="grid auto-rows-fr grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {allowedTrips.map((trip) => (
          <Link
            key={trip.slug}
            href={`/trips/${trip.slug}`}
            className="block min-w-0 overflow-hidden rounded-lg transition-all duration-300 ease-in-out hover:-translate-y-1 hover:shadow-xl hover:shadow-gray-200 dark:hover:shadow-gray-800"
          >
            <Card className="flex h-full flex-col">
              <CardHeader className="relative h-48 w-full shrink-0 p-0">
                <Image
                  src={mainImage(trip.assetsUrls)}
                  alt={trip.displayTitle}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  className="object-cover"
                />
              </CardHeader>
              <CardContent className="flex flex-1 flex-col p-3">
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500">
                  {originLabel}
                </p>
                <h3 className="text-center text-base font-semibold leading-snug [overflow-wrap:anywhere]">
                  {trip.displayTitle}
                </h3>
                <TripCardInfo trip={trip} />
                <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-3">
                  <TripCardPrice trip={trip} locale="en"
                    currency="€"
                    salePrice={
                      (trip.englishAdultTripPriceInCents ??
                        trip.adultTripPriceInCents) / 100
                    }
                    originalPrice={null}
                  />
                  <Button>Book Now</Button>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}
