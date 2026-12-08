import { privateToursEnabled } from "./private-tours";
import { quoteTickets, ticketPlanForLocale, type TicketCategory, type TicketPricing } from "./ticket-pricing";

export type CardPricing = {
  serviceFormat: "group" | "private" | null;
  isVip: boolean;
  manualQuote: boolean;
  partyPricesInCents: number[];
  ticketPricing: TicketPricing | null;
};

export function groupCardPrice(trip: CardPricing, locale: string) {
  if (!privateToursEnabled || (trip.serviceFormat !== "private" && !trip.isVip)) return null;
  if (trip.manualQuote) return { kind: "quote" } as const;

  const plan = ticketPlanForLocale(trip.ticketPricing, locale);
  if (!plan) {
    const totals = trip.partyPricesInCents.flatMap((price, index) =>
      Number.isSafeInteger(price) && price > 0 ? [price * (index + 1)] : [],
    );
    if (!trip.partyPricesInCents.length) return null;
    return totals.length
      ? { kind: "price", currency: "USD", cents: Math.min(...totals) } as const
      : { kind: "quote" } as const;
  }

  const tiered = plan.categories.filter((category) => category.rate.kind === "tiered");
  if (!tiered.length) return null;
  let minimum = Infinity;
  const lastTier = Math.max(...tiered.map(({ rate }) => rate.kind === "tiered" ? rate.prices.length : 0));
  for (let size = 1; size <= lastTier; size++) {
    const unitPrice = ({ rate }: TicketCategory) => {
      const price = rate.kind === "free" ? 0 : rate.kind === "fixed" ? rate.price : rate.prices[size - 1];
      return price !== undefined && Number.isFinite(price) && price >= 0 ? Math.round(price * 100) : Infinity;
    };
    const counted = plan.categories.filter((category) => category.countsForPricing && Number.isFinite(unitPrice(category)))
      .sort((a, b) => unitPrice(a) - unitPrice(b));
    const cheapestInsideLimit = counted.find((category) => category.countsForCapacity);
    const cheapestOutsideLimit = counted.find((category) => !category.countsForCapacity);

    // Each candidate contains a tiered ticket. Fill the remaining group with the
    // cheapest eligible tickets for each way of splitting the capacity allowance.
    for (const anchor of tiered) {
      if (!(unitPrice(anchor) > 0 && Number.isFinite(unitPrice(anchor)))) continue;
      const remaining = size - Number(anchor.countsForPricing);
      const capacity = plan.capacity - Number(anchor.countsForCapacity);
      for (let inside = 0; inside <= Math.min(remaining, capacity); inside++) {
        const outside = remaining - inside;
        if ((inside && !cheapestInsideLimit) || (outside && !cheapestOutsideLimit)) continue;
        const selection: Record<string, number> = { [anchor.id]: 1 };
        if (inside && cheapestInsideLimit) selection[cheapestInsideLimit.id] = (selection[cheapestInsideLimit.id] ?? 0) + inside;
        if (outside && cheapestOutsideLimit) selection[cheapestOutsideLimit.id] = (selection[cheapestOutsideLimit.id] ?? 0) + outside;
        const quote = quoteTickets(plan, selection, locale);
        if (quote && quote.totalPriceInCents > 0) minimum = Math.min(minimum, quote.totalPriceInCents);
      }
    }
  }

  return Number.isFinite(minimum)
    ? { kind: "price", currency: plan.currency, cents: minimum } as const
    : { kind: "quote" } as const;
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
