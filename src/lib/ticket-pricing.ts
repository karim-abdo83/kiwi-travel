import { z } from "zod";

const price = z.number({ invalid_type_error: "Enter a valid price" })
  .min(0.01, "Enter a price of at least 0.01")
  .max(10_000, "Enter a price of at most 10,000").refine(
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
}).refine((value) => value.maxAge === null || value.maxAge >= value.minAge, {
  path: ["maxAge"],
  message: "Maximum age must be at least the minimum age",
});

const plan = z.object({
  currency: z.enum(["USD", "EUR"]),
  capacity: z.number().int().min(1).max(50),
  categories: z.array(category).min(1).max(12),
}).refine((value) => new Set(value.categories.map((item) => item.id)).size === value.categories.length, "Ticket categories must have distinct IDs");

function planWithNames(languages: readonly ("ru" | "en" | "de")[]) {
  return plan.superRefine(({ categories }, ctx) => {
    categories.forEach(({ labels }, index) => {
      for (const language of languages) {
        if (!labels[language]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["categories", index, "labels", language],
            message: "Enter a category name",
          });
        }
      }
    });
  });
}

const packagePricingSchema = z.object({
  included: z.number().int().min(1).max(50),
  capacity: z.number().int().min(1).max(50),
  extraUsd: price,
  extraEur: price,
}).refine((value) => value.capacity >= value.included, {
  path: ["capacity"], message: "Maximum capacity must cover the included participants",
});

export const ticketPricingSchema = z.object({
  package: packagePricingSchema.optional(),
  ru: planWithNames(["ru"]).optional(),
  enDe: planWithNames(["en", "de"]).optional(),
}).superRefine((value, ctx) => {
  if (!value.package) return;
  for (const key of ["ru", "enDe"] as const) {
    const plan = value[key];
    if (!plan) continue;
    if (plan.currency !== (key === "ru" ? "USD" : "EUR")) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key, "currency"],
        message: "Package Pricing uses USD for Russian and EUR for English/German" });
    }
    const tiered = plan.categories.filter(({ rate }) => rate.kind === "tiered");
    if (tiered.length !== 1 || !tiered[0]?.countsForPricing || !tiered[0]?.countsForCapacity) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key, "categories"],
        message: "Package Pricing requires one By group size category that counts for pricing and capacity. Fixed and free categories can remain separate." });
    }
  }
});
export const ticketSelectionSchema = z.record(z.string().uuid(), z.number().int().min(0).max(50));
export type TicketPricing = z.infer<typeof ticketPricingSchema>;
export type TicketPlan = z.infer<typeof plan>;
export type TicketCategory = z.infer<typeof category>;
export type TicketSelection = z.infer<typeof ticketSelectionSchema>;

export function ticketPlanForLocale(pricing: TicketPricing | null | undefined, locale: string) {
  return locale === "ru" ? pricing?.ru : locale === "en" || locale === "de" ? pricing?.enDe : undefined;
}

export type GroupPackage = {
  included: number; capacity: number; extraCents: number; baseCents: number; currency: "USD" | "EUR";
};

export function packageTotal(group: GroupPackage, paid: number, capacityUsed: number) {
  if (paid < 1 || capacityUsed > group.capacity) return null;
  return group.baseCents + Math.max(paid - group.included, 0) * group.extraCents;
}

export function quoteTickets(plan: TicketPlan, selection: TicketSelection, locale: string, group?: GroupPackage) {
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
  if (people < 1 || people > 100 || capacity > (group?.capacity ?? plan.capacity)) return null;
  if (group && !plan.categories.some(({ id, rate }) => rate.kind === "tiered" && selection[id])) return null;
  const items = [];
  let totalPriceInCents = 0;
  for (const category of plan.categories) {
    const quantity = selection[category.id] ?? 0;
    if (!quantity) continue;
    const { rate, labels } = category;
    const price = rate.kind === "free" ? 0 : rate.kind === "fixed" ? rate.price : rate.prices[partySize - 1];
    const packageSubtotal = group && rate.kind === "tiered" ? packageTotal(group, quantity, capacity) : undefined;
    if (packageSubtotal === null || (packageSubtotal === undefined && price === undefined)) return null;
    const subtotalInCents = packageSubtotal ?? Math.round(price! * 100) * quantity;
    const unitPriceInCents = Math.round(subtotalInCents / quantity);
    totalPriceInCents += subtotalInCents;
    items.push({ id: category.id, labels, label: labels[locale as keyof typeof labels] ?? labels.en ?? labels.ru ?? labels.de ?? "", quantity, unitPriceInCents, subtotalInCents });
  }
  return { currency: group?.currency ?? plan.currency, locale, partySize, people, totalPriceInCents, items };
}

export type TicketQuote = NonNullable<ReturnType<typeof quoteTickets>>;
