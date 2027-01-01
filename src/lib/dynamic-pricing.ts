import { z } from "zod";

export const markets = ["ru", "enDe"] as const;
export const pricingCurrencies = { ru: "USD", enDe: "EUR" } as const;
export const ticketMethods = ["person", "group", "unit", "supplement"] as const;
export const ticketCategories = ["general", "child", "infant"] as const;
export const selectionModes = ["combine", "alternative", "automatic"] as const;
export const maxBookingCents = 2_147_483_647;
const count = z.number().int().min(1).max(100);
const age = z.number().int().min(0).max(120);
const money = z
  .number()
  .min(0)
  .max(10_000)
  .refine(
    (value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.000001,
    "Use up to two decimal places",
  );
const ticketSchema = z.object({
  id: z.string().uuid(),
  labels: z.object({
    ru: z.string().trim().max(100).optional(),
    en: z.string().trim().max(100).optional(),
    de: z.string().trim().max(100).optional(),
  }),
  price: money,
  original: money.optional(),
  method: z.enum(ticketMethods),
  category: z.enum(ticketCategories).optional(),
  restricted: z.boolean().optional(),
  minParticipants: count.optional(),
  maxParticipants: count.optional(),
  minQuantity: count.optional(),
  maxQuantity: count.optional(),
  minAge: age.optional(),
  maxAge: age.optional(),
  seatsPerTraveler: z.number().int().min(0).max(10).optional(),
  unitCapacity: count.optional(),
  included: count.optional(),
  additionalPrice: money.optional(),
  requiredBase: z.string().uuid().optional(),
  exclusiveGroup: z.string().trim().max(60).optional(),
});
const marketSchema = z.object({
  mode: z.enum(selectionModes),
  advertisedId: z.string().uuid().optional(),
  tickets: z.array(ticketSchema),
});
export const dynamicPricingSchema = z.object({
  quoteOnly: z.boolean(),
  ru: marketSchema,
  enDe: marketSchema,
});
const selectionLine = z.object({
  ticketId: z.string().uuid(),
  quantity: count,
  travelers: count.optional(),
  ages: z.array(age).max(100).optional(),
  guests: z.array(z.number().int().min(0).max(99)).max(100).optional(),
});
export const dynamicSelectionSchema = z.object({
  participants: count.optional(),
  lines: z.array(selectionLine),
});

export type PricingMarket = (typeof markets)[number];
export type PricingLocale = "ru" | "en" | "de";
export type TicketCategory = (typeof ticketCategories)[number];
export type PricingTicket = z.infer<typeof ticketSchema>;
export type MarketPricing = z.infer<typeof marketSchema>;
export type DynamicPricing = z.infer<typeof dynamicPricingSchema>;
export type DynamicSelection = z.infer<typeof dynamicSelectionSchema>;
type SelectionLine = z.infer<typeof selectionLine>;
export type DynamicAdvertisedPrice = {
  ticketId: string;
  cents: number;
  originalCents: number | null;
  currency: "USD" | "EUR";
  method: Exclude<PricingTicket["method"], "supplement">;
  participants: number;
  exactParty: boolean;
  maxParticipants?: number;
  quantity: number;
  minAge?: number;
  maxAge?: number;
  capacity?: number;
};
export type DynamicAdvertised = Record<
  PricingMarket,
  DynamicAdvertisedPrice
> | null;

export type DynamicPricingState = {
  pricingSystem: "legacy" | "dynamic_v2";
  dynamicPricing: DynamicPricing | null;
  dynamicPricingDraft: DynamicPricing | null;
  dynamicAdvertised: DynamicAdvertised;
  pricingRevision: string | null;
};
export type CustomerDynamicPricing = {
  plan: MarketPricing;
  revision: string;
  locale: PricingLocale;
};

export function marketForLocale(locale: string): PricingMarket | undefined {
  if (locale === "ru") return "ru";
  if (locale === "en" || locale === "de") return "enDe";
}

export function currencyForLocale(locale: PricingLocale) {
  return pricingCurrencies[marketForLocale(locale)!];
}

export function ticketCapacity(ticket: PricingTicket) {
  return Math.min(
    ticket.maxParticipants ?? 100,
    ticket.method === "group" &&
      ticket.included !== undefined &&
      ticket.additionalPrice === undefined
      ? ticket.included
      : 100,
  );
}

export function minimumParty(ticket: PricingTicket, quantity: number) {
  if (ticket.method === "person") return quantity;
  return Math.max(
    ticket.method === "unit" ? quantity : 1,
    ticket.minParticipants ?? 1,
  );
}

export function ticketCategory(ticket: PricingTicket): TicketCategory {
  if (ticket.method === "supplement") return "general";
  if (ticket.category) return ticket.category;
  if (ticket.restricted) {
    return ticket.seatsPerTraveler === 0 ||
      (ticket.maxAge !== undefined &&
        ticket.maxAge <= 3 &&
        ticket.minAge === undefined)
      ? "infant"
      : "child";
  }
  return "general";
}

export function supportsAgeLimits(ticket: PricingTicket) {
  const category = ticketCategory(ticket);
  return (
    ticket.method !== "supplement" &&
    (category === "child" || category === "infant")
  );
}

export function needsAge(ticket: PricingTicket) {
  return ticket.minAge !== undefined || ticket.maxAge !== undefined;
}

export function supplementCompatibleWithBase(
  supplement: PricingTicket,
  base: PricingTicket,
) {
  return (
    Math.max(base.minAge ?? 0, supplement.minAge ?? 0) <=
    Math.min(base.maxAge ?? 120, supplement.maxAge ?? 120)
  );
}

export function automaticTicket(plan: MarketPricing, participants: number) {
  return plan.tickets.find((ticket) => {
    if (ticket.method === "supplement") return false;
    const [minimum, maximum] = automaticRange(ticket);
    return participants >= minimum && participants <= maximum;
  });
}

function automaticRange(ticket: PricingTicket): [number, number] {
  if (ticket.method === "person")
    return [
      Math.max(ticket.minParticipants ?? 1, ticket.minQuantity ?? 1),
      Math.min(ticketCapacity(ticket), ticket.maxQuantity ?? 100),
    ];
  return [minimumParty(ticket, 1), ticketCapacity(ticket)];
}

function cents(value: number) {
  return Math.round(value * 100);
}

function subtotal(
  ticket: PricingTicket,
  quantity: number,
  travelers: number,
  amount = ticket.price,
) {
  const extra =
    ticket.method !== "group" || ticket.included === undefined
      ? 0
      : Math.max(0, travelers - ticket.included);
  return cents(amount) * quantity + extra * cents(ticket.additionalPrice ?? 0);
}

export function validTicketAge(ticket: PricingTicket, age: number | undefined) {
  if (age === undefined) return true;
  return (
    !needsAge(ticket) ||
    (age >= (ticket.minAge ?? 0) && age <= (ticket.maxAge ?? 120))
  );
}

export function quoteDynamic(
  plan: MarketPricing,
  selection: DynamicSelection,
  locale: PricingLocale,
) {
  const parsed = dynamicSelectionSchema.safeParse(selection);
  if (!parsed.success) return null;
  const { lines, participants } = parsed.data;
  const tickets = new Map(plan.tickets.map((ticket) => [ticket.id, ticket]));
  const selected = new Map(lines.map((line) => [line.ticketId, line]));
  if (
    lines.length !== selected.size ||
    lines.some(({ ticketId }) => !tickets.has(ticketId))
  )
    return null;

  const base: SelectionLine[] = lines.filter(
    ({ ticketId }) => tickets.get(ticketId)!.method !== "supplement",
  );
  if (plan.mode === "automatic") {
    const ticket = participants && automaticTicket(plan, participants);
    if (
      !ticket ||
      base.length > 1 ||
      (base.length && base[0]!.ticketId !== ticket.id)
    )
      return null;
    const line = base[0];
    base[0] = {
      ticketId: ticket.id,
      quantity: ticket.method === "person" ? participants : 1,
      travelers: participants,
      ages: line?.ages,
    };
    if (
      line &&
      (line.quantity !== base[0].quantity ||
        (line.travelers !== undefined && line.travelers !== participants))
    )
      return null;
  } else if (
    participants !== undefined ||
    !base.length ||
    (plan.mode === "alternative" && base.length !== 1)
  ) {
    return null;
  }

  const guests: { ticketId: string; age?: number }[] = [];
  const items: {
    id: string;
    label: string;
    labels: PricingTicket["labels"];
    quantity: number;
    unitPriceInCents: number;
    subtotalInCents: number;
    guests?: number[];
    travelers?: number;
    seats?: number;
  }[] = [];
  let seats = 0;
  let hasUnrestrictedBase = false;
  const exclusiveBase = new Set<string>();
  for (const line of base) {
    const ticket = tickets.get(line.ticketId)!;
    const { quantity, ages } = line;
    if (ticket.exclusiveGroup) {
      if (exclusiveBase.has(ticket.exclusiveGroup)) return null;
      exclusiveBase.add(ticket.exclusiveGroup);
    }
    const travelers = ticket.method === "person" ? quantity : line.travelers;
    const upperCapacity =
      ticket.method === "unit" ? quantity * (ticket.unitCapacity ?? 1) : 100;
    if (
      travelers === undefined ||
      line.guests ||
      (ticket.method === "person" &&
        line.travelers !== undefined &&
        line.travelers !== quantity) ||
      quantity < (ticket.minQuantity ?? 1) ||
      quantity > (ticket.maxQuantity ?? 100) ||
      (ticket.method === "group" && quantity !== 1) ||
      travelers < minimumParty(ticket, quantity) ||
      travelers > Math.min(ticketCapacity(ticket), upperCapacity) ||
      (ages && ages.length !== travelers) ||
      guests.length + travelers > 100
    )
      return null;

    for (let index = 0; index < travelers; index++) {
      if (!validTicketAge(ticket, ages?.[index])) return null;
      guests.push({ ticketId: ticket.id, age: ages?.[index] });
    }
    const consumedSeats = travelers * (ticket.seatsPerTraveler ?? 1);
    seats += consumedSeats;
    hasUnrestrictedBase ||= !ticket.restricted && consumedSeats > 0;
    items.push({
      id: ticket.id,
      label: ticket.labels[locale] ?? "",
      labels: ticket.labels,
      quantity,
      travelers,
      seats: consumedSeats,
      unitPriceInCents: cents(ticket.price),
      subtotalInCents: subtotal(ticket, quantity, travelers),
    });
  }
  if (!hasUnrestrictedBase || seats === 0) return null;
  const exclusive = new Map<number, Set<string>>();
  for (const line of lines) {
    const ticket = tickets.get(line.ticketId)!;
    if (ticket.method !== "supplement") continue;
    const assigned = line.guests;
    if (
      line.travelers !== undefined ||
      line.ages ||
      !assigned ||
      new Set(assigned).size !== assigned.length ||
      assigned.length !== line.quantity ||
      line.quantity < (ticket.minQuantity ?? 1) ||
      line.quantity > (ticket.maxQuantity ?? 100)
    )
      return null;
    for (const index of assigned) {
      const guest = guests[index];
      const guestBase = guest ? tickets.get(guest.ticketId) : undefined;
      if (
        !guest ||
        guest.ticketId !== ticket.requiredBase ||
        (guest.age !== undefined
          ? !validTicketAge(ticket, guest.age)
          : guestBase && !supplementCompatibleWithBase(ticket, guestBase))
      )
        return null;
      if (ticket.exclusiveGroup) {
        const current = exclusive.get(index) ?? new Set<string>();
        if (current.has(ticket.exclusiveGroup)) return null;
        current.add(ticket.exclusiveGroup);
        exclusive.set(index, current);
      }
    }
    items.push({
      id: ticket.id,
      label: ticket.labels[locale] ?? "",
      labels: ticket.labels,
      quantity: line.quantity,
      guests: assigned.map((index) => index + 1),
      unitPriceInCents: cents(ticket.price),
      subtotalInCents: cents(ticket.price) * line.quantity,
    });
  }

  const totalPriceInCents = items.reduce(
    (total, item) => total + item.subtotalInCents,
    0,
  );
  if (totalPriceInCents <= 0 || totalPriceInCents > maxBookingCents)
    return null;
  return {
    version: 2 as const,
    currency: currencyForLocale(locale),
    locale,
    partySize: guests.length,
    people: guests.length,
    seats,
    items,
    totalPriceInCents,
  };
}

export function advertisedTicket(
  plan: MarketPricing,
  market: PricingMarket,
): DynamicAdvertisedPrice | null {
  const ticket = plan.tickets.find(({ id }) => id === plan.advertisedId);
  if (
    !ticket ||
    ticket.method === "supplement" ||
    ticket.restricted ||
    !ticket.price
  )
    return null;
  const quantity =
    plan.mode === "automatic"
      ? 1
      : ticket.method === "person"
        ? Math.max(ticket.minQuantity ?? 1, ticket.minParticipants ?? 1)
        : Math.max(
            ticket.minQuantity ?? 1,
            ticket.method === "unit"
              ? Math.ceil(
                  (ticket.minParticipants ?? 1) / (ticket.unitCapacity ?? 1),
                )
              : 1,
          );
  const participants =
    plan.mode === "automatic"
      ? automaticRange(ticket)[0]
      : minimumParty(ticket, quantity);
  const actualQuantity = ticket.method === "person" ? participants : quantity;
  const line = {
    ticketId: ticket.id,
    quantity: actualQuantity,
    travelers: participants,
    ages: needsAge(ticket)
      ? Array<number>(participants).fill(ticket.minAge ?? 0)
      : undefined,
  };
  if (
    !quoteDynamic(
      plan,
      {
        participants: plan.mode === "automatic" ? participants : undefined,
        lines: [line],
      },
      market === "ru" ? "ru" : "en",
    )
  )
    return null;
  // Show the per-ticket rate and disclose any minimum purchase. Group prices show the total
  // needed for the advertised party, including any additional participants.
  const group = ticket.method === "group";
  return {
    ticketId: ticket.id,
    cents: group ? subtotal(ticket, 1, participants) : cents(ticket.price),
    originalCents:
      ticket.original === undefined
        ? null
        : group
          ? subtotal(ticket, 1, participants, ticket.original)
          : cents(ticket.original),
    currency: pricingCurrencies[market],
    method: ticket.method,
    participants,
    exactParty: ticketCapacity(ticket) === participants,
    maxParticipants:
      ticketCapacity(ticket) < 100 ? ticketCapacity(ticket) : undefined,
    quantity: actualQuantity,
    minAge: ticket.minAge,
    maxAge: ticket.maxAge,
    capacity: ticket.method === "unit" ? (ticket.unitCapacity ?? 1) : undefined,
  };
}

export function activationIssues(config: DynamicPricing) {
  if (config.quoteOnly) return [];
  const issues: string[] = [];
  for (const market of markets) {
    const plan = config[market];
    const prefix = market === "ru" ? "Russian (USD)" : "English / German (EUR)";
    const languages =
      market === "ru" ? (["ru"] as const) : (["en", "de"] as const);
    const tickets = new Map(plan.tickets.map((ticket) => [ticket.id, ticket]));
    if (tickets.size !== plan.tickets.length)
      issues.push(prefix + " has duplicate ticket IDs.");
    for (const [index, ticket] of plan.tickets.entries()) {
      const name = ticket.labels[languages[0]] || `Ticket ${index + 1}`;
      const issue = (message: string) =>
        issues.push(`${prefix} · ${name} — ${message}`);
      const base = ticket.requiredBase && tickets.get(ticket.requiredBase);
      if (languages.some((language) => !ticket.labels[language]?.trim()))
        issue("Enter all market ticket names.");
      if (ticket.original !== undefined && ticket.original <= ticket.price)
        issue("Original price must exceed the selling price.");
      if (
        (ticket.minAge ?? 0) > (ticket.maxAge ?? 120) ||
        (ticket.minQuantity ?? 1) > (ticket.maxQuantity ?? 100) ||
        (ticket.minParticipants ?? 1) > ticketCapacity(ticket)
      )
        issue("Check the minimum and maximum limits.");
      if (
        ticket.method !== "group" &&
        (ticket.included !== undefined || ticket.additionalPrice !== undefined)
      )
        issue(
          "Included participants and additional participant prices apply only to Per Group tickets.",
        );
      if (ticket.method === "supplement") {
        if (!base || base.method === "supplement")
          issue("Select a valid required base ticket.");
        if (base && !supplementCompatibleWithBase(ticket, base)) {
          issue("The supplement has no eligible ages on its base ticket.");
        }
      } else {
        if (ticket.method === "group" && (ticket.minQuantity ?? 1) !== 1)
          issue("Group tickets must allow a quantity of one.");
        if (
          ticket.method === "group" &&
          ticket.included !== undefined &&
          ticket.included > (ticket.maxParticipants ?? 100)
        )
          issue("Included participants exceed capacity.");
        if (
          ticket.method === "group" &&
          ticket.additionalPrice !== undefined &&
          ticket.included === undefined
        ) {
          issue(
            "Set the included participant count before adding an extra-person price.",
          );
        }
        if (plan.mode === "automatic") {
          if (ticket.method === "unit")
            issue("Use Combine or Alternative for vehicle/unit quantities.");
          const [min, max] = automaticRange(ticket);
          if (min > max) issue("This participant range cannot be booked.");
          const overlaps = plan.tickets.slice(0, index).some((other) => {
            if (other.method === "supplement") return false;
            const [otherMin, otherMax] = automaticRange(other);
            return min <= otherMax && max >= otherMin;
          });
          if (overlaps) issue("Automatic participant ranges must be distinct.");
        } else {
          const minQuantity =
            ticket.method === "person"
              ? Math.max(ticket.minQuantity ?? 1, ticket.minParticipants ?? 1)
              : (ticket.minQuantity ?? 1);
          const maxQuantity = Math.min(
            ticket.maxQuantity ?? 100,
            ticketCapacity(ticket),
          );
          if (
            minQuantity > maxQuantity ||
            (ticket.method === "unit" &&
              Math.ceil(
                (ticket.minParticipants ?? 1) / (ticket.unitCapacity ?? 1),
              ) > maxQuantity)
          )
            issue("This ticket has no bookable quantities.");
        }
      }
    }
    if (!advertisedTicket(plan, market))
      issues.push(
        prefix +
          " needs a starred, bookable general-admission ticket with a positive price.",
      );
  }
  return issues;
}

export function advertisedPrices(config: DynamicPricing): DynamicAdvertised {
  return config.quoteOnly
    ? null
    : {
        ru: advertisedTicket(config.ru, "ru")!,
        enDe: advertisedTicket(config.enDe, "enDe")!,
      };
}
