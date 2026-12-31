import { marketForLocale, type DynamicAdvertised } from "./dynamic-pricing";
import { privateToursEnabled } from "./private-tours";
import { ticketPlanForLocale, type GroupPackage, type TicketPlan, type TicketPricing } from "./ticket-pricing";

export type CardPricing = {
  isAvailable?: boolean;
  pricingSystem?: "legacy" | "dynamic_v2";
  dynamicAdvertised?: DynamicAdvertised;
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
  if (trip.pricingSystem === "dynamic_v2") return undefined;
  const settings = trip.ticketPricing?.package;
  if (!settings || !isPrivateTourPricing(trip)) return undefined;
  const base = configuredPrivateBasePrice(trip, locale);
  if (!base) return undefined;
  return {
    included: settings.included, capacity: settings.capacity, currency: base.currency,
    baseCents: base.cents, extraCents: Math.round((base.currency === "EUR" ? settings.extraEur : settings.extraUsd) * 100),
  };
}

export function minimumTicketPlanPriceInCents(plan: TicketPlan): number | null {
  let minCents = Infinity;
  for (const category of plan.categories) {
    if (category.rate.kind === "fixed") {
      const cents = Math.round(category.rate.price * 100);
      if (cents > 0 && cents < minCents) minCents = cents;
    } else if (category.rate.kind === "tiered") {
      for (let i = 0; i < category.rate.prices.length; i += 1) {
        const cents = Math.round(category.rate.prices[i]! * 100) * (i + 1);
        if (cents > 0 && cents < minCents) minCents = cents;
      }
    }
  }
  return Number.isFinite(minCents) && minCents > 0 ? minCents : null;
}

export function groupCardPrice(trip: CardPricing, locale: string) {
  if (trip.pricingSystem === "dynamic_v2" || !isPrivateTourPricing(trip)) return null;
  if (trip.manualQuote) return { kind: "quote" } as const;

  const plan = ticketPlanForLocale(trip.ticketPricing, locale);
  const usesLegacyPartyPrices =
    !trip.ticketPricing?.package && !plan && trip.partyPricesInCents.length > 0;
  if (usesLegacyPartyPrices) {
    // Legacy partyPricesInCents are USD cents per person; match checkout/server USD currency.
    const minGroupCents = Math.min(
      ...trip.partyPricesInCents.map(
        (perPersonCents, index) => perPersonCents * (index + 1),
      ),
    );
    return Number.isSafeInteger(minGroupCents) && minGroupCents > 0
      ? ({ kind: "price", currency: "USD", cents: minGroupCents } as const)
      : ({ kind: "quote" } as const);
  }

  const groupPriced = trip.ticketPricing?.package ||
    Boolean(plan?.categories.some(({ rate }) => rate.kind === "tiered"));
  if (!groupPriced) return null;

  const base = configuredPrivateBasePrice(trip, locale);
  if (base && (!plan || base.currency === plan.currency)) {
    return { kind: "price", ...base } as const;
  }
  if (!trip.ticketPricing?.package && plan) {
    const minPlanCents = minimumTicketPlanPriceInCents(plan);
    if (minPlanCents !== null) {
      return { kind: "price", currency: plan.currency, cents: minPlanCents } as const;
    }
  }
  return { kind: "quote" } as const;
}

export function resolveStandardCardPrice(trip: CardPricing, locale: string) {
  const plan = ticketPlanForLocale(trip.ticketPricing, locale);
  if (plan) {
    const usesEur = plan.currency === "EUR";
    const configuredCents = usesEur
      ? trip.englishAdultTripPriceInCents
      : trip.adultTripPriceInCents;
    const cents =
      configuredCents !== null && Number.isSafeInteger(configuredCents) && configuredCents > 0
        ? configuredCents
        : minimumTicketPlanPriceInCents(plan) ?? trip.adultTripPriceInCents;
    return { currency: plan.currency, cents } as const;
  }

  const eur =
    (locale === "en" || locale === "de") &&
    trip.englishAdultTripPriceInCents !== null;
  const cents = eur
    ? trip.englishAdultTripPriceInCents!
    : trip.adultTripPriceInCents;
  return { currency: eur ? "EUR" : "USD", cents } as const;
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

export const formatPrice = (price: number) =>
  Number.isInteger(price) ? price.toString() : price.toFixed(2);

/** The price the tour card shows, for every pricing type. `quote`: the card shows "request a quote" instead. */
export function resolveCardPrice(trip: CardPricing, locale: string) {
  if (trip.pricingSystem === "dynamic_v2") {
    if (trip.isAvailable === false) return { kind: "quote" } as const;
    const market = marketForLocale(locale);
    const advertised = market && trip.dynamicAdvertised?.[market];
    return advertised ? {
      kind: "price", currency: advertised.currency, cents: advertised.cents,
      perGroup: advertised.method === "group", advertised,
    } as const : { kind: "quote" } as const;
  }
  const group = groupCardPrice(trip, locale);
  if (group?.kind === "quote") return group;
  if (group) return { ...group, perGroup: true } as const;
  return { kind: "price", ...resolveStandardCardPrice(trip, locale), perGroup: false } as const;
}
