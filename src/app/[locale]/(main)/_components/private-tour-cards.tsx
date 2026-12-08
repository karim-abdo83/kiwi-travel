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
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tours.map((tour) => {
        const price = groupCardPrice(tour, locale);
        return (
        <Link className="overflow-hidden rounded-lg border bg-background" key={tour.id} href={`/trips/${tour.slug}`}>
          <Image src={tour.image || PLACEHOLDER_IMAGE} alt="" width={480} height={270} className="h-44 w-full object-cover" />
          <div className="space-y-2 p-4">
            <h3 className="font-semibold">{tour.title}</h3>
            <p>{tour.city}</p>
            {price?.kind === "price" && <p className="font-semibold text-primary">{groupCardPriceLabel(price, locale)}</p>}
            <p className="font-medium text-primary">{tour.manualQuote || price?.kind === "quote" ? quoteLabel(locale) : tour.confirmation ? labels.request : labels.book}</p>
          </div>
        </Link>
        );
      })}
    </div>
  );
}
