import React from "react";
import { TripPrice } from "@/components/trip-price";
import {
  currencyForLocale,
  type MarketPricing,
  type PricingLocale,
  type PricingTicket,
} from "@/lib/dynamic-pricing";
import {
  formatTicketAgeRange,
  pricingLabels,
} from "@/lib/dynamic-pricing-labels";
import { formatPrice } from "@/lib/group-card-price";

function ticketUnitSubtitle(
  ticket: PricingTicket,
  locale: PricingLocale,
  symbol: string,
) {
  const t = pricingLabels(locale);
  const parts: string[] = [t[ticket.method]];

  if (ticket.method === "unit" && ticket.unitCapacity !== undefined) {
    parts.push(t.capacity.replace("{count}", String(ticket.unitCapacity)));
  } else if (ticket.method === "group") {
    if (ticket.included !== undefined) {
      parts.push(`${t.included}: ${ticket.included}`);
      if (ticket.additionalPrice !== undefined) {
        parts.push(
          `${t.extra}: ${symbol}${formatPrice(ticket.additionalPrice)}`,
        );
      }
    } else if (ticket.maxParticipants !== undefined) {
      parts.push(t.atMost.replace("{count}", String(ticket.maxParticipants)));
    }
  }

  return parts.join(" · ");
}

function TicketPriceRow({
  ticket,
  locale,
  symbol,
}: {
  ticket: PricingTicket;
  locale: PricingLocale;
  symbol: string;
}) {
  const t = pricingLabels(locale);
  const name =
    ticket.labels[locale]?.trim() ||
    ticket.labels.en?.trim() ||
    ticket.labels.de?.trim() ||
    ticket.labels.ru?.trim() ||
    "";
  const ageRange = formatTicketAgeRange(ticket.minAge, ticket.maxAge, locale);
  const unitSubtitle = ticketUnitSubtitle(ticket, locale, symbol);
  const validOriginal =
    ticket.price > 0 &&
    ticket.original !== undefined &&
    ticket.original > ticket.price
      ? ticket.original
      : null;

  return (
    <div
      data-dynamic-price-row={ticket.method === "supplement" ? "supplement" : "base"}
      className="flex items-start justify-between gap-3"
    >
      <div className="min-w-0 flex-1">
        <div className="break-words text-sm font-semibold leading-snug text-gray-700 [overflow-wrap:anywhere]">
          <span>{name}</span>
          {ageRange && (
            <span className="ml-1 font-normal text-gray-500">({ageRange})</span>
          )}
        </div>
        <div className="mt-0.5 text-xs text-gray-500">{unitSubtitle}</div>
      </div>
      <div className="shrink-0 text-right">
        {ticket.price === 0 ? (
          <span className="text-base font-semibold text-green-600">
            {t.free}
          </span>
        ) : (
          <TripPrice
            currency={symbol}
            salePrice={ticket.price}
            originalPrice={validOriginal}
            align="end"
            className="text-gray-900"
          />
        )}
      </div>
    </div>
  );
}

export function DynamicTripPricePanel({
  plan,
  locale,
}: {
  plan: MarketPricing;
  locale: PricingLocale;
}) {
  const t = pricingLabels(locale);
  const currency = currencyForLocale(locale);
  const symbol = currency === "EUR" ? "€" : "$";
  const baseTickets = plan.tickets.filter(
    (ticket) => ticket.method !== "supplement",
  );
  const supplements = plan.tickets.filter(
    (ticket) => ticket.method === "supplement",
  );

  return (
    <div data-dynamic-price-panel className="space-y-3">
      {baseTickets.length > 0 && (
        <div className="space-y-2.5">
          {baseTickets.map((ticket) => (
            <TicketPriceRow
              key={ticket.id}
              ticket={ticket}
              locale={locale}
              symbol={symbol}
            />
          ))}
        </div>
      )}
      {supplements.length > 0 && (
        <div
          data-dynamic-price-supplements
          className="space-y-2.5 border-t border-gray-100 pt-3"
        >
          <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            {t.optionalExtras}
          </div>
          {supplements.map((ticket) => (
            <TicketPriceRow
              key={ticket.id}
              ticket={ticket}
              locale={locale}
              symbol={symbol}
            />
          ))}
        </div>
      )}
    </div>
  );
}
