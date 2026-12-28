import {
  groupCardPriceLabel,
  resolveCardPrice,
  type CardPricing,
} from "@/lib/group-card-price";
import { quoteLabel } from "@/lib/private-tours";
import { TripPrice } from "./trip-price";

export function TripCardPrice({
  trip, locale, perPersonLabel,
}: {
  trip: CardPricing & { originalAdultTripPriceInCents: number | null };
  locale: string;
  perPersonLabel?: string;
}) {
  const price = resolveCardPrice(trip, locale);
  if (price.kind === "quote") {
    return <span className="text-lg font-bold text-black dark:text-white">{quoteLabel(locale)}</span>;
  }

  const { currency, cents, perGroup } = price;
  const original = trip.originalAdultTripPriceInCents;
  const reference = cents > 0 && original !== null && Number.isSafeInteger(original) && original > cents
    ? original / 100
    : null;

  return (
    <>
      <TripPrice
        className="text-black dark:text-white"
        currency={currency === "EUR" ? "€" : "$"}
        salePrice={cents / 100}
        originalPrice={reference}
        saleLabel={perGroup ? groupCardPriceLabel(price, locale) : undefined}
      />
      {!perGroup && perPersonLabel && <div className="text-xs text-muted-foreground">{perPersonLabel}</div>}
    </>
  );
}
