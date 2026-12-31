import { z } from "zod";
import { ticketPricingSchema } from "@/lib/ticket-pricing";

export const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const tripBadges = [
  "Popular",
  "Best Seller",
  "VIP",
  "New",
  "Sale",
  "Wow Price",
] as const;

export const maxPartyPriceTiers = 12;

export function validateTripPrices(
  values: { destinationId: number; pickupAreas?: { destinationId: number }[]; partyPricesInCents?: number[]; adultPrice: number; childPrice?: number; originalPrice?: number; englishAdultPrice?: number; serviceFormat?: string | null; isVip?: boolean; ticketPricing?: z.infer<typeof ticketPricingSchema> | null },
  ctx: z.RefinementCtx,
  dynamic = false,
) {
  if (values.pickupAreas?.length) {
    const ids = values.pickupAreas.map((area) => area.destinationId);
    const pricing = values.ticketPricing;
    const invalid = values.serviceFormat !== "private" && !values.isVip
      ? "Pickup areas require a Private or VIP tour"
      : ids.includes(values.destinationId) || new Set(ids).size !== ids.length
        ? "Choose distinct pickup areas other than the primary destination"
        : !dynamic && (pricing?.ru && pricing.ru.currency !== "USD" || pricing?.enDe && pricing.enDe.currency !== "EUR")
          ? "Pickup areas require a USD Russian plan and an EUR English/German plan when ticket plans are used"
          : !dynamic && !pricing?.enDe && (values.englishAdultPrice === undefined ||
              (!pricing?.package && !!values.partyPricesInCents?.length))
            ? "Set an EUR ticket plan or Package Pricing for legacy group tiers, or an EUR base price for standard pricing"
            : undefined;
    if (invalid) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["pickupAreas"], message: invalid });
  }
  if (dynamic) return;
  for (const field of ["adultPrice", "childPrice"] as const) {
    if (values[field] !== undefined && values[field] <= 0) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field], message: "Enter a positive price" });
  }
  if (values.ticketPricing?.package) {
    if (values.serviceFormat !== "private" && !values.isVip) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["ticketPricing", "package"], message: "Package Pricing requires a Private or VIP tour" });
    }
    if (values.englishAdultPrice === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["englishAdultPrice"], message: "Enter the English/German EUR base group price" });
    }
  }
  if (
    values.originalPrice !== undefined &&
    values.originalPrice <= values.adultPrice
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["originalPrice"],
      message: "Original Price must be greater than Sale Price",
    });
  }
}

export const tripFormSchema = z.object({
  slug: z.string().min(1, "Slug is required"),
  titleEn: z.string().min(1, "English title is required"),
  titleRu: z.string().min(1, "Russian title is required"),
  titleTr: z.string().min(1, "Turkish title is required"),
  titleDe: z.string().optional(),
  descriptionEn: z.string().min(1, "English description is required"),
  descriptionRu: z.string().min(1, "Russian description is required"),
  descriptionTr: z.string().min(1, "Turkish description is required"),
  descriptionDe: z.string().optional(),
  longDescriptionEn: z.string().min(1, "English long description is required"),
  longDescriptionRu: z.string().min(1, "Russian long description is required"),
  longDescriptionTr: z.string().min(1, "Turkish long description is required"),
  longDescriptionDe: z.string().optional(),
  features: z
    .array(z.number().int())
    .min(1, "At least one feature is required"),
  assets: z
    .array(z.string().url("Must be a valid URL"))
    .min(1, "At least one asset URL is required"),
  travelTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Must be in format HH:MM"),
  availableDays: z
    .array(z.enum(days))
    .min(1, "At least one day must be an available day"),
  tripTypes: z
    .array(z.number({ message: "trip type is required" }))
    .min(1, "At least one type must be provided"),
  duration: z.string().min(1, "Duration is required"),
  sizeOfTrip: z.string().min(1, "Size of trip is required"),
  isAvailable: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  serviceFormat: z.enum(["group", "private"]).nullable().optional(),
  isVip: z.boolean().optional(),
  featuredOnHomepage: z.boolean().optional(),
  isRecommended: z.boolean().optional(),
  partyPricesInCents: z.array(
    z.number({ invalid_type_error: "Enter a price in whole USD cents" })
      .int("Enter a price in whole USD cents")
      .positive("Enter a price greater than zero")
      .max(1_000_000, "Enter a price of at most 1,000,000 USD cents"),
  ).max(maxPartyPriceTiers, `Enter at most ${maxPartyPriceTiers} USD party prices`).optional(),
  manualQuote: z.boolean().optional(),
  ticketPricing: ticketPricingSchema.nullable().optional(),
  pickupAreas: z.array(z.object({
    destinationId: z.number().int().positive(),
    usdCents: z.number().int().min(0).max(1_000_000),
    eurCents: z.number().int().min(0).max(1_000_000),
  })).max(100).optional(),
  badge: z.enum(tripBadges).nullable().default(null),
  isConfirmationRequired: z.boolean().default(false),
  destinationId: z
    .number({ message: "Destination is required" })
    .int()
    .positive("Destination ID must be a positive integer"),
  adultPrice: z
    .number({ message: "Adult price is required" })
    .nonnegative("Adult price cannot be negative"),
  englishAdultPrice: z
    .number({ message: "English price must be a number" })
    .positive("English price must be a positive number")
    .optional(),
  originalPrice: z
    .number({ message: "Original price must be a number" })
    .positive("Original price must be a positive number")
    .optional(),
  childPrice: z
    .number({ message: "Child price is required" })
    .nonnegative("Child price cannot be negative"),
  childAge: z.string(),
  infantAge: z.string(),
  //
  pickupPointEn: z.string().optional(),
  pickupPointRu: z.string().optional(),
  pickupPointTr: z.string().optional(),
  pickupPointDe: z.string().optional(),
  placeOfReturnEn: z.string().optional(),
  placeOfReturnRu: z.string().optional(),
  placeOfReturnTr: z.string().optional(),
  placeOfReturnDe: z.string().optional(),
});

export const maxSearchBudget = 10_000;

export const tripSearchFormSchema = z.object({
  locale: z.enum(["en", "ru", "de", "tr"]).optional(),
  search: z.string().optional(),
  format: z.enum(["all", "group", "private-vip"]).optional(),
  date: z.date().min(new Date()).optional(),
  price: z
    .object({
      lower: z.number().optional(),
      greater: z.number().optional(),
    })
    .optional(),
  destinations: z.array(z.number()).optional(),
  countries: z.array(z.number()).optional(),
  types: z.array(z.number()).optional(),
  page: z.number().optional(),
});

export type TripFormValues = z.infer<typeof tripFormSchema>;

export type TripBadge = (typeof tripBadges)[number];

export type TripSearchFormValues = z.infer<typeof tripSearchFormSchema>;

export type Day = (typeof days)[number];
