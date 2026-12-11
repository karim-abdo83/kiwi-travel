import type { ComponentProps } from "react";
import { configuredPrivateBasePrice, groupCardPrice, groupCardPriceLabel, isPrivateTourPricing, type CardPricing } from "@/lib/group-card-price";
import { quoteLabel } from "@/lib/private-tours";
import { TripPrice } from "./trip-price";

export function TripCardPrice({
  trip, locale, perPersonLabel, salePrice, ...priceProps
}: Omit<ComponentProps<typeof TripPrice>, "salePrice" | "currency"> & {
  trip: CardPricing;
  locale: string;
  perPersonLabel?: string;
  salePrice?: number;
  currency?: string;
}) {
  const price = groupCardPrice(trip, locale);
  if (price?.kind === "quote") return <span className="font-medium text-primary">{quoteLabel(locale)}</span>;
  if (price) return <span className="font-semibold text-primary">{groupCardPriceLabel(price, locale)}</span>;
  if (salePrice === undefined) return null;
  const base = isPrivateTourPricing(trip) ? configuredPrivateBasePrice(trip, locale) : null;
  return (
    <>
      <TripPrice {...priceProps} currency={base ? (base.currency === "EUR" ? "€" : "$") : priceProps.currency ?? "$"} salePrice={base ? base.cents / 100 : salePrice} />
      {perPersonLabel && <div className="text-xs text-muted-foreground">{perPersonLabel}</div>}
    </>
  );
}
