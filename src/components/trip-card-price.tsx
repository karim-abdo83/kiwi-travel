import { groupCardPrice, groupCardPriceLabel, type CardPricing } from "@/lib/group-card-price";
import { quoteLabel } from "@/lib/private-tours";
import { TripPrice } from "./trip-price";

export function TripCardPrice({
  trip, locale, perPersonLabel,
}: {
  trip: CardPricing & { originalAdultTripPriceInCents: number | null };
  locale: string;
  perPersonLabel?: string;
}) {
  const group = groupCardPrice(trip, locale);
  if (group?.kind === "quote") {
    return <span className="text-lg font-bold text-black dark:text-white">{quoteLabel(locale)}</span>;
  }

  if (group?.kind === "price") {
    // The stored original is an adult price, with no separate group reference price.
    return <span className="text-lg font-bold text-black dark:text-white">{groupCardPriceLabel(group, locale)}</span>;
  }

  const eur = (locale === "en" || locale === "de") && trip.englishAdultTripPriceInCents !== null;
  const cents = eur ? trip.englishAdultTripPriceInCents! : trip.adultTripPriceInCents;
  const original = locale === "en" || locale === "de" ? null : trip.originalAdultTripPriceInCents;

  return (
    <>
      <TripPrice
        className="text-black dark:text-white"
        currency={eur ? "€" : "$"}
        salePrice={cents / 100}
        originalPrice={original === null ? null : original / 100}
      />
      {perPersonLabel && <div className="text-xs text-muted-foreground">{perPersonLabel}</div>}
    </>
  );
}
