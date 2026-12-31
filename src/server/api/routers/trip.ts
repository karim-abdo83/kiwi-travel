import { randomUUID } from "node:crypto";
import type { db as database } from "@/server/db";
import { pricingCachePaths } from "@/server/api/pricing-cache-paths";
import { dynamicPricingSchema, marketForLocale } from "@/lib/dynamic-pricing";
import { activatePricing, changePricing, pricingAction, publicPricing } from "@/server/api/dynamic-pricing";
import { TRPCError } from "@trpc/server";
import { revalidatePath } from "next/cache";
import { findTripSlugTransition } from "@/lib/seo/slug-redirects";
import { pickupOptions } from "@/lib/pickup-pricing";
import { germanTripCard } from "@/lib/seo/german-content";
import { privateTourListingColumns, privateTourListingCondition } from "@/server/api/private-tour-listing";
import { germanTripPage } from "@/lib/seo/german-content";
import { TRIP_SEARCH_PAGE_SIZE } from "@/constants";
import { mainImage } from "@/lib/utils";
import { getCountrySlug } from "@/lib/country-slug";
import { privateToursEnabled } from "@/lib/private-tours";
import { destinationHasTours, matchesPickupDestination, matchesTourSearch, tourCategoryCondition, tourSearchConditions } from "@/server/api/tour-search-conditions";
import { filteredTourSearchFormat, parseTourSearch, tourSearchLocationHref } from "@/lib/tour-search";
import {
  adminProcedure,
  createTRPCRouter,
  publicProcedure,
} from "@/server/api/trpc";
import {
  country,
  destination,
  review,
  trip,
  tripPickupArea,
  tripToFeature,
  tripToTripType,
  ticketLabelSuggestion,
} from "@/server/db/schema";
import {
  days,
  maxSearchBudget,
  tripFormSchema,
  tripSearchFormSchema,
  validateTripPrices,
} from "@/validators/trip-schema";
import {
  and,
  avg,
  count,
  countDistinct,
  eq,
  gte,
  inArray,
  lte,
  ne,
  not,
  or,
  sql,
} from "drizzle-orm";
import { z } from "zod";

type PricingFootprint = { slug: string; destinationId: number; pickupIds?: number[] };

async function revalidatePublicPrices(db: Pick<typeof database, "select">, trips: PricingFootprint[]) {
  const primaryIds = [...new Set(trips.map(({ destinationId }) => destinationId))];
  const destinationIds = [...new Set([...primaryIds, ...trips.flatMap(({ pickupIds }) => pickupIds ?? [])])];
  const [locations, related] = await Promise.all([
    db.select({ slug: destination.slug }).from(destination).where(inArray(destination.id, destinationIds)),
    db.select({ slug: trip.slug }).from(trip)
      .where(and(inArray(trip.destinationId, primaryIds), eq(trip.isAvailable, true))),
  ]);
  const tripSlugs = [...trips, ...related].map(({ slug }) => slug);
  for (const pathname of pricingCachePaths(tripSlugs, locations.map(({ slug }) => slug))) revalidatePath(pathname);
  revalidatePath("/sitemap.xml");
}

type TripTransaction = Parameters<Parameters<typeof database.transaction>[0]>[0];

async function reserveTripSlug(tx: TripTransaction, slug: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${slug})::bigint)`);
  const duplicate = await tx.query.trip.findFirst({ where: eq(trip.slug, slug), columns: { id: true } });
  if (duplicate) throw new TRPCError({ code: "CONFLICT", message: "A trip already uses this URL slug." });
}

async function pickupIdsForTrip(tx: TripTransaction, tripId: number) {
  const areas = await tx.query.tripPickupArea.findMany({
    where: eq(tripPickupArea.tripId, tripId), columns: { destinationId: true },
  });
  return areas.map(({ destinationId }) => destinationId);
}

const publiclyPriced = or(eq(trip.pricingSystem, "legacy"), eq(trip.isAvailable, true));

const cardPricingColumns = {
  serviceFormat: trip.serviceFormat,
  isVip: trip.isVip,
  manualQuote: trip.manualQuote,
  partyPricesInCents: trip.partyPricesInCents,
  ticketPricing: trip.ticketPricing,
  pricingSystem: trip.pricingSystem,
  dynamicAdvertised: trip.dynamicAdvertised,
};
const cardPricingFields = {
  serviceFormat: true,
  isVip: true,
  manualQuote: true,
  partyPricesInCents: true,
  ticketPricing: true,
  pricingSystem: true,
  dynamicAdvertised: true,
} as const;

function dynamicTicketLabelSuggestions(pricing: import("@/lib/dynamic-pricing").DynamicPricing | undefined) {
  const labels = new Map<string, { id: string; language: "ru" | "en" | "de"; label: string }>();
  for (const [market, language] of [["ru", "ru"], ["enDe", "en"], ["enDe", "de"]] as const) {
    for (const ticket of pricing?.[market]?.tickets ?? []) {
      const label = ticket.labels[language]?.trim();
      if (label) labels.set(`${language}:${label}`, { id: randomUUID(), language, label });
    }
  }
  return [...labels.values()];
}

export const tripRouter = createTRPCRouter({
  ticketLabelSuggestions: adminProcedure.query(async ({ ctx }) =>
    ctx.db.select({ language: ticketLabelSuggestion.language, label: ticketLabelSuggestion.label })
      .from(ticketLabelSuggestion).orderBy(ticketLabelSuggestion.label),
  ),
  adminList: adminProcedure.query(async ({ ctx }) => {
    return await ctx.db.query.trip.findMany({
      with: {
        destination: {
          with: {
            country: true,
          },
          columns: {
            nameEn: true,
          },
        },
      },
      extras: { hasPricingDraft: sql<boolean>`"trip"."dynamic_pricing_draft" is not null or ("trip"."pricing_system" = 'dynamic_v2' and "trip"."pricing_revision" is null)`.as("has_pricing_draft") },
      columns: {
        id: true,
        slug: true,
        assetsUrls: true,
        titleEn: true,
        titleRu: true,
        titleDe: true,
        adultTripPriceInCents: true,
        pricingSystem: true,
        dynamicAdvertised: true,
        pricingRevision: true,
        isAvailable: true,
        isFeatured: true,
        serviceFormat: true,
        isVip: true,
        isConfirmationRequired: true,
      },
    });
  }),
  adminView: adminProcedure.input(z.number().int()).query(
    async ({ ctx, input }) =>
      await ctx.db.query.trip.findFirst({
        where: ({ id }, { eq }) => eq(id, input),
        with: {
          destination: true,
          pickupAreas: { columns: { destinationId: true, usdCents: true, eurCents: true } },
          features: true,
          tripTypes: true,
        },
      }),
  ),
  adminViewDetailsPage: adminProcedure.input(z.number().int()).query(
    async ({ ctx, input }) =>
      await ctx.db.query.trip.findFirst({
        where: ({ id }, { eq }) => eq(id, input),
        columns: {
          id: true,
          slug: true,
          titleEn: true,
          titleRu: true,
          adultTripPriceInCents: true,
          childTripPriceInCents: true,
          pricingSystem: true,
          dynamicAdvertised: true,
          pricingRevision: true,
          childAge: true,
          infantAge: true,
          assetsUrls: true,
          descriptionEn: true,
          descriptionRu: true,
          isFeatured: true,
          isConfirmationRequired: true,
        },
        with: {
          destination: {
            columns: {
              id: true,
              nameEn: true,
              nameRu: true,
            },
            with: {
              country: true,
            },
          },
          reviews: true,
        },
      }),
  ),
  adminCreate: adminProcedure
    .input(tripFormSchema.extend({
      pricing: dynamicPricingSchema.optional(),
      pricingSystem: z.enum(["legacy", "dynamic_v2"]).default("dynamic_v2"),
      activate: z.boolean().default(false),
    }).superRefine((input, ctx) => {
      validateTripPrices(input, ctx, input.pricingSystem === "dynamic_v2");
      if (input.pricingSystem === "dynamic_v2" && input.activate && !input.pricing) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["pricing"], message: "Configure pricing before activating." });
      }
    }))
    .mutation(async ({ input, ctx }) => {
      const { pickupAreas, pricing, pricingSystem, activate, ...tripInput } = input;
      const legacy = pricingSystem === "legacy";
      const publishable = legacy || activate;
      const pricingState = legacy ? { pricingSystem } : activate && pricing ? activatePricing(pricing) : {
        pricingSystem: "dynamic_v2" as const, dynamicPricingDraft: pricing ?? null,
      };
      const tripId = await ctx.db.transaction(async (tx) => {
        await reserveTripSlug(tx, input.slug);
        const [result] = await tx.insert(trip).values({
          ...tripInput,
          ...pricingState,
          legacyPricingSaved: legacy,
          isAvailable: publishable && input.isAvailable,
          isFeatured: publishable && input.isFeatured,
          assetsUrls: input.assets,
          adultTripPriceInCents: legacy ? Math.floor(input.adultPrice * 100) : 0,
          childTripPriceInCents: legacy ? Math.floor(input.childPrice * 100) : 0,
          englishAdultTripPriceInCents: legacy && input.englishAdultPrice !== undefined ? Math.floor(input.englishAdultPrice * 100) : null,
          originalAdultTripPriceInCents: legacy && input.originalPrice !== undefined ? Math.floor(input.originalPrice * 100) : null,
          manualQuote: legacy && !!input.manualQuote,
          ticketPricing: legacy ? input.ticketPricing : null,
          partyPricesInCents: legacy ? input.partyPricesInCents : [],
        }).returning({ id: trip.id });
        const tripId = result!.id;
        const labels = dynamicTicketLabelSuggestions(pricing);
        if (labels.length) await tx.insert(ticketLabelSuggestion).values(labels).onConflictDoNothing();
        if (pickupAreas?.length) await tx.insert(tripPickupArea).values(pickupAreas.map((area) => ({ ...area, tripId })));
        await tx.insert(tripToFeature).values(input.features.map((featureId) => ({ tripId, featureId })));
        await tx.insert(tripToTripType).values(input.tripTypes.map((tripTypeId) => ({ tripId, tripTypeId })));
        return tripId;
      });
      await revalidatePublicPrices(ctx.db, [{
        slug: input.slug, destinationId: input.destinationId, pickupIds: pickupAreas?.map(({ destinationId }) => destinationId),
      }]);
      return { message: legacy ? "Trip created" : activate ? "Trip saved and pricing activated" : "Trip draft saved", tripId };
    }),
  adminSavePricing: adminProcedure
    .input(z.object({ id: z.number().int(), updatedAt: z.date().nullable(), change: pricingAction }))
    .mutation(async ({ input, ctx }) => {
      const result = await ctx.db.transaction(async (tx) => {
        const [current] = await tx.select().from(trip).where(eq(trip.id, input.id)).for("update");
        if (!current) throw new TRPCError({ code: "NOT_FOUND" });
        if (current.updatedAt?.getTime() !== input.updatedAt?.getTime()) {
          throw new TRPCError({ code: "CONFLICT", message: "This trip was updated. Reload the editor before saving pricing." });
        }
        const change = changePricing(current, input.change);
        if (input.change.action !== "restore") {
          const labels = dynamicTicketLabelSuggestions(input.change.pricing);
          if (labels.length) await tx.insert(ticketLabelSuggestion).values(labels).onConflictDoNothing();
        }
        const [updated] = await tx.update(trip).set(change).where(eq(trip.id, input.id)).returning({
          pricingSystem: trip.pricingSystem, dynamicPricing: trip.dynamicPricing,
          dynamicPricingDraft: trip.dynamicPricingDraft, updatedAt: trip.updatedAt,
        });
        const footprint = input.change.action === "draft" ? undefined : {
          slug: current.slug, destinationId: current.destinationId, pickupIds: await pickupIdsForTrip(tx, input.id),
        };
        return { updated: updated!, footprint };
      });
      if (result.footprint) await revalidatePublicPrices(ctx.db, [result.footprint]);
      return result.updated;
    }),
  adminUpdate: adminProcedure
    .input(tripFormSchema.extend({
      id: z.number().int(),
      pricingSystem: z.enum(["legacy", "dynamic_v2"]).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { pickupAreas, pricingSystem, id, ...tripInput } = input;
      const previous = await ctx.db.transaction(async (tx) => {
        const [current] = await tx.select().from(trip).where(eq(trip.id, id)).for("update");
        if (!current) throw new TRPCError({ code: "NOT_FOUND" });
        if (pricingSystem !== undefined && pricingSystem !== current.pricingSystem) {
          throw new TRPCError({ code: "CONFLICT", message: "This trip's pricing system changed. Reload the trip before editing." });
        }
        if (input.slug !== current.slug) await reserveTripSlug(tx, input.slug);
        const previousPickupIds = await pickupIdsForTrip(tx, id);
        const dynamic = current.pricingSystem === "dynamic_v2";
        tripFormSchema.superRefine((values, refinement) => validateTripPrices(values, refinement, dynamic)).parse(input);
        if (dynamic && !current.pricingRevision && (input.isAvailable || input.isFeatured)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Activate Dynamic Tickets V2 before publishing or featuring this trip." });
        }
        const { adultPrice, englishAdultPrice, originalPrice, childPrice, childAge, infantAge,
          manualQuote, partyPricesInCents, ticketPricing, ...details } = tripInput;
        await tx.update(trip).set({
          ...details,
          assetsUrls: input.assets,
          ...(dynamic ? {} : {
            adultTripPriceInCents: Math.floor(adultPrice * 100),
            englishAdultTripPriceInCents: englishAdultPrice === undefined ? null : Math.floor(englishAdultPrice * 100),
            originalAdultTripPriceInCents: originalPrice === undefined ? null : Math.floor(originalPrice * 100),
            childTripPriceInCents: Math.floor(childPrice * 100),
            childAge, infantAge, manualQuote, partyPricesInCents, ticketPricing,
          }),
        }).where(eq(trip.id, id));

        if (pickupAreas !== undefined) {
          await tx.delete(tripPickupArea).where(eq(tripPickupArea.tripId, input.id));
          if (pickupAreas.length) await tx.insert(tripPickupArea).values(pickupAreas.map((area) => ({ ...area, tripId: input.id })));
        }

        await tx
          .delete(tripToFeature)
          .where(eq(tripToFeature.tripId, input.id));

        await tx
          .delete(tripToTripType)
          .where(eq(tripToTripType.tripId, input.id));

        await tx.insert(tripToFeature).values(
          input.features.map((featureId) => ({
            tripId: input.id,
            featureId,
          })),
        );

        await tx.insert(tripToTripType).values(
          input.tripTypes.map((tripTypeId) => ({
            tripId: input.id,
            tripTypeId,
          })),
        );
        return { slug: current.slug, destinationId: current.destinationId, pickupIds: previousPickupIds };
      });

      await revalidatePublicPrices(ctx.db, [previous, {
        slug: input.slug, destinationId: input.destinationId, pickupIds: pickupAreas?.map(({ destinationId }) => destinationId),
      }]);
      return {
        message: "Updated successfully",
      };
    }),
  adminDelete: adminProcedure
    .input(z.number().int())
    .mutation(async ({ input, ctx }) => {
      const removed = await ctx.db.transaction(async (tx) => {
        const [current] = await tx.select({ slug: trip.slug, destinationId: trip.destinationId })
          .from(trip).where(eq(trip.id, input)).for("update");
        if (!current) return;
        const pickupIds = await pickupIdsForTrip(tx, input);
        await tx.delete(trip).where(eq(trip.id, input));
        return { ...current, pickupIds };
      });
      if (removed) await revalidatePublicPrices(ctx.db, [removed]);
      return { message: "Deleted successfully" };
    }),
  adminDuplicate: adminProcedure
    .input(z.number().int())
    .mutation(async ({ ctx, input }) => {
      const duplicate = await ctx.db.transaction(async (tx) => {
        const original = await tx.query.trip.findFirst({
          where: eq(trip.id, input),
          with: { pickupAreas: true, features: true, tripTypes: true },
        });
        if (!original) throw new TRPCError({ code: "NOT_FOUND", message: "Trip not found." });

        const { id, createdAt, updatedAt, pickupAreas, features, tripTypes, ...values } = original;
        const prefix = original.slug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+/, "").slice(0, 11).replace(/-+$/, "");
        const slug = `${prefix || "trip"}-copy-${randomUUID().replaceAll("-", "")}`;
        await reserveTripSlug(tx, slug);
        const [duplicated] = await tx.insert(trip).values({
          ...values,
          slug,
          pricingRevision: original.pricingRevision ? randomUUID() : null,
          isRecommended: false,
          titleEn: original.titleEn + " (Copy)",
          titleRu: original.titleRu + " (Copy)",
        }).returning({ id: trip.id });
        const tripId = duplicated!.id;
        if (pickupAreas.length) await tx.insert(tripPickupArea).values(pickupAreas.map((area) => ({ ...area, tripId })));
        if (features.length) await tx.insert(tripToFeature).values(features.map((feature) => ({ ...feature, tripId })));
        if (tripTypes.length) await tx.insert(tripToTripType).values(tripTypes.map((type) => ({ ...type, tripId })));
        return { tripId, slug, destinationId: original.destinationId, pickupIds: pickupAreas.map(({ destinationId }) => destinationId) };
      });
      await revalidatePublicPrices(ctx.db, [duplicate]);
      return { message: "Trip duplicated successfully", tripId: duplicate.tripId };
    }),
  listRssFeed: publicProcedure
    .input(z.enum(["en", "ru"]))
    .query(async ({ ctx, input }) => {
      const market = marketForLocale(input)!;
      const records = await ctx.db.query.trip.findMany({
        columns: { id: true, slug: true, createdAt: true, titleEn: true, titleRu: true,
          descriptionEn: true, descriptionRu: true, pricingSystem: true,
          adultTripPriceInCents: true, dynamicAdvertised: true },
        where: or(eq(trip.pricingSystem, "legacy"), and(eq(trip.isAvailable, true), sql`${trip.dynamicAdvertised} is not null`)),
        orderBy: (fields, { desc }) => desc(fields.isFeatured),
        limit: 500,
      });
      return records.map((item) => {
        const advertised = item.pricingSystem === "dynamic_v2" ? item.dynamicAdvertised?.[market] : undefined;
        return {
          id: item.id, slug: item.slug, createdAt: item.createdAt,
          price: advertised ? advertised.cents / 100 : Math.floor(item.adultTripPriceInCents / 100),
          currency: advertised?.currency ?? "USD",
          title: input === "en" ? item.titleEn : item.titleRu,
          description: input === "en" ? item.descriptionEn : item.descriptionRu,
        };
      });
    }),
  listSearch: publicProcedure
    .input(tripSearchFormSchema)
    .query(async ({ ctx, input }) => {
      // ========= query conditions =========
      const dateCondition =
        input.date &&
        sql`${days[input.date.getDay()]} = ANY(${trip.availableDays})`;

      const typeCondition =
        input.types && input.types.length !== 0
          ? inArray(tripToTripType.tripTypeId, input.types)
          : undefined;

      const market = marketForLocale(input.locale ?? "ru");
      const filterPrice = sql<number>`case when ${trip.pricingSystem} = 'dynamic_v2'
        then (${trip.dynamicAdvertised} -> ${market ?? "unsupported"} ->> 'cents')::int
        else ${trip.adultTripPriceInCents} end`;
      const priceLowerCondition =
        input.price?.lower !== undefined && input.price.lower > 0
          ? gte(filterPrice, input.price.lower * 100)
          : undefined;

      const priceGreaterCondition =
        input.price?.greater !== undefined && input.price.greater < maxSearchBudget
          ? lte(filterPrice, input.price.greater * 100)
          : undefined;

      const destinationsCondition =
        input.destinations && input.destinations.length !== 0
          ? inArray(destination.id, input.destinations)
          : undefined;

      const countriesCondition =
        input.countries && input.countries.length !== 0
          ? inArray(country.id, input.countries)
          : undefined;

      const conditions = and(
        publiclyPriced,
        tourSearchConditions(input.search, input.format),
        dateCondition,
        typeCondition,
        priceLowerCondition,
        priceGreaterCondition,
        destinationsCondition,
        countriesCondition,
      );

      // ========= pagination control ==========
      const pageIndex = input.page ?? 0;

      const totalCountResult = await ctx.db
        .selectDistinct({ count: countDistinct(trip.id) })
        .from(trip)
        .innerJoin(destination, eq(trip.destinationId, destination.id))
        .innerJoin(country, eq(destination.countryId, country.id))
        .leftJoin(tripToTripType, eq(trip.id, tripToTripType.tripId))
        .where(conditions);

      const _reviews = await ctx.db.query.review.findMany({
        where: (fields, { eq, and }) => and(eq(fields.isHiddenByAdmin, false)),
        columns: {
          tripId: true,
          ratingValue: true,
        },
      });

      const calculateReviewsValueAndCount = (tripId: number) => {
        const arr = _reviews.filter((r) => r.tripId === tripId);

        const res =
          arr.reduce((acc, curr) => acc + curr.ratingValue, 0) / arr.length;

        return isNaN(res)
          ? {
              reviewsValue: 0,
              reviewsCount: 0,
            }
          : {
              reviewsValue:
                arr.reduce((acc, curr) => acc + curr.ratingValue, 0) /
                arr.length,
              reviewsCount: arr.length,
            };
      };

      return await ctx.db
        .selectDistinct({
          id: trip.id,
          slug: trip.slug,
          titleEn: trip.titleEn,
          titleRu: trip.titleRu,
          titleDe: trip.titleDe,
          titleTr: trip.titleTr,
          assets: trip.assetsUrls,
          ...cardPricingColumns,
          priceInCents: trip.adultTripPriceInCents,
          englishPriceInCents: trip.englishAdultTripPriceInCents,
          originalPriceInCents: trip.originalAdultTripPriceInCents,
          badge: trip.badge,
          duration: trip.duration,
          availableDays: trip.availableDays,
          isFeatured: trip.isFeatured,
          countryEn: country.nameEn,
          countryRu: country.nameRu,
          destinationEn: destination.nameEn,
          destinationRu: destination.nameRu,
          countryDe: country.nameDe,
          countryTr: country.nameTr,
          destinationDe: destination.nameDe,
          destinationTr: destination.nameTr,
          destinationId: destination.id,
          destinationSlug: destination.slug,
        })
        .from(trip)
        .innerJoin(destination, eq(trip.destinationId, destination.id))
        .innerJoin(country, eq(destination.countryId, country.id))
        .leftJoin(tripToTripType, eq(trip.id, tripToTripType.tripId))
        .where(conditions)
        .orderBy(trip.isFeatured)
        .limit(TRIP_SEARCH_PAGE_SIZE)
        .offset(pageIndex * TRIP_SEARCH_PAGE_SIZE)
        .then((result) => ({
          totalCount: totalCountResult[0]?.count ?? 0,
          items: result.map((item) => {
            const { reviewsCount, reviewsValue } =
              calculateReviewsValueAndCount(item.id);

            return publicPricing({
              id: item.id,
              serviceFormat: item.serviceFormat,
              isVip: item.isVip,
              manualQuote: item.manualQuote,
              partyPricesInCents: item.partyPricesInCents,
              ticketPricing: item.ticketPricing,
              pricingSystem: item.pricingSystem,
              dynamicAdvertised: item.dynamicAdvertised,
              adultTripPriceInCents: item.priceInCents,
              englishAdultTripPriceInCents: item.englishPriceInCents,
              slug: item.slug,
              titleEn: item.titleEn,
              titleRu: item.titleRu,
              titleDe: item.titleDe,
              titleTr: item.titleTr,
              destinationId: item.destinationId,
              destinationSlug: item.destinationSlug,
              locationEn: `${item.countryEn}, ${item.destinationEn}`,
              locationRu: `${item.countryRu}, ${item.destinationRu}`,
              locationDe: item.destinationDe ? `${item.countryDe ?? item.countryEn}, ${item.destinationDe}` : null,
              locationTr: item.destinationTr ? `${item.countryTr || item.countryEn}, ${item.destinationTr}` : null,
              price: Math.floor(item.priceInCents / 100),
              englishPrice: Math.floor(
                (item.englishPriceInCents ?? item.priceInCents) / 100,
              ),
              originalAdultTripPriceInCents: item.originalPriceInCents,
              originalPrice:
                item.originalPriceInCents === null
                  ? null
                  : Math.floor(item.originalPriceInCents / 100),
              badge: item.badge,
              duration: item.duration,
              availableDays: item.availableDays,
              isFeatured: item.isFeatured,
              image: mainImage(item.assets),
              reviewsValue,
              reviewsCount,
            });
          }),
        }));
    }),
  searchSuggestions: publicProcedure
    .input(tripSearchFormSchema.pick({ search: true, format: true }))
    .query(async ({ ctx, input }) => {
      if (!input.search || input.search.trim().length < 2) return { locations: [], tours: [] };
      const { text, format } = parseTourSearch(input.search, input.format);
      if (!text) return { locations: [], tours: [] };
      const category = privateToursEnabled ? filteredTourSearchFormat(format) : undefined;
      const countryNames = { en: country.nameEn, ru: country.nameRu, de: country.nameDe, tr: country.nameTr };
      const cityNames = { en: destination.nameEn, ru: destination.nameRu, de: destination.nameDe, tr: destination.nameTr };
      // Look up places directly so the tour limit and availability cannot hide them.
      const countries = ctx.db.select(countryNames).from(country)
        .where(and(matchesTourSearch(text, Object.values(countryNames)), category ? sql`exists (
          select 1 from ${destination}
          where ${destination.countryId} = ${country.id} and ${destinationHasTours(category)}
        )` : undefined))
        .orderBy(country.id).limit(8);
      const cities = ctx.db.select({ slug: destination.slug, names: cityNames })
        .from(destination).innerJoin(country, eq(destination.countryId, country.id))
        .where(and(
          matchesTourSearch(text, [...Object.values(cityNames), destination.slug, ...Object.values(countryNames)]),
          category ? destinationHasTours(category) : undefined,
        ))
        .orderBy(destination.id).limit(8);
      const tours = ctx.db.select({
        id: trip.id, slug: trip.slug,
        title: { en: trip.titleEn, ru: trip.titleRu, de: trip.titleDe, tr: trip.titleTr },
        city: cityNames,
        country: countryNames,
      }).from(trip)
        .innerJoin(destination, eq(trip.destinationId, destination.id))
        .innerJoin(country, eq(destination.countryId, country.id))
        .where(tourSearchConditions(input.search, input.format))
        .orderBy(trip.id).limit(8);
      const [countryMatches, cityMatches, tourMatches] = await Promise.all([countries, cities, tours]);
      return {
        locations: [
          ...countryMatches.map((names) => ({
            href: tourSearchLocationHref(`/destinations/country/${getCountrySlug({ nameEn: names.en, nameRu: names.ru, nameTr: names.tr, nameDe: names.de })}`, category),
            names,
          })),
          ...cityMatches.map(({ slug, names }) => ({ href: tourSearchLocationHref(`/destinations/${slug}`, category), names })),
        ],
        tours: tourMatches,
      };
    }),
  listPrivateTours: publicProcedure
    .input(z.object({ locale: z.enum(["en", "ru", "de", "tr"]), featured: z.boolean() }))
    .query(async ({ ctx, input }) => {
      if (!privateToursEnabled) return [];
      const { title, city, countryName } = privateTourListingColumns(input.locale);
      const rows = await ctx.db
        .select({ id: trip.id, slug: trip.slug, title, city, countryName,
          cityId: destination.id, countryId: country.id, assets: trip.assetsUrls,
          duration: trip.duration, availableDays: trip.availableDays, confirmation: trip.isConfirmationRequired,
          adultTripPriceInCents: trip.adultTripPriceInCents,
          englishAdultTripPriceInCents: trip.englishAdultTripPriceInCents,
          originalAdultTripPriceInCents: trip.originalAdultTripPriceInCents,
          badge: trip.badge, ...cardPricingColumns })
        .from(trip)
        .innerJoin(destination, eq(trip.destinationId, destination.id))
        .innerJoin(country, eq(destination.countryId, country.id))
        .where(privateTourListingCondition(input.locale, input.featured))
        .orderBy(countryName, city, trip.id);
      if (!rows.length) return [];

      const ratings = await ctx.db
        .select({
          tripId: review.tripId,
          reviewsValue: avg(review.ratingValue).mapWith(Number),
          reviewsCount: count(),
        })
        .from(review)
        .where(and(eq(review.isHiddenByAdmin, false), inArray(review.tripId, rows.map(({ id }) => id))))
        .groupBy(review.tripId);
      const ratingsById = new Map(ratings.map(({ tripId, ...rating }) => [tripId, rating]));
      return rows.map(({ assets, ...row }) => publicPricing({
        ...row,
        image: mainImage(assets),
        ...(ratingsById.get(row.id) ?? { reviewsValue: 0, reviewsCount: 0 }),
      }));
    }),
  listFeatured: publicProcedure.query(
    async ({ ctx }) =>
      await ctx.db.query.trip
        .findMany({
          where: and(eq(trip.isFeatured, true), publiclyPriced),
          columns: {
            ...cardPricingFields,
            id: true,
            slug: true,
            titleEn: true,
            titleRu: true,
            titleDe: true,
            adultTripPriceInCents: true,
            englishAdultTripPriceInCents: true,
            originalAdultTripPriceInCents: true,
            badge: true,
            duration: true,
            availableDays: true,
            assetsUrls: true,
          },
          with: {
            reviews: {
              where: ({ isHiddenByAdmin }, { eq }) =>
                eq(isHiddenByAdmin, false),
              columns: {
                ratingValue: true,
              },
            },
          },
        })
        .then((res) =>
          res.map((item) => {
            const _reviewsValue =
              item.reviews.reduce((acc, curr) => acc + curr.ratingValue, 0) /
              item.reviews.length;

            return publicPricing({
              id: item.id,
              serviceFormat: item.serviceFormat,
              isVip: item.isVip,
              manualQuote: item.manualQuote,
              partyPricesInCents: item.partyPricesInCents,
              ticketPricing: item.ticketPricing,
              pricingSystem: item.pricingSystem,
              dynamicAdvertised: item.dynamicAdvertised,
              adultTripPriceInCents: item.adultTripPriceInCents,
              englishAdultTripPriceInCents: item.englishAdultTripPriceInCents,
              slug: item.slug,
              titleEn: item.titleEn,
              titleRu: item.titleRu,
              titleDe: item.titleDe,
              price: Math.floor(item.adultTripPriceInCents / 100),
              englishPrice: Math.floor(
                (item.englishAdultTripPriceInCents ??
                  item.adultTripPriceInCents) / 100,
              ),
              originalAdultTripPriceInCents: item.originalAdultTripPriceInCents,
              originalPrice:
                item.originalAdultTripPriceInCents === null
                  ? null
                  : Math.floor(item.originalAdultTripPriceInCents / 100),
              badge: item.badge,
              duration: item.duration,
              availableDays: item.availableDays,
              reviewsCount: item.reviews.length,
              image: mainImage(item.assetsUrls),
              reviewsValue: isNaN(_reviewsValue) ? 0 : _reviewsValue,
            });
          }),
        ),
  ),
  listByDestination: publicProcedure.input(z.union([
    z.string(),
    z.object({ slug: z.string(), format: z.enum(["group", "private-vip"]).optional(), germanCards: z.boolean().optional() }),
  ])).query(
    async ({ ctx, input }) => {
      const slug = typeof input === "string" ? input : input.slug;
      const filtered = typeof input !== "string" && input.format && privateToursEnabled;
      const germanCards = typeof input !== "string" && input.germanCards;
      const primary = await ctx.db.query.destination.findFirst({
        where: eq(destination.slug, slug), columns: { id: true },
      });
      if (!primary) return undefined;
      const allowMapped = privateToursEnabled && (!filtered || input.format === "private-vip");
      const eligible = await ctx.db.select({
        id: trip.id,
        eligibleGroup: sql<boolean>`coalesce(${and(eq(trip.isAvailable, true), eq(trip.destinationId, primary.id), tourCategoryCondition("group"))}, false)`,
        eligiblePrivateVip: sql<boolean>`coalesce(${and(eq(trip.isAvailable, true), tourCategoryCondition("private-vip"))}, false)`,
      }).from(trip).where(and(
        publiclyPriced,
        or(eq(trip.destinationId, primary.id), allowMapped ? matchesPickupDestination(primary.id) : undefined),
        filtered ? tourSearchConditions("", input.format) : undefined,
      ));
      const eligibilityById = new Map(eligible.map((record) => [record.id, record]));
      const [place, records] = await Promise.all([
        ctx.db.query.destination.findFirst({ where: eq(destination.id, primary.id) }),
        ctx.db.query.trip.findMany({
          where: inArray(trip.id, eligible.map(({ id }) => id)),
              columns: {
                ...cardPricingFields,
                id: true,
                destinationId: true,
                slug: true,
                titleEn: true,
                titleRu: true,
                titleDe: true,
                descriptionEn: true,
                descriptionRu: true,
                descriptionDe: true,
                duration: true,
                availableDays: true,
                adultTripPriceInCents: true,
                englishAdultTripPriceInCents: true,
                originalAdultTripPriceInCents: true,
                badge: true,
                assetsUrls: true,
                isFeatured: true,
                isRecommended: true,
              },
              with: {
                tripTypes: {
                  with: {
                    tripType: true,
                  },
                },
                reviews: {
                  where: ({ isHiddenByAdmin }, { eq }) =>
                    eq(isHiddenByAdmin, false),
                  columns: {
                    ratingValue: true,
                  },
                },
              },
        }),
      ]);
      if (!place) return undefined;
      return {
        ...place,
        trips: records.filter((record) => !germanCards || record.destinationId === primary.id || germanTripCard(record))
          .map(({ reviews, titleDe, descriptionDe, ...record }) => publicPricing({
            ...record,
            eligibleGroup: eligibilityById.get(record.id)?.eligibleGroup ?? false,
            eligiblePrivateVip: eligibilityById.get(record.id)?.eligiblePrivateVip ?? false,
            titleDe: filtered || germanCards ? titleDe : undefined,
            descriptionDe: filtered || germanCards ? descriptionDe : undefined,
            reviewsValue: reviews.length ? reviews.reduce((sum, review) => sum + review.ratingValue, 0) / reviews.length : 0,
            reviewsCount: reviews.length,
          })),
      };
    },
  ),
  listStaticParams: publicProcedure.query(async ({ ctx }) => {
    const [published, germanCandidates] = await Promise.all([
      ctx.db.query.trip.findMany({
        where: eq(trip.isAvailable, true),
        columns: { id: true, slug: true, titleTr: true, updatedAt: true },
      }),
      ctx.db.query.trip.findMany({
        where: and(eq(trip.isAvailable, true), sql`trim(${trip.titleDe}) <> ''`),
        columns: {
          id: true,
          titleDe: true,
          descriptionEn: true,
          descriptionDe: true,
          longDescriptionEn: true,
          longDescriptionDe: true,
          pickupPointEn: true,
          pickupPointDe: true,
          placeOfReturnEn: true,
          placeOfReturnDe: true,
        },
        with: {
          destination: { columns: { nameDe: true }, with: { country: { columns: { nameDe: true } } } },
          features: { columns: {}, with: { feature: { columns: { contentDe: true } } } },
          tripTypes: { columns: {}, with: { tripType: { columns: { nameDe: true } } } },
        },
      }),
    ]);
    const translatedIds = new Set(germanCandidates.filter(germanTripPage).map(({ id }) => id));
    return published.map((item) => ({ ...item, german: translatedIds.has(item.id) }));
  }),
  view: publicProcedure.input(z.number().int()).query(
    async ({ ctx, input }) =>
      await ctx.db.query.trip.findFirst({
        where: ({ id }, { eq }) => eq(id, input),
        columns: { dynamicPricingDraft: false, legacyPricingSaved: false },
        with: {
          tripTypes: {
            with: {
              tripType: true,
            },
          },
          destination: {
            with: {
              country: true,
            },
          },
          features: {
            with: {
              feature: true,
            },
          },
          reviews: {
            where: ({ isHiddenByAdmin }, { eq }) => eq(isHiddenByAdmin, false),
          },
        },
      }).then((record) => record && publicPricing(record)),
  ),
  pickupOptions: publicProcedure
    .input(z.object({ tripId: z.number().int(), locale: z.enum(["en", "ru", "de", "tr"]) }))
    .query(async ({ ctx, input }) => {
      if (!privateToursEnabled) return [];
      const record = await ctx.db.query.trip.findFirst({
        where: and(eq(trip.id, input.tripId), eq(trip.isAvailable, true), or(eq(trip.serviceFormat, "private"), eq(trip.isVip, true))),
        columns: {},
        with: { destination: true, pickupAreas: { with: { destination: true }, orderBy: (fields, { asc }) => [asc(fields.destinationId)] } },
      });
      return record ? pickupOptions(record.destination, record.pickupAreas, input.locale) : [];
    }),
  viewBySlug: publicProcedure.input(z.string()).query(
    async ({ ctx, input }) => {
      const transition = findTripSlugTransition(input);
      return ctx.db.query.trip.findFirst({
        where: ({ id, slug }, { and, eq, inArray, or }) =>
          transition
            ? or(eq(slug, input), and(eq(id, transition.id), inArray(slug, [transition.oldSlug, transition.newSlug])))
            : eq(slug, input),
        orderBy: ({ slug }) => sql`(${slug} = ${input}) desc`,
        columns: { dynamicPricingDraft: false, legacyPricingSaved: false },
        with: {
          tripTypes: {
            with: {
              tripType: true,
            },
          },
          destination: {
            with: {
              country: true,
            },
          },
          features: {
            with: {
              feature: true,
            },
          },
          reviews: {
            where: ({ isHiddenByAdmin }, { eq }) => eq(isHiddenByAdmin, false),
          },
        },
      }).then((record) => record && publicPricing(record));
    },
  ),
  similar: publicProcedure.input(z.object({
    tripId: z.number().int().positive(),
    locale: z.string(),
  })).query(async ({ ctx, input }) => {
    const privateCategory = tourCategoryCondition("private-vip")!;
    const groupCategory = tourCategoryCondition("group")!;
    const [parent] = await ctx.db.select({
      destinationId: trip.destinationId,
      slug: trip.slug,
      isPrivate: sql<boolean>`coalesce(${privateCategory}, false)`,
      isGroup: sql<boolean>`coalesce(${groupCategory}, false)`,
    }).from(trip).where(eq(trip.id, input.tripId));
    if (!parent || (!parent.isPrivate && !parent.isGroup)) return [];

    // VIP takes precedence on cards when a tour belongs to both categories.
    const category = parent.isPrivate
      ? privateCategory
      : and(groupCategory, not(sql`coalesce(${privateCategory}, false)`));
    const candidates = await ctx.db.select({
      id: trip.id,
      slug: trip.slug,
      titleDe: trip.titleDe,
      descriptionEn: trip.descriptionEn,
      descriptionDe: trip.descriptionDe,
    }).from(trip).where(and(
      category,
      eq(trip.destinationId, parent.destinationId),
      ne(trip.slug, parent.slug),
      eq(trip.isAvailable, true),
      sql`trim(${input.locale === "ru" ? trip.titleRu : input.locale === "de" ? trip.titleDe : trip.titleEn}) <> ''`,
    )).orderBy(sql`random()`);
    const eligible = candidates.filter((record) => input.locale !== "de" || germanTripCard(record));
    const ids = [...new Map(eligible.map(({ slug, id }) => [slug, id])).values()].slice(0, 4);
    if (!ids.length) return [];
    const records = await ctx.db.query.trip.findMany({
      where: inArray(trip.id, ids),
      columns: { dynamicPricing: false, dynamicPricingDraft: false, pricingRevision: false, legacyPricingSaved: false },
      with: {
        reviews: {
          where: ({ isHiddenByAdmin }, { eq }) => eq(isHiddenByAdmin, false),
          columns: { ratingValue: true },
        },
      },
    });
    return records.map(({ reviews, ...record }) => publicPricing({
      ...record,
      reviewsCount: reviews.length,
      reviewsValue: reviews.length
        ? reviews.reduce((sum, review) => sum + review.ratingValue, 0) / reviews.length
        : 0,
    }));
  }),
});
