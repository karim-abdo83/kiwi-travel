import { privateToursEnabled } from "./private-tours";
import { ticketPlanForLocale, type GroupPackage, type TicketPricing } from "./ticket-pricing";

export type CardPricing = {
  serviceFormat: "group" | "private" | null;
  isVip: boolean;
  manualQuote: boolean;
  partyPricesInCents: number[];
  ticketPricing: TicketPricing | null;
  adultTripPriceInCents: number;
  englishAdultTripPriceInCents: number | null;
};

export function isPrivateTourPricing(trip: CardPricing) {
  return privateToursEnabled && (trip.serviceFormat === "private" || trip.isVip);
}

export function configuredPrivateBasePrice(trip: CardPricing, locale: string) {
  const usesEnglishPrice = locale === "en" || locale === "de";
  const cents = usesEnglishPrice ? trip.englishAdultTripPriceInCents : trip.adultTripPriceInCents;
  if (cents === null || !Number.isSafeInteger(cents) || cents <= 0) return null;
  return { currency: usesEnglishPrice ? "EUR" : "USD", cents } as const;
}

export function groupPackageForLocale(trip: CardPricing, locale: string): GroupPackage | undefined {
  const settings = trip.ticketPricing?.package;
  if (!settings || !isPrivateTourPricing(trip)) return undefined;
  const base = configuredPrivateBasePrice(trip, locale);
  if (!base) return undefined;
  return {
    included: settings.included, capacity: settings.capacity, currency: base.currency,
    baseCents: base.cents, extraCents: Math.round((base.currency === "EUR" ? settings.extraEur : settings.extraUsd) * 100),
  };
}

export function groupCardPrice(trip: CardPricing, locale: string) {
  if (!isPrivateTourPricing(trip)) return null;
  if (trip.manualQuote) return { kind: "quote" } as const;

  const plan = ticketPlanForLocale(trip.ticketPricing, locale);
  const groupPriced = trip.ticketPricing?.package || (plan
    ? plan.categories.some(({ rate }) => rate.kind === "tiered")
    : trip.partyPricesInCents.length > 0);
  if (!groupPriced) return null;

  const base = configuredPrivateBasePrice(trip, locale);
  return base ? { kind: "price", ...base } as const : { kind: "quote" } as const;
}

export function groupCardPriceLabel(price: Extract<NonNullable<ReturnType<typeof groupCardPrice>>, { kind: "price" }>, locale: string) {
  const amount = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: price.currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: price.cents % 100 ? 2 : 0,
  }).format(price.cents / 100);
  if (locale === "de") return `Ab ${amount} / pro Gruppe`;
  if (locale === "ru") {
    const symbol = price.currency === "EUR" ? "€" : "$";
    const number = new Intl.NumberFormat("ru", { minimumFractionDigits: price.cents % 100 ? 2 : 0 }).format(price.cents / 100);
    return `От ${symbol}${number} / за группу`;
  }
  if (locale === "tr") return `${amount}’dan başlayan fiyatlarla / grup başına`;
  return `From ${amount} / per group`;
}
