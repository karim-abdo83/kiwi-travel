import { TripCardBadge } from "@/components/trip-card-badge";
import { TripCardInfo } from "@/components/trip-card-info";
import { groupCardPrice, groupCardPriceLabel } from "@/lib/group-card-price";
import { Link } from "@/i18n/routing";
import { privateTourLabels, quoteLabel } from "@/lib/private-tours";
import { api } from "@/trpc/server";
import Image from "next/image";
import { PLACEHOLDER_IMAGE } from "@/constants";

export type PrivateTour = Awaited<ReturnType<typeof api.trip.listPrivateTours>>[number];

export function PrivateTourCards({ tours, locale }: { tours: PrivateTour[]; locale: string }) {
  const labels = privateTourLabels(locale);
  return (
    <div className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tours.map((tour) => {
        const price = groupCardPrice(tour, locale);
        return (
          <Link
            className="flex min-w-0 flex-col overflow-hidden rounded-lg border bg-background"
            key={tour.id}
            href={`/trips/${tour.slug}`}
          >
            <div className="relative h-48 shrink-0">
              <TripCardBadge badge={tour.badge} />
              <Image src={tour.image || PLACEHOLDER_IMAGE} alt="" width={480} height={270} className="h-full w-full object-cover" />
            </div>
            <div className="flex flex-1 flex-col p-3">
              <h3 className="text-center font-semibold leading-snug [overflow-wrap:anywhere]">{tour.title}</h3>
              <p className="mt-1 text-center text-sm text-muted-foreground">{tour.city}</p>
              <TripCardInfo trip={tour} />
              <div className="mt-auto space-y-1 pt-3">
                {price?.kind === "price" && <p className="font-semibold text-primary">{groupCardPriceLabel(price, locale)}</p>}
                <p className="font-medium text-primary">{tour.manualQuote || price?.kind === "quote" ? quoteLabel(locale) : tour.confirmation ? labels.request : labels.book}</p>
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
