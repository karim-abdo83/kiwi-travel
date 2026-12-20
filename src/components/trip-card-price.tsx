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

  const eur = group?.currency === "EUR" ||
    (!group && (locale === "en" || locale === "de") && trip.englishAdultTripPriceInCents !== null);
  const cents = group?.cents ?? (eur ? trip.englishAdultTripPriceInCents! : trip.adultTripPriceInCents);
  const original = trip.originalAdultTripPriceInCents;
  const reference = cents > 0 && original !== null && Number.isSafeInteger(original) && original > cents
    ? original / 100
    : null;

  return (
    <>
      <TripPrice
        className="text-black dark:text-white"
        currency={eur ? "€" : "$"}
        salePrice={cents / 100}
        originalPrice={reference}
        saleLabel={group ? groupCardPriceLabel(group, locale) : undefined}
      />
      {!group && perPersonLabel && <div className="text-xs text-muted-foreground">{perPersonLabel}</div>}
    </>
  );
}
