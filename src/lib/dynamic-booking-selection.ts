import {
  needsAge,
  validTicketAge,
  type DynamicSelection,
  type MarketPricing,
} from "./dynamic-pricing";

export type BookingSelectionLine = DynamicSelection["lines"][number];

function guestKey(ticketId: string, index: number) {
  return `${ticketId}:${index}`;
}

export function bookingGuests(lines: BookingSelectionLine[]) {
  return lines
    .flatMap((line) =>
      Array.from(
        { length: Math.min(100, line.travelers ?? line.quantity) },
        (_, index) => ({
          key: guestKey(line.ticketId, index),
          ticketId: line.ticketId,
          age: line.ages?.[index],
        }),
      ),
    )
    .slice(0, 100);
}

export function reconcileBookingSelection(
  plan: MarketPricing,
  current: DynamicSelection,
  nextBase: BookingSelectionLine[],
  participants: number | undefined,
) {
  const tickets = new Map(plan.tickets.map((ticket) => [ticket.id, ticket]));
  const oldBase = current.lines.filter(
    (line) => tickets.get(line.ticketId)?.method !== "supplement",
  );
  const base = nextBase.map((line) => {
    const ticket = tickets.get(line.ticketId);
    const previous =
      oldBase.find(({ ticketId }) => ticketId === line.ticketId) ??
      (plan.mode === "automatic" ? oldBase[0] : undefined);
    const ages = line.ages ?? previous?.ages;
    if (!ages || !ticket || !needsAge(ticket))
      return { ...line, ages: undefined };
    return {
      ...line,
      ages: Array.from(
        { length: Math.min(100, line.travelers ?? line.quantity) },
        (_, index) => ages[index] ?? -1,
      ),
    };
  });

  const oldGuests = bookingGuests(oldBase);
  const nextGuests = bookingGuests(base);
  const nextIndices = new Map(nextGuests.map(({ key }, index) => [key, index]));
  let removed = 0;
  const extras = current.lines.flatMap((line) => {
    const ticket = tickets.get(line.ticketId);
    if (ticket?.method !== "supplement") return [];
    const guests = (line.guests ?? []).flatMap((index) => {
      const previous = oldGuests[index];
      const nextIndex = previous ? nextIndices.get(previous.key) : undefined;
      const guest = nextIndex === undefined ? undefined : nextGuests[nextIndex];
      // An unfinished age can be corrected without losing the assignment.
      const ageEligible =
        guest?.age === undefined ||
        guest.age < 0 ||
        validTicketAge(ticket, guest.age);
      if (
        nextIndex !== undefined &&
        guest?.ticketId === ticket.requiredBase &&
        ageEligible
      )
        return [nextIndex];
      removed++;
      return [];
    });
    return guests.length ? [{ ...line, guests, quantity: guests.length }] : [];
  });

  return { selection: { participants, lines: [...base, ...extras] }, removed };
}

export function conflictingBaseTickets(
  plan: MarketPricing,
  selection: DynamicSelection,
) {
  if (plan.mode !== "combine") return [];
  const selected = new Set(selection.lines.map(({ ticketId }) => ticketId));
  const groups = new Map<string, MarketPricing["tickets"]>();
  for (const ticket of plan.tickets) {
    if (
      ticket.method === "supplement" ||
      !ticket.exclusiveGroup ||
      !selected.has(ticket.id)
    )
      continue;
    const group = groups.get(ticket.exclusiveGroup) ?? [];
    group.push(ticket);
    groups.set(ticket.exclusiveGroup, group);
  }
  return [...groups.values()].filter((group) => group.length > 1).flat();
}
