import { randomUUID } from "node:crypto";
import {
  activationIssues,
  advertisedPrices,
  dynamicPricingSchema,
  type DynamicPricing,
  type DynamicPricingState,
} from "@/lib/dynamic-pricing";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

export const pricingAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("draft"), pricing: dynamicPricingSchema }),
  z.object({ action: z.literal("activate"), pricing: dynamicPricingSchema }),
  z.object({ action: z.literal("restore") }),
]);

export function activatePricing(pricing: DynamicPricing): DynamicPricingState {
  const issues = activationIssues(pricing);
  if (issues.length)
    throw new TRPCError({ code: "BAD_REQUEST", message: issues.join("\n") });
  return {
    pricingSystem: "dynamic_v2",
    dynamicPricing: pricing,
    dynamicPricingDraft: null,
    dynamicAdvertised: advertisedPrices(pricing),
    pricingRevision: randomUUID(),
  };
}

export function changePricing(
  current: DynamicPricingState & { legacyPricingSaved: boolean },
  input: z.infer<typeof pricingAction>,
): Partial<DynamicPricingState> {
  if (input.action === "activate") return activatePricing(input.pricing);
  if (input.action === "draft") return { dynamicPricingDraft: input.pricing };
  if (!current.legacyPricingSaved) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This trip was created with V2 and has no saved Legacy Pricing.",
    });
  }
  return {
    pricingSystem: "legacy",
    dynamicPricing: null,
    dynamicAdvertised: null,
    pricingRevision: null,
    dynamicPricingDraft: current.dynamicPricingDraft ?? current.dynamicPricing,
  };
}

/** Remove private pricing data before returning results through public procedures. */
export function publicPricing<
  T extends {
    pricingSystem: DynamicPricingState["pricingSystem"];
    adultTripPriceInCents: number;
    englishAdultTripPriceInCents: number | null;
    originalAdultTripPriceInCents: number | null;
    partyPricesInCents: number[];
    ticketPricing: unknown;
    manualQuote: boolean;
    isAvailable?: boolean;
  },
>(record: T) {
  if (record.pricingSystem === "legacy") return record;
  return {
    ...record,
    adultTripPriceInCents: 0,
    englishAdultTripPriceInCents: null,
    originalAdultTripPriceInCents: null,
    partyPricesInCents: [],
    ticketPricing: null,
    manualQuote: false,
    ...(record.isAvailable === false
      ? { dynamicPricing: null, dynamicAdvertised: null, pricingRevision: null }
      : {}),
    ...("price" in record
      ? { price: 0, englishPrice: 0, originalPrice: null }
      : {}),
    ...("childTripPriceInCents" in record
      ? { childTripPriceInCents: 0, childAge: "", infantAge: "" }
      : {}),
  };
}
