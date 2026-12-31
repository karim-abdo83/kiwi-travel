import { PublicTourCardFooter } from "@/components/public-tour-card-footer";
import { PublicTourCardLink } from "@/components/public-tour-card-link";
import { TripCardBadge } from "@/components/trip-card-badge";
import { TripCardInfo } from "@/components/trip-card-info";
import { resolveCardPrice } from "@/lib/group-card-price";
import { Link } from "@/i18n/routing";
import { privateTourLabels, quoteLabel } from "@/lib/private-tours";
import { api } from "@/trpc/server";
import Image from "next/image";
import { PLACEHOLDER_IMAGE } from "@/constants";

export type PrivateTour = Awaited<ReturnType<typeof api.trip.listPrivateTours>>[number];

export function PrivateTourCards({ tours, locale }: { tours: PrivateTour[]; locale: string }) {
  const labels = privateTourLabels(locale);
  return (
    <div className="public-tour-grid grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tours.map((tour) => {
        const price = resolveCardPrice(tour, locale);
        return (
          <div className="public-tour-card public-tour-card-clickable min-w-0 overflow-hidden rounded-xl border bg-card shadow" key={tour.id}>
            <div className="relative h-48 shrink-0">
              <TripCardBadge badge={tour.badge} />
              <Image src={tour.image || PLACEHOLDER_IMAGE} alt="" width={480} height={270} className="h-full w-full object-cover" />
            </div>
            <div className="public-tour-body">
              <h3 className="public-tour-title">{tour.title}</h3>
              <p className="mt-1 text-center text-sm text-muted-foreground">{tour.city}</p>
              <TripCardInfo trip={tour} />
            </div>
            <PublicTourCardFooter
              trip={tour}
              locale={locale}
              action={<Link href={`/trips/${tour.slug}`}>{tour.pricingSystem === "legacy" && tour.manualQuote || price.kind === "quote" ? quoteLabel(locale) : tour.confirmation ? labels.request : labels.book}</Link>}
            />
            <PublicTourCardLink href={`/trips/${tour.slug}`} label={tour.title ?? tour.slug} />
          </div>
        );
      })}
    </div>
  );
}
