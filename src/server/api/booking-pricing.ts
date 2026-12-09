import { groupPackageForLocale, type CardPricing } from "@/lib/group-card-price";
import { partyPrice, privateToursEnabled } from "@/lib/private-tours";
import { packageTotal, quoteTickets, ticketPlanForLocale } from "@/lib/ticket-pricing";
import type { tripBookingFormSchema } from "@/validators/trip-booking-schema";
import { TRPCError } from "@trpc/server";
import type { z } from "zod";

export function resolveBookingPricing(
  trip: CardPricing & { childTripPriceInCents: number },
  input: z.infer<typeof tripBookingFormSchema>,
  locale: string,
) {
  const pricingLocale = input.pricingLocale ?? locale;
  const plan = ticketPlanForLocale(trip.ticketPricing, pricingLocale);
  const group = groupPackageForLocale(trip, pricingLocale);
  const ticketPriceSnapshot = plan && input.ticketSelection
    ? quoteTickets(plan, input.ticketSelection, pricingLocale, group)
    : null;
  if ((plan && !ticketPriceSnapshot) || (!plan && input.ticketSelection)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid ticket selection or missing group price." });
  }
  if (ticketPriceSnapshot && (input.expectedTicketTotal?.currency !== ticketPriceSnapshot.currency ||
    input.expectedTicketTotal.cents !== ticketPriceSnapshot.totalPriceInCents)) {
    throw new TRPCError({ code: "CONFLICT", message: "Ticket prices have changed. Refresh the page and check the new total." });
  }
  const tier = privateToursEnabled && !plan && !group
    ? partyPrice(trip.partyPricesInCents, input.adultsCount, input.childrenCount, input.infantsCount)
    : undefined;
  if (privateToursEnabled && (trip.manualQuote || (!plan && !group && trip.partyPricesInCents.length && tier === undefined))) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "This party size or pricing option cannot be booked online." });
  }
  const paid = input.adultsCount + input.childrenCount;
  const groupTotal = group && !plan ? packageTotal(group, paid, paid + input.infantsCount) : undefined;
  if (groupTotal === null) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "This party size cannot be booked online." });
  }
  if (groupTotal !== undefined && (input.expectedTicketTotal?.cents !== groupTotal ||
    input.expectedTicketTotal.currency !== group?.currency)) {
    throw new TRPCError({ code: "CONFLICT", message: "The group price has changed. Refresh the page and check the new total." });
  }
  const adultUnitPrice = groupTotal === undefined ? tier ?? trip.adultTripPriceInCents : Math.round(groupTotal / paid);
  const childUnitPrice = groupTotal === undefined ? tier ?? trip.childTripPriceInCents : adultUnitPrice;
  const totalPriceInCents = ticketPriceSnapshot?.totalPriceInCents ?? groupTotal ??
    (adultUnitPrice * input.adultsCount + childUnitPrice * input.childrenCount);
  const bookingCurrency = ticketPriceSnapshot?.currency ?? group?.currency ?? "USD";
  const packageSnapshot = groupTotal === undefined || !group ? null : {
    currency: group.currency, locale: pricingLocale, partySize: paid, people: paid + input.infantsCount,
    totalPriceInCents: groupTotal,
    items: [
      { id: "group", label: pricingLocale === "ru" ? "Группа" : pricingLocale === "de" ? "Gruppe" : "Group", labels: {},
        quantity: paid, unitPriceInCents: adultUnitPrice, subtotalInCents: groupTotal },
    ],
  };
  return { totalPriceInCents, bookingCurrency, adultUnitPrice, childUnitPrice,
    ticketPriceSnapshot: ticketPriceSnapshot ?? packageSnapshot, ticketPeople: ticketPriceSnapshot?.people };
}
