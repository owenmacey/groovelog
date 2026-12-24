import { eq, and } from "drizzle-orm";
import { ratings } from "@groovelog/db";
import {
  getUserRatingSchema,
  getAggregatesSchema,
} from "@groovelog/validators";
import { router, publicProcedure } from "../trpc";
import { NO_RATINGS, getRatingDistribution, getRatingStats } from "../lib/community";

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
      const [stats, distribution] = await Promise.all([
        getRatingStats(ctx.db, input.targetType, [input.targetId]),
        getRatingDistribution(ctx.db, input.targetType, input.targetId),
      ]);
      const { avgRating, ratingCount } = stats.get(input.targetId) ?? NO_RATINGS;
      return { avgRating, count: ratingCount, distribution };
    }),
});
