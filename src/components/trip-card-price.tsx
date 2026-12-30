import type { DynamicAdvertisedPrice } from "@/lib/dynamic-pricing";
import { advertisedDetails, pricingLabels } from "@/lib/dynamic-pricing-labels";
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

  if ("advertised" in price && price.advertised) return <AdvertisedTicketPrice price={price.advertised} locale={locale} />;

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


export function AdvertisedTicketPrice({ price, locale }: { price: DynamicAdvertisedPrice; locale: string }) {
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: price.currency,
    minimumFractionDigits: price.cents % 100 || (price.originalCents ?? 0) % 100 ? 2 : 0 });
  return (
    <div className="min-w-0">
      <TripPrice salePrice={price.cents / 100}
        saleLabel={`${pricingLabels(locale).from} ${money.format(price.cents / 100)}`}
        originalPrice={price.originalCents === null ? null : price.originalCents / 100}
        originalLabel={price.originalCents === null ? undefined : money.format(price.originalCents / 100)}
        currency={price.currency === "EUR" ? "€" : "$"} />
      <div className="text-xs text-muted-foreground">{advertisedDetails(price, locale)}</div>
    </div>
  );
}
