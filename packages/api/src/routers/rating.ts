import { eq, and, sql } from "drizzle-orm";
import { ratings } from "@groovelog/db";
import {
  getUserRatingSchema,
  getAggregatesSchema,
} from "@groovelog/validators";
import { router, publicProcedure } from "../trpc";

/** Read only. Ratings are given by logging an album: see `rateTrack` and `updateDraft` in entry.ts. */
export const ratingRouter = router({
  getUserRating: publicProcedure
    .input(getUserRatingSchema)
    .query(async ({ input, ctx }) => {
      if (!ctx.session?.user) return null;
      const row = await ctx.db.query.ratings.findFirst({
        where: and(
          eq(ratings.userId, ctx.session.user.id),
          eq(ratings.targetType, input.targetType),
          eq(ratings.targetId, input.targetId)
        ),
      });
      return row ?? null;
    }),

  getAggregates: publicProcedure
    .input(getAggregatesSchema)
    .query(async ({ input, ctx }) => {
      const [stats] = await ctx.db
        .select({
          avgRating: sql<number>`ROUND(AVG(${ratings.rating})::numeric, 2)`,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(ratings)
        .where(
          and(
            eq(ratings.targetType, input.targetType),
            eq(ratings.targetId, input.targetId)
          )
        );

      const distribution = await ctx.db
        .select({
          rating: ratings.rating,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(ratings)
        .where(
          and(
            eq(ratings.targetType, input.targetType),
            eq(ratings.targetId, input.targetId)
          )
        )
        .groupBy(ratings.rating)
        .orderBy(ratings.rating);

      return {
        avgRating: stats?.avgRating ?? null,
        count: stats?.count ?? 0,
        distribution,
      };
    }),
});
