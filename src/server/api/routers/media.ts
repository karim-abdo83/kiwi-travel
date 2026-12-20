import { adminProcedure, createTRPCRouter } from "@/server/api/trpc";
import { destination, mediaAsset, trip } from "@/server/db/schema";
import { and, asc, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";

const pageSize = 24;

export const mediaRouter = createTRPCRouter({
  destinations: adminProcedure.query(({ ctx }) =>
    ctx.db.select({ id: destination.id, name: destination.nameEn })
      .from(destination).orderBy(asc(destination.nameEn), asc(destination.id)),
  ),
  list: adminProcedure.input(z.object({
    search: z.string().trim().max(120),
    destinationId: z.number().int().positive().optional(),
    page: z.number().int().min(0),
  })).query(async ({ ctx, input }) => {
    const pattern = input.search ? `%${input.search.replace(/[\\%_]/g, "\\$&")}%` : undefined;
    const destinationFilter = input.destinationId
      ? sql`${trip.destinationId} = ${input.destinationId}`
      : undefined;
    const titleFilter = pattern ? or(
      ilike(trip.titleEn, pattern), ilike(trip.titleRu, pattern),
      ilike(trip.titleDe, pattern), ilike(trip.titleTr, pattern),
    ) : undefined;
    const matchingAssets = (filter: ReturnType<typeof and>) => sql`${mediaAsset.identity} IN (
      SELECT tour_media_identity(files.asset)
      FROM trips CROSS JOIN LATERAL unnest(${trip.assetsUrls}) AS files(asset)
      WHERE ${filter}
    )`;
    const filter = and(
      destinationFilter ? matchingAssets(destinationFilter) : undefined,
      pattern ? or(ilike(mediaAsset.filename, pattern), matchingAssets(and(destinationFilter, titleFilter))) : undefined,
    );
    const rows = await ctx.db.select({
      identity: mediaAsset.identity,
      url: mediaAsset.url,
      filename: mediaAsset.filename,
    }).from(mediaAsset).where(filter)
      .orderBy(sql`${mediaAsset.createdAt} DESC`, asc(mediaAsset.identity))
      .limit(pageSize + 1).offset(input.page * pageSize);
    return { images: rows.slice(0, pageSize), hasNext: rows.length > pageSize };
  }),
});
