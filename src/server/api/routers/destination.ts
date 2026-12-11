import { z } from "zod";
import { adminProcedure, createTRPCRouter, publicProcedure } from "../trpc";
import { country, destination, trip } from "@/server/db/schema";
import { and, asc, count, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { destinationFormSchema } from "@/validators/destination-schema";
import { destinationHasTours } from "@/server/api/tour-search-conditions";

export const destinationRouter = createTRPCRouter({
  // slugMigration: adminProcedure.mutation(async ({ ctx }) => {
  //   const destinations = await ctx.db.query.destination.findMany();

  //   const updatedDestinations = await Promise.all(
  //     destinations.map(async (item) => {
  //       const slug = item.nameEn
  //         .toLowerCase()
  //         .trim()
  //         .replace(/\s+/g, "-")       // spaces -> dash
  //         .replace(/[^a-z0-9-]/g, "") // remove non-allowed chars
  //         .replace(/-+/g, "-")        // collapse multiple dashes
  //         .replace(/^-+|-+$/g, "");   // trim leading/trailing dashes

  //       await ctx.db.update(destination)
  //         .set({ slug })
  //         .where(eq(destination.id, item.id));

  //       return { ...item, slug }; // return updated object
  //     })
  //   );

  //   return updatedDestinations;
  // }),
  adminList: adminProcedure.query(
    async ({ ctx }) =>
      await ctx.db
        .select()
        .from(destination)
        .innerJoin(country, eq(destination.countryId, country.id))
        .orderBy(asc(country.nameEn), asc(destination.nameEn))
        .then((res) =>
          res.map((item) => ({
            ...item.destinations,
            country: item.contries,
          })),
        ),
  ),
  adminView: adminProcedure.input(z.number().int()).query(
    async ({ ctx, input }) =>
      await ctx.db.query.destination.findFirst({
        where: ({ id }, { eq }) => eq(id, input),
      }),
  ),
  adminDelete: adminProcedure
    .input(z.number().int())
    .mutation(async ({ ctx, input }) => {
      await ctx.db.delete(destination).where(eq(destination.id, input));

      return {
        message: "Deleted successfully",
      };
    }),
  adminCreate: adminProcedure
    .input(destinationFormSchema)
    .mutation(async ({ input, ctx }) => {
      await ctx.db.insert(destination).values(input);

      return {
        message: "Created successfully",
      };
    }),
  adminUpdate: adminProcedure
    .input(destinationFormSchema.extend({ id: z.number().int() }))
    .mutation(async ({ input, ctx }) => {
      await ctx.db
        .update(destination)
        .set(input)
        .where(eq(destination.id, input.id));

      return {
        message: "Updated successfully",
      };
    }),
  list: publicProcedure
    .input(
      z.object({
        isPopularOnly: z.boolean().nullish(),
        isFeaturedOnly: z.boolean().nullish(),
        limit: z.number().int().nullish(),
        minAsLimit: z.boolean().nullish(),
        format: z.enum(["group", "private-vip"]).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const eligible = input.format ? await ctx.db.select({ id: destination.id })
        .from(destination).where(destinationHasTours(input.format)) : undefined;
      const data = await ctx.db.query.destination.findMany({
        where: and(input.isFeaturedOnly
          ? eq(destination.isFeatured, true)
          : input.isPopularOnly
            ? eq(destination.isPopular, true)
            : undefined, eligible ? inArray(destination.id, eligible.map(({ id }) => id)) : undefined),
        orderBy: input.limit ? sql`random()` : undefined,
        limit: input.limit ?? undefined,
      });

      if (
        input.minAsLimit &&
        input.isPopularOnly &&
        input.limit &&
        data.length < input.limit
      ) {
        // If we need more destinations to meet the limit, fetch non-popular ones
        const nonPopular = await ctx.db.query.destination.findMany({
          where: ({ isPopular }, { eq }) => eq(isPopular, false),
          orderBy: sql`random()`,
          limit: input.limit - data.length,
        });

        return [...data, ...nonPopular];
      }

      return data;
    }),
  tinyListSearch: publicProcedure
    .input(z.string())
    .query(async ({ ctx, input }) => {
      return await ctx.db
        .select({
          id: destination.id,
          slug: destination.slug,
          locationEn: destination.nameEn,
          locationRu: destination.nameRu,
          locationTr: destination.nameTr,
          locationDe: destination.nameDe,
          countryEn: country.nameEn,
          countryRu: country.nameRu,
          countryTr: country.nameTr,
          countryDe: country.nameDe,
          image: destination.imageUrl,
          tripsCount: count(trip.id),
        })
        .from(destination)
        .innerJoin(country, eq(destination.countryId, country.id))
        .leftJoin(trip, eq(trip.destinationId, destination.id))
        .where(
          input
            ? or(
                ilike(destination.nameEn, `%${input}%`),
                ilike(destination.nameRu, `%${input}%`),
                ilike(destination.nameTr, `%${input}%`),
                ilike(destination.nameDe, `%${input}%`),
                ilike(country.nameEn, `%${input}%`),
                ilike(country.nameRu, `%${input}%`),
                ilike(country.nameTr, `%${input}%`),
                ilike(country.nameDe, `%${input}%`),
              )
            : undefined,
        )
        .groupBy(
          destination.id,
          destination.slug,
          destination.nameEn,
          destination.nameRu,
          destination.nameTr,
          destination.nameDe,
          destination.imageUrl,
          country.nameEn,
          country.nameRu,
          country.nameTr,
          country.nameDe,
        )
        .then((res) =>
          res.map((item) => ({
            id: item.id,
            slug: item.slug,
            locationEn: item.locationEn,
            locationRu: item.locationRu,
            locationTr: item.locationTr,
            locationDe: item.locationDe,
            image: item.image,
            tripsCount: item.tripsCount,
          })),
        );
    }),
});
