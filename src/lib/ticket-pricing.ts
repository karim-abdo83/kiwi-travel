import { z } from "zod";

const price = z.number().min(0.01).max(10_000).refine(
  (value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.000001,
  "Use up to two decimal places",
);
const category = z.object({
  id: z.string().uuid(),
  labels: z.object({
    ru: z.string().trim().max(80).optional(),
    en: z.string().trim().max(80).optional(),
    de: z.string().trim().max(80).optional(),
  }),
  minAge: z.number().int().min(0).max(120),
  maxAge: z.number().int().min(0).max(120).nullable(),
  countsForPricing: z.boolean(),
  countsForCapacity: z.boolean(),
  rate: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("fixed"), price }),
    z.object({ kind: z.literal("free") }),
    z.object({ kind: z.literal("tiered"), prices: z.array(price).min(1).max(50) }),
  ]),
}).refine((value) => value.maxAge === null || value.maxAge >= value.minAge, "Maximum age must be at least the minimum age");

const plan = z.object({
  currency: z.enum(["USD", "EUR"]),
  capacity: z.number().int().min(1).max(50),
  categories: z.array(category).min(1).max(12),
}).refine((value) => new Set(value.categories.map((item) => item.id)).size === value.categories.length, "Ticket categories must have distinct IDs");

export const ticketPricingSchema = z.object({
  ru: plan.refine((value) => value.categories.every((item) => item.labels.ru), "Enter a Russian name for each ticket category").optional(),
  enDe: plan.refine((value) => value.categories.every((item) => item.labels.en && item.labels.de), "Enter English and German names for each ticket category").optional(),
});
export const ticketSelectionSchema = z.record(z.string().uuid(), z.number().int().min(0).max(50));
export type TicketPricing = z.infer<typeof ticketPricingSchema>;
export type TicketPlan = z.infer<typeof plan>;
export type TicketCategory = z.infer<typeof category>;
export type TicketSelection = z.infer<typeof ticketSelectionSchema>;

export function ticketPlanForLocale(pricing: TicketPricing | null | undefined, locale: string) {
  return locale === "ru" ? pricing?.ru : locale === "en" || locale === "de" ? pricing?.enDe : undefined;
}

export function quoteTickets(plan: TicketPlan, selection: TicketSelection, locale: string) {
  const ids = new Set(plan.categories.map(({ id }) => id));
  if (Object.entries(selection).some(([id, count]) => !ids.has(id) || !Number.isInteger(count) || count < 0 || count > 50)) return null;
  let partySize = 0;
  let capacity = 0;
  let people = 0;
  for (const category of plan.categories) {
    const count = selection[category.id] ?? 0;
    people += count;
    if (category.countsForPricing) partySize += count;
    if (category.countsForCapacity) capacity += count;
  }
  if (people < 1 || people > 100 || capacity > plan.capacity) return null;
  const items = [];
  let totalPriceInCents = 0;
  for (const category of plan.categories) {
    const quantity = selection[category.id] ?? 0;
    if (!quantity) continue;
    const { rate, labels } = category;
    const price = rate.kind === "free" ? 0 : rate.kind === "fixed" ? rate.price : rate.prices[partySize - 1];
    if (price === undefined) return null;
    const unitPriceInCents = Math.round(price * 100);
    const subtotalInCents = unitPriceInCents * quantity;
    totalPriceInCents += subtotalInCents;
    items.push({ id: category.id, labels, label: labels[locale as keyof typeof labels] ?? labels.en ?? labels.ru ?? labels.de ?? "", quantity, unitPriceInCents, subtotalInCents });
  }
  return { currency: plan.currency, locale, partySize, people, totalPriceInCents, items };
}

export type TicketQuote = NonNullable<ReturnType<typeof quoteTickets>>;
