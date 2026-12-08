import type { ComponentProps } from "react";
import { groupCardPrice, groupCardPriceLabel, type CardPricing } from "@/lib/group-card-price";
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
  return (
    <>
      <TripPrice {...priceProps} currency={priceProps.currency ?? "$"} salePrice={salePrice} />
      {perPersonLabel && <div className="text-xs text-muted-foreground">{perPersonLabel}</div>}
    </>
  );
}
